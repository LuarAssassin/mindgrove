# MindGrove

**AI 原生、本地优先（Local-First）的渐进式思维导图与个人能力基座工作台。**

MindGrove 汇聚散落在 Codex、Claude Code 等本地智能体、各类云端 Bot 与网页端 LLM 问答中的人机交互，同时支持手动粘贴、本地智能体一键导入及开放导入导出。它不归档一次性事务流水，而是从具体任务与对话的表象中剥离出可跨场景复用的**科学事实、底层原理、方法论与领域认知**——舍弃转瞬即逝的具象过程，沉淀能持续“无中生有”、孕育新创造的**个人能力基座**，并以渐进式思维导图结构化呈现，同时保留精确回溯原文的锚点。

---

## 为什么做 MindGrove？

每天我们都在网页端 LLM、云端 Bot 与本地 Coding Agent 之间产生大量高质量问答和深度协作，但对话框一关，有价值的思考便沉没在碎片化的历史记录里。现有的笔记或剪藏工具大多在做“对话归档”，把过程流水越堆越厚，真正复用时却查不到、用不上。

MindGrove 做的是一次**认知蒸馏**：

| 维度               | 传统对话归档 / 事务记录（舍弃） | MindGrove 沉淀的个人能力基座（留存）                       |
| ------------------ | ------------------------------- | ---------------------------------------------------------- |
| **物理与科学问题** | “今天下午钻木取火花了半小时”    | 摩擦生热机制、燃点条件与能量转化等**客观科学事实**         |
| **软件与工程实践** | “排查并修复了某个临时工单”      | 可跨项目迁移的**技术栈取舍、架构不变量、产品认知与方法论** |
| **信息形态**       | 线性堆叠的长对话流水，越积越重  | 渐进式披露的**思维导图 + 互链概念卡 + 行级原文锚点**       |
| **长期复利**       | 仅作事后备忘，难以参与下次创造  | 成为驱动下一次决策、写作与 Agent 协作的**生成底座**        |

---

## 核心特性

- **思维导图第一优先（Mindmap First）**：首屏直面你持续生长的知识树，问答面板默认收起；空态清晰引导「粘贴 LLM 回答 / 拖入文档」或「开启问答」。
- **渐进式披露（L0 → L3）**：
  - **L0**：全局目录 `wiki/index.md` 与导图大纲骨架。
  - **L1**：画布分支、关键量化角标与零依赖中文分词 + 双字滑窗 BM25 + 一跳图扩展检索。
  - **L2**：侧边抽屉展开结构化概念卡（YAML Frontmatter、关键数据表与关联概念）。
  - **L3**：点击任意 `^[relpath:start-end]` 行级引文，精确回溯不可变原文切片。
- **编译型纯文本知识库 & 防知识库中毒**：
  - 纯文本 Vault 为唯一真相源：`sources/`（SHA-256 去重、不可变原料）、`wiki/concepts/*.md`（编译概念卡）、`maps/*.mind.json`（多视图导图投影）。
  - 概念卡遵循 `draft → reviewed → stale` 审阅生命周期，内置确定性 Lint 机械拦截 `wiki-only-citation`（无原料出处）、越界引文与断链，防止摘要层层改写导致的知识库中毒。
