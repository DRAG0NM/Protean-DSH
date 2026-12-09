<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — データとしての回路設計" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>日本語</b> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="バージョン 0.10.0" src="https://img.shields.io/badge/version-0.10.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 以上" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 個のツール" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="ライセンス MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

エージェントはデータシートを読めても、回路図エディタを開くことはできません。EDA は今も GUI がバイナリのプロジェクトファイルを包んだもので、回路はピクセルと独自データベースとして存在します。そのためエージェントは回路を検査することも、変更を diff で見ることも、ネットリストが依然として図面と一致していることを証明することもできません。シートをスクリーンショットしてモデルに説明させる方法では、唯一重要なもの——正確な接続性——が失われてしまいます。

Protean は回路を正規化された JSON 文書——整数 tick、シンボルライブラリ、配線、ジャンクション、ラベル——として保持し、それ以外のすべてのビューをそこから導出します。ネットリスト、電気的ルールチェック（ERC）、エンジニアリングレビュー、部品表、4 値シミュレーション、テストベンチ、2 層 PCB、そして EDIF 2.0.0 と Proteus が読み込む ADI モデルスクリプトです。エンジンは暗黙のファイル書き込みを一切行わず、すべてのツールはテキストを返し、回路図と PCB は独立して可逆な履歴を持つ別々の文書です。

## ハイライト

- **1 つの文書から、すべてのビュー。** ネットリスト、ERC、BOM、SVG、diff は同じ JSON 文書の関数であり、そのどれも第二の真実の源ではありません。
- **接続性は厳密。** 0.01 インチの整数 tick により「同じ点」が文字列キーになり、正規化された直列化により、同じ設計は毎回同じバイト列を生みます。
- **エンジニアと同じ目線で検査。** ERC は未接続ピン、出力の衝突、ラベルと電源の衝突、単一ピンネットと浮いたネットを対象とし、レビューはさらにデカップリング、LED 電流、浮いた入力、未使用の IC ピンを加えます。
- **製造前にシミュレーション。** 4 値の組合せ評価、クロック波形、そしてすべてのケースを報告し、回路が期待に合わなくなったら CI を失敗させるテストベンチ。
- **スクリーンショットなしで Proteus へ。** OrCAD 9.2 の EDIF 2.0.0 文書がシンボル、配置、配線、ネットリストを運び、ADI スクリプトが Proteus 自身のプリミティブモデルを読み込んだ部品に割り当てます。
- **絵ではなく PCB 文書。** 2 つの銅層、ドリル付きスルーホールパッド、クリアランスと接続性のチェック、飛び線解析、最小全域木による配線——しかも PCB の履歴は回路図の履歴とは別です。

## もう少し詳しく

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="examples/counter から renderSvg で描画したカウンタ回路図"><br><sub><b>カウンタ — 回路図。</b> <code>renderSvg</code> が <code>examples/counter</code> から生成したエンジン描画：74HC74 と 74HC86 が 1 対の電源を共有。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="pcbFromDesign で読み込み、routeAllPcb で配線したカウンタ PCB"><br><sub><b>カウンタ — PCB。</b> <code>pcbFromDesign</code> で読み込み、<code>routeAllPcb</code> で配線し、<code>checkPcb</code> で検査：26 本のトラック、DRC エラー 0、未配線接続 0。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="examples/decoder から renderSvg で描画した 74HC138 デコーダ回路図"><br><sub><b>デコーダ — 回路図。</b> <code>renderSvg</code> が <code>examples/decoder</code> から生成したエンジン描画：74HC138 の 3-8 デコーダで、イネーブル経路も含む。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="majority の設計を Proteus 9 Professional に読み込んでシミュレーションした様子"><br><sub><b>マジョリティ — 実際の読み込み。</b> <code>examples/majority</code> を ADI スクリプト付きで Proteus 9 Professional で開いたもの：2 入力 NAND 3 個と 3 入力 NAND 1 個、<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

