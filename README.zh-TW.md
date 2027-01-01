<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 讓電路設計成為資料" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>繁體中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="版本 0.12.0" src="https://img.shields.io/badge/version-0.12.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5 | 0.3.0-rc.4 | 0.4.0-rc.2" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5%20%7C%200.3.0--rc.4%20%7C%200.4.0--rc.2-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 以上" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 個工具" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="授權 MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

# Protean

Agent 讀得懂晶片手冊，卻操作不了圖形化的原理圖編輯器。傳統 EDA 把電路鎖在像素與二進位專案檔裡，Agent 既無法檢查連通性、無法對修訂做 diff，也無法證明網表與圖面一致。

**Protean 把整張電路變成可正規化、可 diff 的 JSON**——整數刻度、符號庫、導線、匯接點與標籤全部落成純資料。從這一份單一資料來源，**42 個確定性工具**推導出網表、ERC、工程複核、BOM、四值與時脈模擬、帶通孔佈線的雙層 PCB，以及經 Proteus 9 實機驗證的 OrCAD EDIF 2.0.0 與 ADI 腳本；背後有 **448 項單元測試**、**52 項端到端冒煙檢查**與 **6 套可執行電路示例**。

## 核心功能

- **單一資料來源。** 網表、ERC、BOM、SVG、修訂 diff 與 EDIF 匯出，全部是同一份正規化 JSON 文件的純函式。
- **精確的整數幾何。** 座標落在 0.01 英寸的整數 tick 格線上，點的重合因此成為確定性的字串鍵，相同設計每次序列化都逐位元組一致。
- **製造前先做工程檢查。** 嚴格 ERC 攔下懸空接腳、輸出衝突與標籤/電源碰撞；設計複核檢查去耦、LED 限流、浮空輸入與未使用接腳。
- **四值與時脈驗證。** 對 `0/1/X/Z` 邏輯求值，取樣 `74HC74/161/595` 的離散時脈邊緣，並以 6 套隨版本收錄的測試台示例串進 CI 把關。
- **閉環的雙層 PCB。** 帶鍍銅鑽孔的通孔焊盤、精確幾何 DRC、支援過孔的 A* 與最小生成樹佈線，以及 `ratsnest` 完整性核查（`counter` 以 26 條走線完成佈線，0 DRC 錯誤、0 未連飛線）——佈局歷史與原理圖各自獨立。
- **真實的 Proteus 9 互通。** 匯出 OrCAD 9.2 圖形化 EDIF 2.0.0 與 ADI 模型掛載腳本，已在 Proteus 9 Professional 直接驗證。

## 進一步細看

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="由 renderSvg 從 examples/counter 渲染的計數器原理圖"><br><sub><b>計數器——原理圖。</b>由引擎 <code>renderSvg</code> 從 <code>examples/counter</code> 直接渲染：74HC74 與 74HC86 共用同一對電源。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="用 pcbFromDesign 匯入並以 routeAllPcb 佈線的計數器 PCB"><br><sub><b>計數器——雙層 PCB。</b>經 <code>pcbFromDesign</code> 匯入、<code>routeAllPcb</code> 自動佈線、<code>checkPcb</code> 檢驗：26 條走線、0 個 DRC 錯誤、0 條未連線。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="由 renderSvg 從 examples/decoder 渲染的 74HC138 解碼器原理圖"><br><sub><b>解碼器——原理圖。</b>由引擎 <code>renderSvg</code> 從 <code>examples/decoder</code> 直接渲染：74HC138 3 對 8 解碼器，含全部致能路徑。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="匯入 Proteus 9 Professional 並完成模擬的多數表決設計"><br><sub><b>多數表決——Proteus 9 實機匯入。</b><code>examples/majority</code> 套用 ADI 腳本後匯入 Proteus 9 Professional：<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

展示 SVG 全部是 `npm run showcase` 重新產生的引擎輸出；Proteus 面板是 Proteus 9 Professional 實機執行的截圖。視覺規範見 [docs/design-language.md](docs/design-language.md)。

## 快速安裝

複製倉庫、建置產物並註冊到 DeepSeek Harness：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub 儲存庫名為 `Protean-DSH`，npm 套件名為 `@drag0nm/protean`。

重新啟動 profile（`dsh web` 或桌面端應用程式），讓 Host 載入建置好的外掛；下一個工作階段就會出現全部 `protean_*` 工具。

