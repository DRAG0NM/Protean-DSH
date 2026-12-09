<p align="center">
  <img src="docs/images/banner.svg" alt="Protean —— 电路设计即数据" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="版本 0.10.0" src="https://img.shields.io/badge/version-0.10.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-173127?style=flat-square&labelColor=09130f">
  <img alt="Node 22.19 或更新版本" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 个工具" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="许可证 MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

agent 读得懂数据手册，却打不开一个原理图编辑器。EDA 至今仍是包着一份二进制工程文件的 GUI：电路以像素和专有数据库的形式存在，agent 既无法查看它，也无法对一处改动做 diff，更无法证明网表仍与图纸一致。把图面截图再让模型去描述，恰好丢掉了唯一要紧的东西——精确的连通性。

Protean 把电路保存为一份规范化 JSON 文档——整数 tick、符号库、导线、汇接点和标签——并从中推导出所有其他视图：网表、电气规则检查、工程复核、物料清单、四值仿真、测试台、双层 PCB，以及 EDIF 2.0.0 和 Proteus 导入所需的 ADI 模型脚本。引擎不做任何隐式文件写入，每个工具都返回文本，原理图与 PCB 是两份独立文档，各自拥有可撤销的历史。

## 亮点

- **一份文档，所有视图。** 网表、ERC、BOM、SVG 和 diff 都由同一份 JSON 文档推导而来；其中没有一个是第二份事实来源。
- **连通性是精确的。** 0.01 英寸的整数 tick 让“同一个点”变成一个字符串键，规范化序列化则让同一份设计每次都产出相同的字节。
- **按工程师的方式检查。** ERC 覆盖未连接引脚、输出冲突、标签与电源名冲突、单引脚网络和悬空网络；复核则补充去耦、LED 限流、悬空输入和未使用的 IC 引脚。
- **制造之前先仿真。** 四值组合逻辑求值、带时钟的波形，以及会逐条报告每个用例、并在电路不再符合预期时让 CI 失败的测试台。
- **不靠截图就能进 Proteus。** 一份 OrCAD 9.2 的 EDIF 2.0.0 文档承载符号、放置、导线和网表；一份 ADI 脚本把 Proteus 自带的原语模型挂到导入的器件上。
- **PCB 是文档，不是一张图。** 两层铜、带钻孔的通孔焊盘、间距与连通性检查、飞线分析和最小生成树布线——PCB 的历史与原理图彼此独立。

## 细看

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="由 renderSvg 从 examples/counter 渲染的计数器原理图"><br><sub><b>计数器 —— 原理图。</b>由引擎用 <code>renderSvg</code> 从 <code>examples/counter</code> 渲染：一颗 74HC74 和一颗 74HC86 共用同一对电源。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="用 pcbFromDesign 导入并用 routeAllPcb 布线的计数器 PCB"><br><sub><b>计数器 —— PCB。</b>用 <code>pcbFromDesign</code> 导入、用 <code>routeAllPcb</code> 布线、用 <code>checkPcb</code> 检查：26 条走线、0 个 DRC 错误、0 条未布通连接。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="由 renderSvg 从 examples/decoder 渲染的 74HC138 译码器原理图"><br><sub><b>译码器 —— 原理图。</b>由引擎用 <code>renderSvg</code> 从 <code>examples/decoder</code> 渲染：一颗 74HC138 3-8 译码器，连同它的各条使能路径。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="导入 Proteus 9 Professional 并完成仿真的多数表决设计"><br><sub><b>多数表决 —— 真实导入。</b><code>examples/majority</code> 在 Proteus 9 Professional 中打开并应用 ADI 脚本：三个二输入与非门加一个三输入与非门，<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

每一张展示图都是引擎输出，由 `npm run showcase` 重新生成；Proteus 那一格是真实导入的截图，不是效果图。横幅与渲染背后的视觉规则见 [docs/design-language.md](docs/design-language.md)。

## 安装

Protean 还没发布到 npm。在检出下来的源码里构建，再把该目录作为插件添加：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub 仓库名为 `Protean-DSH`，npm 包名为 `@drag0nm/protean`。

重启 profile（`dsh web` 或桌面端），Host 才会加载构建好的插件。新会话里就会看到 `protean_*` 工具。

包声明了 `dsh.bundle.patch`，所以 `dsh plugin add` 把它当作组合包处理。它引用的 Harness 包**有意写成 peer 依赖**：第二份 `@deepseek-ai/dsh-tools` 的实体副本会盖过正在运行的那份 Harness 副本，把工具注册表拆成两半。请把这个包安装在 Harness 旁边；不要在同一工作区里再加一份 Harness 的这些包。

