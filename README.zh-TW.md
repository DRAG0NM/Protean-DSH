<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 讓電路設計成為資料" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>繁體中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="版本 0.10.0" src="https://img.shields.io/badge/version-0.10.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 以上" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 個工具" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="授權 MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

Agent 能讀懂資料表，卻打不開原理圖編輯器。EDA 至今仍是一個包著二進位專案檔的圖形介面：電路只以畫素與專有資料庫的形式存在，agent 既無法檢視它、無法對它的變更做 diff，也無法證明網表仍與圖面相符。把圖面截圖後請模型描述，丟掉的正是唯一真正要緊的東西——精確的連通性。

Protean 把電路保存為一份正規化的 JSON 文件——整數刻度的座標、符號庫、導線、匯接點與標籤——並由它推導出所有其他視圖：網表、電氣規則檢查、工程複核、物料清單、四值模擬、測試台、雙層 PCB，以及 EDIF 2.0.0 與 Proteus 匯入用的 ADI 模型腳本。引擎不做任何隱含的檔案寫入，每個工具都回傳文字，而原理圖與 PCB 是兩份各自獨立、可逆的文件。

## 亮點

- **一份文件，所有視圖。** 網表、ERC、BOM、SVG 與 diff 都是同一份 JSON 文件的函式；沒有任何一個是第二個真相來源。
- **連通性精確無誤。** 0.01 英寸的整數刻度讓「同一點」成為字串鍵，正規化序列化則讓同一份設計每次都產生相同的位元組。
- **以工程師的方式檢查。** 電氣規則檢查涵蓋未連接的接腳、輸出衝突、標籤與電源名稱衝突、單接腳網路與浮接網路；複核另外加入去耦、LED 電流、浮接輸入與未使用的 IC 接腳。
- **製造之前先模擬。** 四值組合邏輯求值、時脈波形，以及會回報每個案例、並在電路不再符合預期時讓 CI 失敗的測試台。
- **不需要截圖就能進到 Proteus。** 一份 OrCAD 9.2 的 EDIF 2.0.0 文件帶著符號、擺放位置、導線與網表；ADI 腳本則把 Proteus 自有的原語模型掛到匯入的元件上。
- **是一份 PCB 文件，不是一張圖。** 兩層銅箔、帶鑽孔的通孔焊墊、間距與連通性檢查、飛線分析與最小生成樹佈線——而且 PCB 的歷史與原理圖各自獨立。

## 進一步細看

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="由 renderSvg 從 examples/counter 繪製的計數器原理圖"><br><sub><b>計數器——原理圖。</b>由 <code>renderSvg</code> 從 <code>examples/counter</code> 產生的引擎繪圖：一顆 74HC74 與一顆 74HC86 共用同一對電源。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="以 pcbFromDesign 匯入、以 routeAllPcb 佈線的計數器 PCB"><br><sub><b>計數器——PCB。</b>以 <code>pcbFromDesign</code> 匯入、以 <code>routeAllPcb</code> 佈線、以 <code>checkPcb</code> 檢查：26 條走線、0 個 DRC 錯誤、0 條未佈線連線。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="由 renderSvg 從 examples/decoder 繪製的 74HC138 解碼器原理圖"><br><sub><b>解碼器——原理圖。</b>由 <code>renderSvg</code> 從 <code>examples/decoder</code> 產生的引擎繪圖：一顆 74HC138 3 對 8 解碼器，包含其致能路徑。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="匯入 Proteus 9 Professional 並模擬的多數表決設計"><br><sub><b>多數表決——真實匯入。</b>在 Proteus 9 Professional 中開啟 <code>examples/majority</code> 並套用 ADI 腳本：三個二輸入 NAND 閘與一個三輸入 NAND 閘，<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

每一張展示圖片都是引擎輸出，由 `npm run showcase` 重新產生；Proteus 那一格是真實匯入的截圖，不是模擬示意。橫幅與繪圖背後的視覺規則見 [docs/design-language.md](docs/design-language.md)。

## 安裝

Protean 尚未上架 npm。請從一份原始碼檢出建置，並把資料夾加入為外掛：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub 儲存庫名稱為 `Protean-DSH`，npm 套件名稱為 `@drag0nm/protean`。

重新啟動 profile（`dsh web` 或 Desktop 應用程式），讓 Host 載入建置好的外掛。工具會在下次工作階段以 `protean_*` 出現。

這個套件宣告了 `dsh.bundle.patch`，因此 `dsh plugin add` 會把它視為組合包。它匯入的 Harness 套件**刻意列為 peer dependencies**：第二份實際存在的 `@deepseek-ai/dsh-tools` 會遮蔽正在執行的 Harness 副本，把工具註冊表拆成兩半。請把這個套件安裝在 Harness 旁邊；不要在同一個工作區再加入一份這些 Harness 套件。

