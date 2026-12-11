# 关键决策与演进路线

此文档记录已落锤的产品与技术决策及阶段性交付里程碑。

## 关键决策

- **第一优先级是可视化知识体系**：首屏直面思维导图画布，问答默认收起，空态明确引导「粘贴 LLM 回答 / 拖入文档」与「开启问答」。
- **100% 纯 NSH 原生导图生态（零 WebView + 独立仓库分发）**：移除 WebView，通用、对 Agent 友好的原生导图框架单独建仓开源于 [`LuarAssassin/nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap)，利用 NSH Single-Run 信号、UI 线程 `AnimatedValue`、`<Canvas>` 贝塞尔连线与原生 `<View>`/`<Input>` 达成 Rust 级帧率；MindGrove 仓内保留 `packages/mind-compiler` 专注知识编译、防中毒 `lint` 与中文 BM25 纯函数测试。
- **底层模型网关与 Agent 能力**：复用 `pi-ai`（`@earendil-works/pi-ai`）范式提供统一模型网关，支持用户接入自有 Coding Plan 与 API Key、拉取与切换模型。
- **全自动编译 + 随时可编辑 + 防知识库中毒**：内容默认全自动编译为 `MindPatchBatch` 直接入树，人类随时编辑、锁定（`locked: true`）与回滚；知识卡引入 `draft → reviewed → stale` 状态与 `wiki-only-citation` 机械 Lint 红线。
- **单人 Local-First + 全仓机械门禁**：纯文本 Vault 为真相源，SQLite 为衍生索引；薄 `AGENTS.md` + 三层 `docs/` + 零注释 + 单文件 ≤ 400 行，统一收口到 `bun run check`。

## 演进路线

- **M0（已完成）**：工程底座、机械门禁、`apps/viewer` 移除与独立开源仓库 `nsh-mindmap` 原生画布骨架落地。
- **M1（已完成）**：
  - 独立开源引擎 [`LuarAssassin/nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap) 发布 `v0.1.0`（L0 内核、L1 布局、L2 控制器、L3 `<MindMapCanvas />` / `<MindMapOutline />` 与高清 PNG 导出）。
  - `packages/mind-compiler`：纯文本 Vault 引擎、去事务化蒸馏与离线结构化双模编译、防中毒确定性 `lint`（含 `wiki-only-citation`）、零依赖中文 BM25 + 一跳图检索，跑通 `materials/01.md`–`04.md` 真实样本与锁节点保护。
  - `apps/host`：`@earendil-works/pi-ai` 统一模型网关（支持自定义 Coding Plan 与在线模型发现）、`secret.key`（`0600`）+ AES-256-GCM 加密 `bun:sqlite`、完整 L0–L3 REST + 单 `/ws` 实时推送，以及 `stdio` + HTTP `/mcp` 双通道本地 MCP Server。
- **M2（已完成工作台集成闭环）**：`apps/client` 锁定接入 `nsh-mindmap#v0.1.0` 并连通 `apps/host` REST + `/ws`：落地画布第一优先与空态双引导、粘贴自动蒸馏长树与微光高亮、节点概念卡角标与右键菜单、默认收起的 L2 概念卡 / L3 原文行切片 / 溯源问答 / 模型网关 & Lint 抽屉、移动端 `<MindMapOutline />` 自适应切换与高清 PNG 导出。
- **M3（下一步：真机视觉验收、全渠道汇聚与移动端中继）**：真窗口/真机目视验收与微调、网页 AI 剪藏、文件夹监听、手机端扫码/出站中继连接。
