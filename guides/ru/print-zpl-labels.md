# Печать ZPL-этикеток из Node.js

С помощью CloudPrint SDK можно отправить этикетку со штрихкодом из приложения на Node.js на удалённый принтер. Сервер передаёт готовые ZPL-команды как RAW-данные через CloudPrint API. CloudPrint Agent отправляет их на принтер с компьютера, на котором этот принтер уже настроен.

[Все руководства и языки](../README.md#zpl-label-printing)

## Как выбрать принтер для ZPL

Создайте аккаунт CloudPrint или войдите в кабинет. Установите CloudPrint Agent на компьютер, с которого уже можно печатать на нужном принтере, и подключите его к аккаунту. Проверьте, что агент и принтер в сети. [Создать аккаунт](https://my.cloudprint.me/?mode=register) · [Скачать CloudPrint Agent](https://cloudprint.me/download-agent/)

Пример отбирает принтеры по данным API. У принтера должен быть профиль с `language: 'zpl'` в `capabilities.languageProfiles`, а `endpoint.rawPassthroughAvailable` должен быть равен `true`.

## Настройте проект Node.js

В проекте на Node.js 22.17 или новее установите пакет.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Создайте API-клиента CloudPrint с правами `printers:read`, `documents:write`, `print_jobs:write` и `print_jobs:read`. Храните секрет API-клиента на сервере.

## Отправьте пробную этикетку со штрихкодом

1. Сохраните пример как `print-zpl.mjs` и задайте `CLOUDPRINT_CLIENT_ID` и `CLOUDPRINT_CLIENT_SECRET`. Запустите `node print-zpl.mjs` без переменной `CLOUDPRINT_PRINTER_ID`, чтобы посмотреть список доступных ZPL-принтеров с поддержкой RAW-печати.
2. Запишите `printerId` выбранного принтера в `CLOUDPRINT_PRINTER_ID`. Задайте уникальный ключ `CLOUDPRINT_PRINT_KEY` для этого задания. Загрузите этикетки подходящего размера и снова выполните `node print-zpl.mjs --send`.

В примере ZPL-макет уже находится в коде. Это этикетка 800 × 400 точек, примерно 100 × 50 мм при 203 dpi, с надписью `CLOUDPRINT DEMO` и штрихкодом Code 128 для `ORDER-1042`. Если у принтера другое разрешение или вы используете этикетки другого размера, скорректируйте размеры и координаты в макете.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Метод `client.printJobs.fromBase64()` передаёт ZPL в Base64 с параметрами `language: 'zpl'` и `base64`. Если принтер не появился в списке, проверьте состояние агента и очереди, профиль ZPL и поддержку RAW-печати.

Сохраните `printJobId` и проверяйте состояние задания через `client.printJobs.get(printJobId)`. Статус `printed` означает, что системная очередь печати приняла задание. Перед тем как запускать печать в работе, распечатайте одну пробную этикетку и проверьте, что штрихкод считывается. Если запрос завершился по тайм-ауту, повторите его с теми же данными и ключом. Для новой печати используйте новый ключ.

[Печать этикеток и штрихкодов](https://cloudprint.me/docs/guides/label-printing/) · [PDF и RAW-языки принтеров](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
