<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 把電路變成資料" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>繁體中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean 給 DeepSeek Harness（DSH）裡的 agent 一個能讀、能改、能檢查的電路。原理圖存成一份普通 JSON——整數格點座標、符號庫、導線、匯接點、網路標籤——網表、電氣規則檢查、BOM 與圖形全部由這份文件推導出來。

引擎不依賴 Harness，也不依賴任何編輯器。DSH 外掛是它的一扇門，Model Context Protocol 服務是另一扇。整個過程不開 GUI，所以每一步都可測試、可 diff、可審查。

## 現在能做什麼

| 範圍 | 已支援 |
|---|---|
| 原理圖 | 符號庫、放置、旋轉與鏡射、正交連線、匯接點、網路標籤 |
| 連通性 | 網表推導：T 形接入、匯接點、交叉規則、懸空接腳偵測 |
| 檢查 | 未連接接腳、輸出衝突、標籤與電源名衝突、單接腳網路與空網路、元件越界 |
| 複核 | 去耦電容、LED 限流、懸空輸入、未使用的 IC 接腳、未命名網路、未設值的元件 |
| 佈局 | 無重疊的格點擺放、避開障礙物的正交佈線，以及一次呼叫為一批連線佈線 |
| PCB | 板、封裝、焊盤、走線與過孔的文件；封裝庫（DIP-8/14/16、SOIC-8、SOT-23、0603、0805、THT-2、TO-92）含金屬化通孔及其鑽孔直徑，依原理圖映射；每個焊盤與走線都可以帶網路名；雙層繪製 |
| PCB 檢查 | 間距、短路、線寬、過孔與焊盤鑽孔、越界銅箔、懸空走線端點，以及依幾何計算的連通性核查（每個未連通的焊盤對輸出一條飛線） |
| PCB 佈線 | 在指定層或經過過孔為焊盤對佈線；沿最小生成樹為一個網路的所有焊盤批次佈線；封裝移動與旋轉；與原理圖獨立的撤銷歷史 |
| Diff | 比較兩個修訂：元件的新增、刪除、移動與改值，以及接腳在不同網路之間遷移 |
| 模擬 | 四值求值：網路位準、閘輸出、衝突、浮接輸入與振盪；在 N 個週期內逐拍取樣成波形；內建 Proteus 原語與 `74HC00/02/04/08/32/74/86/138/161/595` 的模型 |
| 驗證 | 測試台檔案：激勵狀態與預期網路位準（組合邏輯，或 N 個時鐘邊緣之後），依案例回報，並以 CI 結束碼體現；六個隨倉庫提供的範例在每次檢查中執行 |
| 輸出 | BOM（表格或 CSV）、獨立 SVG 繪製、正規化 JSON 匯出 |
| 交換 | OrCAD 9.2 方言的圖形化 EDIF 2.0.0 文件，Proteus 用 `File > Import ECAD Files` 匯入，包含符號、放置、導線與網表；另附 ASCII Data Import 腳本，把 Proteus 自帶的模擬模型掛到匯入的元件上 |
| 編輯 | 不可變編輯、整份文件撤銷重做（原理圖與 PCB 各自獨立的歷史）、匯入與匯出 |

封裝庫是一組固定的標準封裝，不是廠商庫。通孔封裝帶有金屬化孔與明確的鑽孔直徑，所以板子有孔表，規則檢查能真正執行它；但焊盤圖形仍是通用圖形，不是某家供應商的。引擎不匯入廠商 `.LIB` 的元件庫，也不把 Proteus 專案讀回來。它會寫一份 Proteus 能開啟的 EDIF 文件（Proteus 會拿匯入後原理圖的網表與檔案裡的網表比對），另寫一份 ADI 腳本，把名字與接腳都對得上的 Proteus 原語（`LOGICSTATE`、`LOGICPROBE`、基本閘）掛上自帶模型。廠商 IC 封裝仍需要在 Proteus 裡綁定真實模型，這一版不假裝已經解決。帶時鐘的模擬仍是離散的：沒有傳播延遲，也沒有建立/保持視窗；未知位準以 `X` 傳播而不是猜一個值；多閘封裝裡未使用的閘會被回報成未連接，因為規則還沒有 no-connect 概念。PCB 這邊是可用的文件與規則檢查，不是可交付生產的版圖：沒有絲印、防焊與拼板。這些是下一步，不是已經做到的。

