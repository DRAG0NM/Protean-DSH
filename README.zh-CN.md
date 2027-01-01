<p align="center">
  <img src="docs/images/banner.svg" alt="Protean —— 电路设计即数据" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="版本 0.12.0" src="https://img.shields.io/badge/version-0.12.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5 | 0.3.0-rc.4 | 0.4.0-rc.2" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5%20%7C%200.3.0--rc.4%20%7C%200.4.0--rc.2-173127?style=flat-square&labelColor=09130f">
  <img alt="Node 22.19 或更新版本" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 个工具" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="许可证 MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

# Protean

Agent 读得懂芯片手册，却点不开原理图编辑器。传统 EDA 把电路封在图形窗口与二进制工程里，模型既看不了拓扑结构，也做不了版本 diff，更没法证明导出的网表和图面一致；拿截图让视觉模型猜线，恰恰会丢掉唯一不能出错的精确连通关系。

**Protean 把整张电路变成可校验、可 diff 的规范化 JSON**——整数坐标、符号库、导线、汇接点与标签全部落成纯数据。同一份文档直接推导出网表、ERC、工程复核、BOM、四值与时序仿真、双层通孔 PCB，以及可在 Proteus 9 实机导入仿真的 EDIF 2.0.0 与 ADI 脚本；**42 个确定性工具**已通过 **448 项单元测试**、**52 项端到端冒烟检查**与 **6 套可复现电路示例**完整验证。

## 核心功能

- **单一数据源，全链路推导。** 网表、ERC、BOM、SVG、版本对比与 EDIF 导出全部由同一份规范化 JSON 算出来，不存在第二套事实来源。
- **整数栅格与字节级确定性。** 全图采用 0.01 英寸整数 tick 坐标，点重合直接落成精确字符串键；相同设计每次序列化字节完全一致。
- **工程级双层检验。** ERC 严查悬空引脚、输出冲突与标签/电源碰撞；复核规则进一步检查去耦电容、LED 限流电阻、浮空输入与未用引脚。
- **仿真与测试台先行验证。** 支持 `0/1/X/Z` 四值组合求值与 `74HC74/161/595` 离散时钟采样，6 套示例测试台随 CI 自动拦截回归。
- **双层 PCB 几何与连通性闭环。** 内置带钻孔通孔焊盘、几何级 DRC、支持过孔的双层 A* 与最小生成树批量布线及飞线核查（`counter` 实测 26 条走线、0 DRC 错误、0 未连飞线），并与原理图维护各自独立的撤销栈。
- **Proteus 9 实机互通。** 导出 OrCAD 9.2 图形化 EDIF 2.0.0 与 ADI 模型挂载脚本，已在 Proteus 9 Professional 上实机导入与仿真验证。

## 实测效果

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="由 renderSvg 从 examples/counter 渲染的计数器原理图"><br><sub><b>计数器 —— 原理图。</b>由引擎 <code>renderSvg</code> 直接渲染自 <code>examples/counter</code>：74HC74 与 74HC86 共用单一共享电源轨。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="用 pcbFromDesign 导入并用 routeAllPcb 布线的计数器 PCB"><br><sub><b>计数器 —— 双层 PCB。</b>经 <code>pcbFromDesign</code> 导入、<code>routeAllPcb</code> 自动布线与 <code>checkPcb</code> 检验：26 条走线、0 个 DRC 错误、0 条未连飞线。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="由 renderSvg 从 examples/decoder 渲染的 74HC138 译码器原理图"><br><sub><b>译码器 —— 原理图。</b>由引擎 <code>renderSvg</code> 直接渲染自 <code>examples/decoder</code>：74HC138 3-8 译码器及全部使能支路。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="导入 Proteus 9 Professional 并完成仿真的多数表决设计"><br><sub><b>多数表决 —— Proteus 9 实机导入。</b><code>examples/majority</code> 导入 Proteus 9 Professional 并执行 ADI 脚本后直接仿真：<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

三张电路图均由 `npm run showcase` 调用引擎直接渲染，Proteus 面板为实机导入仿真截图。视觉规范见 [docs/design-language.md](docs/design-language.md)。

## 快速安装

克隆仓库、构建产物并注册到 DeepSeek Harness：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub 仓库名为 `Protean-DSH`，npm 包名为 `@drag0nm/protean`。

重启对应 profile（`dsh web` 或桌面端）以加载插件，新会话中即可直接调用全部 `protean_*` 工具。