## 工具

工具的划分跟随工作流，而不是源码目录。六个阶段覆盖创作、分析、仿真、布局、PCB 和交换；完整参考在下面这个折叠区里。

| 阶段 | 回答的问题 | 范围 |
|---|---|---|
| **创作** | 图上有什么，它们又是怎么连的？ | 13 个工具——符号、器件、导线、汇接点、标签、撤销与重做 |
| **分析** | 图面看上去的样子，是否就是它真正的含义？ | 6 个工具——网表、ERC、BOM、工程复核、摘要、修订对比 |
| **仿真** | 它现在做什么，随时间又做什么？ | 3 个工具——组合逻辑求值、带时钟波形、测试台 |
| **布局** | 器件放在哪里，导线怎么走到它们？ | 3 个工具——网格摆放、单条布线、一批布线 |
| **PCB** | 板子能否被检查、编辑并导出？ | 12 个工具——导入、状态、DRC、飞线、移动、旋转、布线、渲染、导出、撤销/重做 |
| **交付** | 设计如何离开引擎？ | 5 个工具——SVG、规范化 JSON、EDIF、ADI、导入 |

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

设计按会话存放在内存里。Protean 不写文件：`protean_export`、`protean_pcb_export`、`protean_render` 和 `protean_export_edif` 把文本交回来，由 agent 用自己的文件系统工具保存，于是每次写入都落在 Harness 沙箱策略之内，而不是绕过它。

## 设计不变量与信任边界

- **没有隐式文件 I/O。** 引擎与工具函数只返回数据；没有任何东西会打开、写入或删除一个路径。文档落盘的唯一方式，是调用方保存返回的文本。
- **按约定，Harness 只有一份。** peer 依赖把第二份 `@deepseek-ai/dsh-tools` 挡在依赖树之外；拆开工具注册表是这套设计拒绝交付的失败。
- **未知网络没有豁免。** 没有已知网络的焊盘或走线，在 DRC 和布线中都按阻挡铜皮处理，绝不当作“大概是同一个网络”。
- **网络不存在会让测试台失败。** 如果设计里没有这个网络，用例会报告 `(missing)` 并失败，而不会被悄悄读成 `Z`。
- **不支持的器件会被点名，不靠猜。** 仿真器没有模型的器件——仓库里收录的那一例是 `NE555`——会报告 `unsupported-part`，而不是默默浮空。
- **搜索有边界。** 布线始终留在板框之内，布线器到达 `maxNodes` 网格上限（默认 250,000）就停下，而不是返回一条穿过铜皮的路径。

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

坐标是 0.01 英寸的整数 tick。用整数是为了让连通性精确：同一位置上的汇接点和导线端点共享一个键，没有浮点容差要调。序列化是规范化的——器件、导线、汇接点和标签都会排序并归一——所以同一张原理图永远产出相同的字节，diff 也才有意义。

格式本身以及它背后的取舍，都在 [docs/design.md](docs/design.md)。

### 验证设计

仓库里的六个示例，每个都在单独一个目录里装下整条工作流：一张原理图、放在它旁边的测试台、同一张图为 Proteus 导出的文件连同模型脚本，以及一条命令。

| 示例 | 内容 |
|---|---|
| `nand` | 一个 74HC00 与非门，由两个逻辑状态驱动；断言真值表 |
| `toggle` | 一个输出接回自身的 74HC74；断言经过第一、第二、第四个上升沿后的 Q |
| `majority` | 教材里只用与非门的 `Y = AB + AC + BC`，用 Proteus 仿真原语搭建 |
| `half-adder` | 一颗 74HC08 和一颗 74HC86；覆盖完整真值表 |
| `counter` | 一颗 74HC74 和一颗 74HC86 共用同一对电源；一条电源用例加四个上升沿 |
| `decoder` | 一颗 74HC138；3-8 真值表加全部禁用路径 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # 从计数器与译码器重新生成 docs/images/showcase/*.svg
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` 跑每个示例的测试台并打印它的用例；电路一旦不再符合预期就以非零码退出，正因如此，原理图才能像其他产物一样在 CI 里接受评审。`npm run verify:edif` 检查仓库里每个 `design.edf` 与 `design.adi` 是否仍与引擎输出逐字节一致、结构是否仍是 Proteus 所期待的样子。`npm run verify:pack` 用 `npm pack --dry-run` 查明真正会发布哪些文件，缺了使用者需要的文件、或把仓库状态漏进包里时就会失败。`npm run showcase` 渲染计数器原理图、已布线的计数器 PCB 和译码器原理图；只要出现一个 DRC 错误或一条未布通连接就中止，连跑两次必须让工作树保持不变。

## 在 Proteus 中打开图面

同一份设计数据可以以 EDIF 2.0.0 文档的形式离开引擎，采用 OrCAD Capture 9.2 方言——这正是 Labcenter 为 Proteus 的 `File > Import ECAD Files` 所记录的格式。导出文件承载符号图形、放置、导线和网表；Proteus 据此重建原理图，再把它自己推导的网表与文件里的那份比对。

导入只是前半程。Proteus 会从 EDIF 符号新建普通的库器件——图形和连通性都是对的，但导入的符号本身不含内置的仿真模型。因此引擎还会在原理图旁写一份 ASCII Data Import 脚本（`protean_export_adi`，即 `design.adi`），按器件名挂上对应的 Proteus 原语模型：

1. `File > Import ECAD Files` → 选择 `design.edf`，点 **Continue**。
2. 关闭 ECAD Importer 标签页，把工程交接出来。
3. `Tools > ASCII Data Import Tool` → 选择 `design.adi`。
4. 启动仿真（**F12**）；点一下 `LOGICSTATE` 就能翻转它的电平。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或者在 agent 会话里调用 protean_export_edif 和 protean_export_adi，
# 再把返回的文本分别保存为 design.edf 和 design.adi
```

