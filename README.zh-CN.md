<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 把电路变成数据" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean 给 DeepSeek Harness（DSH）里的 agent 一个能读、能改、能校验的电路。原理图存在一份普通 JSON 里——整数网格坐标、符号库、导线、汇接点、网络标签——网表、电气规则检查、BOM 和图形全部由这份文档推导出来。

引擎不依赖 Harness，也不依赖任何编辑器。DSH 插件是它的一扇门，Model Context Protocol 服务是另一扇。整个过程不开 GUI，所以每一步都可测试、可 diff、可评审。

## 现在能做什么

| 范围 | 已支持 |
|---|---|
| 原理图 | 符号库、放置、旋转与镜像、正交连线、汇接点、网络标签 |
| 连通性 | 网表推导：T 形接入、汇接点、交叉规则、悬空引脚检测 |
| 检查 | 未连接引脚、输出冲突、标签与电源名冲突、单引脚网络与空网络、器件越界 |
| 复核 | 去耦电容、LED 限流、悬空输入、未使用的 IC 引脚、未命名网络、未设值的器件 |
| 布局 | 无重叠的网格摆放、避开障碍物的正交布线，以及一次调用为一批连接布线 |
| PCB | 板、封装、焊盘、走线与过孔的文档；封装库（DIP-8/14/16、SOIC-8、SOT-23、0603、0805、THT-2、TO-92）含金属化通孔及其钻孔直径，按原理图映射；每个焊盘与走线都可以带网络名；双层渲染 |
| PCB 检查 | 间距、短路、线宽、过孔与焊盘钻孔、越界铜皮、悬空走线端点，以及按几何计算的连通性核查（每个未连通的焊盘对输出一条飞线） |
| PCB 布线 | 在选定层或经过过孔为焊盘对布线；沿最小生成树为一个网络的全部焊盘批量布线；封装移动与旋转；与原理图独立的撤销历史 |
| Diff | 比较两个修订：器件的新增、删除、移动与改值，以及引脚在不同网络之间迁移 |
| 仿真 | 四值求值：网络电平、门输出、冲突、浮空输入与振荡；在 N 个周期内按拍采样成波形；内置 Proteus 原语与 `74HC00/02/04/08/32/74/86/138/161/595` 的模型 |
| 验证 | 测试台文件：激励状态与预期网络电平（组合逻辑，或 N 个时钟边沿之后），按用例报告，并以 CI 退出码体现；六个随仓库提供的示例在每次检查中运行 |
| 输出 | BOM（表格或 CSV）、独立 SVG 渲染、规范化 JSON 导出 |
| 交换 | OrCAD 9.2 方言的图形化 EDIF 2.0.0 文档，Proteus 用 `File > Import ECAD Files` 导入，包含符号、放置、导线与网表；另附 ASCII Data Import 脚本，把 Proteus 自带的仿真模型挂到导入的器件上 |
| 编辑 | 不可变编辑、整文档撤销重做（原理图与 PCB 各自独立的历史）、导入与导出 |

封装库是一组固定的标准封装，不是厂商库。通孔封装带有金属化孔与明确的钻孔直径，所以板子有孔表，规则检查能真正执行它；但焊盘图形仍是通用图形，不是某家供应商的。引擎不导入厂商 `.LIB` 的器件库，也不把 Proteus 工程读回来。它会写一份 Proteus 能打开的 EDIF 文档（Proteus 会拿导入后原理图的网表与文件里的网表比对），另写一份 ADI 脚本，给名字与引脚都对得上的 Proteus 原语（`LOGICSTATE`、`LOGICPROBE`、基本门）挂上自带模型。厂商 IC 封装仍需要在 Proteus 里绑定真实模型，这一版不假装已经解决。带时钟的仿真仍是离散的：没有传播延迟，也没有建立/保持窗口；未知电平按 `X` 传播而不是猜一个值；多门封装里未使用的门会被报成未连接，因为规则还没有 no-connect 概念。PCB 这边是能用的文档与规则检查，不是可交付生产的版图：没有丝印、阻焊与拼板。这些是下一步，不是已经做到的。

## 安装

Protean 还没发布到 npm。从源码安装：

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

重启 profile（`dsh web` 或桌面端），Host 才会加载构建好的插件。新会话里就能看到 `protean_*` 工具。

包声明了 `dsh.bundle.patch`，所以 `dsh plugin add` 会把它当组合包。它引用的 Harness 包**只写在 peerDependencies**：一旦本地出现第二份 `@deepseek-ai/dsh-tools`，就会盖过运行中的那一份，把工具注册表拆成两半。

## 工具