套件宣告了 `dsh.bundle.patch`，因此 `dsh plugin add` 會將它視為組合包。同時相容 DeepSeek Harness `0.2.2-rc.5`、`0.3.0-rc.4` 與 `0.4.0-rc.2`（工具已宣告 `host: 'independent'` 以適配跨主機呼叫；`0.3.0-rc.4` 與 `0.4.0-rc.2` 宿主本身要求 Node `^24.22.3 || >=26.13.1`）。`@deepseek-ai/cordis` 與 `@deepseek-ai/dsh-tools` 刻意留在 `peerDependencies`，確保第二份實體副本不會遮蔽執行中的 Harness 註冊表。

## 工具

42 個工具橫跨六個階段，涵蓋完整的硬體設計流程；展開下方參考即可查看每個命令。

| 階段 | 核心產出 | 範圍 |
|---|---|---|
| **創作** | 正規化原理圖與可逆編輯 | 13 個工具——符號、器件、導線、匯接點、標籤、復原/重做 |
| **分析** | 已驗證的網表、規則、BOM 與 diff | 6 個工具——網表、ERC、BOM、工程複核、摘要、修訂 diff |
| **模擬** | 邏輯真值表與時脈波形 | 3 個工具——組合求值、時脈取樣、測試台 |
| **佈局** | 無重疊擺放與正交佈線 | 3 個工具——格點擺放、單條佈線、批量避障佈線 |
| **PCB** | 雙層板佈線、DRC 與飛線 | 12 個工具——匯入、狀態、DRC、飛線、移動、旋轉、佈線、繪圖、匯出、復原/重做 |
| **交付** | 獨立 SVG、JSON、EDIF 與 ADI 文字 | 5 個工具——SVG、正規化 JSON、EDIF 2.0.0、ADI 腳本、匯入 |

<details>
<summary>完整工具參考（42 個工具）</summary>

### 原理圖創作與歷史

| 工具 | 作用 |
|---|---|
| `protean_library` | 列出可放置的原理圖符號及其接腳數 |
| `protean_package_list` | 列出 PCB 封裝庫中的封裝及其焊盤數 |
| `protean_new` | 在本次工作階段建立空白原理圖 |
| `protean_status` | 回報圖面上的內容，以及能否復原或重做 |
| `protean_add_part` | 放置一個器件並回傳它的位號 |
| `protean_update_part` | 移動、旋轉、鏡像一個已放置的器件，或修改它的值 |
| `protean_delete_part` | 刪除一個器件，以及終止於它接腳上的導線 |
| `protean_connect` | 把兩個接腳用導線連起來，需要的地方補上匯接點 |
| `protean_wire` | 在兩點之間畫正交導線 |
| `protean_junction` | 加一個匯接點，讓交叉或重疊的導線連通 |
| `protean_label` | 給一個網路命名 |
| `protean_undo` | 把原理圖回退一次編輯 |
| `protean_redo` | 把原理圖前進一步，重做一次已復原的編輯 |

### 分析與複核

| 工具 | 作用 |
|---|---|
| `protean_netlist` | 推導網表，並列出每個網路上的接腳 |
| `protean_check` | 執行電氣規則檢查 |
| `protean_bom` | 把器件彙整成物料清單，輸出為表格或 CSV |
| `protean_review` | 像工程師一樣複核設計：去耦、LED 限流、浮空輸入、未使用的 IC 接腳、未加標籤的網路、沒有值的器件 |
| `protean_digest` | 把原理圖摘要成機器可讀的 JSON |
| `protean_diff` | 比較兩個修訂，把文件改動與連通性改動分開 |

### 模擬與驗證

| 工具 | 作用 |
|---|---|
| `protean_simulate` | 對邏輯網路求值，回報每個網路的電平與衝突 |
| `protean_simulate_clocked` | 讓電路逐拍走過若干個時脈週期並記錄一條波形 |
| `protean_testbench` | 用預期的網路電平跑原理圖，回報通過或失敗 |

### 佈局與佈線

| 工具 | 作用 |
|---|---|
| `protean_autoplace` | 在格點上擺放器件，器件本體互不重疊 |
| `protean_route` | 繞開符號本體為一條連線佈線 |
| `protean_route_all` | 一次呼叫為一批連線繞開符號本體佈線 |

### PCB

