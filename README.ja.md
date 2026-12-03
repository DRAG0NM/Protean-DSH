<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — 回路設計をデータとして" width="100%">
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

Protean は、DeepSeek Harness（DSH）上の agent に、読み・編集し・検証できる回路を渡します。回路図はひとつのシンプルな JSON 文書として保たれます——整数グリッド座標、シンボルライブラリ、配線、ジャンクション、ネットラベル——そしてネットリスト、電気的規則チェック、BOM、描画はすべてその文書から導かれます。

エンジンは Harness にも、特定のエディタにも依存しません。DSH プラグインはそこへの入口のひとつで、Model Context Protocol サーバーがもうひとつです。ここでは GUI を一切開かないので、どの操作もテストでき、diff が取れ、ふつうのコードレビューで確認できます。

## 現在できること

| 領域 | 対応範囲 |
|---|---|
| 回路図 | シンボルライブラリ、配置、回転とミラー、直交配線、ジャンクション、ネットラベル |
| 接続性 | ネットリスト導出：T 形接続、ジャンクション、交差規則、浮きピン検出 |
| チェック | 未接続ピン、出力の衝突、ラベルと電源名の衝突、単一ピン／浮きネット、シート外のピン |
| レビュー | デカップリングコンデンサ、LED の電流制限、フローティング入力、未使用の IC ピン、名前の付いていないネット、値のない部品 |
| レイアウト | 重なりのないグリッド配置、障害物を避ける直交配線 |
| PCB | 基板、フットプリント、パッド、トラック、ビアの文書；原理図からマッピングされたパッケージライブラリ（DIP、SOIC、SOT-23、0603、0805、TO-92）；ネットを考慮した配線とクリアランスチェック；2 層レンダリング |
| Diff | 2 つのリビジョンを比較：部品の追加・削除・移動・値変更、およびピンのネット間移動 |
| シミュレーション | 4 値評価：ネットのレベル、ゲート出力、競合、フローティング入力、発振；N サイクルにわたりクロックごとにサンプリングして波形を記録 |
| 検証 | テストベンチファイル：刺激状態と期待するネットレベル（組み合わせ論理、または N クロックエッジ後）を、ケース別および CI 終了コードとして報告 |
| 出力 | BOM（表または CSV）、単体 SVG レンダリング、正規化 JSON エクスポート |
| 編集 | イミュータブル編集、文書全体単位の undo／redo、インポートとエクスポート |

パッケージライブラリは固定の標準パッケージ群であり、ベンダーライブラリではありません。スルーホール部品は、文書にまだドリル表がないため、最上層のパッドとしてモデル化されています。エンジンはベンダーの `.LIB` からのデバイスライブラリを取り込まず、商用 EDA スイートも操作しません。クロック付きシミュレーションは離散的で、伝搬遅延やセットアップ／ホールドのウィンドウはありません。論理モデルを持たない部品は推測ではなく報告されます。これらは次のステップであり、現時点の機能ではありません。

## インストール

Protean はまだ npm に公開されていません。チェックアウトからインストールします：

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

ビルド済みプラグインを Host が読み込むよう、profile を再起動します（`dsh web`、または Desktop アプリ）。ツールは次のセッションで `protean_*` として現れます。

パッケージは `dsh.bundle.patch` を宣言しているため、`dsh plugin add` はこれをバンドルとして扱います。インポートする Harness パッケージがピア依存（`peerDependencies`）なのは意図的です。`@deepseek-ai/dsh-tools` の実体がもう 1 つ生まれると、稼働中の Harness 側のコピーを覆い隠し、ツールレジストリを二つに分裂させてしまいます。

## ツール