## 安裝

Protean 還沒發佈到 npm。從原始碼安裝：

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

重新啟動 profile（`dsh web` 或桌面端），Host 才會載入建置好的外掛。新工作階段裡就能看到 `protean_*` 工具。

套件宣告了 `dsh.bundle.patch`，所以 `dsh plugin add` 會把它當組合包。它引用的 Harness 套件**只寫在 peerDependencies**：一旦本機出現第二份 `@deepseek-ai/dsh-tools`，就會蓋過執行中的那一份，把工具註冊表拆成兩半。

## 工具

| 工具 | 作用 |
|---|---|
| `protean_library` | 列出可放置的原理圖符號及其接腳數 |
| `protean_package_list` | 列出 PCB 封裝庫中的封裝及其焊盤數 |
| `protean_new` | 在目前工作階段新建空原理圖 |
| `protean_status` | 回報圖面內容，以及能否撤銷/重做 |
| `protean_add_part` | 放置元件並回傳位號 |
| `protean_update_part` | 移動、旋轉、鏡射或改值已放置的元件 |
| `protean_delete_part` | 刪除元件及掛在它接腳上的導線 |
| `protean_connect` | 連接兩個接腳，需要時自動補匯接點 |
| `protean_wire` | 在兩點之間畫正交導線 |
| `protean_junction` | 加匯接點，讓交叉或重疊的導線連通 |
| `protean_label` | 為網路命名 |
| `protean_netlist` | 推導網表並列出每個網路上的接腳 |
| `protean_check` | 執行電氣規則檢查 |
| `protean_bom` | 彙整 BOM，輸出表格或 CSV |
| `protean_review` | 像工程師一樣複核設計：去耦、LED 限流、懸空輸入 |
| `protean_digest` | 把原理圖彙整成機器可讀的 JSON |
| `protean_simulate` | 對組合邏輯網路求值，回報每個網路的位準與衝突 |
| `protean_simulate_clocked` | 按時鐘週期逐拍推進電路並記錄波形 |
| `protean_testbench` | 用預期的網路位準跑原理圖，回報通過或失敗 |
| `protean_autoplace` | 在格點上擺放元件，元件本體互不重疊 |
| `protean_route` | 繞過符號本體為一條連線佈線 |
| `protean_route_all` | 一次呼叫為一批連線繞開符號本體佈線 |
| `protean_pcb_check` | 對目前工作階段的板子或指定文件執行設計規則檢查 |
| `protean_pcb_render` | 把一份 PCB 文件繪製成獨立 SVG 文件 |
| `protean_pcb_from_design` | 依原理圖的網路與封裝庫建構 PCB |
| `protean_pcb_status` | 回報板子、規則摘要、飛線情況與 PCB 撤銷狀態 |
| `protean_pcb_ratsnest` | 為每個多焊盤網路列出未連接焊盤對的飛線 |
| `protean_pcb_move_footprint` | 把封裝移動到板上的絕對位置 |
| `protean_pcb_rotate_footprint` | 讓封裝繞自身原點旋轉 90、180 或 270 度 |
| `protean_pcb_route` | 為兩個焊盤之間的連線佈線，避開其它網路，可經過過孔 |
| `protean_pcb_route_all` | 沿最小生成樹為所選網路的每個焊盤佈線 |
| `protean_pcb_undo` | 把 PCB 退回一步，不影響原理圖歷史 |
| `protean_pcb_redo` | 把 PCB 前進一步（撤銷過的編輯） |
| `protean_pcb_export` | 把板子作為正規化 JSON 文字回傳 |
| `protean_diff` | 比較兩個修訂，把文件改動與連通性改動分開 |
| `protean_render` | 把圖面繪製成獨立 SVG 文件 |
| `protean_export` | 回傳整份設計的正規化 JSON 文字 |
| `protean_export_edif` | 把圖面寫成 OrCAD 相容的圖形化 EDIF 2.0.0，供 Proteus 匯入 |
| `protean_export_adi` | 寫一份 Proteus ASCII Data Import 腳本，為匯入的元件掛上模擬模型 |
| `protean_import` | 用匯出的文件取代目前設計 |
| `protean_undo` | 把原理圖退回一步 |
| `protean_redo` | 把原理圖前進一步（撤銷過的編輯） |

