# Чим замінити PrintNode для друку з Node.js

Якщо ваш сервер на Node.js надсилає PDF на віддалені принтери через PrintNode, цей сценарій можна перенести на CloudPrint. Сервер створює завдання через CloudPrint API, а CloudPrint Agent передає його на вибраний принтер із комп’ютера, з якого вже можна на ньому друкувати.

[Читати іншою мовою](../README.md#printnode)

## Що змінюється під час переходу з PrintNode

- **Доступ до API.** Замість ключа PrintNode для HTTP Basic створіть облікові дані API-клієнта CloudPrint. SDK сам отримує токен через OAuth 2.0 Client Credentials.
- **Ідентифікатор принтера.** Викличте `client.printers.iterate()` і збережіть `printerId` потрібного принтера. Старий `printerId` із PrintNode для запитів до CloudPrint не підходить.
- **Надсилання PDF.** Якщо в PrintNode ви передаєте `contentType: 'pdf_base64'` і `content`, у CloudPrint передайте PDF у `base64` під час виклику `client.printJobs.fromBase64()`. [Довідник API PrintNode англійською](https://www.printnode.com/en/docs/api/curl)

Почніть з одного принтера. Під час переходу друкуйте документи для кожного замовлення через один сервіс, щоб уникнути дублікатів.

## Під’єднайте принтер і встановіть SDK

Створіть обліковий запис CloudPrint або увійдіть у кабінет. Установіть CloudPrint Agent на комп’ютер, який уже може друкувати на потрібному принтері. Під’єднайте агент до облікового запису й перевірте, чи принтер має статус `online`. Створіть API-клієнта з дозволами `printers:read`, `documents:write`, `print_jobs:write` і `print_jobs:read`. Зберігайте секрет API-клієнта на сервері.

Виконайте команду в каталозі проєкту з Node.js 22.17 або новішою версією.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Як надрукувати PDF із Node.js

1. Збережіть приклад у файлі `print.mjs` і задайте змінні `CLOUDPRINT_CLIENT_ID` та `CLOUDPRINT_CLIENT_SECRET`. Запустіть `node print.mjs` без змінної `CLOUDPRINT_PRINTER_ID`, щоб отримати список принтерів.
2. Запишіть `printerId` вибраного принтера в `CLOUDPRINT_PRINTER_ID`. Задайте унікальний ключ `CLOUDPRINT_PRINT_KEY` для цього завдання. Покладіть невеликий готовий до друку `document.pdf` у робочий каталог і знову запустіть `node print.mjs --send`. Скрипт надішле ім’я файлу та вміст PDF у Base64 одним запитом.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

Збережіть отриманий `printJobId` і перевіряйте поточний статус через `client.printJobs.get(printJobId)`. Відразу після надсилання завдання може ще чекати в черзі. Статус `printed` означає, що черга друку операційної системи прийняла завдання.

Якщо під час надсилання сплив час очікування відповіді, повторіть запит із тим самим ключем, вмістом PDF, іменем файлу й ідентифікатором принтера. Для нового друку задайте новий ключ.

[Посібник із переходу на CloudPrint англійською](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