- **全自动入树 + 人类主权**：新原料自动经由 `MindPatchBatch` 事务补丁挂载入树，人类随时编辑、锁定（`locked: true` 节点受内核保护，Agent 不可覆写）与审计回溯。
- **统一模型网关（BYOK & Coding Plan）**：底层集成 `@earendil-works/pi-ai`，支持 OpenAI / Anthropic / Gemini 及任意自定义 Coding Plan 网关在线拉取与切换模型；API Key 通过本地 `0600` 主密钥 `secret.key` + AES-256-GCM 密封落入 `bun:sqlite`。未配置密钥时亦可零依赖离线结构化编译。
- **本地双向 MCP 服务（`stdio` + HTTP `/mcp`）**：面向 Claude Code、Codex、Cursor、T3 Code 等本地智能体开放 L0–L3 渐进检索与 `mind_ingest` 结论写回，让所有外部 Agent 共享并反哺同一份个人知识基座。
- **100% 纯 NSH 原生跨端（零 WebView）**：基于独立开源的纯 Native Shell 思维导图框架 [`nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap)，一套 TSX 代码构建桌面与移动端（移动端遵循 `thePhoneIsOnlyAScreen`）。

---

## 架构与仓库结构

```text
apps/client (100% 纯 NSH 原生跨端客户端：桌面 / 移动，零 WebView)
   │  REST API + 单 /ws 实时通道
   ▼
apps/host (Bun 单进程本地宿主)
   ├─ 纯文本 Vault (sources/ + wiki/ + maps/) + AES-256-GCM 加密 SQLite (mindgrove.db)
   ├─ @earendil-works/pi-ai 模型网关（Coding Plan / BYOK / 在线模型发现）
   ├─ packages/mind-compiler（去事务化蒸馏编译、防中毒 Lint、中文 BM25）
   └─ 本地 MCP Server（HTTP POST /mcp + stdio CLI）
```

| 包 / 目录                                          | 职责                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`packages/contracts`](packages/contracts)         | 共享领域契约（Vault、行级引文、模型网关、实时帧与泛型导图元数据）                                  |
| [`packages/mind-compiler`](packages/mind-compiler) | 知识蒸馏编译内核、纯文本 Vault 引擎、防中毒确定性 Lint 与中文 BM25 检索                            |
| [`apps/host`](apps/host)                           | 单进程 Bun 本地宿主、加密存储、`pi-ai` 网关、REST + `/ws` 与双通道 MCP 服务                        |
| [`apps/client`](apps/client)                       | 纯 `nsh` 原生客户端，消费独立开源引擎 [`nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap) |
| [`docs/`](docs/README.md)                          | 全仓设计决策、协议规范与工程护栏文档（代码内严禁注释，结论全部沉淀于此）                           |

---

## 快速开始

需要本地安装 [Bun](https://bun.sh/)（推荐 `1.4+`）：

```sh
bun install
bun run check
bun run dev
```

- `bun run check`：全仓机械总检入口（格式、`docs/` 链接与结构守卫、零注释、单文件 ≤ 400 行、类型检查、ESLint、单元测试、死代码检测）。
- `bun run dev`：启动本地宿主服务（默认监听 `http://127.0.0.1:9537`）与客户端开发环境。

### 接入本地智能体（MCP）

MindGrove 同时提供 **命令行 `stdio`** 与 **HTTP `POST /mcp`** 两种 MCP 接入方式，暴露 `mind_overview`、`mind_search`、`mind_get_card`、`mind_get_source_slice`、`mind_ingest` 与 `mind_lint` 六个工具：

```json
{
  "mcpServers": {
    "mindgrove": {
      "command": "bun",
      "args": ["run", "--cwd", "/path/to/mindgrove", "mcp"],
      "env": {
        "EVERY_MIND_VAULT_DIR": "~/.everymind/vault",
        "EVERY_MIND_DATA_DIR": "~/.everymind/data"
      }
    }
  }
}
```

也可在宿主运行后直接对接 `http://127.0.0.1:9537/mcp`。

---

## 文档导航

- [AGENTS.md](AGENTS.md)：核心定位、全仓硬规则与文档入口
- [项目文档索引](docs/README.md)
- [设计基调](DESIGN.md)
- [架构总览](docs/architecture/overview.md)
- [知识模型与编译契约](docs/architecture/data-model.md)
- [宿主模型网关、安全存储与本地 MCP 协议](docs/architecture/host-and-mcp.md)
- [工程护栏与总检规范](docs/architecture/guardrails.md)
- [关键决策与演进路线](docs/human-reserve/key-points.md)
