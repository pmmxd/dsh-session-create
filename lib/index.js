/**
 * dsh-session-create — model-facing "open a new conversation" tool.
 *
 * DSH's own `session.create` lives on the Remote carrier the web client calls;
 * the model cannot reach it. This plugin registers the same capability as an
 * ordinary tool: it mints a session id, composes an agent through the host
 * factory (`ctx.agents.create`) in a chosen workspace, and — when a first
 * message is given — queues that message so the new conversation starts on its
 * own, exactly like the client's own prompt path does
 * (`createUserMessage` + `agent.followup`).
 *
 * Safety: it only ever CREATES. It never deletes, archives, or writes into an
 * existing conversation, and it never steers the calling conversation.
 *
 * @module dsh-session-create
 */
import { randomUUID } from 'node:crypto'
import { mkdir, stat } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

/** Cordis plugin name (also used by the loader for logging). */
export const name = 'dsh-session-create'

/** Host service dependencies. */
export const inject = ['tools', 'agents', 'agentDefaultModel']

const DESCRIPTION = [
  'Open a NEW conversation (a fresh session with its own context) in a chosen workspace, optionally handing it a first task.',
  'Use it when the current conversation is getting long or mixes unrelated work, so a follow-up task can start clean.',
  'Pass `message` to make the new conversation start working right away: the text is queued as its first user message, so nobody has to brief it by hand.',
  'Pass `cwd` explicitly: the workspace cannot always be inferred, and the tool refuses to guess.',
  'It never touches the current conversation. Returns the new session id, its workspace, and whether the first message was queued.',
].join(' ')

/**
 * Resolve the calling session's workspace, falling back to the host process cwd.
 * Every probe is guarded: reading `agent.session` throws when the calling
 * context has not injected the `session` service, and a thrown probe must not
 * break session creation.
 */
function callerCwd(exec) {
  const probes = [
    () => exec?.agent?.session?.header?.cwd,
    () => (typeof exec?.agent?.ctx?.get === 'function' ? exec.agent.ctx.get('session')?.header?.cwd : undefined),
  ]
  for (const probe of probes) {
    try {
      const value = probe()
      if (typeof value === 'string' && value.length > 0) return value
    } catch {
      // ignore: this probe needs a service we did not inject
    }
  }
  return process.cwd()
}

function render(value) {
  const lines = [
    `已新建对话 ${value.sessionId}`,
    `工作区 ${value.cwd}`,
    `模型 ${value.provider}/${value.model}`,
  ]
  if (typeof value.preset === 'string') lines.push(`预设 ${value.preset}`)
  lines.push(value.messageQueued ? '首条消息已投递，它会自己开始工作。' : '在会话列表里选中它即可开始（标题显示为「新会话」）。')
  return [{ type: 'text', text: lines.join('\n') }]
}

/**
 * Register the tool.
 * @param ctx - plugin context with tools / agents / agentDefaultModel.
 */
export function apply(ctx) {
  ctx.tools.register(
    defineTool({
      name: 'session_create',
      description: DESCRIPTION,
      parameters: {
        cwd: {
          type: 'string',
          description:
            'Absolute workspace directory for the new conversation. Pass it explicitly; the calling workspace cannot always be inferred.',
        },
        message: {
          type: 'string',
          description:
            'Optional first user message. When present it is queued as the new conversation\'s opening turn, so the session starts working without a manual briefing.',
        },
        preset: {
          type: 'string',
          description:
            'Optional agent preset id recorded on the new session header. Omit to use the host default.',
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            sessionId: { type: 'string' },
            cwd: { type: 'string' },
            provider: { type: 'string' },
            model: { type: 'string' },
            preset: { type: 'string' },
            messageQueued: { type: 'boolean' },
          },
        },
        render: (_args, value) => render(value),
      },
      async execute(args, exec) {
        const requested = typeof args.cwd === 'string' ? args.cwd.trim() : ''
        let cwd
        if (requested.length > 0) {
          cwd = resolve(requested)
        } else {
          const resolved = callerCwd(exec)
          if (resolved === process.cwd()) {
            throw new Error(
              'cwd was not provided and the calling workspace could not be resolved; pass the workspace directory explicitly',
            )
          }
          cwd = resolve(resolved)
        }
        if (!isAbsolute(cwd)) throw new Error(`workspace must resolve to an absolute path: ${String(args.cwd)}`)
        await mkdir(cwd, { recursive: true })
        const info = await stat(cwd)
        if (!info.isDirectory()) throw new Error(`workspace is not a directory: ${cwd}`)

        const selection = ctx.agentDefaultModel.currentSelection()
        const provider = String(selection?.provider ?? '')
        const model = String(selection?.model ?? '')
        if (provider.length === 0 || model.length === 0) {
          throw new Error('no default model selection is available on this host; cannot create a conversation')
        }

        const sessionId = `session-${randomUUID()}`
        const rawPreset = typeof args.preset === 'string' ? args.preset.trim() : ''
        const preset = rawPreset.length > 0 ? rawPreset : undefined

        const agent = await ctx.agents.create({
          sessionId,
          agentOptions: { provider, model },
          meta: preset === undefined ? { cwd } : { cwd, agentPreset: preset },
        })

        const initial = typeof args.message === 'string' ? args.message.trim() : ''
        let messageQueued = false
        if (initial.length > 0) {
          // Mirror the host prompt path: queue the text as a followup so the
          // driver wakes up and runs it. The registry lookup is only a
          // preference — some factories hand back a handle that is not the same
          // object instance the store holds, so identity is never asserted.
          let target = agent
          if (typeof ctx.agents.get === 'function') {
            try {
              target = ctx.agents.get(sessionId) ?? agent
            } catch {
              target = agent
            }
          }
          if (target === undefined || target === null || typeof target.followup !== 'function') {
            throw new Error(`session ${sessionId} was created but exposes no followup(); its first message was not queued`)
          }
          target.followup(
            createUserMessage({
              content: [{ type: 'text', text: initial }],
              source: { kind: 'user' },
            }),
          )
          messageQueued = true
        }

        const base = { sessionId, cwd, provider, model, messageQueued }
        return preset === undefined ? base : { ...base, preset }
      },
    }),
  )
}
