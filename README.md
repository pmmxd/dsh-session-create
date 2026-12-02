# dsh-session-create

让 agent 自己开新对话的 DSH 插件。

模型侧多一个 `session_create` 工具：在指定工作区开一个干净的新会话，还能顺手把第一条任务投进去让它自己开工——不用人再点「新会话」。

[English](#english) · [安装](#安装) · [工具](#工具-session_create)

## 为什么需要它

DSH 自己的 `session.create` 只挂在 Remote 载体上（Web 客户端调用的那条链路），模型的工具表里没有对应能力。于是长对话里想把一件新活拆成干净会话，只能由人在界面上点「新会话」，再把背景重述一遍。

这个插件把同一件事注册成一个普通工具：调宿主既有的 agent 工厂 `ctx.agents.create(...)`，在不碰当前会话的前提下新建一个会话；给了 `message` 就把这段文本作为新会话的第一条用户消息入队（`createUserMessage` + `followup`），新会话会像客户端发出的提示一样立即开始工作。

## 安装

要求 DSH 0.2.1 及以上（在 Desktop 0.2.1 与 0.2.2-rc.5 上开发验证）。纯 host 侧插件，没有客户端代码和界面。

**方式一：插件市场「发现」**

插件 →（实验性插件里启用「自定义插件索引」）→ 发现 → 添加索引源：

```
https://raw.githubusercontent.com/pmmxd/dsh-session-create/main/index.json
```

然后在列表里安装 `dsh-session-create`。

**方式二：直接从 GitHub 安装**

在插件安装框（或让 agent 调 `plugin_manager` 的 `install_bundle`）输入：

```
github:pmmxd/dsh-session-create
```

**方式三：固定到某个提交**

```
git+https://github.com/pmmxd/dsh-session-create.git#<40 位 commit>
```

装好后需要重启宿主进程（host 侧代码不走客户端 HMR）。插件会在 profile 的 `dsh.profile.bundles` 里出现，取消启用它就从工具表里消失。

## 工具：`session_create`

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `cwd` | string | 建议总是传 | 新会话的工作区绝对路径。省略时会尝试读调用方会话的工作区头，再退回宿主进程 cwd；两者都拿不到就直接报错，绝不猜一个目录建会话 |
| `message` | string | 否 | 新会话的第一条用户消息。传了就入队，会话会立刻开始处理这条任务；不传就只是建一个空会话 |
| `preset` | string | 否 | 写进新会话头部的 agent 预设 id；省略用宿主默认预设 |

返回：

```json
{
  "sessionId": "session-<uuid>",
  "cwd": "D:\\code\\project",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "messageQueued": true,
  "preset": "creator"
}
```

`preset` 只在显式传入时出现。

### 行为边界

- **只创建，不扩张**：不删除、不归档、不写入任何已有会话，也不改动调用方自己的会话。
- 工作目录不存在时按 `mkdir -p` 建出来（和客户端新建会话的行为一致）。
- 会话 id 由插件生成（`session-<uuid>`），agent 由宿主工厂组装，模型取 `ctx.agentDefaultModel.currentSelection()`；宿主没有默认模型选择时直接报错。
- 新会话出现在宿主会话列表里，标题暂时是「新会话」。

### 模型看到的工具说明

工具描述直接告诉模型：当前对话太长或混了不相关的活时，把后续任务开成新会话；给 `message` 让它免交接直接开工；`cwd` 必须显式传，因为不一定能推断出来。

## 目录结构

```
lib/index.js       插件本体：注册 session_create 工具
cordis.patch.yml   bundle 补丁：把 host 行插入 profile
package.json       dsh.bundle.patch 指向补丁文件
index.json         插件市场 format-1 索引（给「发现」页用）
```

## 兼容性

- 只用两个宿主能力：`ctx.tools.register(defineTool(...))` 与 `ctx.agents.create(...)`，外加 `agentDefaultModel` 读当前模型选择。
- `@deepseek-ai/*` 依赖声明为 `peerDependencies`，由 DSH 运行时提供，不随插件安装。
- 没有 schema 迁移、没有持久化状态、没有网络请求。

## License

MIT © pmmxd

---

## English

A DSH plugin that gives the model a `session_create` tool: open a fresh conversation in a chosen workspace, optionally with a first user message queued so the new session starts working on its own.

DSH's own `session.create` only exists on the Remote carrier used by the web client, so the model cannot create sessions. This plugin registers the same capability as an ordinary tool through the host's existing agent factory (`ctx.agents.create`), without touching the current conversation.

**Install** — DSH 0.2.1+:

- Plugin market → Discover → add index source `https://raw.githubusercontent.com/pmmxd/dsh-session-create/main/index.json`, or
- install spec `github:pmmxd/dsh-session-create`, or
- `git+https://github.com/pmmxd/dsh-session-create.git#<commit>`.

Restart the host after installing (host-side code, no client HMR).

**Tool** — `session_create(cwd, message?, preset?)` → `{ sessionId, cwd, provider, model, messageQueued, preset? }`.

- `cwd`: absolute workspace path; the tool refuses to guess when it cannot resolve the caller's workspace.
- `message`: queued as the new session's first user message; the session starts immediately.
- `preset`: optional agent preset id recorded on the session header.

It only ever creates: it never deletes, archives, or writes into an existing conversation.

MIT © pmmxd