| 工具 | 作用 |
|---|---|
| `protean_pcb_from_design` | 依原理圖的網路、使用封裝庫構建 PCB |
| `protean_pcb_status` | 回報板子、規則摘要、飛線與 PCB 復原狀態 |
| `protean_pcb_check` | 對工作階段中的板子或指定文件執行設計規則檢查 |
| `protean_pcb_ratsnest` | 為每個多焊盤網路的每一對未連通焊盤列出一條飛線 |
| `protean_pcb_move_footprint` | 把一個封裝移到板上的絕對位置 |
| `protean_pcb_rotate_footprint` | 讓一個封裝繞自身原點旋轉 90、180 或 270 度 |
| `protean_pcb_route` | 為一條焊盤到焊盤的連線佈線，避開其它網路，可選擇經過過孔 |
| `protean_pcb_route_all` | 沿最小生成樹為所選網路的每個焊盤佈線 |
| `protean_pcb_render` | 把一份 PCB 文件渲染為獨立的 SVG 文件 |
| `protean_pcb_export` | 把板子作為正規化 JSON 文字回傳 |
| `protean_pcb_undo` | 把 PCB 回退一次編輯，不碰原理圖歷史 |
| `protean_pcb_redo` | 把 PCB 前進一步，重做一次已復原的編輯 |

### 文件與交換

| 工具 | 作用 |
|---|---|
| `protean_render` | 把圖面渲染為獨立的 SVG 文件 |
| `protean_export` | 把整份設計作為正規化 JSON 文字回傳 |
| `protean_export_edif` | 把圖面寫成 OrCAD 相容的圖形化 EDIF 2.0.0，供 Proteus 匯入 |
| `protean_export_adi` | 寫一份 Proteus ASCII Data Import 腳本，把模擬器模型掛到匯入的器件上 |
| `protean_import` | 用一份匯出的文件取代目前開啟的設計 |

</details>

設計文件按工作階段存放在記憶體中。Protean 本身不寫磁碟：`protean_export`、`protean_pcb_export`、`protean_render`、`protean_pcb_render`、`protean_export_edif` 與 `protean_export_adi` 只交回文字，由 Agent 透過 Harness 沙箱策略下的檔案工具自行落盤。

## 設計不變量與信任邊界

- **不做隱含的檔案 I/O。** 引擎與工具函式只回傳資料；沒有任何東西會開啟、寫入或刪除路徑。只有呼叫方明確儲存回傳文字時，才會發生寫盤。
- **依契約只保留一份 Harness。** peer 依賴讓第二份 `@deepseek-ai/dsh-tools` 不會進入目錄樹，Harness 的工具註冊表因此維持統一。
- **未知網路保守處理。** 沒有宣告網路的焊盤或走線，在 DRC 與佈線中一律視為阻擋銅箔，絕不假設它與相鄰銅箔同網。
- **嚴格的測試台覆蓋。** 缺少目標網路時直接回報 `(missing)` 並判失敗，不會靜默當成 `Z`。
- **確定性的數位範圍。** 已建模的數位器件給出確定性的四值電平；未建模的類比或混合訊號器件明確標記為 `unsupported-part`，不做猜測。
- **有界搜尋。** 佈線維持在板框內，並在 `maxNodes` 格點預算（預設 250,000）處乾淨停止，而不是回傳違反銅箔規則的路徑。

## 設計文件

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

座標是 0.01 英寸的整數 tick，連通性因此精確，正規化序列化也讓相同設計產生相同的位元組。架構決策見 [docs/design.md](docs/design.md)。

### 驗證設計

六套隨版本收錄的示例各自打包完整流程——原理圖 JSON、測試台期望，以及逐位元組一致的 Proteus EDIF 與 ADI 匯出：

| 示例 | 內容 |
|---|---|
| `nand` | 一顆 74HC00 與非閘由兩路邏輯狀態驅動；驗證真值表 |
| `toggle` | 一顆自回授的 74HC74；驗證第 1、2、4 個上升緣後的 `Q` |
| `majority` | 以 Proteus 模擬器原語搭建的教科書式純與非閘 `Y = AB + AC + BC` |
| `half-adder` | 74HC08 與 74HC86 組合半加器；覆蓋完整真值表 |
| `counter` | 74HC74 與 74HC86 共用同一對電源；電源檢查加上四個上升緣 |
| `decoder` | 74HC138；完整 3 對 8 真值表加上全部三條停用路徑 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # 從 counter 與 decoder 示例重新生成 docs/images/showcase/*.svg
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` 執行每個示例的測試台，不符期望即非零退出；`npm run verify:edif` 核對每份隨版本收錄的 `design.edf` 與 `design.adi` 是否與引擎逐位元組一致；`npm run verify:pack` 檢查 `npm pack --dry-run`，確保必要發佈檔案齊全，且沒有原始碼或臨時檔泄漏；`npm run showcase` 渲染計數器原理圖、佈線完成的計數器 PCB 與解碼器原理圖，遇任何 DRC 錯誤或未連線即中止。

## 在 Proteus 中開啟圖面

Protean 以 OrCAD Capture 9.2 方言匯出圖形化 EDIF 2.0.0（Proteus 對應 `File > Import ECAD Files`），完整攜帶符號、擺放、導線與網表，供 Proteus 內建網表比對。

除 `design.edf` 之外，`protean_export_adi` 會產生 ASCII Data Import 腳本（`design.adi`），依器件名掛接對應的 Proteus 原語模型：

1. `File > Import ECAD Files` → 選擇 `design.edf`，按一下 **Continue**。
2. 關閉 ECAD Importer 分頁，完成工程交接。
3. `Tools > ASCII Data Import Tool` → 選擇 `design.adi`。
4. 啟動模擬（**F12**）；點擊 `LOGICSTATE` 即可切換。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或者在 agent 工作階段中呼叫 protean_export_edif 與 protean_export_adi，
# 再把回傳的文字存成 design.edf 與 design.adi
```

