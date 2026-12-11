# 工程护栏与总检规范

本项目借鉴 `eta` 与 `xiaotu` 的工程方法论，将所有客观工程约束机械化到单一总检入口 `bun run check`，不靠口头叮嘱维持质量。

## 单一总检入口

执行 `bun run check` 会按顺序覆盖：

1. **格式检查**：`dprint check`（统一格式化 TS/TSX/JS/JSON/Markdown/YAML）。
2. **结构与品味护栏**：`bun scripts/check-structure.ts`，包括：
   - **代码零注释**：所有自研源码（`.ts` / `.tsx` / `.js` / `.mjs` / `.cjs` / `.css` / `.rs` / `.py`）禁止出现单行或多行注释，设计说明统一写入 `docs/`。
   - **单文件行数上限**：源码文件不超过 `400` 行，超限必须按职责拆分。
   - **反偷懒类型与测试规则**：禁止 `any`、禁止 `as unknown as` 双重断言、禁止 `xit`/`xtest`/`xdescribe` 与 `.skip`/`.skipIf`。
   - **工作区单向依赖守卫**：校验所有 import/export 与 `package.json` 依赖，禁止 `apps/*` 互相引用，禁止 `packages/contracts` 依赖上层包或框架。
   - **文档结构与断链校验**：`docs/` 目录深度不超过 3 层（含 `docs/` 本身），所有相对 Markdown 链接与标题锚点必须存在。
3. **Turborepo 任务编排**：`turbo run build typecheck lint //#lint:repo //#typecheck:scripts test //#test:scripts //#knip`。
   - `transit` 虚拟任务保证源码直读的内部包变更精准传导到下游。
   - `!**/*.md` 避免文档修改打穿代码缓存。
4. **防逃逸元测试与规则自检**：
   - `scripts/test/workspace-coverage.test.ts` 反向校验每个 workspace 必须声明 `typecheck`、`lint`、`test`，根 `package.json` 与 `turbo.json` 任务清单保持一致，且 `.github/workflows/ci.yml` 调用同一总检命令。
   - `scripts/test/structure-guardrails.test.ts` 反向验证结构校验脚本本身能拦截源码注释、超 400 行文件、`any`、双重断言与跳过测试。
5. **死代码检查**：`knip` 全仓检查未使用的文件、导出和依赖。

## 本地 Hook 与 Worktree 隔离策略

遵循 `eta` 的轻量提交与多 worktree 隔离原则：`lefthook` 通过 `scripts/lefthook-rc.sh` 始终解析当前工作树本地二进制，`pre-commit` 仅对暂存文件运行 `dprint fmt` 并自动重新暂存，完整检查由 `bun run check` 与 CI 执行。
