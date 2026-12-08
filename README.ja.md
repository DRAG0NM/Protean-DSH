<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 回路をデータとして扱う" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>日本語</b> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean は DeepSeek Harness（DSH）の agent に、読み・編集し・検査できる回路を与えます。回路図は素の JSON 文書です。整数グリッド座標、記号ライブラリ、配線、ジャンクション、ネットラベル。ネットリスト、電気的規則チェック、部品表、作図はすべてこの文書から導かれます。

エンジンは Harness にもエディタにも依存しません。DSH プラグインが一つの入口、Model Context Protocol サーバがもう一つの入口です。ここでは GUI を開かないので、あらゆる操作がテスト可能で、diff 可能で、通常のコードレビューで確認できます。

## 現在できること

| 領域 | 対応内容 |
|---|---|
| 回路図 | 記号ライブラリ、配置、回転とミラー、直交配線、ジャンクション、ネットラベル |
| 接続性 | T 字接続、ジャンクション、交差規則、宙に浮いたピン検出を備えたネットリスト導出 |
| 検査 | 未接続ピン、出力の衝突、ラベルと電源名の衝突、単一ピンネットと空ネット、シート外のピン |
| レビュー | デカップリングコンデンサ、LED の電流制限、浮いた入力、未使用の IC ピン、無名ネット、値のない部品 |
| レイアウト | 重ならないグリッド配置、障害物を避ける直交配線、複数の接続を一度に配線する呼び出し |
| PCB | 基板・フットプリント・パッド・トラック・ビアの文書。DIP-8/14/16、SOIC-8、SOT-23、0603、0805、THT-2、TO-92 のパッケージライブラリ（メッキスルーホールとそのドリル径を含む）を回路図から割り当て、すべてのパッドとトラックがネット名を持て、2 層で描画 |
| PCB 検査 | クリアランス、短絡、トラック幅、ビアとパッドのドリル、基板外の銅箔、行き止まりのトラック端。さらに未配線のパッド対を 1 本の飛び線として列挙する幾何学的接続性チェック |
| PCB 配線 | 指定レイヤまたはビア経由のパッド間配線、ネットのすべてのパッドを最小全域木に沿って一括配線、フットプリントの移動と回転、回路図とは独立した undo 履歴 |
| Diff | 2 つのリビジョンを比較し、文書の変更とネット間のピン移動を分けて報告 |
| シミュレーション | 4 値評価：ネットレベル、ゲート出力、衝突、浮いた入力、発振。N サイクルのクロック付きサンプリング。Proteus プリミティブと `74HC00/02/04/08/32/74/86/138/161/595` のモデルを内蔵 |
| 検証 | テストベンチファイル：刺激状態と期待ネットレベル（組合せ、または N クロックエッジ後）をケースごとに報告し、CI の終了コードにする。6 つの同梱サンプルが毎回のチェックで走る |
| 出力 | 部品表（表または CSV）、単体 SVG 描画、正規化 JSON の書き出し |
| 交換 | OrCAD 9.2 方言のグラフィカル EDIF 2.0.0。Proteus の `File > Import ECAD Files` で読み込め、記号・配置・配線・ネットリストを含む。さらに ASCII Data Import スクリプトで、Proteus が持つシミュレータモデルを読み込んだ部品に割り当てる |
| 編集 | 不変編集、文書全体の undo/redo（回路図と PCB は独立した履歴）、インポートとエクスポート |

パッケージライブラリは固定の標準パッケージ群で、ベンダーライブラリではありません。スルーホールのパッケージはメッキ孔と明示的なドリル径を持つので、基板には穴の情報があり、規則チェックがそれを検査できます。ただしランドパターンは依然として汎用で、特定メーカーのものではありません。エンジンはベンダーの `.LIB` を取り込まず、Proteus のプロジェクトを読み戻すこともありません。Proteus が開ける EDIF 文書を書き出し（Proteus は読み込んだ回路図のネットリストをファイル内のものと照合します）、さらに ADI スクリプトで、名前とピンが一致する Proteus のプリミティブ（`LOGICSTATE`、`LOGICPROBE`、基本ゲート）にモデルを割り当てます。ベンダー IC のパッケージは今も Proteus 側で実モデルを割り当てる必要があり、このブリッジはそれを装いません。クロック付きシミュレーションは離散モデルです。伝播遅延もセットアップ／ホールド時間もなく、未知のレベルは推測せず `X` として伝播し、多ゲートパッケージ内の未使用ゲートは未接続として報告されます（規則に no-connect の概念がまだないため）。PCB 側は動作する文書と規則チェックであり、製造用の成果物ではありません。シルクスクリーン、ソルダーマスク、パネライゼーションはありません。これらは次の課題であって、実装済みの主張ではありません。