ショーケースの画像はすべてエンジンの出力で、`npm run showcase` によって再生成されます。Proteus のパネルは実際の読み込みのスクリーンショットであり、モックアップではありません。バナーと描画の背景にある視覚ルールは [docs/design-language.md](docs/design-language.md) にあります。

## インストール

Protean はまだ npm に公開されていません。チェックアウトからビルドし、そのフォルダをプラグインとして追加します：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub リポジトリは `Protean-DSH`、npm パッケージ名は `@drag0nm/protean` です。

プロファイル（`dsh web` またはデスクトップアプリ）を再起動すると、Host がビルド済みのプラグインを読み込みます。次のセッションでツールが `protean_*` として現れます。

このパッケージは `dsh.bundle.patch` を宣言しているため、`dsh plugin add` はそれをバンドルとして扱います。インポートする Harness のパッケージが **意図的に peer dependencies** なのは、`@deepseek-ai/dsh-tools` の 2 つ目の実体が動作中の Harness のコピーを覆い隠し、ツールレジストリを二つに分割してしまうからです。このパッケージは Harness の隣にインストールし、同じワークスペースに Harness のパッケージをもう 1 部追加しないでください。

## ツール

ツールはソースツリーではなくワークフローに沿っています。6 つの段階が作図、解析、シミュレーション、レイアウト、PCB、交換をカバーし、完全なリファレンスは下の折りたたみにあります。

| 段階 | 答える問い | 範囲 |
|---|---|---|
| **作図** | シート上に何があり、どう接続されているか？ | 13 ツール — シンボル、部品、配線、ジャンクション、ラベル、undo と redo |
| **解析** | 図面は見た目どおりの意味を持つか？ | 6 ツール — ネットリスト、ERC、BOM、エンジニアリングレビュー、ダイジェスト、リビジョン diff |
| **シミュレーション** | 今、そして時間を通じて何をするか？ | 3 ツール — 組合せ評価、クロック波形、テストベンチ |
| **レイアウト** | 部品はどこに置かれ、配線はどう届くか？ | 3 ツール — グリッド配置、1 本の配線、配線の一括実行 |
| **PCB** | 基板を検査し、編集し、書き出せるか？ | 12 ツール — 読み込み、状態、DRC、飛び線、移動、回転、配線、描画、書き出し、undo/redo |
| **受け渡し** | 設計はどうエンジンから出ていくか？ | 5 ツール — SVG、正規化 JSON、EDIF、ADI、インポート |

<details>
<summary>ツール全リファレンス（42 個）</summary>

### 回路図の作図と履歴

| ツール | 内容 |
|---|---|
| `protean_library` | 配置できる回路図シンボルをピン数とともに列挙 |
| `protean_package_list` | PCB パッケージライブラリのフットプリントをパッド数とともに列挙 |
| `protean_new` | このセッションで空の回路図を開始 |
| `protean_status` | シート上の内容と undo/redo の可否を報告 |
| `protean_add_part` | 部品を配置し、その参照番号を返す |
| `protean_update_part` | 配置済みの部品を移動、回転、ミラー、または値の変更 |
| `protean_delete_part` | 部品と、そのピンに終わっていた配線を削除 |
| `protean_connect` | 2 つのピンを配線し、必要に応じてジャンクションを追加 |
| `protean_wire` | 2 点間に直交配線を引く |
| `protean_junction` | 交差または重なり合う配線を接続するジャンクションを追加 |
| `protean_label` | ネットに名前を付ける |
| `protean_undo` | 回路図を 1 回の編集分だけ戻す |
| `protean_redo` | 回路図を undo 済みの 1 回の編集分だけ進める |

### 解析とレビュー

| ツール | 内容 |
|---|---|
| `protean_netlist` | ネットを導出し、それぞれのネット上のピンを列挙 |
| `protean_check` | 電気的ルールチェックを実行 |
| `protean_bom` | 部品を部品表にまとめ、表または CSV で出力 |
| `protean_review` | エンジニアのように設計をレビュー：デカップリング、LED 電流、浮いた入力、未使用の IC ピン、無名ネット、値のない部品 |
| `protean_digest` | 回路図を機械可読な JSON として要約 |
| `protean_diff` | 2 つのリビジョンを比較し、文書の変更と接続性の変更を分ける |

