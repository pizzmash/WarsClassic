# WarsClassic の仕組みと開発手順

[導入ガイドへ戻る](../README.md)

## 動作とプライバシー

対象は `https://shogiwars.heroz.jp/static/webgl/*` のトップフレームです。オンの間だけ、[classic.js](../extension/classic.js) が Unity のレイアウト情報を読み取り、通常検討であることを確認します。[classic.css](../extension/classic.css) が描画領域を 640×960 と同じ比率に整え、Unity のサイズ変更処理が標準配置を選びます。CSS のみで表示を調整するため、入力も Unity が処理します。

拡張から外部への通信、棋譜やアカウント情報の収集、WASM・ゲームメモリの書き換えは行いません。Chrome の追加権限はオン・オフの保存用の `storage` だけです。

### 対応ビルドと保守

v1.0.2 は次の 2 ビルドで検証しました。実行時には WASM のロードに介入せず、フィールド配置が 1 組だけ一致し、型名、生存状態、相互参照を確認できたときに限って適用します。配置が変わる更新には再検証が必要です。

| 確認した項目 | 2026-12-22 | 2026-12-24 |
| --- | ---: | ---: |
| WASM SHA-256 の先頭 16 桁 | `72823b8b10282aeb` | `c6d8ec7ae70a17cf` |
| フィールドオフセット表の線形メモリ位置 | 6684992 | 6688736 |
| AnalysisLayout の型セルの線形メモリ位置 | 6797592 | 6801440 |
| AnalysisLayout の型番号 | 3573 | 3580 |
| AnalysisLayout.started / applied のバイト位置 | +314 / +260 | +416 / +264 |
| AnalysisController.isMateMode のバイト位置 | +112 | +116 |
| AnalysisLayout.Apply / ApplyStandard の WASM 関数番号 | 31041 / 31045 | 31296 / 31300 |
| 標準解像度を初期化する WASM 関数番号 | 31076 | 31340 |

12月24日版では v1.0.1 の確認先に有効なフィールド表の行がなく、通常検討でも `unsupported` となることを再現しました。両版とも AnalysisLayout.Apply は画面比率に応じた ScreenLayout.Current を読み、Tall=0、Standard=1、Wide=2 から選択します。標準の基準解像度は 640×960 です。

更新時は [classic.js](../extension/classic.js) の各フィールド番号・位置をメタデータと照合します。AnalysisLayout の静的 instance と OnApplied から AnalysisObjectOperation、BoardPlayback、AnalysisController をたどれること、通常検討で isMateMode が 0、詰めバト検討で 1 になること、表示切替後のレイアウトを確認します。

## 開発と検証

`extension/` が実行用ソースです。利用時のビルドや npm の導入は不要です。

- `npm test` で Node.js 20 以降の単体テストを実行します。
- `npm run package` で Python 3 を使い、`dist/WarsClassic-1.0.2.zip` を作成して全ファイルを照合します。
- ブラウザ試験とアイコンの再生成には、開発用の Playwright と Chromium が必要です。`npm ci`、`npx playwright install chromium` で準備できます。アイコンの再生成は `npm run icons` です。

任意のオフライン統合試験には別途、対応ビルドの展開済み production.wasm、production.loader.js、production.framework.js、production.data を用意してください。末尾が .gz の場合も中身は展開済みである必要があります。

```sh
WT_INPUT_DIR=/path/to/local/files npm run test:unity
```

配布 ZIP を展開したフォルダーを試す場合は `WC_EXTENSION_DIR` も指定します。

[試験スクリプト](../scripts/verify-unity.js) は 4 ファイルの SHA-256 を照合し、ビルドごとに確認した試験用 Table 番号と文字列セルを選びます。一時プロファイルの Chromium に拡張を読み込みます。外部通信を遮断し、合成 HTML と架空の 2 手の棋譜で通常検討の表示、手送りと巻き戻し、オン・オフ、リサイズ、ホームへの復帰、詰めバト検討の除外を確認します。シーン遷移のための Unity 関数呼び出しは試験専用です。スクリーンショットは Git 管理外の `analysis/runs/` に保存します。実サービスへのログインや実際の対局履歴を使った試験は行っていません。
