# 面向 Node.js 的 Google Cloud Print 替代方案

如果你的 Node.js 后端原先通过 Google Cloud Print 将 PDF 发送到远程打印机，可以把这套流程迁移到 CloudPrint API。后端创建打印任务，CloudPrint Agent 则运行在一台已能使用目标打印机的电脑上，由它负责将任务发送给打印机。

[查看其他语言版本](../README.md)

## 从 Google 云打印迁移需要改哪些地方

Google 云打印于 2021 年 1 月停止提供支持。迁移到 CloudPrint 时，需要更新原有的打印集成，创建新的 API 凭据，并将原来的打印机 ID 换成 CloudPrint 分配的 ID。[Google 的云打印迁移说明](https://support.google.com/chrome/a/answer/9633006?hl=zh-Hans)

## 连接打印机并安装 Node.js SDK

1. 注册或登录 CloudPrint 账号。在一台已经能给目标打印机发送任务的电脑上安装 CloudPrint Agent，将它连接到你的账号，然后确认 CloudPrint 中显示该打印机在线。
2. 使用 Node.js 22.17 或更高版本。在项目目录中安装 SDK。

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. 在 CloudPrint 账号中创建 API 客户端凭据，授予 `printers:read`、`documents:write`、`print_jobs:write` 和 `print_jobs:read` 权限。将客户端密钥保存在服务端。通过 `client.printers.iterate()` 查找目标打印机的 `printerId`。

## 用 Node.js 远程打印 PDF

将下面的示例保存为 `print.mjs`，设置 `CLOUDPRINT_CLIENT_ID` 和 `CLOUDPRINT_CLIENT_SECRET`。先不设置 `CLOUDPRINT_PRINTER_ID`，运行 `node print.mjs` 查看打印机列表。然后将该变量设为选中的 `printerId`，为本次打印设置唯一的 `CLOUDPRINT_PRINT_KEY`，并将待打印的 PDF 以 `document.pdf` 为文件名放到当前工作目录。再次运行 `node print.mjs --send` 即可提交打印任务。

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` 返回查询时的状态，任务此时可能仍在排队。`printed` 表示操作系统的打印后台处理程序已接收文档。

如果提交打印任务超时，请将 `CLOUDPRINT_DOCUMENT_ID` 设为上传后显示的文档 ID。重试时请使用相同的打印机和 `CLOUDPRINT_PRINT_KEY`。打印新的 PDF 时，请先移除 `CLOUDPRINT_DOCUMENT_ID`，再使用新的幂等键。

完整迁移流程和配置细节见 [CloudPrint 迁移指南（英文）](https://cloudprint.me/docs/migration/google-cloud-print/)。也可以查看 [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)。
