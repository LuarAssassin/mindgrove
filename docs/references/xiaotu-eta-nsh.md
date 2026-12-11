# Xiaotu / Eta 工程规范与 NSH 全端技术栈参考记录

> 调研来源：同级工作区 `xiaotu` 及其上游参考 `0xfe-project/eta`（基线 `5639e42`）。

---

## 一、薄 `AGENTS.md` 与文档、代码管理方式

核心理念：**「超薄入口 + 模块化文档 + 确定性机械门禁 + 零逃逸元校验」**。

| 维度 | Eta 做法 | Xiaotu 融合与收紧做法 |
| --- | --- | --- |
| **超薄 `AGENTS.md`** | 根 `AGENTS.md` 极度克制（仅保留 Turborepo 托管块）；仅在强局部约束子包（如 `apps/tui`）放约 30 行局部 `AGENTS.md`，正文全部下沉 `docs/`。 | 根 `AGENTS.md` 控制在 15 行内，只写全仓不可例外的硬规则与 `docs/` 文档索引，不堆砌业务长文。 |
| **独立 `DESIGN.md`** | 约 37 行定义产品体验、视觉语言、文案声音与边界，作为审美锚点而不污染 `AGENTS.md`。 | 约 13 行定义客户端形态、画布优先原则、4px 栅格与语义色规范。 |
| **模块化 `docs/`** | `docs/development.md` 讲目录与命令，`docs/architecture/*.md` 一文一主题聚焦“为什么这样设计”。 | 严格限制 `docs/` 目录深度 ≤ 3 层（含 `docs/` 本身）；按 `docs/architecture/`、`docs/human-reserve/`、`docs/marketing/`、`docs/references/` 分层，并纳入自动断链与标题锚点校验（`mdast-util-from-markdown` + `github-slugger`）。 |
| **代码零注释** | 保留少量解释性注释（含 `// design-value:`）。 | **自研源码零注释**（TS/TSX/JS/CSS/RS/PY 均由 AST/词法机械拦截），设计理由与排障结论全部沉淀到 `docs/`。 |
| **结构与品味护栏** | ESLint `no-restricted-syntax/imports` + `ast-grep`（拦截硬编码色值/非标尺寸）+ 规则单测。 | `scripts/check-structure.ts` 机械校验：单文件 ≤ 400 行、零注释、禁 `any`、禁 `as unknown as`、禁 `.skip`/`xit`、工作区单向依赖守卫（`apps/*` 禁互引、`packages/contracts` 禁依赖框架/上层包）。 |
| **单一总检入口** | `bun run check` / `bun run check:affected`：`dprint` + `turbo run build typecheck lint //#lint:repo //#typecheck:scripts test //#test:scripts //#knip`。 | 完全沿用并前置 `bun run structure`；`dprint` 专责格式化，`@antfu/eslint-config` 关闭 `stylistic` 专注语义；`knip` 全仓清死代码；`lefthook` 的 `pre-commit` 只对暂存文件跑 `dprint fmt` 保持秒级提交。 |
| **Turborepo 传导与元测试** | 虚拟 `transit` 任务 + `^transit` 传导源码直读包变更；`!**/*.md` 防文档改动打穿缓存；`workspace-coverage.test.ts` 反向校验每个 workspace 都覆盖 `typecheck`/`lint`/`test`。 | 完全继承，确保新加子包不会“悄悄逃逸”门禁；同时禁止修改只读 `references/`。 |

---

## 二、技术栈：单进程 Bun Host + NSH 一套代码多端打包

### 1. 整体运行拓扑