原語閘與互動激勵（`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`）匯入後即可直接模擬；74HC 系列器件匯出完整符號與網表，讓 Proteus 按需綁定真實器件模型。

兩條佈局規則確保匯入時網表能乾淨重建：每個接腳只承載一條導線（扇出改用導線中段的 T 形匯接點），導線也不穿越符號本體。全部六套示例都附有逐位元組經 `npm run verify:edif` 驗證的 `design.edf` 與 `design.adi`。

## 設定與 Model Context Protocol

支援 MCP 的客戶端可透過 stdio 執行同一套 42 工具引擎：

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

服務端實作 `initialize`、`tools/list` 與 `tools/call`，每個行程維護一套設計工作階段。

## 開發

已在 Node 24 驗證；編譯產物 `dist` 為純 JavaScript，目標為 Node 22.19 或更新版本。

```sh
npm ci
npm run build         # tsc: src/*.ts -> dist/*.js 並改寫 .js 匯入
npm run typecheck
npm test              # 以 TypeScript 直接執行 448 項單元測試
npm run verify        # 針對 dist 的 52 項端到端檢查（含 MCP）
npm run verify:design # 全部六套示例測試台
npm run verify:edif   # 全部六套 EDIF/ADI 匯出對照引擎
npm run verify:pack   # 核對 npm tarball 內容
npm run check:readmes # 核對六份 README 是否與 42 個工具一致
npm run examples      # 重新產生示例 JSON、EDF 與 ADI
npm run showcase      # 重新產生 README 引擎渲染展示圖
npm run check         # 串連 typecheck、測試、建置、冒煙與全部六套示例
```

單元測試透過 Node 型別剝除直接匯入 TypeScript 原始碼，並以 `--test-isolation=none` 執行，在單一行程沙箱中無需預先建置；打包與發佈細節見 [docs/publishing.md](docs/publishing.md)。

## 路線圖

後續演進聚焦廠商 `.LIB` 器件匯入、顯式 no-connect 接腳語意、生產層匯出與反向 EDIF 匯入，完整規劃與技術邊界見 [docs/roadmap.md](docs/roadmap.md)。

## DRAG0NM 的更多專案

- [Pare-DSH](https://github.com/DRAG0NM/Pare-DSH) —— DeepSeek Harness 外掛，將 Pare 的唯讀 AI 磁碟調查與需逐次核准的可撤回隔離清理接入 DSH。
- [Bridge-DSH](https://github.com/DRAG0NM/Bridge-DSH) —— 面向 DeepSeek Harness（Web 與桌面端）的可視化委派控制面板與 TLS 憑證固定的 MCP 橋接工具。
- [Matlab-DSH](https://github.com/DRAG0NM/Matlab-DSH) —— 在 DeepSeek Harness 中於本機執行 MATLAB / GNU Octave，或控制已登入的 MATLAB Online 工作階段。
- [astro-theme-interleaf](https://github.com/DRAG0NM/astro-theme-interleaf) —— 著重安靜閱讀體驗、精緻排版與克制日式美學的 Astro 多語言部落格主題。
- [Pare](https://github.com/DRAG0NM/Pare) —— 面向 Windows 的獨立桌面版與 CLI AI 磁碟調查工具，提供可審查的清理方案與可撤回的隔離區。
- [heartwork](https://github.com/DRAG0NM/heartwork) —— 以個人基線對照的本地優先健康畫布，內建經證據門控的 AI 教練。
- [SiteMind](https://github.com/DRAG0NM/SiteMind) —— 面向設施資產的認知型多代理，將手冊、SOP、費率表與工單轉化為可溯源的決策。

## 授權

MIT，見 [LICENSE](LICENSE)。第三方聲明見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方資源

- [DeepSeek Harness 儲存庫](https://github.com/deepseek-ai/deepseek-harness)
- [第一個外掛指南](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包與安裝外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
