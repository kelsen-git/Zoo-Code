# Zoo Code Fork 维护手册

> 本仓库是 `Zoo-Code-Org/Zoo-Code` 的个人 fork（Apache-2.0），在官方代码之上加入了一个自研功能：聊天视图的用户消息锚点导航。本手册记录过程决策、操作方式与日常维护循环。2026-12-10 立档。

## 0. 一页事实

| 项             | 值                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上游基线       | `Zoo-Code-Org/Zoo-Code` main `536e1f2`（2026-12-10 克隆）                                                                                         |
| 个人 fork      | `https://github.com/kelsen-git/Zoo-Code`（remote 名 `origin`）                                                                                    |
| 上游 remote 名 | `upstream`                                                                                                                                        |
| 工作分支       | `feature/chat-user-anchor-nav`（功能 + 版本号都在这条分支上）                                                                                     |
| 本地路径       | `D:\ai_code\pi-code\Zoo-Code`                                                                                                                     |
| 功能提交       | `cbeb226` feat(chat): add user message anchor navigation                                                                                          |
| 版本提交       | `6cb0890` chore: bump version to 3.100.1 for fork builds                                                                                          |
| 本地基线分支   | `main` 跟踪 `upstream/main`，保持干净，不混功能                                                                                                   |
| 正式版插件     | `zoocodeorganization.zoo-code-3.100.0` 未动；其数据按扩展 ID 存放于 `%APPDATA%\Code\User\globalStorage\zoocodeorganization.zoo-code\`，跨版本保留 |
| 构建产物       | `pnpm vsix` → `bin\zoo-code-3.100.1.vsix`                                                                                                         |

## 1. 需求与决策时间线（2026-12-10）

1. 需求：多轮对话里加"快速跳转/对话锚点"。能跳到上一次发送对话的位置、来回跳。细化为：左侧中间一列小圆点、最多 10 个、悬停弹出列表显示每条对话摘要、点列表项跳转、列表长了出滚动条。
2. 决策 A（路线）：走源码 clone 自编译，不打补丁改已安装插件。原因：已安装插件是打包产物，改不了 TS 源码逻辑。
3. 决策 B（测试纪律）：全程不碰正式版插件目录与 globalStorage。开发窗口（`--extensionDevelopmentPath`）读真实历史但**只浏览不跑真任务**，避免测试对话污染生产记录。
4. 决策 C（分发）：功能测试通过后原计划铺上游 PR；后改为 **fork 自维护**。原因：上游 Issue-First 流程门槛高（建 issue、claim、Discord 分配、等 review），个人使用收益不抵流程成本。自维护代价 = 自己背合并负担（见第 4 节）。
5. 功能实现决策：
    - 锚点定义 = 消息 `say` 属于 `{task, user_feedback, user_feedback_diff}` 且文本非空。
    - 圆点固定 10 格（不滑窗）：≤10 条锚点时点与消息一一对应；>10 条时按位置百分比四舍五入映射到格子（点列不平移，修掉点击列表时点列来回跳）。点第 d 格 = 比例粗跳到 round(d/9×(n-1)) 处锚点；精确导航走悬停列表。
    - 跳转用两段式滚动：先瞬时跳一次让目标区挂载实测行高，250ms 后再 smooth 校正一次。
    - 跳转期间加"保持窗"：忽略渲染区 startIndex 落在目标上方的 range 更新，高亮停在被点条目。
    - 键盘 `Alt+↑` / `Alt+↓` 在锚点间上下跳。
6. 坑记录（后续改动别再踩）：
    - tailwind 主题色必须先在 `webview-ui/src/index.css` 的 `@theme` 注册 `--color-vscode-*`，否则 class 整条编译不出来（第一版弹层透明就是这么来的；可用的是 `editorHoverWidget-*`、`list-*`、`focusBorder` 等）。
    - react-virtuoso 的 `rangeChanged` 报的 `startIndex` 含 `increaseViewportBy` 缓冲行，比肉眼可见顶部高几行；`align:"start"` 落定后它落在锚点上方，直接拿它推高亮会错一条。
    - react-virtuoso 对未渲染行按默认高度估算，长跳累积误差 → 落点偏。两段式滚动是修这个的。
    - 依赖安装：阿里/npmmirror 源缺 `node-ipc@12.0.0` 报 ERR_PNPM_FETCH_404，需临时切官方 registry。
    - 仓库要求 node 22.23.4，本机 24.21.0 仅 WARN，不影响构建。

## 2. 改动文件清单

| 文件                                                          | 角色                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `webview-ui/src/components/chat/ChatUserAnchorNav.tsx`        | 新组件：圆点列 + 悬停弹层。上游不会碰这个文件，合并安全                |
| `webview-ui/src/components/chat/ChatView.tsx`                 | 接线：锚点 memo、跳转处理、range 跟踪、Alt 键、渲染组件。合并冲突热点  |
| `webview-ui/src/hooks/useScrollLifecycle.ts`                  | `ScrollFollowDisengageSource` 加 `"anchor-jump"`，防自动跟随跟跳转打架 |
| `webview-ui/src/i18n/locales/en/chat.json`、`zh-CN/chat.json` | 新 key `chat:userMessageNav`                                           |
| `.changeset/user-message-anchor-nav.md`                       | 上游发布流程用；自维护模式下不生效，留着无害                           |
| `src/package.json`                                            | 版本 3.100.1（独立 commit，解冲突时单独处理）                          |

## 3. 操作方式（常用命令）

在 `D:\ai_code\pi-code\Zoo-Code` 下执行：

- 开发窗口测试（不碰正式版）：
  `& "D:\Programs\Microsoft VS Code\Code.exe" --extensionDevelopmentPath="D:\ai_code\pi-code\Zoo-Code\src" --disable-extensions`
  改完 webview 代码后在开发窗口 `Ctrl+Shift+P` → Reload Window 才生效。
- 打包 VSIX：`pnpm vsix`（约 40s，含 bundle 全链路）→ `bin\zoo-code-3.100.1.vsix`。
- 安装 VSIX 到 VS Code（会替换正式版插件，**操作前先确认**）：
  `& "D:\Programs\Microsoft VS Code\bin\code.cmd" --install-extension "D:\ai_code\pi-code\Zoo-Code\bin\zoo-code-3.100.1.vsix"`
- 类型检查：`pnpm --dir webview-ui check-types`；全量：`pnpm check-types`（push 时 pre-push 钩子会自动跑）。
- lint：`pnpm --dir webview-ui lint`；死代码：`pnpm knip` 与 `pnpm knip:production`。
- 提交：husky 的 pre-commit 钩子会对暂存文件自动跑 eslint + prettier，属正常输出。

## 4. 日常维护：上游同步循环

上游有更新时（建议每月或功能出问题前）：

1. `git fetch upstream`
2. `git merge upstream/main`（自维护 fork 用 merge，不用 rebase，不改写历史）
3. 解冲突。预期热点两个：
    - `webview-ui/src/components/chat/ChatView.tsx`：我们的改动集中在 imports、state 区（`activeAnchor` 附近）、`handleKeyDown`、渲染区四处。解法 = 保留上游新代码 + 保留我们的接线块，两边语义都要在。
    - `src/package.json` 版本行：留我们自己的 `3.100.x`。
4. 合并后验证三件套：
    - `pnpm check-types`
    - `pnpm vsix` 重打包
    - 开发窗口冒烟：打开老任务 → 圆点列出现 → 悬停出列表 → 点列表跳转落点正确 → 高亮跟手 → `Alt+↑/↓` 可用
5. 提交合并 commit 并 `git push origin feature/chat-user-anchor-nav`。

回滚路径：正式版插件始终未动，随时可切回；fork 分支出问题可 `git reset --hard` 回上一个已知好 commit（先 `git tag` 打标记更稳，建议每次同步成功后打一个 `sync-YYYYMMDD` tag）。

## 5. 遗留与可选事项

- 正式版安装 VSIX：待定。装之前确认开发窗口已测稳；安装会替换官方 3.100.0，任务历史不丢（globalStorage 按扩展 ID 存放）。
- 全局 git 配置 `http.sslverify false`（`C:\Users\yuyue\.gitconfig`）：push 时 GCM 报 TLS 警告。若非公司代理故意关闭，建议 `git config --global --unset http.sslverify` 恢复校验。待拍板。
- 铺上游 PR 的草稿在仓库外：`D:\ai_code\pi-code\upstream-issue.md`、`upstream-pr.md`（STE 英文）。哪天想走上游直接取用。
- 若未来 `ChatView.tsx` 合并冲突变频繁：把接线抽成独立 hook 文件（如 `useUserAnchorNav.ts`），ChatView 缩到约 15 行 diff，冲突面更小。重构需重新冒烟。
