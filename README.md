# dsh-session-cleaner

> 本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

**一句话价值**：在 DeepSeek Harness（DSH）左侧导航栏【插件】下方新增独立的「会话清理」面板，让你可以像管理文件一样集中筛选、分页浏览、归档和批量删除会话，并彻底清理已归档会话、子智能体与孤立子智能体。

![会话清理面板截图](docs/screenshot.png)

## 能力分类

- **一级分类**：会话与消息（`session`）
- **二级分类**：会话管理 / 导出与归档

## 功能特性

- **独立插件面板**：通过 `sidebar.panellist` 在左侧导航栏注册专属图标（位于【插件】下方），点击打开中央 `main` 面板，并在导航行尾显示会话总数徽标。
- **全量会话清单**：不仅列出侧边栏可见的活跃会话，还包含：
  - **已归档会话**：读取 `workspaceRegistry.archivedSessionIds`，支持一键恢复（取消归档）或重新归档；
  - **子智能体会话**：展示父子层级、嵌套深度、`one-shot` / `continuable` 模式及父目录中的子智能体标签；
  - **孤立子智能体**：自动识别父会话已被删除的残留子智能体及其整个子树，便于一键清理；
  - **空白 / 运行中 / 未落盘会话**：清晰的状态徽章标识。
- **便捷的筛选与分页**：6 张统计卡片即点即筛（全部 / 活跃 / 已归档 / 子智能体 / 孤立子智能体 / 空白草稿）、标题/ID/路径/子智能体关键词搜索、工作区筛选、6 种排序方式，以及 20/50/100/200 条每页的分页与跳页控件（同时标注主会话数与命中会话总数）。
- **批量操作与级联删除**：
  - 支持跨页多选、全选当前页或全选全部筛选命中项（含筛选外的选择提示与一键保留当前筛选）；
  - 批量归档（遇到运行中会话时弹出“停止并归档”确认）、批量取消归档、批量删除；
  - 删除父会话时默认级联勾选其子智能体，可在确认弹窗中**逐个取消勾选**以保留特定子智能体；
  - 前端按块提交并遵循 `maxBatch` 配置，提供**真实进度条**；失败项（含未执行批次）支持一键完整重试。
- **安全删除管线**：优先直接复用已安装的 `dsh-delete-session` 插件导出的删除引擎（Agent 静默、会话分离、写租约检测、系统回收站、产出文件隔离及结果反馈）；未安装 `dsh-delete-session` 时自动降级到内置安全删除实现（移入系统回收站或 `$DSH_HOME/session-trash-*` 暂存目录）。
- **当前会话保护**：自动标记当前正在查看的会话（含面板切换后的持久化选择），若删除范围包含当前会话，必须显式勾选确认后方可执行；删除完成后自动跳转到新会话，避免停留在已删除的死会话上。
- **Agent 工具**：注册 `session_cleaner` 工具，支持 `list` / `archive` / `unarchive` / `delete`，与面板共用同一套 Host 业务逻辑；默认拒绝删除调用者自身会话。
- **国际化与主题**：内置简体中文与英文，样式完全基于 `--dsw-alias-*` 主题令牌，适配浅色/深色主题。

## 安装

### CLI 一键安装

```bash
# 从 GitHub 源码直接安装（推荐，无需等待 npm 发布）
dsh plugin --profile web add github:aircwt/dsh-session-cleaner

# 从 npm 安装（作者发布 npm 包后可用；发布后可显示在 DSH 内「插件中心」）
dsh plugin --profile web add dsh-session-cleaner
```

### 在 DSH 界面中安装

1. 下载本仓库的 Release 附件 `dsh-session-cleaner-*.tgz` 或克隆源码到本地；
2. 打开 DSH 左侧 **插件（Plugins）→ 添加插件（Add plugin）**，选择解压后的插件目录或 `.tgz` 包即可。

## 兼容与运行要求

- **DSH 版本**：`^0.3.0-rc.3`（已在 `0.3.0-rc.3` 的 `web` profile 实测通过）
- **运行环境**：Node.js `>= 22`；支持 Linux / macOS / Windows
- **回收站支持**：Linux 优先调用 `gio trash`，Windows 使用卷回收站接口，macOS 委托 Finder；均失败时自动移入 `$DSH_HOME/session-trash-*` 暂存目录，保证可恢复
- **可选增强依赖**：[dsh-delete-session](https://github.com/DDDMUC/dsh-delete-session) `>= 0.5.7`（提供系统回收站暂存与产出文件隔离区；未安装时自动使用内置安全删除模式）

## 权限、风险与外部服务说明

- **网络与外部服务**：不访问任何第三方外部服务，不上传会话内容；仅在 DSH 进程内提供同源 + 回环/受信 Host 校验的本地 HTTP 接口（`/dsh-session-cleaner/*`）。
- **文件系统权限**：读取 DSH 会话元数据与工作区归档集合；删除操作会停止目标 Agent、校验写租约后，将会话日志与缓存移入系统回收站（默认）或按用户显式选择永久删除。
- **智能体工具权限**：注册 `session_cleaner` 工具（`list` / `archive` / `unarchive` / `delete`），仅在用户明确要求清理会话时使用；默认移入回收站，且默认拒绝删除调用者自身的会话。
- **已知限制**：归档父会话时，其子智能体随父会话进入归档状态（`archivedByAncestor`），恢复父会话后子智能体一并恢复；产物隔离功能依赖 `dsh-delete-session`。

## 配置

`cordis.patch.yml` 中的 `config` 支持：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `defaultRecycle` | `true` | 删除时默认移入系统回收站（关闭后默认永久删除） |
| `maxBatch` | `500` | 单次操作允许的最大会话数（上限 1000） |

## 本地开发验证

```bash
npm test          # 运行 Host 端单元测试（node --test）
node --check client.js
```

## 许可证

[MIT License](LICENSE)

## 致谢

删除安全管线参考并复用了 [dsh-delete-session](https://github.com/DDDMUC/dsh-delete-session)（MIT License）的设计与导出接口。
