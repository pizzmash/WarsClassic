# WarsClassic

将棋ウォーズ WebGL 版の**通常棋譜の検討画面だけ**を、旧 UI に近い縦型配置で表示する非公式の Chrome 拡張です。ゲーム側の新旧 UI 設定にかかわらず使えます。WarsTracker は不要です。

## 導入

1. Chrome 120 以降で `chrome://extensions/` を開き、「デベロッパー モード」をオンにします。
2. 「パッケージ化されていない拡張機能を読み込む」で、このリポジトリの [extension](extension) フォルダーを選びます。配布 ZIP を使う場合は、展開して `manifest.json` が入っているフォルダーを選びます。
3. 将棋ウォーズのゲーム画面を一度再読み込みして、通常の棋譜を検討画面で開きます。

初期設定はオンです。拡張のアイコンをクリックし、「検討画面を旧配置にする」をオフにすると、開いている画面のまま本来の配置に戻ります。設定はこの Chrome プロファイルで保存されます。拡張自体をアンインストール・無効化した場合は、すでに開いているタブを再読み込みしてください。

## 表示の範囲

- 盤の下に棋譜操作ボタンを置く、縦横比 3:2 の配置です。画面に収まる最大サイズで中央に表示し、余った領域には余白ができます。
- ホーム、設定、対局中、詰めバトとその検討画面は対象外です。通常検討を離れると CSS の適用を解除します。
- 現行版の Unity に残る標準配置を使用します。新設されたヘッダーや解析メニューなど、旧版と異なる部分は残ります。更新前のプログラムや画像データは同梱していません。

## 動作とプライバシー

対象は `https://shogiwars.heroz.jp/static/webgl/*` のトップフレームです。オンの間だけ、[classic.js](extension/classic.js) が Unity のレイアウト情報を読み取り、通常検討であることを確認します。[classic.css](extension/classic.css) が描画領域を 640×960 と同じ比率に整え、Unity のサイズ変更処理が標準配置を選びます。CSS のみで表示を調整するため、入力も Unity が処理します。

拡張から外部への通信、棋譜やアカウント情報の収集、WASM・ゲームメモリの書き換えは行いません。Chrome の追加権限はオン・オフの保存用の `storage` だけです。

### 対応ビルドと保守

手元の WASM `72823b8b10282aeb99fa1e4e2d2341100d2d1c65b7cac95e6924abbb6a429f8f` で確認しました。実行時は WASM のロードに介入せず、型名、フィールド配置、オブジェクトの生存と相互参照を照合します。判断できない場合は通常表示を維持します。ゲーム更新で動作しなくなった場合は、拡張のポップアップの状態を確認してください。

- 検討専用の AnalysisLayout.Apply（WASM 関数 31041）は ScreenLayout.Current を読み、Tall=0、Standard=1、Wide=2 から選択します。対局用の ShogiLayout と設定の参照方法が異なります。標準の基準解像度は AnalysisLayout の静的初期化（関数 31076）で確認しました。
- 線形メモリの型セル 6797592 とフィールドオフセット表 6684992 はビルド依存です。AnalysisLayout の静的 instance と OnApplied から AnalysisObjectOperation、BoardPlayback、AnalysisController をたどり、isMateMode が 0 のときだけ適用します。更新時は各参照、クラス名、オフセット、レイアウト選択を再確認してください。

## 開発と検証

`extension/` が実行用ソースです。利用時のビルドや npm の導入は不要です。

- `npm test` で Node.js 20 以降の単体テストを実行します。
- `npm run package` で Python 3 を使い、`dist/WarsClassic-1.0.0.zip` を作成して全ファイルを照合します。
- ブラウザ試験とアイコンの再生成には、開発用の Playwright と Chromium が必要です。`npm ci`、`npx playwright install chromium` で準備できます。アイコンの再生成は `npm run icons` です。

任意のオフライン統合試験には別途、対応ビルドの展開済み production.wasm、production.loader.js、production.framework.js、production.data を用意してください。末尾が .gz の場合も中身は展開済みである必要があります。

```sh
WT_INPUT_DIR=/path/to/local/files npm run test:unity
```

[試験スクリプト](scripts/verify-unity.js) は 4 ファイルの SHA-256 を照合し、一時プロファイルの Chromium に拡張を読み込みます。外部通信を遮断し、合成 HTML と架空の 2 手の棋譜で通常検討の表示、手送りと巻き戻し、オン・オフ、リサイズ、ホームへの復帰、詰めバト検討の除外を確認します。シーン遷移のための Unity 関数呼び出しは試験専用です。スクリーンショットは Git 管理外の `analysis/runs/` に保存します。実サービスへのログインや実際の対局履歴を使った試験は行っていません。