## インストール

Protean はまだ npm に公開されていません。チェックアウトからインストールします。

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

プロファイル（`dsh web` またはデスクトップアプリ）を再起動すると、Host がビルド済みプラグインを読み込みます。次のセッションから `protean_*` ツールが見えます。

パッケージは `dsh.bundle.patch` を宣言しているので、`dsh plugin add` はそれをバンドルとして扱います。インポートする Harness パッケージは意図的に peerDependencies です。2 つ目の `@deepseek-ai/dsh-tools` が実体として存在すると、動作中の Harness のコピーを覆い隠し、ツールレジストリを二つに割ってしまいます。

## ツール

| ツール | 内容 |
|---|---|
| `protean_library` | 配置できる回路図記号とピン数を列挙 |
| `protean_package_list` | PCB パッケージライブラリのフットプリントとパッド数を列挙 |
| `protean_new` | このセッションに空の回路図を開始 |
| `protean_status` | シート上の内容と undo/redo の可否を報告 |
| `protean_add_part` | 部品を配置し、参照番号を返す |
| `protean_update_part` | 配置済み部品の移動・回転・ミラー・値の変更 |
| `protean_delete_part` | 部品と、そのピンに終わっていた配線を削除 |
| `protean_connect` | 2 つのピンを配線し、必要ならジャンクションを補う |
| `protean_wire` | 2 点間に直交配線を引く |
| `protean_junction` | 交差・重なりする配線を結ぶジャンクションを追加 |
| `protean_label` | ネットに名前を付ける |
| `protean_netlist` | ネットを導出し、各ネットのピンを列挙 |
| `protean_check` | 電気的規則チェックを実行 |
| `protean_bom` | 部品表を表または CSV で出力 |
| `protean_review` | エンジニアのようにレビュー：デカップリング、LED 電流、浮いた入力 |
| `protean_digest` | 回路図を機械可読な JSON に要約 |
| `protean_simulate` | 論理ネットワークを評価し、各ネットのレベルと衝突を報告 |
| `protean_simulate_clocked` | クロック周期ごとに回路を進め、波形を記録 |
| `protean_testbench` | 期待ネットレベルで回路図を走らせ、合否を報告 |
| `protean_autoplace` | 部品の本体が重ならないようグリッドに配置 |
| `protean_route` | 記号の本体を避けて 1 本の接続を配線 |
| `protean_route_all` | 複数の接続を一度に、記号の本体を避けて配線 |
| `protean_pcb_check` | セッションの基板または指定文書に設計規則チェックを実行 |
| `protean_pcb_render` | PCB 文書を単体 SVG として描画 |
| `protean_pcb_from_design` | 回路図のネットとパッケージライブラリから PCB を構築 |
| `protean_pcb_status` | 基板、規則の要約、飛び線、PCB の undo 状態を報告 |
| `protean_pcb_ratsnest` | 多パッドネットごとに未接続パッド対の飛び線を列挙 |
| `protean_pcb_move_footprint` | フットプリントを基板上の絶対位置へ移動 |
| `protean_pcb_rotate_footprint` | フットプリントを原点まわりに 90・180・270 度回転 |
| `protean_pcb_route` | パッド間を配線し、他ネットを避け、必要ならビアを使う |
| `protean_pcb_route_all` | 指定ネットのすべてのパッドを最小全域木に沿って配線 |
| `protean_pcb_undo` | PCB を 1 手戻す（回路図の履歴は触らない） |
| `protean_pcb_redo` | PCB を 1 手進める（undo 済みの編集） |
| `protean_pcb_export` | 基板を正規化 JSON テキストとして返す |
| `protean_diff` | 2 つのリビジョンを比較し、文書の変更と接続性の変更を分ける |
| `protean_render` | シートを単体 SVG 文書として描画 |
| `protean_export` | 設計全体を正規化 JSON テキストとして返す |
| `protean_export_edif` | OrCAD 互換のグラフィカル EDIF 2.0.0 として書き出し、Proteus で読み込む |
| `protean_export_adi` | 読み込んだ部品にシミュレータモデルを割り当てる ADI スクリプトを書き出す |
| `protean_import` | 書き出した文書で現在の設計を置き換える |
| `protean_undo` | 回路図を 1 手戻す |
| `protean_redo` | 回路図を 1 手進める（undo 済みの編集） |

