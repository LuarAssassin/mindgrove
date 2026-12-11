# MindGrove

**Local-first AI-native mindmap & compiled personal knowledge workbench.**

MindGrove turns scattered insights from web AI chats, local coding agents, and reading notes into a living, structured, progressive-disclosure mindmap backed by an immutable plain-text knowledge vault.

## Core Ideas

- **Mindmap First**: Open straight into your structured knowledge tree; AI chat stays collapsed until needed.
- **Compile-Time Knowledge**: Immutable `sources/`, compiled interlinked `wiki/` cards with line-level citations, and multi-view `maps/` mindmap projections.
- **Progressive Disclosure (L0 → L3)**: Clean tree branches and concise badges on canvas, structured concept cards in the side drawer, and exact source line citations on click.
- **Human + Agent Co-Editing**: Automatic compilation into the map with full human editing, node locking, audit log, and deterministic undo.
- **Single Codebase, Cross-Platform**: Single-process Bun local host + Native Shell (`nsh`) client for desktop and mobile (`thePhoneIsOnlyAScreen`), plus local MCP server for external coding agents.

## Quick Start

```sh
bun install
bun run check
bun run dev
```

## Documentation

- [Documentation Index](docs/README.md)
- [Design Baseline](DESIGN.md)
- [Architecture Overview](docs/architecture/overview.md)
- [Knowledge Model & Compilation Contract](docs/architecture/data-model.md)
- [Engineering Guardrails](docs/architecture/guardrails.md)
