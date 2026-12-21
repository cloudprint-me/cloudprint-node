# Node.js から ZPL ラベルを印刷する方法

Node.js サーバーからバーコードラベルを印刷するには、作成済みの ZPL コマンドを CloudPrint API に RAW データとして送ります。対象のプリンターで印刷できる端末に CloudPrint Agent を入れておくと、その端末からプリンターにコマンドが渡ります。

[ほかの言語で読む](../README.md#zpl-label-printing)

## ZPL 対応プリンターを準備する

CloudPrint アカウントを作成し、CloudPrint Agent をインストールしてアカウントに接続します。Agent とプリンターがともにオンラインであることを確認してください。Zebra 製などのラベルプリンターでも、機種名だけで判断せず、CloudPrint API の `capabilities.languageProfiles` に ZPL（`zpl`）が含まれ、`endpoint.rawPassthroughAvailable` が `true` になっていることを確認します。

サーバーには Node.js 22.17 以降が必要です。次のコマンドで SDK をインストールします。

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

`printers:read`、`documents:write`、`print_jobs:write`、`print_jobs:read` の権限で CloudPrint の API クライアントを作成します。クライアントシークレットはサーバー側で管理してください。

## Code 128 付きのテストラベルを印刷する

1. 下のコードを `print-zpl.mjs` として保存し、環境変数 `CLOUDPRINT_CLIENT_ID` と `CLOUDPRINT_CLIENT_SECRET` を設定します。
2. `CLOUDPRINT_PRINTER_ID` を設定せずに `node print-zpl.mjs` を実行します。オンラインで、ZPL と RAW パススルーに対応しているプリンターが一覧に表示されます。
3. 使うプリンターの `printerId` を `CLOUDPRINT_PRINTER_ID` に設定します。今回の印刷に固有の冪等性キーを `CLOUDPRINT_PRINT_KEY` に設定し、`node print-zpl.mjs --send` をもう一度実行してテストラベルを 1 枚送ります。

サンプルの ZPL はコードに含まれているので、別途ファイルを用意する必要はありません。`CLOUDPRINT DEMO` の文字と `ORDER-1042` の Code 128 バーコードを印刷します。サイズは 800 × 400 ドットで、203 dpi では約 100 × 50 mm です。このサイズのラベル用紙をセットし、用紙サイズや解像度が異なる場合は ZPL の寸法と配置を調整してください。

`client.printJobs.fromBase64()` には ZPL のバイト列を Base64 に変換して渡し、`language: 'zpl'` と `base64` を指定します。

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

## 印刷結果を確認する

返ってきた `printJobId` を保存し、`client.printJobs.get(printJobId)` で状態を確認します。`printed` は OS の印刷スプーラーがジョブを受け付けた状態です。本番に組み込む前に、実際にラベルが 1 枚出力され、バーコードを読み取れることを確かめてください。

プリンターが一覧に出ない場合は、Agent の接続状態と印刷キューに加え、ZPL プロファイルと RAW パススルーの設定を確認します。送信がタイムアウトした場合は同じデータと同じキーで再試行し、意図して追加印刷する場合だけ新しいキーを使います。

- [CloudPrint でのラベル印刷（英語）](https://cloudprint.me/docs/guides/label-printing/)
- [CloudPrint で使える印刷形式（英語）](https://cloudprint.me/docs/guides/print-formats/)
- [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
