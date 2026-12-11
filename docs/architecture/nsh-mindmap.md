# NSH 原生 TSX 性能约定与 `nsh-mindmap` 框架设计

面向“建设 NSH 原生生态”的目标，通用思维导图引擎已拆分为独立公开仓库 [`LuarAssassin/nsh-mindmap`](https://github.com/LuarAssassin/nsh-mindmap) 单独分发，MindGrove 作为首个标杆宿主与客户端通过 `github:LuarAssassin/nsh-mindmap` 引入。本文件记录全端客户端与 `nsh-mindmap` 协同遵守的 NSH TSX 高性能编码红线。

---

## 一、为什么 NSH 的 TSX 能跑出 Rust 级交互性能

基于 `nsh 0.8.1` 运行时契约与 `eta` 客户端源码核验，NSH 与传统 React Native / Web Virtual DOM 有本质差异：

1. **组件函数只执行一次（Single-Run Components）**：
   - NSH 组件体在挂载时只运行一次，不存在 React 式的“状态变化 → 整棵子树函数重跑 → JS 层 Virtual DOM Diff”。
   - 动态部分通过细粒度信号（`signal` / `computed` / `effect` / `batch`）或函数闭包绑定到样式与属性，信号变更直接精准更新 Rust 侧保留态场景图（Retained Scene Graph）与 Taffy 布局节点，跨线程同步每帧最多批处理一次。
2. **相机与动效脱离 JS 线程（Native UI-Thread Animation Graph）**：
   - `createAnimatedValue` / `AnimatedNode` / `createMotion` / `LayoutAnimation` 构建的动画与手势节点在平台原生 UI 线程（GPUI / Core Animation / Direct2D / Android UI）按 60–120 FPS 直接求值。
   - 画布平移（`translate`）、缩放（`scale`）与节点折叠过渡无需在每一帧回调 QuickJS 重算节点树。
3. **混合原生渲染原语完备**：
   - `<Canvas draw={(cx, size) => ...} />` 记录 2D 矢量绘图指令（含 `bezierCurveTo`、`roundRect`、`Path2D`），由平台图形后端按屏幕物理分辨率原生重放；
   - `<View>` / `<Text>` 提供原生高清排版与 `onLayout` 精确尺寸回传；
   - `nsh/base` 的 `<Input>` 直接映射系统原生输入框（完备支持中文输入法候选窗跟随、光标选区与快捷键），彻底避开在纯 `<Canvas>` 中手写富文本与 IME 的巨坑；
   - `OffscreenCanvas.convertToBlob()` 原生支持导出高倍图（最高 `16384px`），无需浏览器截图。

---

## 二、NSH TSX 高性能编码五条铁律（开发约定）

QuickJS 启动极快、内存极省，但没有 V8 级重型 JIT，因此 TSX 代码必须遵守“**JS 只做增量拓扑状态机，每帧渲染与手势交给 Rust**”的纪律：

1. **禁止按 React 思维依赖组件重跑，遵循 NSH JSX 编译期响应式绑定**：在组件顶层解构或读取普通值只会得到初始快照；状态须用 `signal()` / `computed()` 包装，并在 JSX 属性与子节点表达式中**直接调用访问器**（如 `style={{ left: item().x }}`、`<If when={count() > 0}>`、`<Each of={items()}>`、`<Text>{node().title}</Text>`），由 NSH JSX 编译器自动生成细粒度追踪，严禁在 `style` 字段或 `when`/`of` 中额外手包一层 `() =>` 函数值。
2. **结构重排必须带形状相等守卫（Shape-Equality Guard）**：参考 `eta` 的 `computed(..., { equals })` 模式，树布局计算仅在「节点增删、父子移动、折叠态变化、节点实测宽高变化」时触发；内容流式更新或相机平移缩放时严禁重跑布局。
3. **相机平移与缩放零重排**：世界容器统一绑定 `AnimatedValue` 或单一相机信号（`translate` + `scale` + `transformOrigin: "0 0"`），滚轮（`onWheel`）、触控板捏合（`onPinch`）与拖拽画布只改相机矩阵，不改子节点坐标。
4. **连线与节点分层渲染 + 视口裁剪**：
   - 底层用单一 `<Canvas>` 批量绘制可见三次贝塞尔连线；
   - 上层用 `<Each of={visibleNodes()} key={(n) => n.id}>` 渲染绝对定位的原生 `<View>` 节点卡片（超过 300 节点时按相机视口包围盒做 O(N) 裁剪）；
   - **单实例按需输入框**：全图任何时刻最多只有 1 个处于编辑态的节点挂载 `<Input>`，其余全部为轻量 `<Text>`。
5. **重计算下沉 `apps/host`（Bun）**：LLM 知识编译、Markdown 解析、SQLite 持久化、中文 BM25 索引与 `lint` 全部留在 Bun 宿主进程执行，客户端 QuickJS 只消费精简的 `MindMapDocument` 与 `MindPatch`。

---

## 三、Agent 友好的 `nsh-mindmap` 架构分层

相比传统面向鼠标 DOM 操作的 `mind-elixir-core`，NSH 原生导图包从底层为「人机共编」设计：

```text
packages/nsh-mindmap
├── core/             # 纯 TS 无 UI 内核（可在 Bun / QuickJS / Vitest 共用）
│   ├── layout.ts     #   O(N) 可变尺寸 flextree 树布局（折叠子树裁剪 + 祖先坐标锚定防跳动）
│   ├── controller.ts #   状态机：选中、焦点导航、视口裁剪、Undo/Redo 逆补丁栈
│   └── patch.ts      #   MindPatch 确定性执行器（内置 actor:"agent" 时的 locked 节点防覆盖校验）
└── ui/               # NSH 原生组件层
    ├── MindMapCanvas.tsx   # 桌面/平板空间导图（<Canvas> 连线 + 定位 <View> 节点 + 原生 <Input> + 快捷键）
    ├── MindMapOutline.tsx  # 手机窄屏虚拟化折叠大纲（基于原生 <List>，共用同一 controller）
    └── exportPng.ts        # 基于 OffscreenCanvas 的原生高清导图导出
```

### 为什么这套设计对 AI Agent 极度友好

1. **纯数据补丁驱动（无 DOM 耦合）**：Agent 与人类快捷键/拖拽最终都收敛为可序列化的 `MindPatchBatch`（即使目标分支处于折叠未挂载状态，也能精确增删改并生成单步可撤销批次）。
2. **原生无头秒级自测（`nsh test`）**：每个节点暴露标准 `testID="mind-node-<id>"`、`role="treeitem"` 与 `accessibilityState={{ expanded, selected }}`，Coding Agent 可直接通过 `nsh test` 在 30ms 内无头挂载验证按键、布局坐标（`app.layout(...)`）与补丁效果，无需启动浏览器。
3. **彻底消灭跨平台 WebView 顽疾**：完全去掉 WebView 后，不再受 Windows WebView2 原生子窗口遮挡弹窗（HWND Z-order）、Web 进程崩溃重载、双进程端口反代等平台兼容性拖累，真正实现一套 NSH TSX 跑通 macOS / Windows / Linux / iOS / Android / Web。
