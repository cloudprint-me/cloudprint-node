# Альтернатива Google Cloud Print для Node.js

Если ваше приложение на Node.js отправляло документы на удалённый принтер через Google Cloud Print, этот сценарий можно перенести в CloudPrint. Сервер создаёт задание через API, а CloudPrint Agent на компьютере, с которого уже доступен принтер, передаёт задание на печать.

[Читать на другом языке](../README.md)

## Что меняется при переходе

Google прекратил поддержку сервиса «Google Виртуальный принтер» в январе 2021 года. При переходе на CloudPrint обновите код отправки заданий, создайте новые учётные данные API и замените прежние идентификаторы принтеров на `printerId` из CloudPrint. [Справка Google](https://support.google.com/chrome/a/answer/9633006?hl=ru)

## Подключите принтер и установите SDK

1. Создайте аккаунт CloudPrint или войдите в свой кабинет. Установите CloudPrint Agent на компьютер, с которого уже можно печатать на нужном принтере. Подключите агент к аккаунту и убедитесь, что принтер отображается в кабинете со статусом `online`. [Создать аккаунт](https://my.cloudprint.me/?mode=register) · [Скачать CloudPrint Agent](https://cloudprint.me/download-agent/)
2. Используйте Node.js 22.17 или новее. Выполните команду в каталоге проекта.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Создайте учётные данные API-клиента с правами `printers:read`, `documents:write`, `print_jobs:write` и `print_jobs:read`. Храните секрет API-клиента на сервере.

## Как напечатать PDF из Node.js на удалённом принтере

1. Сохраните пример в файле `print.mjs` и задайте переменные `CLOUDPRINT_CLIENT_ID` и `CLOUDPRINT_CLIENT_SECRET`. Запустите `node print.mjs` без `CLOUDPRINT_PRINTER_ID`, чтобы получить список принтеров.
2. Запишите `printerId` выбранного принтера в `CLOUDPRINT_PRINTER_ID`. Задайте уникальный ключ `CLOUDPRINT_PRINT_KEY` для этого задания и положите готовый к печати файл `document.pdf` в рабочий каталог. Снова запустите `node print.mjs --send`, чтобы отправить PDF на печать.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

Метод `client.printJobs.get(printJobId)` возвращает текущий статус. Сразу после отправки задание может ещё быть в очереди. Статус `printed` означает, что подсистема печати операционной системы приняла задание.

Если ответ на отправку задания не пришёл вовремя, укажите в `CLOUDPRINT_DOCUMENT_ID` идентификатор, который вывел скрипт после загрузки. Повторите отправку на тот же принтер с прежним `CLOUDPRINT_PRINT_KEY`. Для нового PDF удалите переменную `CLOUDPRINT_DOCUMENT_ID` и задайте новый ключ.

Подробные шаги перехода и настройки описаны в документации. [Руководство по переходу на CloudPrint](https://cloudprint.me/docs/migration/google-cloud-print/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
