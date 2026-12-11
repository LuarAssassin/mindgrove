# 架构总览

MindGrove 复刻 `eta` / `xiaotu` 的「单进程本地宿主 + 全端统一 `nsh` 客户端」骨架，但**完全摒弃 WebView**，通过构建可独立开源分发的纯 NSH 原生思维导图引擎 `nsh-mindmap`，将编译型个人知识库与思维导图空间交互合二为一。

## 运行拓扑

```text
apps/client (100% 纯 NSH 原生客户端: macOS / Windows / Linux / Android / iOS / Web)
   │  零 WebView：桌面与平板渲染 <MindMapCanvas />，手机窄屏渲染同核 <MindMapOutline />
   │  桌面端直连/拉起本地 Host；手机端遵循 thePhoneIsOnlyAScreen（扫码配对 / 出站中继）
   │  REST API + 单一 /ws 实时通道
   ▼
apps/host (Bun 单进程本地宿主，内置单实例锁与 OS 常驻服务)
   ├─ 纯文本 Vault 真相源（sources/ + wiki/ + maps/）+ .everymind/index.db (bun:sqlite 衍生索引)
   ├─ 模型网关与 Agent 运行时（基于 @earendil-works/pi-ai，支持自有 Coding Plan 与 API Key 拉取/切换模型）
   ├─ 知识编译与体检流水线（调用 packages/mind-compiler：增量入树、行级引文校验、防中毒 Lint、中文 BM25）
   └─ 本地 MCP Server（stdio / HTTP）：向 Claude Code / Cursor / Codex / T3 Code 双向开放知识库读写

外部低摩擦入口（按阶段演进）
   ├─ 本地 Agent 通过 MCP / CLI 直接 mind_ingest 写入结论、mind_search 渐进查回
   ├─ 首页/全局一键粘贴 LLM 回答或拖入 Markdown / 文档
   └─ 浏览器剪藏扩展（ChatGPT / Claude / Gemini / DeepSeek 等一键沉淀）
```

## 包分层与单向依赖边界

1. **外部独立引擎 [`nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap)（独立公开仓库与分发包）**：面向整个 NSH 生态的通用、Agent 友好思维导图框架。`nsh-mindmap/core` 为零运行时依赖的纯 TS 树结构、`MindPatch` 事务补丁（含 `locked` 保护）与 O(N) 布局算法；`nsh-mindmap` 主入口提供 `<MindMapCanvas />` 与 `<MindMapOutline />`。本仓通过 `github:LuarAssassin/nsh-mindmap` 锁定版本消费（本地联调可使用 `bun link`）。
2. **`packages/contracts`**：MindGrove 业务共享契约（纯类型与运行时校验，仅允许从 `nsh-mindmap/core` 组合泛型节点元数据，定义 Vault、知识卡 Frontmatter、行级引文、模型网关与实时协议），机械门禁严禁依赖任何 UI 入口（含根 `"nsh-mindmap"` 或 `"nsh"`）及上层宿主包。
3. **`packages/mind-compiler`**：MindGrove 的 AI 知识编译内核（把散落的原始文本/对话转化为不可变 `sources/` + 带行级引文的 `wiki/` 概念卡 + 驱动导图生长的 `MindPatchBatch`，并内置防知识库中毒确定性 `lint` 与零依赖中文 BM25 检索），保留为独立子包以便脱离 HTTP/UI 进程对 `materials/` 样本做纯函数单测与评测。
4. **`apps/host`**：Bun 单进程本地宿主，负责本地目录监听、SQLite 加速缓存、模型网关调用、REST + `/ws` 服务与本地 MCP 暴露；不依赖 `apps/client` 源码。
5. **`apps/client`**：`nsh` 跨端原生应用壳（QuickJS 运行时，无 DOM 与 Node API），仅依赖 `nsh-mindmap`、`@every-mind/contracts` 与 `nsh` 原生能力。

## 为什么这样设计

- **建设 NSH 原生生态且彻底甩掉 WebView 包袱**：无双服务反代、无跨桥大 JSON 序列化、无 Windows WebView2 子窗口遮挡原生弹窗等顽疾，`bun run dev` 秒级直起。
- **通用引擎与业务大脑彻底解耦**：`nsh-mindmap` 只认树和 `MindPatch`，可随时拆出独立仓库供任何 NSH 开发者做导图/大纲/组织图；`mind-compiler` 则专心承载 MindGrove 独有的“AI 问答沉淀 → 渐进式知识树”核心壁垒。