| ツール | 動作 |
|---|---|
| `protean_library` | 配置できるシンボルとピン数の一覧を返す |
| `protean_new` | このセッションに空の回路図を作成する |
| `protean_status` | シート上の中身と、undo／redo が可能かを報告する |
| `protean_add_part` | 部品を配置し、その参照番号（ref）を返す |
| `protean_update_part` | 配置済み部品の移動、回転、ミラー、値の変更を行う |
| `protean_delete_part` | 部品と、そのピンに接続していた配線を取り除く |
| `protean_connect` | 2 つのピンを配線し、必要ならジャンクションを補う |
| `protean_wire` | 2 点間に直交配線を引く |
| `protean_junction` | ジャンクションを足して、交差・重なりのある配線を接続する |
| `protean_label` | ネットに名前を付ける |
| `protean_netlist` | ネットを導出し、各ネットにつながるピンを列挙する |
| `protean_check` | 電気的規則チェックを実行する |
| `protean_simulate` | 論理ネットワークを評価し、各ネットのレベルと競合を報告する |
| `protean_simulate_clocked` | 回路をクロックサイクルごとに進め、波形を記録する |
| `protean_testbench` | 期待するネットレベルを原理図に照らして実行し、合否を報告する |
| `protean_review` | 設計をエンジニアのようにレビュー：デカップリング、LED 電流、フローティング入力 |
| `protean_digest` | 原理図を機械可読な JSON として要約する |
| `protean_autoplace` | 部品本体が重ならないようグリッド上に配置する |
| `protean_route` | シンボル本体を避けて接続を配線する |
| `protean_bom` | 部品を BOM にまとめる（表または CSV） |
| `protean_render` | シートを単体の SVG 文書としてレンダリングする |
| `protean_package_list` | PCB パッケージライブラリのフットプリントを一覧表示する |
| `protean_pcb_from_design` | 原理図のネットから、パッケージライブラリを使って PCB を構築する |
| `protean_pcb_status` | このセッションで構築した基板を報告する |
| `protean_pcb_route` | 基板上でパッド間の接続を、他のネットを避けて配線する |
| `protean_pcb_check` | セッションの基板または指定した文書に対して設計規則チェックを実行する |
| `protean_pcb_render` | PCB 文書を単体の SVG 文書としてレンダリングする |
| `protean_pcb_export` | 基板を正規化 JSON テキストとして返す |
| `protean_diff` | 2 つのリビジョンを比較し、文書の変更と接続性の変更を切り分ける |
| `protean_export` | 設計全体を正規化 JSON テキストとして返す |
| `protean_import` | 開いている設計をエクスポート済み文書で置き換える |
| `protean_undo`, `protean_redo` | 編集履歴を行き来する |

設計はセッションをキーにしてメモリ上に置かれます。Protean はファイルを書きません。`protean_export` と `protean_render` はテキストを返し、agent が自分のファイルシステムツールで保存します。書き込みは常に Harness のサンドボックスポリシーの内側に収まり、ポリシーの外には出ません。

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

座標は 0.01 インチの整数ティックです。整数にすると接続性が正確になります。同じ場所にあるジャンクションと配線の端は同じキーを共有し、調整すべき浮動小数点の許容差がありません。シリアライズは正規化されていて、部品、配線、ジャンクション、ラベルが並べ替えと正規化を受けます。だから同じ回路図からは常に同じバイト列ができ、diff に意味があります。

### 設計を検証する

`examples/nand` と `examples/toggle` は、それぞれワークフロー全体を 1 つのディレクトリにまとめています。原理図、その隣のテストベンチ、そして 1 つのコマンドです。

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

`toggle` の例はクロック回路でも同じことをします。ケースは、出力を自分自身に戻した 74HC74 に対して、1、2、4 番目の立ち上がりエッジ後の Q をアサートします。

回路が期待どおりでなくなると、同じコマンドが非ゼロで終了します。だからこそ、原理図も他の成果物と同じように CI でレビューできます。

形式と、その背景にある判断は [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md) にあります。

## Model Context Protocol

MCP を話すクライアントは、stdio サーバー経由で同じエンジンを使えます：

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

サーバーは `initialize`、`tools/list`、`tools/call` に応答し、1 つのプロセスが 1 つの設計を保持します。

## 開発

ツールチェーンは Node 24 で検証しています。公開される `dist` はプレーンな JavaScript で、Node 22.19 以降で動きます。

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js with rewritten .js imports
npm run typecheck
npm test           # unit tests, run straight from TypeScript
npm run verify     # end-to-end checks against dist, including the MCP channel
npm run check      # all of the above
```

ユニットテストは TypeScript のソースを直接インポートします。Node が型を剥ぎ取るので、編集から結果までの間にビルド手順はありません。テストは `--test-isolation=none` で実行され、ランナーは 1 プロセスのままです。サブプロセスの起動を拒むサンドボックスではこれが必要で、それ以外の環境でも速くなります。

## ロードマップ

- デバイスライブラリ：ベンダーの `.LIB` をシンボルモデルに読み込み、ピンマッピングとプロパティを扱う。
- PCB 作成：現在の規則チェックの上に、インタラクティブなフットプリント配置、ビア、多層配線を載せる。
- レイアウト支援：接続性を踏まえた配置と、他のピンや既存の配線も避ける配線。
- ファームウェア：コンパイラとの往復で、プログラムからシミュレーション中のネットを駆動できるようにする。
- Proteus（Labcenter）スイートへのネイティブブリッジ。ここで描いたシートをあちらで開き、シミュレーションし、製造できるようにする。

## ライセンス

MIT。[LICENSE](LICENSE) を参照。第三者に関する注意書きは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

## DSH 公式リソース

- [DeepSeek Harness リポジトリ](https://github.com/deepseek-ai/deepseek-harness)
- [はじめてのプラグインガイド](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [プラグインのパッケージングとインストール](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)