## 工具

工具的分組依循工作流程，而非原始碼目錄樹。六個階段涵蓋撰寫、分析、模擬、佈局、PCB 與交換；完整參考就在下方一層摺疊區。

| 階段 | 它回答的問題 | 範圍 |
|---|---|---|
| **撰寫** | 圖面上有什麼，又是怎麼連接的？ | 13 個工具——符號、元件、導線、匯接點、標籤、復原與重做 |
| **分析** | 這張圖畫的與看起來的意思一致嗎？ | 6 個工具——網表、ERC、BOM、工程複核、摘要、修訂 diff |
| **模擬** | 它現在與隨時間的行為是什麼？ | 3 個工具——組合邏輯求值、時脈波形、測試台 |
| **佈局** | 元件放在哪裡，導線又怎麼接到它們？ | 3 個工具——格點擺放、單條佈線、批次佈線 |
| **PCB** | 板子能否被檢查、編輯並匯出？ | 12 個工具——匯入、狀態、DRC、飛線、移動、旋轉、佈線、繪圖、匯出、復原/重做 |
| **交接** | 設計怎麼離開引擎？ | 5 個工具——SVG、正規化 JSON、EDIF、ADI、匯入 |

<details>
<summary>完整工具參考（42 個工具）</summary>

### 原理圖撰寫與歷史

| 工具 | 功能 |
|---|---|
| `protean_library` | 列出可放置的原理圖符號及其接腳數 |
| `protean_package_list` | 列出 PCB 封裝庫中的封裝及其焊墊數 |
| `protean_new` | 在本次工作階段建立空白原理圖 |
| `protean_status` | 回報圖面上的內容，以及是否可復原或重做 |
| `protean_add_part` | 放置元件並回傳其位號 |
| `protean_update_part` | 移動、旋轉、鏡像或變更已放置元件的值 |
| `protean_delete_part` | 移除元件以及終止在其接腳上的導線 |
| `protean_connect` | 把兩個接腳接在一起，需要時補上匯接點 |
| `protean_wire` | 在兩點之間繪製正交導線 |
| `protean_junction` | 加入匯接點，讓交叉或重疊的導線相連 |
| `protean_label` | 為網路命名 |
| `protean_undo` | 把原理圖往回退一步編輯 |
| `protean_redo` | 把原理圖往前重做一步已復原的編輯 |

### 分析與複核

| 工具 | 功能 |
|---|---|
| `protean_netlist` | 推導網路並列出每個網路上的接腳 |
| `protean_check` | 執行電氣規則檢查 |
| `protean_bom` | 把元件彙整成物料清單，以表格或 CSV 輸出 |
| `protean_review` | 像工程師一樣複核設計：去耦、LED 電流、浮接輸入、未使用的 IC 接腳、未標籤的網路、沒有值的元件 |
| `protean_digest` | 把原理圖摘要成機器可讀的 JSON |
| `protean_diff` | 比較兩個修訂，將文件變更與連通性變更分開 |

### 模擬與驗證

| 工具 | 功能 |
|---|---|
| `protean_simulate` | 對邏輯網路求值，回報每個網路的位準與衝突 |
| `protean_simulate_clocked` | 讓電路逐個時脈週期推進並記錄波形 |
| `protean_testbench` | 以預期的網路位準對原理圖執行測試，回報通過或失敗 |

### 佈局與佈線

| 工具 | 功能 |
|---|---|
| `protean_autoplace` | 在格點上擺放元件，本體互不重疊 |
| `protean_route` | 繞過符號本體為一條連線佈線 |
| `protean_route_all` | 一次呼叫中為一批連線繞過符號本體佈線 |

### PCB

| 工具 | 功能 |
|---|---|
| `protean_pcb_from_design` | 依原理圖的網路、使用封裝庫建構 PCB |
| `protean_pcb_status` | 回報板子、其規則摘要、飛線與 PCB 復原狀態 |
| `protean_pcb_check` | 對工作階段中的板子或指定文件執行設計規則檢查 |
| `protean_pcb_ratsnest` | 為每個多焊墊網路的每一對未連接焊墊列出一條飛線 |
| `protean_pcb_move_footprint` | 把一個封裝移到板上的絕對位置 |
| `protean_pcb_rotate_footprint` | 讓一個封裝繞其原點旋轉 90、180 或 270 度 |
| `protean_pcb_route` | 為一條焊墊對焊墊的連線佈線，避開其他網路，可選擇經過導孔 |
| `protean_pcb_route_all` | 沿最小生成樹為所選網路的每個焊墊佈線 |
| `protean_pcb_render` | 把一份 PCB 文件繪製成獨立 SVG 文件 |
| `protean_pcb_export` | 把板子以正規化 JSON 文字回傳 |
| `protean_pcb_undo` | 把 PCB 往回退一步編輯，不影響原理圖歷史 |
| `protean_pcb_redo` | 把 PCB 往前重做一步已復原的編輯 |

