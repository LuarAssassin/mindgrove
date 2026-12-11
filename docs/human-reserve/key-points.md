# 关键决策与演进路线

此文档记录已落锤的产品与技术决策及阶段性交付里程碑。

## 关键决策

- **第一优先级是可视化知识体系**：产品核心价值是把散落在各处的 AI 问答与资料沉淀为结构化、渐进式披露、可精确查回的思维导图；首屏直面导图画布，问答默认收起，空态明确引导「粘贴 LLM 回答 / 拖入文档」与「开启问答」。
- **底层模型网关与 Agent 能力**：复用 `pi-ai`（`@earendil-works/pi-ai`）范式提供统一模型网关，支持用户接入自有 Coding Plan 与 API Key、拉取与切换模型，并支持底层运行 `pi` 风格知识 Agent。
- **全自动编译 + 随时可编辑**：外部内容与对话产出默认全自动编译直接入树，人机共用确定性思维导图操作原语（`MindPatch`），人类随时可编辑、重组、锁定与一键撤销。
- **底层图谱与导图视图解耦**：纯文本 Vault（`sources/` + `wiki/` + `maps/`）为唯一真相源，SQLite 为可重建加速索引；同一知识卡可投影到多棵导图树，自带 `^[relpath:start-end]` 行级引文与 `lint` 体检。
- **单人 Local-First + NSH 全端**：不考虑多人协作；复刻 `xiaotu` / `eta` 的单进程 Bun Host + NSH 一套代码多端打包 + `thePhoneIsOnlyAScreen` 移动端模式。
- **全仓机械化门禁**：薄 `AGENTS.md` + 三层 `docs/` + 零注释 + 单文件 ≤ 400 行，统一收口到 `bun run check`。

## 演进路线

- **M0（工程底座与护栏）**：落地薄 `AGENTS.md`、`DESIGN.md`、`docs/`、`packages/contracts` 初始契约与单一总检入口 `bun run check`。
- **M1（知识编译内核 + 真实样本跑通）**：构建 `packages/mind-compiler`（Vault 读写、基于 `pi-ai` 的全自动编译管线、`MindPatch` 执行与回滚、行级引文校验、`lint`、零依赖中文 BM25），直接用 `materials/01.md`–`04.md` 端到端验证。
- **M2（人机共编 AI Xmind 桌面端 + MCP）**：落地 `apps/host` + `apps/viewer`（导图画布 + 空态双引导 + 右侧可收起问答与 L2/L3 抽屉 + 人机共编）+ `apps/client`（NSH 原生壳）+ 本地 MCP Server。
- **M3（全渠道汇聚 + 移动端）**：补齐网页 AI 剪藏、文件夹监听、手机端 NSH 折叠大纲快记屏与扫码/出站中继连接。
