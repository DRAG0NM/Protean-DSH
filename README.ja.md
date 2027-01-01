<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — データとしての回路設計" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>日本語</b> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="バージョン 0.12.0" src="https://img.shields.io/badge/version-0.12.0-3f8f63?style=flat-square&labelColor=09130f">
  <img alt="DeepSeek Harness 0.2.2-rc.5 | 0.3.0-rc.4 | 0.4.0-rc.2" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5%20%7C%200.3.0--rc.4%20%7C%200.4.0--rc.2-173127?style=flat-square&labelColor=09130f">
  <img alt="node 22.19 以上" src="https://img.shields.io/badge/node-%E2%89%A522.19-173127?style=flat-square&labelColor=09130f">
  <img alt="42 個のツール" src="https://img.shields.io/badge/42-tools-a2843f?style=flat-square&labelColor=09130f">
  <img alt="ライセンス MIT" src="https://img.shields.io/badge/license-MIT-173127?style=flat-square&labelColor=09130f">
</p>

# Protean

エージェントはデータシートを読めても、GUI の回路図エディタを操作することはできません。従来の EDA は回路をピクセルとバイナリのプロジェクトファイルの内側に閉じ込めるため、エージェントは接続性を検査することも、リビジョンを diff することも、ネットリストが図面と一致することを証明することもできません。

**Protean は回路全体を正規化され diff 可能な JSON に変えます**——整数 tick、シンボルライブラリ、配線、ジャンクション、ラベル。この単一の真実の源から、**42 個の決定的なツール**がネットリスト、ERC、エンジニアリングレビュー、BOM、4 値およびクロック同期シミュレーション、スルーホール配線を備えた 2 層 PCB、そして Proteus 9 で検証済みの OrCAD EDIF 2.0.0 と ADI スクリプトを導出します。裏付けは **448 件の単体テスト**、**52 件のエンドツーエンドのスモークチェック**、**6 件の実行可能な回路サンプル**です。

## 主な機能

- **唯一の真実の源。** ネットリスト、ERC、BOM、SVG、リビジョン diff、EDIF 書き出しは、すべて同じ正規化 JSON 文書の純粋関数です。
- **厳密な整数ジオメトリ。** 座標は 0.01 インチの整数 tick 格子に載るため、点の同一性は決定的な文字列キーになり、同じ設計は毎回バイト単位で一致して直列化されます。
- **製造前のエンジニアリング検査。** 厳格な ERC が未接続ピン、出力の衝突、ラベルと電源の衝突を捕らえ、設計レビューがデカップリング、LED 電流制限、浮いた入力、未使用ピンを確認します。
- **4 値とクロック同期の検証。** `0/1/X/Z` 論理を評価し、`74HC74/161/595` の離散クロックエッジをサンプリングし、リポジトリに含まれる 6 件のテストベンチサンプルで CI をゲートします。
- **閉ループの 2 層 PCB。** メッキ穴付きスルーホールパッド、厳密な幾何 DRC、ビア対応 A* と最小全域木配線、`ratsnest` の完全性チェック（`counter` は 26 本のトラックで 0 DRC エラー、未配線 0）——しかも履歴は回路図とは別のスタックです。
- **本物の Proteus 9 相互運用。** OrCAD 9.2 のグラフィカル EDIF 2.0.0 と ADI モデル割り当てスクリプトを書き出し、Proteus 9 Professional で直接検証済みです。

## もう少し詳しく