### シミュレーションと検証

| ツール | 内容 |
|---|---|
| `protean_simulate` | 論理ネットワークを評価し、各ネットのレベルと衝突を報告 |
| `protean_simulate_clocked` | 回路をクロックサイクルごとに進め、波形を記録 |
| `protean_testbench` | 期待するネットレベルを回路図に対して実行し、合否を報告 |

### レイアウトと配線

| ツール | 内容 |
|---|---|
| `protean_autoplace` | 部品の本体が重ならないようにグリッド上に配置 |
| `protean_route` | シンボルの本体を避けて 1 つの接続を配線 |
| `protean_route_all` | 複数の接続を 1 回の呼び出しで、シンボルの本体を避けて配線 |

### PCB

| ツール | 内容 |
|---|---|
| `protean_pcb_from_design` | パッケージライブラリを使って、回路図のネットから PCB を構築 |
| `protean_pcb_status` | 基板、その規則の要約、飛び線、PCB の undo 状態を報告 |
| `protean_pcb_check` | セッションの基板または指定された文書に設計規則チェックを実行 |
| `protean_pcb_ratsnest` | 多パッドネットごとに、未接続のパッド対 1 組につき 1 本の飛び線を列挙 |
| `protean_pcb_move_footprint` | 1 つのフットプリントを基板上の絶対位置へ移動 |
| `protean_pcb_rotate_footprint` | 1 つのフットプリントを原点を中心に 90、180、270 度回転 |
| `protean_pcb_route` | 他のネットを避けて 1 つのパッド間接続を配線し、必要ならビア経由 |
| `protean_pcb_route_all` | 選択したネットのすべてのパッドを最小全域木に沿って配線 |
| `protean_pcb_render` | PCB 文書を単体の SVG 文書として描画 |
| `protean_pcb_export` | 基板を正規化 JSON テキストとして返す |
| `protean_pcb_undo` | PCB を 1 回の編集分だけ戻し、回路図の履歴はそのまま残す |
| `protean_pcb_redo` | PCB を undo 済みの 1 回の編集分だけ進める |

### 文書と交換

| ツール | 内容 |
|---|---|
| `protean_render` | シートを単体の SVG 文書として描画 |
| `protean_export` | 設計全体を正規化 JSON テキストとして返す |
| `protean_export_edif` | シートを OrCAD 互換のグラフィカル EDIF 2.0.0 として書き出し、Proteus が読み込めるようにする |
| `protean_export_adi` | 読み込んだ部品にシミュレータモデルを割り当てる Proteus ASCII Data Import スクリプトを書き出す |
| `protean_import` | 開いている設計を書き出し済みの文書で置き換える |

</details>

設計はセッションをキーにメモリ上に存在します。Protean はファイルを書きません。`protean_export`、`protean_pcb_export`、`protean_render`、`protean_export_edif` がテキストを返し、エージェントが自身のファイルシステムツールで保存するため、すべての書き込みは Harness のサンドボックス方針の下に留まり、その脇をすり抜けません。

## 設計の不変条件と信頼境界

- **暗黙のファイル I/O なし。** エンジンとツールの関数はデータを返し、パスを開いたり書き込んだり削除したりするものはありません。文書がディスクに到達する唯一の方法は、呼び出し側が返されたテキストを保存することです。
- **Harness のコピーは契約上 1 つ。** peer dependencies により 2 つ目の `@deepseek-ai/dsh-tools` がツリーに入りません。ツールレジストリの分割は、この設計が出荷を拒む失敗です。
- **未知のネットに例外なし。** 既知のネットを持たないパッドやトラックは、DRC と配線において障害となる銅箔として扱われ、「おそらく同じネット」と見なされることは決してありません。
- **存在しないネットはテストベンチを失敗させる。** 設計にそのネットがなければ、ケースは `(missing)` を報告して失敗し、黙って `Z` として読まれることはありません。
- **未対応の部品は推測せず、名前で示す。** シミュレータにモデルがない部品——リポジトリに含まれる例は `NE555`——は、黙って浮かせる代わりに `unsupported-part` を報告します。
- **探索には上限がある。** 配線は基板の枠内に留まり、ルータは銅箔を横切る経路を返すのではなく、`maxNodes` の格子上限（既定値 250,000）で停止します。