### 文件與交換

| 工具 | 功能 |
|---|---|
| `protean_render` | 把圖面繪製成獨立 SVG 文件 |
| `protean_export` | 以正規化 JSON 文字回傳整份設計 |
| `protean_export_edif` | 把圖面寫成 OrCAD 相容的圖形化 EDIF 2.0.0，供 Proteus 匯入 |
| `protean_export_adi` | 寫出 Proteus ASCII Data Import 腳本，把模擬器模型掛到匯入的元件上 |
| `protean_import` | 以匯出的文件取代目前開啟的設計 |

</details>

設計保存在記憶體中，以工作階段為鍵。Protean 不寫檔案：`protean_export`、`protean_pcb_export`、`protean_render` 與 `protean_export_edif` 交回文字，由 agent 用自身的檔案系統工具儲存，因此每次寫入都受 Harness 沙箱策略管轄，而不是繞過它。

## 設計不變量與信任邊界

- **不做隱含的檔案 I/O。** 引擎與工具函式只回傳資料；沒有任何東西會開啟、寫入或刪除路徑。文件唯一落到磁碟的方式，是呼叫者把回傳的文字存檔。
- **依契約只保留一份 Harness。** peer dependencies 讓第二份 `@deepseek-ai/dsh-tools` 無法進入目錄樹；拆散工具註冊表正是這套設計拒絕交付的失敗。
- **未知網路不給豁免。** 沒有已知網路的焊墊或走線，在 DRC 與佈線中都視為阻擋銅箔，絕不當成「大概同一個網路」。
- **缺少的網路會讓測試台失敗。** 若設計中沒有該網路，案例會回報 `(missing)` 並失敗；不會被默默讀成 `Z`。
- **不支援的元件會被指名，不會被猜測。** 模擬器沒有模型的元件——`NE555` 是已收錄的案例——會回報 `unsupported-part`，而不是默默浮接。
- **搜尋有界限。** 佈線維持在板框之內，路由器會在 `maxNodes` 格點上限（預設 250,000）停下，而不是回傳一條穿過銅箔的路徑。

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

座標是 0.01 英寸的整數刻度。整數讓連通性保持精確：同一位置的匯接點與導線端點共用同一個鍵，沒有浮點容差要調。序列化是正規化的——元件、導線、匯接點與標籤都會排序與歸一——所以同一張原理圖永遠產生相同的位元組，diff 才有意義。

格式與其背後的決策見 [docs/design.md](docs/design.md)。

### 驗證設計

六個收錄在版本庫的範例，各自把整條工作流程放在單一目錄裡：一張原理圖、與它並放的測試台、同一張原理圖供 Proteus 匯出的文件與模型腳本，以及一條命令。

| 範例 | 內容 |
|---|---|
| `nand` | 一個由兩個邏輯狀態驅動的 74HC00 NAND 閘；斷言真值表 |
| `toggle` | 一個接回自身的 74HC74；斷言經過一、二、四個上升緣後的 Q |
| `majority` | 教科書上只用 NAND 的 `Y = AB + AC + BC`，以 Proteus 模擬器原語搭建 |
| `half-adder` | 一顆 74HC08 與一顆 74HC86；涵蓋完整真值表 |
| `counter` | 一顆 74HC74 與一顆 74HC86 共用同一對電源；一個電源案例加上四個上升緣 |
| `decoder` | 一顆 74HC138；3 對 8 真值表加上每條停用路徑 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # 從 counter 與 decoder 重新產生 docs/images/showcase/*.svg
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` 會執行每個範例的測試台並印出案例；當電路不再符合預期時以非零碼結束，這正是原理圖能像其他產物一樣在 CI 中被審查的原因。`npm run verify:edif` 檢查每個收錄的 `design.edf` 與 `design.adi` 是否仍與引擎輸出逐位元組一致，且具備 Proteus 預期的形狀。`npm run verify:pack` 詢問 `npm pack --dry-run` 會發布哪些內容，並在使用者需要的檔案遺失、或版本庫狀態外洩時失敗。`npm run showcase` 會繪製計數器原理圖、完成佈線的計數器 PCB 與解碼器原理圖；只要有一個 DRC 錯誤或未佈線連線就中止，而且連續執行兩次必須讓目錄樹維持不變。

## 在 Proteus 中開啟圖面

同一份設計資料可以以 OrCAD Capture 9.2 方言的 EDIF 2.0.0 文件離開引擎，這正是 Labcenter 為 Proteus 的 `File > Import ECAD Files` 所記載的方言。匯出的檔案帶著符號圖形、擺放位置、導線與網表；Proteus 會重建原理圖，再拿它自己推導的網表與檔案中的網表比對。

匯入只是前半段。Proteus 會從 EDIF 符號建立普通的庫元件——圖形與連通性正確，但匯入的符號並不包含內建的模擬器模型。因此引擎還會在圖面旁寫出一份 ASCII Data Import 腳本（`protean_export_adi`、`design.adi`），依元件名稱掛上對應的 Proteus 原語模型：

1. `File > Import ECAD Files` → 選擇 `design.edf`，按一下 **Continue**。
2. 關閉 ECAD Importer 分頁，讓專案完成交接。
3. `Tools > ASCII Data Import Tool` → 選擇 `design.adi`。
4. 開始模擬（**F12**）；按一下 `LOGICSTATE` 就能切換它的狀態。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或者在 agent 工作階段中呼叫 protean_export_edif 與 protean_export_adi，
# 再把回傳的文字存成 design.edf 與 design.adi
```

