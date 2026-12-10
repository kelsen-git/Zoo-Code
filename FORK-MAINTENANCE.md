# Zoo Code Fork 维护手册

> 本仓库是 `Zoo-Code-Org/Zoo-Code` 的个人 fork（Apache-2.0），在官方代码之上加入了一个自研功能：聊天视图的用户消息锚点导航。本手册记录过程决策、操作方式与日常维护循环。2026-12-10 立档。

## 0. 一页事实

| 项             | 值                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上游基线       | `Zoo-Code-Org/Zoo-Code` main `536e1f2`（2026-12-10 克隆）                                                                                                                                                             |
| 个人 fork      | `https://github.com/kelsen-git/Zoo-Code`（remote 名 `origin`）                                                                                                                                                        |
| 上游 remote 名 | `upstream`                                                                                                                                                                                                            |
| 工作分支       | `feature/chat-user-anchor-nav`（功能 + 版本号都在这条分支上）                                                                                                                                                         |
| 本地路径       | `D:\ai_code\pi-code\Zoo-Code`                                                                                                                                                                                         |
| 功能提交       | `cbeb226` feat(chat): add user message anchor navigation                                                                                                                                                              |
| 版本提交       | `6cb0890` chore: bump version to 3.100.1 for fork builds                                                                                                                                                              |
| 本地基线分支   | `main` 跟踪 `upstream/main`，保持干净，不混功能                                                                                                                                                                       |
| 正式版插件     | `zoocodeorganization.zoo-code-3.100.1`（fork 构建，2026-12-10 20:26 经用户批准后 `--force` 装成，替换了 3.100.0）；数据按扩展 ID 存放于 `%APPDATA%\Code\User\globalStorage\zoocodeorganization.zoo-code\`，跨版本保留 |
| 构建产物       | `pnpm vsix` → `bin\zoo-code-3.100.1.vsix`                                                                                                                                                                             |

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
    - 装 VSIX：PATH 里的 `code.cmd` 指向 **Cursor**（引擎版本检查拒装）；直接调 `Code.exe --install-extension` 无效、还会拉起 GUI 窗口——必须用官方包装器 `D:\Programs\Microsoft VS Code\bin\code.cmd`（内部设 `ELECTRON_RUN_AS_NODE=1` 显式跑 `cli.js`，裸 exe 没有这个环境变量就走普通启动）。同版本号重装必须加 `--force`，否则静默跳过（目录时间戳不变，dist 里还是旧代码，极易误判"装上了"）。
    - `--prune-suppressions` 跑 eslint 会把 `src/eslint-suppressions.json` 整体重排成空格缩进（内容深度一致，纯格式）→ 跑完 `git checkout` 还原；要常跑就先一次性归一化该文件格式。
    - TS 双引号字符串里 `\'` 是无用转义（eslint `no-useless-escape`）；要表达字面"反斜杠+引号"源码得写 `\\'`。
    - src 全量测试有 6 个预存失败（rules symlink ×5、abort-signal `isTimeoutAbort` ×1）：干净树（`git stash` 后）同样失败 = Windows symlink 权限/时序问题，与 fork 改动无关。判回归先做 stash 对照，别当自己的锅。
    - webview 全量偶发 5 个失败（i18n locale 加载 ×4、ContextMenu ×1）= 并发 flaky：单跑过、复跑全量过。不当回归处理。
    - shell-quote 1.12.0 结构 = regex chunker 先切块（匹配不上的孤立引号字节直接丢弃）+ 逐块 scanner（`esc` 标志只在引号外置位；单引号内反斜杠天然字面、双引号内只对 `"`、`\\`、`\$` 消去）。这是"均匀掩码"与"quote-aware 掩码"都结构安全（不移动引号边界、不移动抛错边界）的依据，也是 39 用例 parity 实证的基础。
7. 反斜杠吞噬修复（同日 12-10 晚，用户截图报障）："管理命令权限"列表里 Windows 路径反斜杠全丢（`D:wamp64binphp...`），顶部原始命令框却完整。根因 = `src/shared/parse-command.ts` 从 shell-quote tokens 重建子命令，shell-quote 按 POSIX 转义语义把引号外 `\X` 对消成 `X`。修复（fork 本地补丁，4 文件，上游文件 ⇒ 合并冲突热点）：
    - `src/shared/parse-command.ts`：tokenize 前把 `\X` 对掩成 `V` 占位符（quote-aware 走查：引号外与双引号内掩码、单引号内原样透传，镜像 shell-quote 的引号配对），tokenize 后走既有 `expandPlaceholders`/`outcome.variables` 还原（`V` 是既有占位符名，词循环只把 `S` 当段边界）。
    - `webview-ui/src/utils/command-parser.ts`：本地均匀掩码（哨兵 `\u0000B<id>\u0000`）+ 无正则还原循环（正则字面量会撞 `no-control-regex`）。
    - 验证：shared spec 444/444（25 个上游 pin 期望改逐字反斜杠，段数/算符切分/错误分类全部不变；`<newline>` 行连接现按字面展示，verbatim 口径）、webview 35/35（+2 条 Windows 路径/UNC 回归）、两包 eslint 0 错、check-types 过。
    - 决策：webview 侧保留简单均匀掩码（parity 实证无结构差异；罕见 `\'`-in-单引号 情形仅残留一个多余 `'` 字符，白名单存取走同一函数自洽）。shared 侧必须 quote-aware（安全关键路径，保守镜像）。