包内声明了 `dsh.bundle.patch`，`dsh plugin add` 会按组合包方式安装。同时兼容 DeepSeek Harness `0.2.2-rc.5`、`0.3.0-rc.4` 与 `0.4.0-rc.2`（工具已声明 `host: 'independent'` 适配跨主机调用；`0.3.0-rc.4` 与 `0.4.0-rc.2` 宿主自身要求 Node `^24.22.3 || >=26.13.1`）。`@deepseek-ai/cordis` 与 `@deepseek-ai/dsh-tools` 放在 `peerDependencies` 中，确保运行期始终与宿主共享同一份工具注册表。

## 工具

42 个工具按硬件设计流程分为六个阶段，完整清单可展开下方折叠区查看。

| 阶段 | 核心产出 | 范围 |
|---|---|---|
| **创作** | 规范化原理图与可逆编辑历史 | 13 个工具——符号库、器件、导线、汇接点、标签、撤销与重做 |
| **分析** | 精确网表、规则报告、BOM 与语义 diff | 6 个工具——网表、ERC、BOM、工程复核、摘要、修订对比 |
| **仿真** | 真值表求值、时钟波形与测试台断言 | 3 个工具——组合仿真、时钟波形、测试台验证 |
| **布局** | 无重叠网格摆放与避障正交走线 | 3 个工具——自动布局、单条布线、批量布线 |
| **PCB** | 双层自动布线、DRC 与飞线连通核查 | 12 个工具——导入、状态、DRC、飞线、移动、旋转、布线、渲染、导出、撤销/重做 |
| **交付** | 独立 SVG、规范化 JSON 与 EDIF/ADI 文本 | 5 个工具——SVG、规范化 JSON、EDIF 2.0.0、ADI 脚本、导入 |

<details>
<summary>完整工具参考（42 个工具）</summary>

### 原理图创作与历史

| 工具 | 作用 |
|---|---|
| `protean_library` | 列出可放置的原理图符号及其引脚数 |
| `protean_package_list` | 列出 PCB 封装库中的封装及其焊盘数 |
| `protean_new` | 在当前会话里新建一张空原理图 |
| `protean_status` | 报告图面上有什么，以及能否撤销或重做 |
| `protean_add_part` | 放置一个器件并返回它的位号 |
| `protean_update_part` | 移动、旋转、镜像一个已放置的器件，或修改它的值 |
| `protean_delete_part` | 删除一个器件，以及终止于它引脚上的导线 |
| `protean_connect` | 把两个引脚用导线连起来，需要的地方补上汇接点 |
| `protean_wire` | 在两点之间画正交导线 |
| `protean_junction` | 加一个汇接点，让交叉或重叠的导线连通 |
| `protean_label` | 给一个网络命名 |
| `protean_undo` | 把原理图回退一次编辑 |
| `protean_redo` | 把原理图前进一步，重做一次已撤销的编辑 |

### 分析与复核

| 工具 | 作用 |
|---|---|
| `protean_netlist` | 推导网表，并列出每个网络上的引脚 |
| `protean_check` | 运行电气规则检查 |
| `protean_bom` | 把器件汇总成物料清单，输出为表格或 CSV |
| `protean_review` | 像工程师那样复核设计：去耦、LED 限流、悬空输入、未使用的 IC 引脚、未加标签的网络、没有值的器件 |
| `protean_digest` | 把原理图汇总成机器可读的 JSON |
| `protean_diff` | 比较两个修订，把文档改动与连通性改动分开 |

### 仿真与验证

| 工具 | 作用 |
|---|---|
| `protean_simulate` | 对逻辑网络求值，报告每个网络的电平和冲突 |
| `protean_simulate_clocked` | 让电路逐拍走过若干个时钟周期并记录一条波形 |
| `protean_testbench` | 用预期的网络电平跑原理图，报告通过或失败 |

### 布局与布线

| 工具 | 作用 |
|---|---|
| `protean_autoplace` | 在网格上摆放器件，器件本体互不重叠 |
| `protean_route` | 绕开符号本体为一条连接布线 |
| `protean_route_all` | 一次调用为一批连接绕开符号本体布线 |

### PCB

| 工具 | 作用 |
|---|---|
| `protean_pcb_from_design` | 依据原理图的网络、使用封装库构建一块 PCB |
| `protean_pcb_status` | 报告板子、规则摘要、飞线和 PCB 撤销状态 |
| `protean_pcb_check` | 对当前会话的板子或给定文档运行设计规则检查 |
| `protean_pcb_ratsnest` | 为每个多焊盘网络的每一对未连通焊盘列出一条飞线 |
| `protean_pcb_move_footprint` | 把一个封装移动到板上的绝对位置 |
| `protean_pcb_rotate_footprint` | 让一个封装绕自身原点旋转 90、180 或 270 度 |
| `protean_pcb_route` | 为一条焊盘到焊盘的连接布线，避开其它网络，可选择经过过孔 |
| `protean_pcb_route_all` | 沿最小生成树为所选网络的每个焊盘布线 |
| `protean_pcb_render` | 把一份 PCB 文档渲染为独立的 SVG 文档 |
| `protean_pcb_export` | 把板子作为规范化 JSON 文本返回 |
| `protean_pcb_undo` | 把 PCB 回退一次编辑，不碰原理图历史 |
| `protean_pcb_redo` | 把 PCB 前进一步，重做一次已撤销的编辑 |

