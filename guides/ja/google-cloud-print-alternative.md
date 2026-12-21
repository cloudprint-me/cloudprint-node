# Google Cloud Print の代替手段 — Node.js から PDF を印刷する方法

Google Cloud Print（Google クラウド プリント）を使って Node.js のバックエンドから離れた場所にあるプリンターに PDF を送っていた場合は、CloudPrint API に移行できます。サーバーが印刷ジョブを作成し、プリンターに接続できるコンピューター上の CloudPrint Agent がそのジョブをプリンターに渡します。

[ほかの言語で読む](../README.md)

## Google Cloud Print からの移行で変わること

Google Cloud Print は 2021 年 1 月にサポートを終了しました。移行するには、印刷処理を CloudPrint API に合わせて変更し、API の認証情報を新しく作成します。アプリケーションに保存しているプリンター ID も CloudPrint の ID に置き換えます。[Google の移行ガイド](https://support.google.com/chrome/a/answer/9633006?hl=ja)

## プリンターを接続して Node.js SDK をインストールする

1. CloudPrint のアカウントを作成します。すでにアカウントがあればログインしてください。対象のプリンターで印刷できるコンピューターに CloudPrint Agent をインストールし、アカウントと接続します。CloudPrint の管理画面で、プリンターがオンラインになっていることを確認します。
2. Node.js 22.17 以降を使います。プロジェクトのディレクトリで次のコマンドを実行します。

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. CloudPrint の管理画面で API の認証情報を作成し、`printers:read`、`documents:write`、`print_jobs:write`、`print_jobs:read` のスコープを付与します。クライアントシークレットはサーバー側で管理してください。`client.printers.iterate()` で対象のプリンターの `printerId` を確認できます。

## Node.js からリモートプリンターに PDF を送る

以下のサンプルを `print.mjs` として保存し、環境変数 `CLOUDPRINT_CLIENT_ID` と `CLOUDPRINT_CLIENT_SECRET` を設定します。`CLOUDPRINT_PRINTER_ID` を設定せずに `node print.mjs` を実行すると、プリンターの一覧が表示されます。

一覧から対象の `printerId` を選び、`CLOUDPRINT_PRINTER_ID` に設定します。印刷用の PDF を作業ディレクトリに `document.pdf` として保存し、この印刷ジョブ専用の冪等性キーを `CLOUDPRINT_PRINT_KEY` に設定します。もう一度 `node print.mjs --send` を実行すると、PDF が送信されます。

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` で取得できるのは、その時点でのジョブの状態です。送信直後はキューで待機していることがあります。`printed` は、OS の印刷スプーラーが文書を受け付けたことを示します。

ジョブの送信がタイムアウトした場合は、アップロード後に表示された文書 ID を `CLOUDPRINT_DOCUMENT_ID` に設定します。同じプリンターと同じ `CLOUDPRINT_PRINT_KEY` で再試行してください。新しい PDF を印刷する場合は、`CLOUDPRINT_DOCUMENT_ID` を解除し、新しいキーを使ってください。

移行の手順や設定の詳細は、[CloudPrint の移行ガイド（英語）](https://cloudprint.me/docs/migration/google-cloud-print/)と [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)を参照してください。