這份腳本涵蓋 Proteus 本身有定義名稱的元件——`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`——因此用這些元件搭建的設計不必手動指定模型就能模擬。像 `74HC00` 這類廠商 IC 則是另一個問題：Proteus 沒有對應的原語，它們需要真實的元件模型，而這座橋接器目前不會假裝已經解決。

匯入時有兩條佈局規則要緊，範例都遵守：一個接腳只承載一條導線（匯入文件時，Proteus 會丟棄有兩條導線終止於其上的接腳），而且導線不得穿過符號本體。

六個範例都在 JSON 旁附上 `design.edf` 與 `design.adi`，而 `npm run verify:edif` 會檢查收錄的檔案是否仍與引擎逐位元組一致。

## Model Context Protocol

支援 MCP 的客戶端可以透過 stdio 伺服器使用同一個引擎：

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

伺服器會回應 `initialize`、`tools/list` 與 `tools/call`，而一個行程持有一份設計。

## 開發

工具鏈以 Node 24 測試；發布的 `dist` 是純 JavaScript，可在 Node 22.19 以上執行。

```sh
npm ci
npm run build      # tsc：src/*.ts -> dist/*.js，並改寫 .js 匯入路徑
npm run typecheck
npm test           # 單元測試，直接從 TypeScript 執行
npm run verify     # 針對 dist 的端對端檢查，包含 MCP 通道
npm run verify:design  # 每個範例的測試台
npm run verify:edif    # 每個範例的 EDIF 與 ADI 對照引擎
npm run verify:pack    # npm 會發布的檔案
npm run examples   # 重新產生範例的 JSON、SVG、EDF 與 ADI 檔案
npm run showcase   # 重新產生 README 中由引擎繪製的展示 SVG
npm run check      # typecheck、測試、建置、smoke 與全部六個範例
```

單元測試直接匯入 TypeScript 原始碼：Node 會剝除型別，所以從編輯到看到結果之間沒有建置步驟。它們以 `--test-isolation=none` 執行，讓測試執行器留在單一行程裡——在拒絕啟動子行程的沙箱中這是必要的，而且在任何環境都更快。

打包、外掛索引項目與發布檢查清單見 [docs/publishing.md](docs/publishing.md)。

## 路線圖

- 元件庫：把廠商 `.LIB` 讀進符號模型，包含接腳對應與屬性。
- No-connect 語意：把未使用的閘接腳標成刻意不連接，讓規則檢查對它保持安靜。
- PCB 撰寫：已有腳本化的封裝擺放（移動、旋轉、批次佈線），但銅箔只有兩層；絲印、阻焊、更多層與製造交接都還沒建立。
- 佈局輔助：會權衡佈線成本的擺放，以及同時避開既有導線、符號本體與接腳的佈線。
- 韌體：編譯器往返，讓程式能驅動被模擬的網路。
- 廠商 IC 的 Proteus 模型：原語閘與互動式激勵已經能把模擬器模型帶過去，但 `74HC00` 或 `74HC74` 仍需要在 Proteus 中指定真實的元件模型。
- 反向交換：把 OrCAD EDIF 或 Proteus 專案/網表讀回設計文件。

## 授權

MIT，見 [LICENSE](LICENSE)。第三方說明見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方資源

- [DeepSeek Harness 儲存庫](https://github.com/deepseek-ai/deepseek-harness)
- [第一個外掛指南](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包與安裝外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