### 文档与交换

| 工具 | 作用 |
|---|---|
| `protean_render` | 把图面渲染为独立的 SVG 文档 |
| `protean_export` | 把整份设计作为规范化 JSON 文本返回 |
| `protean_export_edif` | 把图面写成 OrCAD 兼容的图形化 EDIF 2.0.0，供 Proteus 导入 |
| `protean_export_adi` | 写一份 Proteus ASCII Data Import 脚本，把仿真模型挂到导入的器件上 |
| `protean_import` | 用一份导出的文档替换当前打开的设计 |

</details>

设计文档按会话存放在内存中。Protean 工具本身不写磁盘：`protean_export`、`protean_pcb_export`、`protean_render`、`protean_pcb_render`、`protean_export_edif` 与 `protean_export_adi` 只返回文本，由 Agent 通过 Harness 自带的文件工具在沙箱策略下完成落盘。

## 设计不变量与信任边界

- **无隐式文件写入。** 引擎与工具层只返回纯文本或结构化结果，不直接读写或删除任何本地路径，写盘动作完全由调用方受控执行。
- **单副本契约。** `@deepseek-ai/dsh-tools` 仅作 peer 依赖声明，避免在工作区引入重复副本拆裂工具注册表。
- **未知网络保守判定。** 缺少网络标记的焊盘或走线在 DRC 与布线时一律视作异网铜皮，不做跨网归属猜测。
- **测试台严格校名。** 预期网络在设计中不存在时直接标记 `(missing)` 并判失败，不会静默当成浮空 `Z`。
- **明确的数字仿真边界。** 已建模数字器件给出确定的四值逻辑电平；未建立数字模型的模拟或混合信号器件统一标记为 `unsupported-part`，不猜测输出。
- **有界搜索防护。** 布线严格受限于板框范围与 `maxNodes` 节点预算（默认 250,000），无解时直接返回不可达而不是生成越界或穿铜路径。

## 设计文档

```json
{
  "version": 1,
  "sheet": { "width": 1100, "height": 850 },
  "parts": [
    { "ref": "R1", "symbol": "R", "at": { "x": 100, "y": 140 }, "rotation": 0, "mirror": "none", "value": "10k", "properties": {} }
  ],
  "wires": [{ "id": "w1", "a": { "x": 100, "y": 100 }, "b": { "x": 100, "y": 120 } }],
  "junctions": [],
  "labels": [{ "net": "OUT", "at": { "x": 100, "y": 160 } }]
}
```

全图使用 0.01 英寸整数 tick 坐标保证连通性零误差，规范化排序让同一张原理图每次导出的字节完全一致。完整架构设计见 [docs/design.md](docs/design.md)。

### 验证设计

仓库内 6 套完整示例各自包含原理图 JSON、测试台期望以及逐字节一致的 Proteus EDIF 与 ADI 文件：

| 示例 | 内容 |
|---|---|
| `nand` | 一颗 74HC00 与非门配合两路逻辑激励，验证完整真值表 |
| `toggle` | 一颗自反馈 74HC74，验证第 1、2、4 个上升沿后的 `Q` 输出 |
| `majority` | 纯与非门搭建的三人表决器 `Y = AB + AC + BC`（Proteus 仿真原语） |
| `half-adder` | 74HC08 与 74HC86 组合半加器，覆盖全部四组输入真值表 |
| `counter` | 74HC74 与 74HC86 组成两位计数器（共享单电源轨，覆盖 4 个上升沿） |
| `decoder` | 74HC138 3-8 译码器，验证全部 8 路译码输出与 3 路使能禁用状态 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # 从 counter 与 decoder 示例重新生成 docs/images/showcase/*.svg
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` 运行全部示例测试台并在期望不符时返回非零退出码；`npm run verify:edif` 逐字节核对仓库里的 `design.edf` 与 `design.adi`；`npm run verify:pack` 通过 `npm pack --dry-run` 审计发布清单防止源码或临时文件泄漏；`npm run showcase` 渲染展示图并在出现任何 DRC 错误或未连飞线时直接中止。

## 在 Proteus 中打开图面

Protean 导出符合 OrCAD Capture 9.2 方言的图形化 EDIF 2.0.0（对应 Proteus 的 `File > Import ECAD Files`），完整携带符号图形、器件坐标、导线几何与网表，导入时可立即通过 Proteus 自带网表比对。

配合 `design.edf`，`protean_export_adi` 会生成对应的 ASCII Data Import 脚本（`design.adi`），按器件名批量挂接内置模型：

1. `File > Import ECAD Files` → 选择 `design.edf`，点击 **Continue**。
2. 关闭 ECAD Importer 标签页交接工程。
3. `Tools > ASCII Data Import Tool` → 选择 `design.adi`。
4. 启动仿真（**F12**）；点击图面上的 `LOGICSTATE` 即可实时翻转电平。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或在 Agent 会话中调用 protean_export_edif 与 protean_export_adi，
# 将返回文本分别保存为 design.edf 与 design.adi
```