42 のツールがあり、すべて同じエンジンを通ります。設計はセッションごとにメモリ上にあります。Protean 自身はファイルを書きません。`protean_export`、`protean_pcb_export`、`protean_render`、`protean_export_edif` がテキストを返し、agent が自分のファイルツールで保存します。書き込みは Harness のサンドボックス方針の下を通り、その脇をすり抜けません。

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

座標は 0.01 インチの整数 tick です。整数は接続性を厳密にします。同じ位置のジャンクションと配線端は同じキーを共有し、調整すべき浮動小数点の許容誤差はありません。直列化は正規化され、部品・配線・ジャンクション・ラベルが並べ替えと正規化を受けるので、同じ回路図は常に同じバイト列になり、diff に意味が生まれます。

### 設計を検証する

同梱の 6 つのサンプルは、それぞれ 1 つのディレクトリにワークフロー全体を収めています。回路図、隣に置いたテストベンチ、同じ回路図の Proteus 用書き出しとモデルスクリプト、そして 1 つのコマンドです。

| サンプル | 内容 |
|---|---|
| `nand` | 74HC00 の NAND ゲート 1 個を 2 つのロジック状態で駆動し、真理値表を検証 |
| `toggle` | 出力を自分自身に戻した 74HC74。1・2・4 回目の立ち上がりエッジ後の Q を検証 |
| `majority` | 教科書どおり NAND だけの `Y = AB + AC + BC` を Proteus シミュレータのプリミティブで構築 |
| `half-adder` | 74HC08 と 74HC86。真理値表全体を網羅 |
| `counter` | 74HC74 と 74HC86 が 1 対の電源を共有。電源ケースと 4 回の立ち上がりエッジ |
| `decoder` | 74HC138。3-8 デコードの真理値表とすべての禁止経路 |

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

`npm run verify:design` は全サンプルのテストベンチを走らせてケースを表示します。回路が期待に合わなくなると非ゼロで終了し、それによって回路図は他の成果物と同じように CI でレビューできます。`npm run verify:edif` は、リポジトリの各 `design.edf` と `design.adi` がエンジンの出力とバイト単位で一致し、Proteus が期待する形になっているかを検査します。`npm run verify:pack` は `npm pack --dry-run` に実際の同梱物を尋ね、利用者に必要なファイルの欠落やリポジトリ状態の混入があれば失敗します。

形式と判断の背景は [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md) にあります。

## Proteus でシートを開く

同じ設計データは EDIF 2.0.0 文書としてエンジンを離れられます。OrCAD Capture 9.2 方言で、Labcenter が Proteus の `File > Import ECAD Files` 用に文書化しているものです。書き出したファイルは記号の図形、配置、配線、ネットリストを含み、Proteus は回路図を再構築したうえで、自身が導いたネットリストをファイル内のものと比較します。

