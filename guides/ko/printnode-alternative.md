# Node.js에서 쓸 수 있는 PrintNode 대안

Node.js 서버에서 PrintNode로 PDF를 원격 인쇄하고 있다면 CloudPrint API로 전환할 수 있습니다. 서버가 인쇄 작업을 만들면, 대상 프린터로 이미 인쇄할 수 있는 컴퓨터의 CloudPrint Agent가 작업을 받아 프린터로 보냅니다.

[다른 언어로 이 가이드 읽기](../README.md#printnode)

## PrintNode에서 전환할 때 바꿔야 할 것

- **인증** — HTTP Basic 인증에 쓰던 PrintNode API 키를 새 CloudPrint API 클라이언트 인증 정보로 교체합니다. OAuth 2.0 Client Credentials 방식의 토큰 발급은 SDK가 처리합니다.
- **프린터 ID** — 기존 `printerId`를 그대로 쓰지 않습니다. `client.printers.iterate()`로 대상 프린터를 찾아 CloudPrint에서 부여한 `printerId`를 저장합니다.
- **PDF 전송** — PrintNode에 `contentType: 'pdf_base64'`와 `content`를 보냈다면, CloudPrint에서는 `client.printJobs.fromBase64()`를 호출하고 같은 Base64 데이터를 `base64`에 넣습니다. [PrintNode API 문서](https://www.printnode.com/en/docs/api/curl)

먼저 프린터 한 대로 전환을 테스트하세요. 전환 중에도 각 주문의 인쇄 요청은 두 서비스 중 한 곳으로만 보내야 같은 문서가 중복 출력되지 않습니다.

## 프린터 연결 및 Node.js SDK 설치

CloudPrint 계정을 만들거나 로그인합니다. 대상 프린터로 인쇄할 수 있는 컴퓨터에 CloudPrint Agent를 설치하고 계정에 연결합니다. 프린터가 온라인으로 표시되는지 확인한 뒤 API 클라이언트 인증 정보를 만들고 `printers:read`, `documents:write`, `print_jobs:write`, `print_jobs:read` 권한을 부여합니다. 클라이언트 시크릿은 서버에만 보관하세요.

Node.js 22.17 이상을 사용하고 프로젝트 디렉터리에서 SDK를 설치합니다.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Node.js에서 PDF 원격 인쇄하기

1. 아래 예제를 `print.mjs`로 저장하고 `CLOUDPRINT_CLIENT_ID`와 `CLOUDPRINT_CLIENT_SECRET`을 설정합니다. `CLOUDPRINT_PRINTER_ID`를 설정하지 않은 상태로 `node print.mjs`를 실행하면 프린터 목록이 표시됩니다.
2. 선택한 프린터의 `printerId`를 `CLOUDPRINT_PRINTER_ID`로 설정하고, 이번 인쇄 작업에 사용할 고유한 멱등성 키를 `CLOUDPRINT_PRINT_KEY`에 넣습니다. 인쇄할 작은 PDF 파일을 작업 디렉터리에 `document.pdf`로 저장한 뒤 `node print.mjs --send`를 다시 실행합니다. 예제는 파일 이름과 Base64 데이터를 한 번의 요청으로 전송합니다.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

응답으로 받은 `printJobId`를 저장하고 `client.printJobs.get(printJobId)`으로 상태를 확인합니다. 첫 조회 시 작업은 아직 대기 중일 수 있습니다. `printed`는 운영체제의 인쇄 스풀러가 작업을 받았다는 뜻입니다.

작업 생성 요청이 시간 초과됐다면 파일 내용과 이름, 프린터가 모두 같은 경우에만 동일한 키로 재시도합니다. 의도적으로 한 번 더 인쇄하려면 새 키를 사용합니다.

[CloudPrint의 PrintNode 전환 가이드(영문)](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