## 設計文書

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

座標は 0.01 インチの整数 tick です。整数は接続性を厳密に保ちます。同じ位置にあるジャンクションと配線の端は同じキーを共有し、調整すべき浮動小数点の許容誤差はありません。直列化は正規化されており——部品、配線、ジャンクション、ラベルが整列され正規化される——ため、同じ回路図は常に同じバイト列を生み、diff に意味が生まれます。

形式とその背景にある判断は [docs/design.md](docs/design.md) にあります。

### 設計を検証する

リポジトリに含まれる 6 つのサンプルは、それぞれ 1 つのディレクトリにワークフロー全体を収めています。回路図、その隣に置かれたテストベンチ、同じ回路図を Proteus 向けに書き出したものとモデルスクリプト、そして 1 つのコマンドです。

| サンプル | 内容 |
|---|---|
| `nand` | 2 つのロジック状態で駆動される 74HC00 NAND ゲート 1 個。真理値表を検証 |
| `toggle` | 出力を自分自身に戻した 74HC74。1、2、4 回目の立ち上がりエッジ後の Q を検証 |
| `majority` | 教科書どおりの NAND だけの `Y = AB + AC + BC` を Proteus シミュレータのプリミティブで構築 |
| `half-adder` | 74HC08 と 74HC86。真理値表全体を網羅 |
| `counter` | 74HC74 と 74HC86 が 1 対の電源を共有。電源ケースと 4 回の立ち上がりエッジ |
| `decoder` | 74HC138。3-8 デコードの真理値表とすべての禁止経路 |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
npm run showcase       # counter と decoder から docs/images/showcase/*.svg を再生成
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` は全サンプルのテストベンチを走らせ、そのケースを表示します。回路が期待に合わなくなると非ゼロで終了し、それによって回路図は他の成果物と同じように CI でレビューできます。`npm run verify:edif` は、リポジトリに含まれる各 `design.edf` と `design.adi` が今もエンジンの出力とバイト単位で一致し、Proteus が期待する形になっているかを検査します。`npm run verify:pack` は `npm pack --dry-run` に実際の同梱物を尋ね、利用者に必要なファイルの欠落やリポジトリ状態の混入があれば失敗します。`npm run showcase` はカウンタの回路図、配線済みのカウンタ PCB、デコーダの回路図を描画し、DRC エラーや未配線接続が 1 つでもあれば中止します。また、2 回実行してもツリーが変わらないことが求められます。

## Proteus でシートを開く

同じ設計データは、OrCAD Capture 9.2 方言の EDIF 2.0.0 文書としてエンジンを離れられます。これは Labcenter が Proteus の `File > Import ECAD Files` 用に文書化している方言です。書き出したファイルはシンボルの図形、配置、配線、ネットリストを運び、Proteus は回路図を再構築したうえで、自身が導いたネットリストをファイル内のものと比較します。

読み込みは前半にすぎません。Proteus は EDIF のシンボルから普通のライブラリデバイスを作ります。図形と接続性は正しいものの、組み込みのシミュレータモデルは読み込んだシンボルには含まれません。そこでエンジンはシートの隣に ASCII Data Import スクリプト（`protean_export_adi`、`design.adi`）も書き出し、デバイス名で対応する Proteus プリミティブモデルを割り当てます。

1. `File > Import ECAD Files` → `design.edf` を選び、**Continue** をクリック。
2. ECAD Importer タブを閉じ、プロジェクトを引き渡す。
3. `Tools > ASCII Data Import Tool` → `design.adi` を選ぶ。
4. シミュレーションを開始（**F12**）。`LOGICSTATE` をクリックすると切り替わる。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# または、エージェントセッションから protean_export_edif と protean_export_adi を呼び、
# 返されたテキストを design.edf と design.adi として保存する
```

