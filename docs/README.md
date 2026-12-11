# 文档索引

本项目不在代码文件中编写注释，所有设计决策、架构边界、数据契约与参考调研均沉淀在 `docs/` 下，目录深度不超过三层（含 `docs/` 本身）。

## 架构与规格

- [设计基调](../DESIGN.md)：客户端形态、画布优先原则、空态引导与视觉交互约束。
- [架构总览](architecture/overview.md)：单进程 Bun Host、`nsh` 全端客户端、WebView 导图视口、`pi-ai` 模型网关与本地 MCP 分层。
- [知识模型与编译契约](architecture/data-model.md)：纯文本 Vault 目录规范、Wiki 图谱与导图投影解耦、L0–L3 渐进式披露、全自动编译与人机共编原语。
- [工程护栏与总检规范](architecture/guardrails.md)：单一总检入口 `bun run check`、零注释、单文件行数、单向依赖边界与元测试说明。

## 决策与外部参考

- [关键决策与演进路线](human-reserve/key-points.md)：已落锤的产品与技术决策、分阶段交付里程碑（M0–M3）。
- [Xiaotu / Eta 与 NSH 参考记录](references/xiaotu-eta-nsh.md)：薄 `AGENTS.md`、文档与代码治理规范、NSH 一套代码多端打包与 `thePhoneIsOnlyAScreen` 移动端模式。
