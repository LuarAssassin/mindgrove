# 架构总览

Every Mind（AI Xmind）复刻 `eta` / `xiaotu` 的「单进程本地宿主 + 全端统一 `nsh` 客户端 + 内嵌 WebView 重画布」骨架，聚焦单人 Local-First 个人知识沉淀，将 `llm-wiki-compiler` 式的编译型知识库与思维导图空间交互融合为一体。

## 运行拓扑

```text
apps/client (nsh 原生客户端: macOS / Windows / Linux / Android / iOS)
   │  桌面端直连/拉起本地 Host；手机端遵循 thePhoneIsOnlyAScreen（大纲快记屏 + 扫码/中继）
   │  REST API + 单一 /ws 实时通道 + WebView src="http://<host>:<port>/viewer/..."
   │  双向轻量控制桥：WebViewRef.postMessage <-> window.nsh.postMessage
   ▼
apps/host (Bun 单进程本地宿主，内置单实例锁与 OS 常驻服务)
   ├─ 托管内置 apps/viewer 导图画布（开发态自动反代 Vite）
   ├─ 纯文本 Vault 真相源（sources/ + wiki/ + maps/）+ .everymind/index.db (bun:sqlite 衍生索引)
   ├─ 模型网关与 Agent 运行时（基于 @earendil-works/pi-ai，支持自有 Coding Plan 与 API Key 拉取/切换模型）
   ├─ 知识编译与体检流水线（调用 packages/mind-compiler：增量入树、行级引文校验、中文 BM25、Lint）
   └─ 本地 MCP Server（stdio / HTTP）：向 Claude Code / Cursor / Codex / T3 Code 双向开放知识库读写

apps/viewer (内置 WebView 思维导图画布)
   ├─ 仅依赖 packages/contracts 与前端画布渲染引擎
   ├─ Xmind 级键盘/触控交互（Tab/Enter/Space 折叠展开、拖拽重组、LOD 渐进密度）
   └─ 全自动入树变更微光提示 + 随时人工编辑/锁定 + 与 NSH 侧栏 L2 卡片/L3 原文双向联动

外部低摩擦入口（按阶段演进）
   ├─ 本地 Agent 通过 MCP / CLI 直接 mind_ingest 写入结论、mind_search 渐进查回
   ├─ 首页/全局一键粘贴 LLM 回答或拖入 Markdown / 文档
   └─ 浏览器剪藏扩展（ChatGPT / Claude / Gemini / DeepSeek 等一键沉淀）
```

## 包分层与单向依赖边界

1. **`packages/contracts`**：全仓共享类型与运行时契约（Vault 模型、导图节点/树操作原语 `MindPatch`、知识卡 Frontmatter、模型网关配置、检索与 MCP 协议、视口桥消息），禁止依赖任何框架、宿主或 UI 包。
2. **`packages/mind-compiler`**：纯 TypeScript 知识编译、人机共编图原语执行器、行级引文校验、`lint` 体检与零依赖中文 BM25 检索引擎，不耦合 UI 与 HTTP 框架，可独立单测与 CLI 驱动。
3. **`packages/agent-core`（后续按需拆分）**：封装 `@earendil-works/pi-ai` 多模型网关（支持用户配置 Coding Plan 端点与 API Key、动态拉取与切换模型）及轻量 `pi` 风格知识 Agent 循环。
4. **`apps/host`**：Bun 单进程本地宿主，负责 Vault 文件读写、SQLite 衍生缓存重建、异步编译队列、REST + `/ws` 服务与本地 MCP 暴露；不依赖 `apps/client` 或 `apps/viewer` 源码。
5. **`apps/viewer`**：独立 Web 思维导图视口应用，仅可依赖 `packages/contracts` 与画布渲染库，通过 Host HTTP 与 `postMessage` 桥同步导图状态。
6. **`apps/client`**：`nsh` 跨端原生壳（QuickJS 运行时，无 DOM 与 Node API），仅可依赖 `packages/contracts` 与 `nsh` 原生能力；移动端窄屏提供原生折叠大纲树与快速收件箱，不强依赖 WebView。

## 为什么这样设计

- **画布与问答一体化但不喧宾夺主**：底层具备完整模型网关与 `pi` 风格 Agent 能力，但产品第一入口始终是用户的思维导图知识体系，问答默认收起，按需从任意节点拉起并自动将结论长成子节点。
- **单人 Local-First 零重型云负担**：数据 100% 留在用户本地目录与 SQLite，完全离线可用；移动端远程连接直接复用 `xiaotu` 验证过的超薄无盘出站 WSS 中继与 Token 门禁，不做多人协作与重型云数据库。
- **人机双消费**：人通过空间化思维导图建立全局认知与复习，外部 AI Agent 通过本地 MCP 与中文 BM25 精准检索个人沉淀，形成真正的知识复利。