一共 42 個工具，全部走同一個引擎。設計依工作階段存放在記憶體裡。Protean 自己**不寫檔案**：`protean_export`、`protean_pcb_export`、`protean_render`、`protean_export_edif` 把文字交回去，由 agent 用它的檔案工具落盤——這樣每次寫入都走 Harness 的沙箱策略，而不是繞開它。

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

座標是 0.01 英寸的整數 tick。用整數是為了讓連通性精確：同一位置的匯接點與導線端點共用一個 key，沒有浮點容差要調。序列化是正規化的——元件、導線、匯接點、標籤都會排序與歸一——所以同一張圖永遠產出同樣的位元組，diff 才有意義。

### 驗證設計

六個隨倉庫提供的範例，各自把整條工作流放進一個目錄：一張原理圖、與它放在一起的測試台、同一張圖的 Proteus 匯出檔案與模型腳本，以及一條命令。

| 範例 | 內容 |
|---|---|
| `nand` | 一個 74HC00 與非閘，兩個邏輯狀態輸入；斷言真值表 |
| `toggle` | 一個輸出接回自身的 74HC74；斷言經過一、二、四個上升邊緣後的 Q |
| `majority` | 教材裡只用與非閘的 `Y = AB + AC + BC`，用 Proteus 模擬原語搭建 |
| `half-adder` | 74HC08 與 74HC86；涵蓋完整真值表 |
| `counter` | 74HC74 與 74HC86 共用一對電源；一條電源案例加四個上升邊緣 |
| `decoder` | 一顆 74HC138；3-8 解碼真值表加全部停用路徑 |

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

`npm run verify:design` 跑每個範例的測試台並印出案例；當電路不再符合預期時以非零碼結束——正因如此，原理圖才能像其它產物一樣在 CI 裡被審查。`npm run verify:edif` 檢查倉庫裡每個 `design.edf`、`design.adi` 是否仍與引擎輸出逐位元組一致、結構是否符合 Proteus 的期待。`npm run verify:pack` 用 `npm pack --dry-run` 查出真正會發佈哪些檔案，缺了使用者需要的檔案、或把倉庫狀態漏進套件裡時就會失敗。

格式與取捨見 [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md)。

## 在 Proteus 裡開啟這張圖

同一份設計資料可以以 EDIF 2.0.0 文件的形式離開引擎，採用的正是 Labcenter 為 `File > Import ECAD Files` 寫明的 OrCAD Capture 9.2 方言。匯出檔案裡帶著符號圖形、元件放置、導線和網表；Proteus 據此重建原理圖，再拿自己推導出的網表與檔案裡的網表做比對。

