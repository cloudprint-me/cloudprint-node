# Альтернатива PrintNode для Node.js

Если ваше приложение на Node.js отправляет PDF на удалённый принтер через PrintNode, этот сценарий можно перенести в CloudPrint. Сервер создаёт задание через CloudPrint API, а CloudPrint Agent на компьютере с доступом к принтеру передаёт задание на печать.

[Все руководства и языки](../README.md#printnode)

## Что заменить при переходе с PrintNode

- **Доступ к API.** Создайте учётные данные API-клиента CloudPrint. Вместо ключа PrintNode в HTTP Basic SDK использует OAuth 2.0 Client Credentials и сам получает токен.
- **Идентификатор принтера.** Вызовите `client.printers.iterate()` и сохраните `printerId` нужного принтера. Старый `printerId` из PrintNode для вызовов CloudPrint не подходит.
- **Отправка PDF.** В PrintNode документ передаётся в `content` с типом `contentType: 'pdf_base64'`. В CloudPrint передайте PDF в Base64 через `base64` при вызове `client.printJobs.fromBase64()`. [Справочник API PrintNode](https://www.printnode.com/en/docs/api/curl)

Начните с одного принтера. Во время перехода отправляйте каждый заказ через один сервис, чтобы не напечатать его дважды.

## Настройте аккаунт и установите SDK

1. Создайте аккаунт CloudPrint или войдите в кабинет. Установите CloudPrint Agent на компьютер, с которого уже можно печатать на нужном принтере. Подключите агент к аккаунту и убедитесь, что принтер отображается в кабинете со статусом `online`. [Создать аккаунт](https://my.cloudprint.me/?mode=register) · [Скачать CloudPrint Agent](https://cloudprint.me/download-agent/)
2. Используйте Node.js 22.17 или новее. Выполните команду в каталоге проекта.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Выдайте API-клиенту права `printers:read`, `documents:write`, `print_jobs:write` и `print_jobs:read`. Храните секрет API-клиента только на сервере.

## Как отправить PDF на печать из Node.js

1. Сохраните пример в файле `print.mjs` и задайте `CLOUDPRINT_CLIENT_ID` и `CLOUDPRINT_CLIENT_SECRET`. Запустите `node print.mjs` без переменной `CLOUDPRINT_PRINTER_ID`, чтобы получить список принтеров.
2. Запишите `printerId` выбранного принтера в `CLOUDPRINT_PRINTER_ID`. Задайте уникальный ключ идемпотентности `CLOUDPRINT_PRINT_KEY` для этого задания. Положите в рабочий каталог небольшой готовый к печати `document.pdf` и снова запустите `node print.mjs --send`.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

SDK передаёт имя PDF и содержимое в Base64 одним запросом. Сохраните полученный `printJobId` и проверяйте статус через `client.printJobs.get(printJobId)`. Сразу после отправки задание может ещё быть в очереди. Статус `printed` означает, что подсистема печати операционной системы приняла задание.

Если запрос завершился по тайм-ауту, повторите его с тем же ключом и теми же данными, включая содержимое PDF, имя файла и принтер. Для новой печати используйте новый ключ.

Подробности переноса и проверки печати приведены в документации. [Руководство по переходу с PrintNode](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