- **本地单进程宿主（`apps/host`）**：Bun 单进程（支持 `bun build --compile` 打成单文件可执行体），内置 `bun:sqlite` 持久化与本机 `secret.key`（AES-256-GCM 密封密钥）、单实例锁、热备份与 OS 后台常驻服务（macOS `launchd` / Linux `systemd --user` / Windows Service）。
- **全端统一原生客户端（`apps/client`）**：基于 **NSH（Native Shell，`nsh.dev`）**——Rust 编写的跨平台原生 UI 框架与运行时，开发语言为 TSX + 类 Tailwind 样式，运行于嵌入式 QuickJS VM（无浏览器 DOM 与 Node API，ESLint 专门禁用浏览器/Node 全局变量），布局与渲染由 Rust 原生完成（Taffy Flexbox）。
- **重型可视化视口（`apps/viewer`，按需）**：当需要复杂 Canvas/WebGL/图形引擎（如晓图的 CAD/PDF/Three.js，或本项目的无限思维导图/知识图谱画布）时，由本地 Host 通过 HTTP 托管静态产物（开发态反代 Vite），NSH 客户端通过 `<WebView src="http://<host>:<port>/viewer/..." />` 嵌入，并以轻量双向桥 `WebViewRef.postMessage <-> window.nsh.postMessage` 通信，避免大资源 Base64 过桥。
- **超薄云端控制面（`apps/cloud`，可选）**：不落盘业务数据，仅承担外网无端口出站 WSS 中继、轻量账号与设备发现、版本/资产分发与按需分享。

### 2. 一套代码多端打包方式

- **开发态一键启动**：`bun run dev` 拉起 Host（及内部 Vite Viewer），再执行 `nsh run App.tsx` 弹出原生桌面窗口，关闭窗口自动回收后台进程。
- **多端打包产物（同一套 `apps/client/App.tsx` + `nsh.json`）**：
  - 桌面端：`nsh package App.tsx --target macos|windows|linux`（macOS `.app`/`.dmg`、Windows `.exe` 目录、Linux `.tar.gz`/`.flatpak`），再通过 `package-desktop.ts` 将编译好的单文件 Host 与 `bootstrap` 启动器内嵌进桌面安装包，实现**用户双击即用、防双开撞库**。
  - 移动端：`nsh package App.tsx --target android`（`.apk` / `.aab`，并支持签名 `.nshpkg` OTA 热更新）与 `--target ios`（`.ipa` / TestFlight）；通过 `nsh.json` 声明 `schemes`（如深链配对）、`capabilities`（网络、WebView、相机、剪贴板、文件选择器等）与平台权限。
  - Web（Eta 支持）：`nsh package App.tsx --target web` 编译为 Web/WASM 产物。

### 3. 移动端实现哲学：`thePhoneIsOnlyAScreen`（手机只是一块屏幕）

- **重算力与数据留在桌面/常驻 Host，手机端零重型依赖**：SQLite、本地文件系统、知识编译引擎与 Agent 全部运行在桌面/服务器 Host 上；手机/折叠屏只作为轻量远程操作与阅读/快记屏。
- **三档响应式布局（同一源码按 `windowSize().width` 自适应）**：
  - `desktop`（`>= 1200`）：可拖拽三栏工作台；
  - `tablet` / 大折叠屏展开态（`600 <= w < 1200`）：双栏 + 可收起抽屉；
  - `phone`（`< 600`）：`<SafeArea>` + 单栏主内容 + 底部 Tab + Android `BackHandler` 物理返回键。
- **跨网连接与零信任安全**：
  - 本地回环免鉴权；一旦监听非回环地址或开启云中继，自动激活 **Token 门禁**（`Bearer` / 自定义 Header）与 `Origin` 防护；
  - WebView / `<Image>` 无法附带自定义 Header 时，使用 Host 签发的短效只读 **HMAC 能力令牌（`cap`）**；
  - 路由按 `public > relay > tailscale > lan > loopback` 自动发现，支持 **二维码扫码配对**（URL Scheme 深链）及**出站 WSS 反向云中继**（无需开放公网入站端口、云端不持有宿主 Token、内存流式转发不落盘），同时支持同账号设备自动发现 + 桌面端首次核对码审批；
  - 通信采用 **REST（CRUD/大文件）+ 单一 `/ws` 通道**，搭配 15s 心跳、指数退避重连、App 前台唤醒（`lifecycle()`）自动补同步，以及持久化本地 **Outbox 发件箱**确保弱网下发消息/快记不丢。

---

## 三、本机环境现状确认

- `nsh`：`~/.local/bin/nsh` 已就绪
- `bun`：`1.4.5`
- `node`：`v26.13.1`