脚本覆盖 Proteus 自己定义了名字的那些器件——`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`——所以用这些器件搭起来的设计，不需要任何手动模型指派就能仿真。厂商器件（如 `74HC00`）是另一回事：Proteus 没有对应原语，它们需要真实的器件模型，而这座桥接目前并不假装已经解决。

有两条布局规则对导入很关键，示例都遵守：一个引脚只承载一根导线（文档导入时，Proteus 会丢掉有两个导线端点的引脚），并且导线不能穿过符号本体。

六个示例都在 JSON 旁边带着 `design.edf` 和 `design.adi`，`npm run verify:edif` 检查仓库里的文件是否仍与引擎逐字节一致。

## Model Context Protocol

支持 MCP 的客户端可以通过 stdio 服务使用同一个引擎：

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["D:\\path\\to\\Protean-DSH\\bin\\protean-mcp.js"]
    }
  }
}
```

服务响应 `initialize`、`tools/list` 和 `tools/call`，一个进程持有一份设计。

## 开发

工具链是在 Node 24 上测试的；发布的 `dist` 是纯 JavaScript，可在 Node 22.19 或更新版本上运行。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js，import 后缀改写为 .js
npm run typecheck
npm test           # 单元测试，直接跑 TypeScript 源码
npm run verify     # 针对 dist 的端到端检查，含 MCP 通道
npm run verify:design  # 每个示例的测试台
npm run verify:edif    # 每个示例的 EDIF 与 ADI 是否与引擎一致
npm run verify:pack    # npm 会发布的那些文件
npm run examples   # 重新生成示例的 JSON、SVG、EDF 与 ADI 文件
npm run showcase   # 重新生成 README 中由引擎渲染的展示 SVG
npm run check      # typecheck、测试、构建、smoke 与全部六个示例
```

单元测试直接 import TypeScript 源码：Node 负责剥离类型，所以从改完到出结果之间没有构建步骤。它们以 `--test-isolation=none` 运行，让 runner 保持在一个进程里——在拒绝 spawn 子进程的沙箱里这是必须的，在其他环境里也更快。

打包、插件索引条目与发布检查清单见 [docs/publishing.md](docs/publishing.md)。

## 路线图

- 器件库：把厂商 `.LIB` 读进符号模型，含引脚映射与属性。
- no-connect 语义：把未使用的门引脚显式标成“故意不接”，让规则检查能对它保持安静。
- PCB 创作：已有脚本化的封装放置（移动、旋转、批量布线），但铜层只有两层；丝印、阻焊、更多层与制造交接都还没做。
- 布局辅助：会权衡布线代价的摆放，以及不仅避开符号本体和引脚、也避开已有导线的布线。
- 固件：一次编译往返，让程序能驱动被仿真的网络。
- 厂商 IC 的 Proteus 模型：基本门与交互激励已经能把各自的仿真模型带过去，但 `74HC00` 或 `74HC74` 仍需要在 Proteus 里绑定真实的器件模型。
- 反向交换：把 OrCAD EDIF 或 Proteus 工程/网表读回设计文档。

## 许可证

MIT，见 [LICENSE](LICENSE)。第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方资源

- [DeepSeek Harness 仓库](https://github.com/deepseek-ai/deepseek-harness)
- [第一个插件指南](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包与安装插件](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