<table width="100%">
  <tr>
    <td width="50%"><img src="docs/images/showcase/counter-schematic.svg" alt="examples/counter から renderSvg で描画したカウンタ回路図"><br><sub><b>カウンタ — 回路図。</b> <code>renderSvg</code> が <code>examples/counter</code> から生成したエンジン描画：74HC74 と 74HC86 が 1 対の電源を共有。</sub></td>
    <td width="50%"><img src="docs/images/showcase/counter-pcb.svg" alt="pcbFromDesign で読み込み、routeAllPcb で配線したカウンタ PCB"><br><sub><b>カウンタ — PCB。</b> <code>pcbFromDesign</code> で読み込み、<code>routeAllPcb</code> で配線し、<code>checkPcb</code> で検査：26 本のトラック、DRC エラー 0、未配線接続 0。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/showcase/decoder-schematic.svg" alt="examples/decoder から renderSvg で描画した 74HC138 デコーダ回路図"><br><sub><b>デコーダ — 回路図。</b> <code>renderSvg</code> が <code>examples/decoder</code> から生成したエンジン描画：74HC138 の 3-8 デコーダで、すべてのイネーブル経路を含む。</sub></td>
    <td width="50%"><img src="docs/images/proteus-majority.png" alt="majority の設計を Proteus 9 Professional に読み込んでシミュレーションした様子"><br><sub><b>マジョリティ — Proteus 9 実機読み込み。</b><code>examples/majority</code> を ADI スクリプト付きで Proteus 9 Professional に読み込み：<code>Y = AB + AC + BC</code>。</sub></td>
  </tr>
</table>

ショーケースの SVG はすべて `npm run showcase` で再生成されるエンジン出力そのもので、Proteus のパネルは Proteus 9 Professional の実機実行のキャプチャです。視覚規約は [docs/design-language.md](docs/design-language.md) にあります。

## クイックスタート

リポジトリを複製し、バンドルをビルドして DeepSeek Harness に登録します：

```sh
git clone https://github.com/DRAG0NM/Protean-DSH.git
cd Protean-DSH
npm ci
npm run build
dsh plugin add .
```

GitHub リポジトリは `Protean-DSH`、npm パッケージ名は `@drag0nm/protean` です。

プロファイル（`dsh web` またはデスクトップアプリ）を再起動すると、Host がビルド済みのプラグインを読み込みます。次のセッションで全 `protean_*` ツールが現れます。

パッケージは `dsh.bundle.patch` を宣言しているため、`dsh plugin add` はそれをバンドルとして扱います。DeepSeek Harness `0.2.2-rc.5`、`0.3.0-rc.4`、`0.4.0-rc.2` に対応し（ツールは `host: 'independent'` を宣言してクロスホスト呼び出しに対応）、`0.3.0-rc.4` および `0.4.0-rc.2` ホスト自体は Node `^24.22.3 || >=26.13.1` を要求します。`@deepseek-ai/cordis` と `@deepseek-ai/dsh-tools` は意図的に `peerDependencies` に置かれ、2 つ目の物理コピーが実行中の Harness レジストリを覆い隠さないようにしています。

## ツール

42 個のツールは 6 つの段階で完全なハードウェア設計フローをカバーします。各コマンドは下のリファレンスを展開して参照してください。

| 段階 | 主要な成果物 | 範囲 |
|---|---|---|
| **作図** | 正規化された回路図と可逆編集 | 13 ツール——シンボル、部品、配線、ジャンクション、ラベル、undo/redo |
| **解析** | 検証済みネットリスト、規則、BOM、diff | 6 ツール——ネットリスト、ERC、BOM、エンジニアリングレビュー、ダイジェスト、リビジョン diff |
| **シミュレーション** | 論理真理値表とクロック波形 | 3 ツール——組合せ評価、クロックサンプリング、テストベンチ |
| **レイアウト** | 重なりのない配置と直交配線 | 3 ツール——グリッド配置、1 本の配線、障害物回避の一括配線 |
| **PCB** | 2 層基板の配線、DRC、飛び線 | 12 ツール——読み込み、状態、DRC、飛び線、移動、回転、配線、描画、書き出し、undo/redo |
| **受け渡し** | 単体 SVG、JSON、EDIF、ADI テキスト | 5 ツール——SVG、正規化 JSON、EDIF 2.0.0、ADI スクリプト、インポート |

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

設計はセッションをキーにメモリ上に保持されます。Protean はディスクへ書き込みません。`protean_export`、`protean_pcb_export`、`protean_render`、`protean_pcb_render`、`protean_export_edif`、`protean_export_adi` はテキストを返し、エージェントが Harness のサンドボックス方針の下で自身のファイルシステムツールを使って書き出します。

## 設計の不変条件と信頼境界

