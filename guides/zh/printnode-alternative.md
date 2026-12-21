# 面向 Node.js 的 PrintNode 替代方案

如果你的 Node.js 后端已经通过 PrintNode 发送 PDF，可以把远程打印流程迁移到 CloudPrint。后端调用 CloudPrint API 创建打印任务，再由 CloudPrint Agent 通过一台已能使用目标打印机的电脑把任务送到打印机。

[查看其他语言版本](../README.md#printnode)

## 从 PrintNode 迁移要改什么

- **认证方式**。PrintNode 通过 HTTP Basic 认证传递 API 密钥。迁移后，在 CloudPrint 创建 API 客户端，SDK 会使用 OAuth 2.0 Client Credentials 流程获取访问令牌。
- **打印机 ID**。用 `client.printers.iterate()` 查找并保存 CloudPrint 分配的 `printerId`，替换原来的 PrintNode `printerId`。
- **PDF 数据**。如果现有代码用 `contentType: 'pdf_base64'` 和 `content` 提交 PDF，迁移后调用 `client.printJobs.fromBase64()`，把 Base64 字符串放进 `base64`。[PrintNode API 参考（英文）](https://www.printnode.com/en/docs/api/curl)

先选一台打印机试跑。切换期间，同一个打印任务只交给一个服务处理，避免同一笔订单重复打印。

## 连接打印机并安装 SDK

注册或登录 CloudPrint。在已经可以使用目标打印机的电脑上安装 CloudPrint Agent，将 Agent 关联到账号，然后确认打印机在线。创建 API 客户端并授予 `printers:read`、`documents:write`、`print_jobs:write` 和 `print_jobs:read` 权限。客户端密钥只保存在服务端。

在使用 Node.js 22.17 或更高版本的项目目录中安装 SDK。

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## 用 Node.js 远程打印 PDF

1. 将示例保存为 `print.mjs`，设置 `CLOUDPRINT_CLIENT_ID` 和 `CLOUDPRINT_CLIENT_SECRET`。先不设置 `CLOUDPRINT_PRINTER_ID`，运行 `node print.mjs` 查看打印机列表。
2. 把选中的 `printerId` 填入 `CLOUDPRINT_PRINTER_ID`，并为本次任务设置唯一的幂等键 `CLOUDPRINT_PRINT_KEY`。将一份较小、可直接打印的 `document.pdf` 放在当前工作目录，再次运行 `node print.mjs --send`。示例会在同一次请求中提交文件名和 Base64 数据。

[`print.mjs`](../examples/printnode-alternative/print.mjs)

保存返回的 `printJobId`，用 `client.printJobs.get(printJobId)` 查询状态。刚提交的任务可能仍在等待处理。`printed` 表示操作系统的打印队列已接收任务。如需确认纸张是否实际输出，请在打印机端检查。

如果提交请求超时，使用相同的幂等键和完全相同的参数重试，包括 PDF 内容、文件名和打印机。需要另打一次时，再生成新的幂等键。

[CloudPrint 迁移指南（英文）](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
