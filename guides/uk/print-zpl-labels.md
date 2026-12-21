# Як друкувати етикетки ZPL з Node.js

Серверний застосунок на Node.js надсилає готові команди ZPL до CloudPrint API у форматі RAW. CloudPrint Agent передає команди принтеру етикеток із комп’ютера, з якого вже можна друкувати на цьому пристрої.

[Читати іншою мовою](../README.md#zpl-label-printing)

## Підготуйте принтер і встановіть SDK

Створіть обліковий запис CloudPrint, установіть CloudPrint Agent на комп’ютері з доступом до принтера й під’єднайте агент до облікового запису. Перевірте, чи агент і принтер у мережі. Підтримка ZPL залежить від моделі й налаштувань черги друку. У даних принтера перевірте дві ознаки. У `capabilities.languageProfiles` має бути профіль із `language: 'zpl'`, а `endpoint.rawPassthroughAvailable` має дорівнювати `true`.

Установіть пакет у проєкті з Node.js 22.17 або новішою версією.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Створіть облікові дані API-клієнта з дозволами `printers:read`, `documents:write`, `print_jobs:write` і `print_jobs:read`. Секрет клієнта зберігайте на сервері.

## Надрукуйте тестову етикетку зі штрихкодом

1. Збережіть приклад як `print-zpl.mjs` і задайте `CLOUDPRINT_CLIENT_ID` та `CLOUDPRINT_CLIENT_SECRET`. Запустіть `node print-zpl.mjs` без змінної `CLOUDPRINT_PRINTER_ID`. Скрипт покаже доступні принтери з підтримкою ZPL і прямого передавання RAW.
2. Запишіть `printerId` вибраного принтера у `CLOUDPRINT_PRINTER_ID` і задайте унікальний ключ ідемпотентності `CLOUDPRINT_PRINT_KEY` для цього завдання. Завантажте етикетки відповідного розміру й знову запустіть `node print-zpl.mjs --send`.

Шаблон уже є в коді. Він друкує текст `CLOUDPRINT DEMO` і штрихкод Code 128 зі значенням `ORDER-1042`. Розмір макета становить 800 × 400 точок, тобто приблизно 100 × 50 мм за роздільної здатності 203 dpi. Для інших розмірів етикетки або іншої роздільної здатності змініть розміри макета й координати полів у командах ZPL. Метод `client.printJobs.fromBase64()` передає байти ZPL у кодуванні Base64 з параметрами `language: 'zpl'` і `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Збережіть отриманий `printJobId` і перевірте стан завдання через `client.printJobs.get(printJobId)`. Статус `printed` означає, що черга друку операційної системи прийняла завдання. Перед запуском у роботу перевірте надруковану етикетку й зчитайте штрихкод сканером.

Якщо принтер не з’явився у списку, перевірте стан агента, чергу друку, профіль ZPL і доступність прямого передавання RAW. Якщо сплив час очікування відповіді на запит, повторіть його з тими самими даними й тим самим ключем. Для навмисного повторного друку задайте новий ключ.

- [Друк етикеток у CloudPrint (англійською)](https://cloudprint.me/docs/guides/label-printing/)
- [PDF і формати RAW у CloudPrint (англійською)](https://cloudprint.me/docs/guides/print-formats/)
- [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