- **暗黙のファイル I/O なし。** エンジンとツールの関数はデータを返し、パスを開いたり書き込んだり削除したりするものはありません。ディスクへの書き込みは、呼び出し側が返されたテキストを明示的に保存したときにだけ起こります。
- **Harness のコピーは契約上 1 つ。** peer 依存により 2 つ目の `@deepseek-ai/dsh-tools` がツリーに入らず、Harness のツールレジストリは統一されたままです。
- **未知のネットは保守的に扱う。** ネットが宣言されていないパッドやトラックは、DRC と配線で常に障害となる銅箔として扱い、隣接する銅箔と同じネットだと仮定しません。
- **テストベンチは厳密に照合する。** 対象ネットが存在しなければ `(missing)` を報告してケースを失敗させ、黙って `Z` として解決することはありません。
- **決定的なデジタル範囲。** モデル化されたデジタル部品は決定的な 4 値レベルを返し、モデルがないアナログ／混合信号デバイスは推測せずに `unsupported-part` として明示的にフラグを立てます。
- **探索には上限がある。** 配線は基板の輪郭の内側に留まり、銅箔違反の経路を返す代わりに `maxNodes` の格子予算（既定 250,000）で穏当に停止します。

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

座標は 0.01 インチの整数 tick なので接続性は厳密で、正規化された直列化は同じ設計に対して同じバイト列を生みます。アーキテクチャの決定は [docs/design.md](docs/design.md) にあります。

### 設計を検証する

リポジトリに含まれる 6 件のサンプルはそれぞれ、回路図 JSON、テストベンチの期待値、バイト単位で一致する Proteus EDIF と ADI の書き出しという完全なワークフローを 1 つにまとめています：

| サンプル | 内容 |
|---|---|
| `nand` | 2 つのロジック状態で駆動される 74HC00 NAND ゲート 1 個。真理値表を検証 |
| `toggle` | 出力を自分自身に戻した 74HC74。1、2、4 回目の立ち上がりエッジ後の Q を検証 |
| `majority` | Proteus シミュレータのプリミティブで組んだ教科書どおりの NAND のみの `Y = AB + AC + BC` |
| `half-adder` | 74HC08 と 74HC86。真理値表全体を網羅 |
| `counter` | 1 対の電源を共有する 74HC74 と 74HC86。電源チェックと 4 回の立ち上がりエッジ |
| `decoder` | 74HC138。3-8 の完全な真理値表と 3 本の禁止経路 |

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

`npm run verify:design` は全サンプルのテストベンチを実行し、不一致なら非ゼロで終了します。`npm run verify:edif` は収録された `design.edf` と `design.adi` がエンジンとバイト単位で一致することを確認します。`npm run verify:pack` は `npm pack --dry-run` を調べ、必要なリリースファイルが揃い、ソースや一時ファイルの漏れがないことを確認します。`npm run showcase` はカウンタ回路図、配線済みカウンタ PCB、デコーダ回路図を描画し、DRC エラーや未配線接続があれば中止します。

## Proteus でシートを開く

Protean は OrCAD Capture 9.2 方言のグラフィカル EDIF 2.0.0（Proteus の `File > Import ECAD Files`）を書き出し、シンボル、配置、配線、ネットリストを運んで Proteus 内蔵のネットリスト照合に供します。

`design.edf` に加えて、`protean_export_adi` は ASCII Data Import スクリプト（`design.adi`）を生成し、デバイス名で対応する Proteus プリミティブモデルを割り当てます：