スクリプトは Proteus 自身が名前を定義している部品をカバーします。`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3` です。そのため、これらの部品で組んだ設計は、手動でモデルを割り当てることなくシミュレーションできます。`74HC00` のようなベンダー IC は別問題です。Proteus に対応するプリミティブがなく、実デバイスモデルが必要で、このブリッジはまだ解決したふりはしません。

読み込みには 2 つの配置規則が重要で、サンプルはそれに従っています。1 つのピンには 1 本の配線（Proteus は文書の読み込み時に、ピンに 2 本の配線が終わっている部品のそのピンを落とします）、そして配線をシンボルの本体の上に通さないことです。

6 つのサンプルはすべて JSON の隣に `design.edf` と `design.adi` を同梱しており、`npm run verify:edif` が、リポジトリに含まれるファイルが今もエンジンとバイト単位で一致することを検査します。

## Model Context Protocol

MCP を話すクライアントは、stdio サーバ経由で同じエンジンを使えます。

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

サーバは `initialize`、`tools/list`、`tools/call` に応答し、1 つのプロセスが 1 つの設計を保持します。

## 開発

ツールチェーンは Node 24 で検証しています。公開される `dist` は素の JavaScript で、Node 22.19 以上で動作します。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js（.js import を書き換え）
npm run typecheck
npm test           # 単体テスト。TypeScript から直接実行
npm run verify     # MCP チャネルを含む、dist に対する end-to-end チェック
npm run verify:design  # 全サンプルのテストベンチ
npm run verify:edif    # 全サンプルの EDIF と ADI をエンジンと照合
npm run verify:pack    # npm が公開するファイル
npm run examples   # サンプルの JSON、SVG、EDF、ADI ファイルを再生成
npm run showcase   # README のエンジン描画ショーケース SVG を再生成
npm run check      # typecheck、テスト、ビルド、smoke、6 サンプルすべて
```

単体テストは TypeScript のソースを直接インポートします。Node が型を剥がすので、編集と結果の間にビルド工程はありません。`--test-isolation=none` で実行し、ランナーを 1 プロセスに保ちます。これは子プロセスの起動を拒むサンドボックスでは必須で、それ以外の環境でも高速です。

パッケージ化、プラグインインデックスのエントリ、リリースチェックリストは [docs/publishing.md](docs/publishing.md) にあります。

## ロードマップ

- デバイスライブラリ：ベンダーの `.LIB` をシンボルモデルに読み込み、ピン対応とプロパティを持たせる。
- no-connect の意味論：未使用のゲートピンを意図的な未接続として示し、ルールチェックがそれについて黙っていられるようにする。
- PCB 作成：スクリプトによるフットプリント配置（移動、回転、一括配線）はあるが、銅層は 2 層のみ。シルクスクリーン、ソルダーマスク、より多層、製造用の受け渡しはまだ実装されていない。
- レイアウト支援：配線コストを考慮した配置、および既存の配線、シンボルの本体、ピンも避ける配線。
- ファームウェア：コンパイルの往復を可能にし、プログラムがシミュレーション対象のネットを駆動できるようにする。
- ベンダー IC の Proteus モデル：プリミティブゲートと対話的刺激はシミュレータモデルごと持っていけるが、`74HC00` や `74HC74` は今も Proteus 側で実デバイスモデルを割り当てる必要がある。
- 逆方向の交換：OrCAD EDIF や Proteus のプロジェクト／ネットリストを設計文書に読み戻す。

## ライセンス

MIT。[LICENSE](LICENSE) を参照。第三者に関する記述は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

## DSH 公式リソース

- [DeepSeek Harness リポジトリ](https://github.com/deepseek-ai/deepseek-harness)
- [最初のプラグインガイド](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [プラグインのパッケージ化とインストール](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