基本原语门与交互激励（`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`）导入后即可直接仿真；74HC 系列器件会导出完整符号与网表，供 Proteus 按需绑定真实器件模型。

导入需遵守两条布局规范（仓库示例已全部满足）：每个引脚仅连接一根导线（扇出改由导线中段加 T 形汇接点引出），且导线不穿过符号本体。全部 6 个示例均附带通过 `npm run verify:edif` 逐字节校验的 `design.edf` 与 `design.adi`。

## 配置与 Model Context Protocol

支持 MCP 的客户端可通过 stdio 启动同一个 42 工具引擎：

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["/path/to/Protean-DSH/bin/protean-mcp.js"]
    }
  }
}
```

服务端实现 `initialize`、`tools/list` 与 `tools/call`，每个进程维护一套独立会话状态。

## 开发

工具链已在 Node 24 验证通过，构建产出的 `dist` 为纯 JavaScript，可在 Node 22.19 及以上版本运行。

```sh
npm ci
npm run build         # tsc: src/*.ts -> dist/*.js 并改写相对导入扩展名
npm run typecheck
npm test              # 直接对 TypeScript 源码运行 448 项单元测试
npm run verify        # 针对 dist 的 52 项端到端冒烟检查（含 MCP）
npm run verify:design # 运行全部六个示例测试台
npm run verify:edif   # 逐字节比对全部六个示例的 EDIF 与 ADI
npm run verify:pack   # 审计 npm 打包清单
npm run check:readmes # 校验全部六份 README 与 42 个工具严格对齐
npm run examples      # 重新生成示例 JSON、EDF 与 ADI 文件
npm run showcase      # 重新生成 README 引擎渲染展示图
npm run check         # 串联 typecheck、单测、构建、冒烟与全部六个示例
```

单元测试利用 Node 原生类型剥离能力直接导入 `.ts` 源码，配合 `--test-isolation=none` 在单进程内运行，兼顾速度与沙箱兼容性。打包与插件索引发布规范见 [docs/publishing.md](docs/publishing.md)。

## 路线图

后续演进聚焦厂商 `.LIB` 器件导入、显式 no-connect 语义、生产层导出及反向 EDIF 导入，完整规划与当前模型边界见 [docs/roadmap.md](docs/roadmap.md)。

## DRAG0NM 的更多项目

- [Pare-DSH](https://github.com/DRAG0NM/Pare-DSH) —— DeepSeek Harness 插件，将 Pare 的只读 AI 磁盘调查与需审批的可撤回隔离清理接入 DSH。
- [Bridge-DSH](https://github.com/DRAG0NM/Bridge-DSH) —— 面向 DeepSeek Harness（Web 与桌面端）的可视化委派控制面板与 TLS 证书固定 MCP 桥接工具。
- [Matlab-DSH](https://github.com/DRAG0NM/Matlab-DSH) —— 在 DeepSeek Harness 中本地运行 MATLAB / GNU Octave，或控制已登录的 MATLAB Online 会话。
- [astro-theme-interleaf](https://github.com/DRAG0NM/astro-theme-interleaf) —— 注重安静阅读体验、精致排版与克制日式美学的 Astro 多语言博客主题。
- [Pare](https://github.com/DRAG0NM/Pare) —— 面向 Windows 的独立桌面版与 CLI AI 磁盘调查工具，提供可审查清理方案与可撤回隔离区。
- [heartwork](https://github.com/DRAG0NM/heartwork) —— 基于个人基线对比的本地优先健康画布，内置经证据门控的 AI 教练。
- [SiteMind](https://github.com/DRAG0NM/SiteMind) —— 面向设施资产的认知型多智能体，将手册、SOP、费率表与工单转化为可溯源的决策。

## 许可证

MIT，见 [LICENSE](LICENSE)。第三方组件声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方资源

- [DeepSeek Harness 仓库](https://github.com/deepseek-ai/deepseek-harness)
- [第一个插件指南](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包与安装插件](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