8. 装正式版 VSIX（同日 20:26，用户拍板"装上吧"）：`bin\code.cmd --install-extension <vsix> --force`，验证 = 目录时间戳刷新 + dist 内 grep 到 `maskBackslashEscapes` + `~/.vscode/extensions/extensions.json` 同步更新。

## 2. 改动文件清单

| 文件                                                          | 角色                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `webview-ui/src/components/chat/ChatUserAnchorNav.tsx`        | 新组件：圆点列 + 悬停弹层。上游不会碰这个文件，合并安全                |
| `webview-ui/src/components/chat/ChatView.tsx`                 | 接线：锚点 memo、跳转处理、range 跟踪、Alt 键、渲染组件。合并冲突热点  |
| `webview-ui/src/hooks/useScrollLifecycle.ts`                  | `ScrollFollowDisengageSource` 加 `"anchor-jump"`，防自动跟随跟跳转打架 |
| `webview-ui/src/i18n/locales/en/chat.json`、`zh-CN/chat.json` | 新 key `chat:userMessageNav`                                           |
| `.changeset/user-message-anchor-nav.md`                       | 上游发布流程用；自维护模式下不生效，留着无害                           |
| `src/package.json`                                            | 版本 3.100.1（独立 commit，解冲突时单独处理）                          |
| `src/shared/parse-command.ts`                                 | 反斜杠修复：掩码/还原转义对。**上游文件，合并冲突热点**                |
| `src/shared/__tests__/parse-command.spec.ts`                  | 25 个上游 pin 期望改逐字反斜杠 + Windows 路径回归。上游文件，冲突热点  |
| `webview-ui/src/utils/command-parser.ts`                      | 反斜杠修复：均匀掩码 + 无正则还原。**上游文件，合并冲突热点**          |
| `webview-ui/src/utils/__tests__/command-parser.spec.ts`       | +2 条 Windows 路径/UNC 反斜杠保留回归                                  |

## 3. 操作方式（常用命令）

在 `D:\ai_code\pi-code\Zoo-Code` 下执行：

- 开发窗口测试（不碰正式版）：
  `& "D:\Programs\Microsoft VS Code\Code.exe" --extensionDevelopmentPath="D:\ai_code\pi-code\Zoo-Code\src" --disable-extensions`
  改完 webview 代码后在开发窗口 `Ctrl+Shift+P` → Reload Window 才生效。
- 打包 VSIX：`pnpm vsix`（约 40s，含 bundle 全链路）→ `bin\zoo-code-3.100.1.vsix`。
- **版本号纪律（用户拍板 2026-12-10）：每次内容变化（修复/功能）必须先 bump `src/package.json` 的 `version`（3.100.x 递增）再打包，不复用同版本号发新构建。** 同版本号会导致 `--install-extension` 静默跳过（得靠 `--force` 硬装，易误判装上了），且装的版本号无法区分内容批次。
- 安装 VSIX 到 VS Code（会替换正式版插件，**操作前先确认**；同版本号重装必须加 `--force`，否则静默跳过）：
  `& "D:\Programs\Microsoft VS Code\bin\code.cmd" --install-extension "D:\ai_code\pi-code\Zoo-Code\bin\zoo-code-3.100.1.vsix" --force`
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

- 正式版 VSIX：已装（2026-12-10 20:26，反斜杠修复后的 3.100.1 fork 构建，`--force` 强装）。回滚路径变为：重装官方 3.100.0 VSIX（任务历史不丢，globalStorage 按扩展 ID 存放）。
- 全局 git 配置 `http.sslverify false`（`C:\Users\yuyue\.gitconfig`）：push 时 GCM 报 TLS 警告。若非公司代理故意关闭，建议 `git config --global --unset http.sslverify` 恢复校验。待拍板。
- 铺上游 PR 的草稿在仓库外：`D:\ai_code\pi-code\upstream-issue.md`、`upstream-pr.md`（STE 英文）。哪天想走上游直接取用。
- 若未来 `ChatView.tsx` 合并冲突变频繁：把接线抽成独立 hook 文件（如 `useUserAnchorNav.ts`），ChatView 缩到约 15 行 diff，冲突面更小。重构需重新冒烟。