| 工具 | 作用 |
|---|---|
| `protean_library` | 列出可放置的原理图符号及其引脚数 |
| `protean_package_list` | 列出 PCB 封装库中的封装及其焊盘数 |
| `protean_new` | 在当前会话新建空原理图 |
| `protean_status` | 报告图面内容，以及能否撤销/重做 |
| `protean_add_part` | 放置器件并返回位号 |
| `protean_update_part` | 移动、旋转、镜像或改值已放置的器件 |
| `protean_delete_part` | 删除器件及挂在它引脚上的导线 |
| `protean_connect` | 连接两个引脚，需要时自动补汇接点 |
| `protean_wire` | 在两点之间画正交导线 |
| `protean_junction` | 加汇接点，让交叉或重叠的导线连通 |
| `protean_label` | 给网络命名 |
| `protean_netlist` | 推导网表并列出每个网络上的引脚 |
| `protean_check` | 跑电气规则检查 |
| `protean_bom` | 汇总 BOM，输出表格或 CSV |
| `protean_review` | 像工程师一样复核设计：去耦、LED 限流、悬空输入 |
| `protean_digest` | 把原理图汇总成机器可读的 JSON |
| `protean_simulate` | 对组合逻辑网络求值，报告每个网络的电平与冲突 |
| `protean_simulate_clocked` | 按时钟周期逐拍推进电路并记录波形 |
| `protean_testbench` | 用预期的网络电平跑原理图，报告通过或失败 |
| `protean_autoplace` | 在网格上摆放器件，器件本体互不重叠 |
| `protean_route` | 绕过符号本体为一条连接布线 |
| `protean_route_all` | 一次调用为一批连接绕开符号本体布线 |
| `protean_pcb_check` | 对当前会话的板子或给定文档跑设计规则检查 |
| `protean_pcb_render` | 把一份 PCB 文档渲染为独立 SVG 文档 |
| `protean_pcb_from_design` | 依据原理图的网络与封装库构建 PCB |
| `protean_pcb_status` | 报告板子、规则摘要、飞线情况与 PCB 撤销状态 |
| `protean_pcb_ratsnest` | 为每个多焊盘网络列出未连接焊盘对的飞线 |
| `protean_pcb_move_footprint` | 把封装移动到板上的绝对位置 |
| `protean_pcb_rotate_footprint` | 让封装绕自身原点旋转 90、180 或 270 度 |
| `protean_pcb_route` | 为两个焊盘之间的连接布线，避开其它网络，可经过过孔 |
| `protean_pcb_route_all` | 沿最小生成树为所选网络的每个焊盘布线 |
| `protean_pcb_undo` | 把 PCB 回退一步，不影响原理图历史 |
| `protean_pcb_redo` | 把 PCB 前进一步（撤销过的编辑） |
| `protean_pcb_export` | 把板子作为规范化 JSON 文本返回 |
| `protean_diff` | 比较两个修订，把文档改动与连通性改动分开 |
| `protean_render` | 把图面渲染为独立 SVG 文档 |
| `protean_export` | 返回整份设计的规范化 JSON 文本 |
| `protean_export_edif` | 把图面写成 OrCAD 兼容的图形化 EDIF 2.0.0，供 Proteus 导入 |
| `protean_export_adi` | 写一份 Proteus ASCII Data Import 脚本，给导入的器件挂上仿真模型 |
| `protean_import` | 用导出的文档替换当前设计 |
| `protean_undo` | 把原理图回退一步 |
| `protean_redo` | 把原理图前进一步（撤销过的编辑） |

一共 42 个工具，全部走同一个引擎。设计按会话存放在内存里。Protean 自己**不写文件**：`protean_export`、`protean_pcb_export`、`protean_render`、`protean_export_edif` 把文本交回去，由 agent 用它的文件工具落盘——这样每次写入都走 Harness 的沙箱策略，而不是绕开它。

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

坐标是 0.01 英寸的整数 tick。用整数是为了让连通性精确：同一位置的汇接点和导线端点共享一个 key，没有浮点容差要调。序列化是规范化的——器件、导线、汇接点、标签都会排序和归一——所以同一张图永远产出同样的字节，diff 才有意义。

### 验证设计

六个随仓库提供的示例，各自把整条工作流放进一个目录：一张原理图、与它放在一起的测试台、同一张图的 Proteus 导出文件与模型脚本，以及一条命令。

