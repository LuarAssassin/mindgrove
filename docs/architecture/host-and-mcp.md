# 宿主模型网关、安全存储与本地 MCP 协议

本文档记录 `apps/host` 与 `packages/mind-compiler` 的协议约定、密钥保护机制及本地 MCP 双通道工具规范。

## 1. 知识编译管线与防中毒机制（`packages/mind-compiler`）

- **不可变原料去重**：`MindVault.ingestSource` 对规范化后的换行文本计算 SHA-256，按 `<YYYY-MM>/src-<hash10>.md` 落入 `sources/` 并记录到 `sources/manifest.json`，严禁后续改写。
- **预编号行级引文提示词**：`buildCompilationPrompt` 在投喂 LLM 前为每行原料自动附加 `1 | ...` 行号前缀，强制模型产出精确的 1-based `^[relpath:start-end]` 引文。
- **确定性离线降级**：未配置 API Key 或模型输出非法时，自动回退到 `extractStructuralDraft`（基于 Markdown 章节层级、量化数值提取角标与句首摘要），确保零配置开箱可用。
- **人锁保护与防知识库中毒**：
  - 所有新编译概念卡初始状态均为 `status: "draft"`，经人工确认后升格为 `reviewed`；当既有 `reviewed` 卡片合入新证据且未经人工复核时自动转为 `stale`。
  - `lintVault` 机械校验 `wiki-only-citation`（缺少有效 `sources/` 行级引文）、`broken-citation`（越界或文件缺失）、`broken-wikilink` 与 `orphan-concept`。
  - 导图变更统一经 `nsh-mindmap/core` 的 `applyMindPatchBatch` 执行，凡标记 `locked: true` 的节点均拒绝 Agent 的改名、移动或删除操作。

## 2. `pi-ai` 模型网关与主密钥加密（`apps/host`）

- **密钥隔离与落库密封**：宿主启动时在 `<dataDir>/secret.key` 生成或读取 32 字节随机主密钥（文件权限强制 `0600`，目录 `0700`）。所有供应商 API Key 写入 `<dataDir>/mindgrove.db`（`bun:sqlite` WAL 模式）前均通过 AES-256-GCM 密封为 `enc:v1:<base64(iv + tag + ciphertext)>`，对外查询接口仅暴露布尔值 `hasApiKey`。
- **多协议统一适配**：基于 `@earendil-works/pi-ai` 动态注册 `openai-completions`、`openai-responses`、`anthropic-messages` 与 `google-generative-ai` 四类流式协议，原生支持自定义 Coding Plan 网关地址与 BYOK（自带密钥）。
- **在线模型发现**：`POST /api/gateway/providers/:id/discover` 按协议拼装 `/models` 或 `/v1/models` 探测端点，自动拉取并回写可用模型列表，网络不可达时平滑回退至本地已配置列表。

## 3. REST 接口与 `/ws` 实时通道

| 路径                                                 | 方法                              | 说明                                                                                     |
| ---------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| `/api/health`                                        | `GET`                             | 宿主健康状态与 `hostId`                                                                  |
| `/api/overview`                                      | `GET`                             | L0 全景索引（`wiki/index.md` 与库计数）                                                  |
| `/api/maps` / `/api/maps/default` / `/api/maps/:id`  | `GET`                             | 读取导图列表与文档树                                                                     |
| `/api/maps/:id/patches`                              | `POST`                            | 提交 `MindPatchBatch` 事务并触发 `/ws` 广播                                              |
| `/api/sources` / `/api/sources/ingest`               | `GET` / `POST`                    | 原料列表与一键粘贴/文件入库自动编译                                                      |
| `/api/sources/slice`                                 | `GET`                             | L3 原文精确行切片（`relPath`、`start`、`end`）                                           |
| `/api/concepts` / `/api/concepts/:slug`              | `GET` / `PATCH`                   | L2 概念卡读取与状态审阅（`draft` / `reviewed` / `stale`）                                |
| `/api/search`                                        | `GET`                             | L1 中文分词 + 双字滑窗 BM25 + 一跳图扩展检索                                             |
| `/api/lint`                                          | `GET`                             | 执行确定性知识库体检                                                                     |
| `/api/qa`                                            | `POST`                            | 基于 L1–L3 原文切片支撑的可溯源问答                                                      |
| `/api/gateway/providers*` / `/api/gateway/selection` | `GET` / `PUT` / `POST` / `DELETE` | 供应商配置、加密存储、模型发现与默认编译/问答模型切换                                    |
| `/ws`                                                | `WebSocket`                       | 单通道实时总线（`hello`、`ping`/`pong`、`subscribe`、`map-updated`、`ingest-completed`） |

## 4. 本地双通道 MCP 服务

宿主内置 JSON-RPC 2.0 MCP Server（协议版本 `2024-11-05`），同时暴露：

1. **HTTP 端点**：`POST /mcp`（随 `apps/host` 常驻进程自动提供）。
2. **命令行 `stdio` 入口**：`bun run mcp`（对应 `apps/host/src/mcp-stdio.ts`，可通过环境变量 `EVERY_MIND_VAULT_DIR` 与 `EVERY_MIND_DATA_DIR` 指定目录）。

提供 6 个渐进式披露与写回工具：

- `mind_overview`（只读）：读取 L0 `wiki/index.md` 与库统计。
- `mind_search`（只读）：执行 L1 中文 BM25 + 一跳关联检索，返回概念摘要与映射导图节点 ID。
- `mind_get_card`（只读）：按 `slug` 读取 L2 概念卡全文与行级引文列表。
- `mind_get_source_slice`（只读）：按 `relPath`、`startLine`、`endLine` 读取 L3 不可变原文切片。
- `mind_ingest`（读写）：将外部 Agent 产出的结论或问答原料直接写入 Vault 并自动编译挂载到思维导图。
- `mind_lint`（只读）：运行防知识库中毒确定性校验。