| | |
|---|---|
| ![在 Proteus 中匯入並模擬的多數表決電路](docs/images/proteus-majority.png) | `examples/majority` 匯入 Proteus 9 Professional 並執行模擬後的樣子：三個二輸入與非閘加一個三輸入與非閘實現 `Y = AB + AC + BC`，三個邏輯狀態和一個探針。 |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# 或者在 agent 工作階段裡呼叫 protean_export_edif、protean_export_adi，
# 再把回傳的文字分別存成 design.edf 與 design.adi
```

匯入只是前半程。Proteus 會從 EDIF 符號新建普通庫元件：圖形和連通性是對的，但匯入的符號本身不帶模擬模型。引擎因此還會在原理圖旁寫一份 ASCII Data Import 腳本（`protean_export_adi`，即 `design.adi`），依元件名把 Proteus 對應的原語模型掛上去：

1. `File > Import ECAD Files` → 選 `design.edf`，按 **Continue**。
2. 關閉 ECAD Importer 分頁，把專案交出來。
3. `Tools > ASCII Data Import Tool` → 選 `design.adi`。
4. 啟動模擬（**F12**）；模擬中點一下 `LOGICSTATE` 就能翻轉它的位準。

腳本涵蓋 Proteus 自己定義的原語：`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`，所以用這些元件搭的圖匯入後不需要再手動配模型就能模擬。廠商封裝（如 `74HC00`）是另一回事：Proteus 沒有對應原語，必須綁定真實元件模型，這一版不假裝已經做到。

匯入有兩條佈局限制，範例都遵守：一個接腳上只接一根導線（Proteus 匯入時會把有兩根導線落在一個接腳上的元件丟掉該接腳），導線不要穿過符號本體。

六個範例各自在 JSON 旁邊帶 `design.edf` 和 `design.adi`，`npm run verify:edif` 會檢查倉庫裡的檔案是否仍與引擎逐位元組一致。

## Model Context Protocol

說 MCP 的用戶端可以透過 stdio 服務用同一個引擎：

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

服務實作 `initialize`、`tools/list`、`tools/call`，一個行程持有一份設計。

## 開發

工具鏈在 Node 24 上驗證；發佈的 `dist` 是純 JavaScript，Node 22.19 及以上都能跑。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js，import 後綴改寫為 .js
npm run typecheck
npm test           # 單元測試，直接跑 TypeScript 原始碼
npm run verify     # 針對 dist 的端對端檢查，含 MCP 通道
npm run verify:design  # 每個範例的測試台
npm run verify:edif    # 每個範例的 EDIF 與 ADI 是否與引擎一致
npm run verify:pack    # npm 會發佈哪些檔案
npm run examples   # 重新產生範例的 JSON、SVG、EDF 與 ADI
npm run check      # typecheck、單元測試、建置、smoke 與全部六個範例
```

單元測試直接 import TypeScript 原始碼：Node 負責剝離型別，改完程式不用先建置。測試用 `--test-isolation=none` 在單一行程裡跑——在禁止 spawn 子行程的沙箱裡必須這樣，其他地方也更快。

## 路線圖

- 元件庫：把廠商 `.LIB` 讀進符號模型，含接腳映射與屬性。
- no-connect 語意：把多閘封裝裡未使用的接腳明確標成「刻意不接」，讓規則檢查對它保持安靜。
- PCB 創作：現在有腳本化的封裝放置（移動、旋轉、批次佈線），但銅層只有兩層；絲印、防焊、更多層與可交付生產的版圖都還沒做。
- 佈局輔助：會考慮佈線代價的擺放，以及同樣避開既有導線、符號本體與接腳端點的佈線。
- 韌體：編譯往返，讓程式能驅動被模擬的網路。
- 廠商 IC 的 Proteus 模型映射：基本閘與互動激勵已經能帶模型過去，但 `74HC00`、`74HC74` 這類封裝仍需要在 Proteus 裡綁定真實元件模型。
- 反向交換：把 OrCAD EDIF 或 Proteus 專案/網表讀回設計文件。

## 授權

MIT，見 [LICENSE](LICENSE)。第三方說明見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方資源

- [DeepSeek Harness 倉庫](https://github.com/deepseek-ai/deepseek-harness)
- [第一個外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [打包與安裝外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