1. `File > Import ECAD Files` → `design.edf` を選び、**Continue** をクリック。
2. ECAD Importer タブを閉じ、プロジェクトを引き渡す。
3. `Tools > ASCII Data Import Tool` → `design.adi` を選ぶ。
4. シミュレーションを開始（**F12**）。`LOGICSTATE` をクリックすると切り替わる。

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# または、エージェントセッションから protean_export_edif と protean_export_adi を呼び、
# 返されたテキストを design.edf と design.adi として保存する
```

プリミティブゲートと対話的な刺激（`LOGICSTATE`、`LOGICPROBE`、`NOT`、`AND_2`、`OR_2`、`NAND_2`、`NOR_2`、`XOR_2`、`AND_3`、`OR_3`、`NAND_3`、`NOR_3`）はそのまま読み込んでシミュレーションできます。74HC シリーズの部品は完全なシンボルとネットリストを書き出すので、Proteus が必要に応じて実デバイスモデルを割り当てられます。

読み込み時のネットリスト再構築を保つレイアウト規則は 2 つあります：各ピンは 1 本の配線だけを持ち（ファンアウトは配線の途中に T 字ジャンクションで取る）、配線はシンボルの本体の外側に留めます。6 件のサンプルはすべて、`npm run verify:edif` でバイト単位に検証済みの `design.edf` と `design.adi` を同梱しています。

## 設定と Model Context Protocol

MCP を話すクライアントは、stdio 経由で同じ 42 ツールのエンジンを実行できます：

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

サーバは `initialize`、`tools/list`、`tools/call` を実装し、プロセスごとに 1 つの設計セッションを保持します。

## 開発

Node 24 で検証済みです。コンパイル済みの `dist` は素の JavaScript で、Node 22.19 以上を対象としています。

```sh
npm ci
npm run build         # tsc: src/*.ts -> dist/*.js（.js インポートを書き換え）
npm run typecheck
npm test              # TypeScript から直接実行する 448 件の単体テスト
npm run verify        # MCP を含む dist 上の 52 件のエンドツーエンドチェック
npm run verify:design # 6 件すべてのサンプルテストベンチ
npm run verify:edif   # 6 件すべての EDIF/ADI 書き出しをエンジンと照合
npm run verify:pack   # npm tarball の内容を検証
npm run check:readmes # 6 つの README が 42 ツールと一致するか検証
npm run examples      # サンプルの JSON、EDF、ADI を再生成
npm run showcase      # README のエンジン描画ショーケース SVG を再生成
npm run check         # typecheck、テスト、ビルド、スモーク、6 サンプルすべて
```

単体テストは Node の型剥がしで TypeScript ソースを直接インポートし、`--test-isolation=none` で実行するため、ビルド工程なしで単一プロセスのサンドボックス内でも問題なく動きます。パッケージ化とリリースの詳細は [docs/publishing.md](docs/publishing.md) にあります。

## ロードマップ

今後の進化はベンダーの `.LIB` デバイス読み込み、明示的な no-connect ピン意味論、製造レイヤーの書き出し、逆方向の EDIF 読み込みに焦点を当てています。計画中のマイルストーンと技術的な境界は [docs/roadmap.md](docs/roadmap.md) を参照してください。

## DRAG0NM の他のプロジェクト

- [Pare-DSH](https://github.com/DRAG0NM/Pare-DSH) —— Pare の読み取り専用 AI ディスク調査と、承認を挟む元に戻せる隔離クリーンアップを DSH に組み込む DeepSeek Harness プラグイン。
- [Bridge-DSH](https://github.com/DRAG0NM/Bridge-DSH) —— DeepSeek Harness（Web 版・デスクトップ版）向けの可視化された委譲コントロールパネルと、TLS 証明書ピン留めによる MCP ブリッジ。
- [Matlab-DSH](https://github.com/DRAG0NM/Matlab-DSH) —— DeepSeek Harness から MATLAB / GNU Octave をローカルで実行するか、サインイン済みの MATLAB Online セッションを操作。
- [astro-theme-interleaf](https://github.com/DRAG0NM/astro-theme-interleaf) —— 静かな読書体験、洗練されたタイポグラフィ、控えめな和の美学を重視した Astro 製の多言語ブログテーマ。
- [Pare](https://github.com/DRAG0NM/Pare) —— Windows 向けの独立デスクトップ版と CLI を備えた AI ディスク調査ツール。レビュー可能なクリーンアップ計画と元に戻せる隔離を提供。
- [heartwork](https://github.com/DRAG0NM/heartwork) —— 個人のベースラインと比較するローカルファーストの健康キャンバス。エビデンスに基づくゲート付き AI コーチを内蔵。
- [SiteMind](https://github.com/DRAG0NM/SiteMind) —— 施設・資産向けの認知型マルチエージェント。マニュアル、SOP、料金表、作業指示書を来歴付きの意思決定に変換。

## ライセンス

MIT。[LICENSE](LICENSE) を参照。第三者に関する記述は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

## DSH 公式リソース

- [DeepSeek Harness リポジトリ](https://github.com/deepseek-ai/deepseek-harness)
- [最初のプラグインガイド](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [プラグインのパッケージ化とインストール](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
