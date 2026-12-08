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

Protean 給 DeepSeek Harness（DSH）裡的 agent 一個能讀、能改、能檢查的電路。原理圖存在一份普通的 JSON 裡——整數網格座標、符號庫、導線、匯接點、網路標籤——網表、電氣規則檢查、BOM 和圖形全部由這份文件推導出來。

引擎不依賴 Harness，也不依賴任何編輯器。DSH 外掛是它的一扇門，Model Context Protocol 服務是另一扇。整個過程不開 GUI，所以每一步都可測試、可 diff、可在正常的程式碼審查裡確認。

## 現在能做什麼

| 範圍 | 已支援 |
|---|---|
| 原理圖 | 符號庫、放置、旋轉與鏡像、正交連線、匯接點、網路標籤 |
| 連通性 | 網表推導：T 形接入、匯接點、交叉規則、懸空引腳偵測 |
| 檢查 | 未連接引腳、輸出衝突、標籤與電源名稱衝突、單引腳網路與浮空網路、超出圖面的引腳 |
| 複核 | 去耦電容、LED 限流、浮空輸入、未使用的 IC 引腳、未命名網路、沒有值的元件 |
| 佈局 | 無重疊的網格擺放、避開障礙物的正交佈線 |
| PCB | 板、封裝、焊盤、走線與過孔的文件；由原理圖對應出的封裝庫（DIP、SOIC、SOT-23、0603、0805、TO-92）；依網路佈線並檢查間距；雙層渲染 |
| Diff | 比較兩個修訂：元件的新增、刪除、移動與改值，以及引腳在不同網路之間遷移 |
| 模擬 | 四值求值：網路電平、閘輸出、衝突、浮空輸入與振盪；在 N 個週期內按拍取樣成波形 |
| 驗證 | 測試台檔案：激勵狀態與預期網路電平（組合邏輯，或 N 個時鐘邊緣之後），按案例回報，並以 CI 退出碼呈現 |
| 輸出 | BOM（表格或 CSV）、獨立 SVG 渲染、正規化 JSON 匯出 |
| 編輯 | 不可變編輯、整份文件復原與重做、匯入與匯出 |

封裝庫是一組固定的標準封裝，不是廠商庫；通孔元件目前按頂層焊盤建模，因為文件裡還沒有鑽孔表。引擎不匯入廠商 `.LIB` 的元件庫，也不驅動商業 EDA 套件。帶時鐘的模擬仍是離散的：沒有傳播延遲，也沒有建立/保持時間窗口；缺少邏輯模型的元件會被回報出來，而不是用猜的。這些是下一步，不是已經做到的功能。

## 安裝

Protean 還沒發佈到 npm。從原始碼安裝：

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

重新啟動設定檔（`dsh web` 或桌面端），Host 才會載入建置好的外掛。新的工作階段裡就能看到 `protean_*` 工具。

套件宣告了 `dsh.bundle.patch`，所以 `dsh plugin add` 會把它當組合包。它引用的 Harness 套件**只寫在 peerDependencies**：一旦本機出現第二份 `@deepseek-ai/dsh-tools`，就會蓋過執行中的那一份，把工具註冊表拆成兩半。

## 工具

