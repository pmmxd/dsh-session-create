# dsh-session-create

![dsh-session-create](icon.png)

让 agent 自己开新对话的 DeepSeek Harness (`DSH`) 插件。

模型侧新增 `session_create` 工具：在指定工作区创建一个独立的新会话；如果同时提供 `message`，这条消息会作为新会话的首条用户消息入队，让它立即开始工作。当前会话不会被修改。

[English](#english) · [安装](#安装) · [使用](#使用) · [市场状态](#dsh-插件市场)

## 为什么需要它

DSH 自带的 `session.create` 位于 Web 客户端使用的 Remote 载体上，模型侧工具表没有同名能力。长对话里需要拆分任务时，用户通常只能手动点击「新会话」，再重新说明背景。

这个插件通过宿主公开的 agent 工厂完成同样的事：

- 注册一个普通模型工具 `session_create`；
- 用 `ctx.agents.create(...)` 创建独立会话；
- 用当前默认模型选择确定 provider / model；
- 需要时通过 `createUserMessage` + `followup` 投递第一条任务；
- 不删除、不归档、不写入任何已有会话。

## 安装

要求 DSH `0.2.1` 或更新版本。已在 DSH Desktop `0.2.1` 和 `0.2.2-rc.5` 上验证。

这是纯 Host 侧插件，没有客户端 UI。安装或更新后需要重启 DSH Host；客户端 HMR 不会重新加载 Host 代码。

### 方式一：直接从 GitHub 安装

在插件安装框输入：

```text
github:pmmxd/dsh-session-create
```

部署环境也可以使用固定提交：

```text
git+https://github.com/pmmxd/dsh-session-create.git#<40 位 commit SHA>
```

### 方式二：DSH 内置「发现」

DSH `0.2.1+` 的「插件 → 发现」读取用户添加的 format-1 索引。当前 DSH 本身没有集中式官方插件索引，因此这是一个自托管索引，不是官方商店提交。

1. 在实验性插件中启用「自定义插件索引」；
2. 打开「插件 → 发现 → 索引源」；
3. 添加：

```text
https://cdn.jsdelivr.net/gh/pmmxd/dsh-session-create@main/index.json
```

如果当前网络无法访问 jsDelivr，可改用：

```text
https://raw.githubusercontent.com/pmmxd/dsh-session-create/main/index.json
```

4. 在列表中安装 `dsh-session-create`。

### 方式三：`dsh-market` 社区目录

`dsh-market` 从 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 精选目录获取插件。本仓库已经按该目录的 manifest 和条目格式准备；是否收录以及收录时间由社区维护者审核决定。

## 使用

### 在同一工作区开新会话并立即派活

```json
{
  "cwd": "D:\\code\\my-project",
  "message": "先阅读 README 和 AGENTS.md，然后修复登录页的回归问题。",
  "preset": "creator"
}
```

### 在不同工作区开空会话

```json
{
  "cwd": "D:\\code\\another-project"
}
```

### 参数

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `cwd` | string | 建议总是传 | 新会话的工作区绝对路径。省略时只尝试读取调用方会话的工作区头；无法可靠解析时直接报错，不猜测目录 |
| `message` | string | 否 | 新会话的首条用户消息；传入后会入队并触发执行 |
| `preset` | string | 否 | 写入新会话头的 agent 预设 id；省略时使用宿主默认预设 |

成功时返回：

```json
{
  "sessionId": "session-<uuid>",
  "cwd": "D:\\code\\my-project",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "messageQueued": true,
  "preset": "creator"
}
```

`preset` 只在调用时显式提供才会出现在结果中。

## 行为与安全边界

- **只新建**：不删除、不归档、不追加或改写任何已有会话。
- **工作区校验**：`cwd` 必须解析为绝对目录；目录不存在时会按递归方式创建。
- **不隔离权限**：新会话继承 DSH Host 的运行权限。插件本身不提升权限。
- **模型来自 Host**：provider 与 model 取 `ctx.agentDefaultModel.currentSelection()`；宿主没有默认模型时直接失败。
- **首条消息可选**：没有 `message` 时只创建空会话，不会自动发送提示。
- **无持久化状态**：没有 schema migration、数据库或插件自建缓存。
- **无网络请求**：插件不会连接第三方服务，也不会收集遥测。

新会话会出现在 DSH 会话列表中，初始标题通常为「新会话」。

## 兼容性

- DSH `>= 0.2.1`；
- 使用 `@deepseek-ai/dsh-tools`、`@deepseek-ai/dsh-llm` 与 `@deepseek-ai/cordis` 的公开运行时接口；
- `@deepseek-ai/*` 依赖声明为 `peerDependencies`，由 DSH 提供，不随插件重复安装；
- 仅支持 Host 侧能力，不提供浏览器 UI。

## 开发与校验

克隆仓库后直接加载 `lib/index.js`。发布前至少执行：

```powershell
node --check lib/index.js
npm pack --dry-run
```

宿主侧联调建议使用独立 DSH profile，避免影响正在使用的桌面 profile。

## 目录结构

```text
lib/index.js       注册 session_create 工具
cordis.patch.yml   将插件 Host 行插入 DSH profile
package.json       npm / DSH bundle 元数据
index.json         DSH format-1 自托管插件索引
icon.png           插件图标
```

## DSH 插件市场

截至 DSH `0.2.2-rc.5`：

- 官方 DSH 运行时只提供“自定义插件索引”，没有官方集中式索引或公开上架后台；
- 本仓库的 `index.json` 可以直接用于「发现」页；
- 社区 `dsh-market` 使用 `awesome-dsh-plugin` 精选目录，需要通过该仓库的 PR 审核。

因此“上架”分为两件事：本仓库提供的索引今天就能用；进入 `dsh-market` 社区目录则取决于社区目录审核，不代表 DeepSeek 官方背书。

## License

MIT © 2026 pmmxd。本项目为独立开发，不包含第三方插件源码。

---

## English

A DeepSeek Harness (`DSH`) plugin that lets the model open a fresh conversation in a chosen workspace.

It registers `session_create`: the tool creates an independent DSH session through the host's existing agent factory. When `message` is supplied, that text is queued as the new session's first user message so it starts working immediately. The calling conversation is never changed.

### Install

Requires DSH `0.2.1+`. Verified on DSH Desktop `0.2.1` and `0.2.2-rc.5`. This is a host-side plugin with no client UI; restart the DSH host after installing or updating.

Install from GitHub:

```text
github:pmmxd/dsh-session-create
```

Pinned Git install:

```text
git+https://github.com/pmmxd/dsh-session-create.git#<40-character-commit-sha>
```

DSH Discover / self-hosted index:

```text
https://cdn.jsdelivr.net/gh/pmmxd/dsh-session-create@main/index.json
```

Fallback:

```text
https://raw.githubusercontent.com/pmmxd/dsh-session-create/main/index.json
```

Add either URL under **Plugins → Discover → Index sources**. Current DSH releases ship a custom-index mechanism, not a central official plugin store.

### Tool

```text
session_create({
  cwd: "D:\\code\\my-project",
  message?: "First task for the new conversation",
  preset?: "creator"
})
```

Returns:

```json
{
  "sessionId": "session-<uuid>",
  "cwd": "D:\\code\\my-project",
  "provider": "deepseek",
  "model": "deepseek-chat",
  "messageQueued": true,
  "preset": "creator"
}
```

### Safety and privacy

- Creates a new session only; never deletes, archives, or writes into an existing conversation.
- Requires an absolute workspace path and creates the directory recursively if it does not exist.
- Uses the host's current default provider/model.
- Sends no network requests and stores no plugin state.
- Runs with the same permissions as the DSH host; the plugin does not elevate privileges.

### Marketplace status

DSH's built-in Discover tab consumes user-configured format-1 indexes. This repository ships one. The community `dsh-market` uses the `awesome-dsh-plugin` catalog, which requires maintainer review; community listing is not a DeepSeek official endorsement.

### License

MIT © 2026 pmmxd. Independently developed; no third-party plugin source is bundled.
