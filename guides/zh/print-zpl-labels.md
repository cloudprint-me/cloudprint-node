# 用 Node.js 打印 ZPL 标签

在 Node.js 服务端用 `cloudprint` 打印条码标签时，可以把生成好的 ZPL 指令作为 RAW 数据提交给 CloudPrint API。CloudPrint Agent 会从已配置好目标打印机的电脑把任务转发给该打印机。

[查看其他语言版本](../README.md#zpl-label-printing)

## 确认打印机支持 ZPL 和 RAW 直通

注册或登录 CloudPrint 账号，在能使用目标打印机的电脑上安装 CloudPrint Agent，并将 Agent 绑定到账号。确认 Agent 和打印机都在线。即便是 Zebra（斑马）打印机，也应以 API 返回的能力为准。`capabilities.languageProfiles` 中应有 `language: 'zpl'`，同时 `endpoint.rawPassthroughAvailable` 应为 `true`。

创建 CloudPrint API 客户端，授予 `printers:read`、`documents:write`、`print_jobs:write` 和 `print_jobs:read` 权限。客户端密钥只保存在服务端。在 Node.js 22.17 或更高版本的项目中安装 SDK。

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## 打印一张 Code 128 条码标签

1. 将示例保存为 `print-zpl.mjs`，设置 `CLOUDPRINT_CLIENT_ID` 和 `CLOUDPRINT_CLIENT_SECRET`。先不设置 `CLOUDPRINT_PRINTER_ID`，执行 `node print-zpl.mjs`，列出在线且支持 ZPL 和 RAW 直通的打印机。
2. 将选定的 `printerId` 设为 `CLOUDPRINT_PRINTER_ID`，并为本次任务设置唯一的幂等键 `CLOUDPRINT_PRINT_KEY`。装好标签纸后，再执行 `node print-zpl.mjs --send` 打印一张测试标签。

示例内置 ZPL 模板，会打印 `CLOUDPRINT DEMO` 和内容为 `ORDER-1042` 的 Code 128 条码，无需准备本地 ZPL 文件。模板尺寸为 800 × 400 点，在 203 dpi 下约为 100 × 50 毫米。使用其他尺寸的标签纸或不同分辨率的打印机时，应调整模板尺寸和元素位置。脚本将 ZPL 字节编码为 Base64，再调用 `client.printJobs.fromBase64()`，并传入 `language: 'zpl'` 和 `base64`。

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

如果没有找到目标打印机，请检查 Agent 和打印队列，再确认 ZPL 支持和 RAW 直通。提交任务后保存 `printJobId`，用 `client.printJobs.get(printJobId)` 查询状态。`printed` 表示操作系统的打印队列已接收任务。正式使用前，先检查实际打印效果，并试扫条码。提交超时后重试时，沿用相同的请求内容和幂等键。确实需要再打印一张时，再用新的键。

[标签打印指南（英文）](https://cloudprint.me/docs/guides/label-printing/) · [PDF 和 RAW 打印格式（英文）](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