| | |
|---|---|
| ![Proteus に読み込んだ majority シート](docs/images/proteus-majority.png) | `examples/majority` を Proteus 9 Professional に読み込んでシミュレーションした様子。2 入力 NAND 3 個と 3 入力 NAND 1 個で `Y = AB + AC + BC` を組み、3 つのロジック状態とプローブを置いている。 |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# または agent セッションから protean_export_edif と protean_export_adi を呼び、
# 返ったテキストを design.edf と design.adi として保存する
```

読み込みは前半にすぎません。Proteus は EDIF 記号から普通のライブラリ部品を作ります。図形と接続性は正しいものの、読み込んだ記号にシミュレータモデルは含まれません。そこでエンジンはシートの隣に ASCII Data Import スクリプト（`protean_export_adi`、`design.adi`）も書き出し、デバイス名で対応する Proteus プリミティブのモデルを割り当てます。

1. `File > Import ECAD Files` → `design.edf` を選び **Continue**。
2. ECAD Importer タブを閉じ、プロジェクトを引き渡す。
3. `Tools > ASCII Data Import Tool` → `design.adi` を選ぶ。
4. シミュレーションを開始（**F12**）。`LOGICSTATE` をクリックすると切り替わる。

スクリプトは Proteus 自身が定義するプリミティブを対象にします。`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`。これらで組んだ設計は、手動でモデルを割り当てなくてもそのままシミュレーションできます。`74HC00` のようなベンダーパッケージは別問題です。Proteus に対応するプリミティブがなく、実デバイスモデルが必要で、ブリッジはそれを装いません。

読み込みには 2 つの配置規則があり、サンプルは従っています。1 つのピンに 1 本の配線（Proteus は読み込み時に、ピンに 2 本の配線が終わっている部品のそのピンを落とします）、そして配線を記号の本体の上に通さないこと。

6 つのサンプルはそれぞれ JSON の隣に `design.edf` と `design.adi` を同梱し、`npm run verify:edif` がリポジトリのファイルをバイト単位で照合します。

## Model Context Protocol

MCP を話すクライアントは、stdio サーバ経由で同じエンジンを使えます。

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

サーバは `initialize`、`tools/list`、`tools/call` に応答し、1 プロセスが 1 つの設計を持ちます。

## 開発

ツールチェーンは Node 24 で検証しています。公開される `dist` は素の JavaScript で、Node 22.19 以上で動きます。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js（import の拡張子を .js に書き換え）
npm run typecheck
npm test           # 単体テスト。TypeScript ソースを直接実行
npm run verify     # dist に対する end-to-end チェック（MCP チャネルを含む）
npm run verify:design  # 全サンプルのテストベンチ
npm run verify:edif    # 全サンプルの EDIF と ADI をエンジンと照合
npm run verify:pack    # npm が公開するファイル
npm run examples   # サンプルの JSON・SVG・EDF・ADI を再生成
npm run check      # typecheck、テスト、ビルド、smoke、6 サンプルすべて
```

単体テストは TypeScript ソースを直接 import します。Node が型を剥がすので、編集と結果の間にビルド工程はありません。`--test-isolation=none` で 1 プロセスに保ちます。子プロセスを起動できないサンドボックスでは必須で、それ以外でも高速です。

## ロードマップ

- デバイスライブラリ：ベンダーの `.LIB` を記号モデルに読み込み、ピン対応と属性を持たせる。
- no-connect の意味論：多ゲートパッケージ内の未使用ピンを意図的な未接続として示し、規則チェックを静かに保つ。
- PCB 作成：スクリプトによるフットプリント配置（移動・回転・一括配線）はあるが、銅層は 2 層のみ。シルクスクリーン、ソルダーマスク、より多層、製造用の成果物は未実装。
- レイアウト支援：配線コストを考慮した配置、および既存の配線・記号本体・ピン端点も避ける配線。
- ファームウェア：コンパイルの往復で、プログラムがシミュレーション対象のネットを駆動できるようにする。
- ベンダー IC の Proteus モデル：基本ゲートと対話的刺激はモデルごと持っていけるが、`74HC00` や `74HC74` は今も Proteus 側で実デバイスモデルが必要。
- 逆方向の交換：OrCAD EDIF や Proteus のプロジェクト／ネットリストを設計文書に読み戻す。

## ライセンス

MIT。[LICENSE](LICENSE) を参照。第三者に関する記述は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

## DSH 公式リソース

- [DeepSeek Harness リポジトリ](https://github.com/deepseek-ai/deepseek-harness)
- [最初のプラグイン](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [プラグインのパッケージ化とインストール](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
