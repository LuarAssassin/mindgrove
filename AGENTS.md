# AGENTS.md

1. 本文件只记录全仓硬规则与文档索引，不堆砌业务说明或架构长文。
2. 项目代码文件中禁止编写注释。需要记录的设计理由、协议约定与排障结论统一按主题写入 `docs/`（最多三层目录，含 `docs/` 本身）。
3. `materials/` 与 `references/` 为只读样本与参考目录，严禁修改其内容或将其作为构建输入。
4. 所有客观工程约束（格式、Lint、类型检查、死代码、设计不变量、测试）统一收敛到单一总检入口 `bun run check` 机械化执行。
5. 优先采用通用、可扩展的数据结构、编译管线与确定性检索解法，严禁为拟合特定样本堆砌脆弱特判。

## 文档索引

- [项目文档索引](docs/README.md)
- [设计基调](DESIGN.md)
- [架构总览](docs/architecture/overview.md)
- [知识模型与编译契约](docs/architecture/data-model.md)
- [关键决策与演进路线](docs/human-reserve/key-points.md)