| 工具 | 作用 |
|---|---|
| `protean_library` | 列出可放置的符號及其引腳數 |
| `protean_new` | 在目前工作階段新建空原理圖 |
| `protean_status` | 回報圖面內容，以及能否復原／重做 |
| `protean_add_part` | 放置元件並回傳位號 |
| `protean_update_part` | 移動、旋轉、鏡像或改值 |
| `protean_delete_part` | 刪除元件及掛在它引腳上的導線 |
| `protean_connect` | 連接兩個引腳，需要時自動補匯接點 |
| `protean_wire` | 在兩點之間畫正交導線 |
| `protean_junction` | 加匯接點，讓交叉或重疊的導線連通 |
| `protean_label` | 替網路命名 |
| `protean_netlist` | 推導網表並列出每個網路上的引腳 |
| `protean_check` | 執行電氣規則檢查 |
| `protean_simulate` | 對邏輯網路求值，回報每個網路的電平與衝突 |
| `protean_simulate_clocked` | 依時鐘週期逐拍推進電路，並記錄波形 |
| `protean_testbench` | 用預期的網路電平跑原理圖，回報通過或失敗 |
| `protean_review` | 像工程師一樣複核設計：去耦、LED 限流、浮空輸入 |
| `protean_digest` | 把原理圖彙整成機器可讀的 JSON |
| `protean_autoplace` | 在網格上擺放元件，元件本體互不重疊 |
| `protean_route` | 繞過符號本體為一條連接佈線 |
| `protean_bom` | 彙總 BOM，表格或 CSV |
| `protean_render` | 渲染為獨立 SVG 文件 |
| `protean_package_list` | 列出 PCB 封裝庫中的封裝 |
| `protean_pcb_from_design` | 依原理圖的網路建置 PCB，使用封裝庫 |
| `protean_pcb_status` | 回報目前工作階段裡建置的板子 |
| `protean_pcb_route` | 在板子上為兩個焊盤之間的連接佈線，避開其他網路 |
| `protean_pcb_check` | 對目前工作階段的板子或指定文件執行設計規則檢查 |
| `protean_pcb_render` | 把一份 PCB 文件渲染為獨立 SVG 文件 |
| `protean_pcb_export` | 把板子以正規化 JSON 文字回傳 |
| `protean_diff` | 比較兩個修訂，把文件變更與連通性變更分開 |
| `protean_export` | 回傳整份設計的正規化 JSON 文字 |
| `protean_import` | 用匯出的文件取代目前設計 |
| `protean_undo`、`protean_redo` | 在編輯歷史裡前後走 |

設計依工作階段存放在記憶體裡。Protean 自己**不寫檔案**：`protean_export` 和 `protean_render` 把文字交回去，由 agent 用它的檔案工具存檔——這樣每次寫入都走 Harness 的沙箱政策，而不是繞開它。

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

座標是 0.01 英吋的整數 tick。用整數是為了讓連通性精確：同一位置的匯接點和導線端點共享一個 key，沒有浮點容差要調。序列化是正規化的——元件、導線、匯接點、標籤都會排序和歸一——所以同一張圖永遠產出同樣的位元組，diff 才有意義。

### 驗證設計

`examples/nand` 和 `examples/toggle` 各自把整條工作流放進一個目錄：一張原理圖、與它放在一起的測試台，以及一道指令。

```sh
npm run build
npm run verify:design
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`toggle` 範例則對時鐘電路做同樣的事：它的案例斷言一個輸出接回自身的 74HC74 在經過一、二、四個上升緣後的 Q。

當電路不再符合預期時，同一道指令會以非零碼結束——正因如此，原理圖才能像其他產物一樣在 CI 裡被審查。

格式與取捨見 [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md)。

## Model Context Protocol

支援 MCP 的用戶端可以透過 stdio 服務使用同一個引擎：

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

工具鏈在 Node 24 上驗證；發佈的 `dist` 是純 JavaScript，Node 22.19 以上都能執行。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js with rewritten .js imports
npm run typecheck
npm test           # unit tests, run straight from TypeScript
npm run verify     # end-to-end checks against dist, including the MCP channel
npm run check      # all of the above
```

單元測試直接 import TypeScript 原始碼：Node 負責剝離型別，改完程式碼不用先建置。測試用 `--test-isolation=none` 在單一行程裡跑——在禁止 spawn 子行程的沙箱裡必須這樣，其他地方也更快。

## 路線圖

- 元件庫：把廠商 `.LIB` 讀進符號模型，含引腳對應與屬性。
- PCB 創作：在現有規則檢查之上做互動式封裝放置、過孔與多層佈線。
- 佈局輔助：具連通性感知的擺放，以及同時避開其他引腳與既有導線的佈線。
- 韌體：編譯往返，讓程式能驅動被模擬的網路。
- 與 Proteus（Labcenter）套件的原生橋，讓這裡畫的圖能在那裡開啟、模擬、投產。

## 授權條款

MIT，見 [LICENSE](LICENSE)。第三方說明見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## DSH 官方資源

- [DeepSeek Harness 儲存庫](https://github.com/deepseek-ai/deepseek-harness)
- [第一個外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [封裝與安裝外掛](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)

