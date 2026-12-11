# 关键决策与演进路线

此文档记录已落锤的产品与技术决策及阶段性交付里程碑。

## 关键决策

- **第一优先级是可视化知识体系**：首屏直面思维导图画布，问答默认收起，空态明确引导「粘贴 LLM 回答 / 拖入文档」与「开启问答」。
- **100% 纯 NSH 原生导图生态（零 WebView + 独立仓库分发）**：移除 WebView，通用、对 Agent 友好的原生导图框架单独建仓开源于 [`LuarAssassin/nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap)，利用 NSH Single-Run 信号、UI 线程 `AnimatedValue`、`<Canvas>` 贝塞尔连线与原生 `<View>`/`<Input>` 达成 Rust 级帧率；MindGrove 仓内保留 `packages/mind-compiler` 专注知识编译、防中毒 `lint` 与中文 BM25 纯函数测试。
- **底层模型网关与 Agent 能力**：复用 `pi-ai`（`@earendil-works/pi-ai`）范式提供统一模型网关，支持用户接入自有 Coding Plan 与 API Key、拉取与切换模型。
- **全自动编译 + 随时可编辑 + 防知识库中毒**：内容默认全自动编译为 `MindPatchBatch` 直接入树，人类随时编辑、锁定（`locked: true`）与回滚；知识卡引入 `draft → reviewed → stale` 状态与 `wiki-only-citation` 机械 Lint 红线。
- **单人 Local-First + 全仓机械门禁**：纯文本 Vault 为真相源，SQLite 为衍生索引；薄 `AGENTS.md` + 三层 `docs/` + 零注释 + 单文件 ≤ 400 行，统一收口到 `bun run check`。

## 演进路线

- **M0（已完成）**：工程底座、机械门禁、`apps/viewer` 移除与零耦合 `packages/nsh-mindmap` 原生画布骨架落地。
- **M1（进行中）**：完善 `nsh-mindmap` 核心交互（Xmind 快捷键、内联 `<Input>` 编辑、拖拽改父、Undo/Redo）与 `packages/mind-compiler`（Vault 读写、全自动编译管线、防中毒 `lint`、中文 BM25，跑通 `materials/01.md`–`04.md`）。
- **M2（工作台合龙 + MCP）**：`apps/host` + `apps/client` 联调（空态双引导、粘贴自动长树、右侧可收起问答与 L2/L3 原文抽屉、本地 MCP Server）。
- **M3（全渠道汇聚 + 移动端）**：网页 AI 剪藏、文件夹监听、手机端 `<MindMapOutline />` 快记屏与扫码/出站中继连接。