| 示例 | 内容 |
|---|---|
| `nand` | 一个 74HC00 与非门，两个逻辑状态输入；断言真值表 |
| `toggle` | 一个输出接回自身的 74HC74；断言经过一、二、四个上升沿后的 Q |
| `majority` | 教材里只用与非门的 `Y = AB + AC + BC`，用 Proteus 仿真原语搭建 |
| `half-adder` | 74HC08 与 74HC86；覆盖完整真值表 |
| `counter` | 74HC74 与 74HC86 共用一对电源；一条电源用例加四个上升沿 |
| `decoder` | 一颗 74HC138；3-8 译码真值表加全部禁用路径 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` 跑每个示例的测试台并打印用例；当电路不再符合预期时以非零码退出——正因如此，原理图才能像其它产物一样在 CI 里被评审。`npm run verify:edif` 检查仓库里每个 `design.edf`、`design.adi` 是否仍与引擎输出逐字节一致、结构是否符合 Proteus 的期待。`npm run verify:pack` 用 `npm pack --dry-run` 查出真正会发布哪些文件，缺了使用者需要的文件、或把仓库状态漏进包里时就会失败。

格式与取舍见 [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md)。

## 在 Proteus 里打开这张图

同一份设计数据可以以 EDIF 2.0.0 文档的形式离开引擎，采用的正是 Labcenter 为 `File > Import ECAD Files` 写明的 OrCAD Capture 9.2 方言。导出文件里带着符号图形、器件放置、导线和网表；Proteus 据此重建原理图，再拿自己推导出的网表与文件里的网表做比对。

| | |
|---|---|
| ![在 Proteus 中导入并仿真的多数表决电路](docs/images/proteus-majority.png) | `examples/majority` 导入 Proteus 9 Professional 并运行仿真后的样子：三个二输入与非门加一个三输入与非门实现 `Y = AB + AC + BC`，三个逻辑状态和一个探针。 |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或者在 agent 会话里调用 protean_export_edif、protean_export_adi，
# 再把返回的文本分别保存成 design.edf 与 design.adi
```

导入只是前半程。Proteus 会从 EDIF 符号新建普通库器件：图形和连通性是对的，但导入的符号本身不带仿真模型。引擎因此还会在原理图旁写一份 ASCII Data Import 脚本（`protean_export_adi`，即 `design.adi`），按器件名把 Proteus 对应的原语模型挂上去：

1. `File > Import ECAD Files` → 选 `design.edf`，点 **Continue**。
2. 关闭 ECAD Importer 标签页，把工程交接出来。
3. `Tools > ASCII Data Import Tool` → 选 `design.adi`。
4. 启动仿真（**F12**）；仿真中点一下 `LOGICSTATE` 就能翻转它的电平。

脚本覆盖 Proteus 自己定义的原语：`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`，所以用这些器件搭的图导入后不需要再手动配模型就能仿真。厂商封装（如 `74HC00`）是另一回事：Proteus 没有对应原语，必须绑定真实器件模型，这一版不假装已经做到。

导入有两条布局约束，示例都遵守：一个引脚上只接一根导线（Proteus 导入时会把有两根导线落在一个引脚上的器件丢掉该引脚），导线不要穿过符号本体。

六个示例各自在 JSON 旁边带 `design.edf` 和 `design.adi`，`npm run verify:edif` 会检查仓库里的文件是否仍与引擎逐字节一致。

## Model Context Protocol

说 MCP 的客户端可以通过 stdio 服务用同一个引擎：

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["D:\\path\\to\\Protean\\bin\\protean-mcp.js"]
    }
  }
}
```

服务实现 `initialize`、`tools/list`、`tools/call`，一个进程持有一份设计。

## 开发

工具链在 Node 24 上验证；发布的 `dist` 是纯 JavaScript，Node 22.19 及以上都能跑。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js，import 后缀改写为 .js
npm run typecheck
npm test           # 单元测试，直接跑 TypeScript 源码
npm run verify     # 针对 dist 的端到端检查，含 MCP 通道
npm run verify:design  # 每个示例的测试台
npm run verify:edif    # 每个示例的 EDIF 与 ADI 是否与引擎一致
npm run verify:pack    # npm 会发布哪些文件
npm run examples   # 重新生成示例的 JSON、SVG、EDF 与 ADI
npm run check      # typecheck、单测、构建、smoke 与全部六个示例
```

单元测试直接 import TypeScript 源码：Node 负责剥离类型，改完代码不用先构建。测试用 `--test-isolation=none` 在单进程里跑——在禁止 spawn 子进程的沙箱里必须这样，其他地方也更快。

## 路线图

- 器件库：把厂商 `.LIB` 读进符号模型，含引脚映射与属性。
- no-connect 语义：把多门封装里未使用的引脚显式标成“故意不接”，让规则检查对它保持安静。
- PCB 创作：现在有脚本化的封装放置（移动、旋转、批量布线），但铜层只有两层；丝印、阻焊、更多层与可交付生产的版图都还没做。
- 布局辅助：会考虑布线代价的摆放，以及同样避开已有导线、符号本体与引脚端点的布线。
- 固件：编译往返，让程序能驱动被仿真的网络。
- 厂商 IC 的 Proteus 模型映射：基本门与交互激励已经能带模型过去，但 `74HC00`、`74HC74` 这类封装仍需要在 Proteus 里绑定真实器件模型。
- 反向交换：把 OrCAD EDIF 或 Proteus 工程/网表读回设计文档。

## 许可证

MIT，见 [LICENSE](LICENSE)。第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方资源

- [DeepSeek Harness 仓库](https://github.com/deepseek-ai/deepseek-harness)
- [第一个插件](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包与安装插件](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
