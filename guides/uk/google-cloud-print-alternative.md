# Альтернатива Google Cloud Print для Node.js

Якщо ваш сервер на Node.js надсилав PDF на віддалений принтер через Google Cloud Print, ви можете перенести друк на CloudPrint API. Сервер створює завдання, а CloudPrint Agent передає його принтеру з комп’ютера, на якому друк уже налаштовано.

[Прочитати інструкцію іншою мовою](../README.md)

## Що змінюється під час переходу

Google припинив підтримку Google Cloud Print у січні 2021 року. Для переходу на CloudPrint потрібно оновити інтеграцію друку, створити облікові дані для нового API й замінити старі ідентифікатори принтерів на ті, які видає CloudPrint. [Рекомендації Google щодо переходу](https://support.google.com/chrome/a/answer/9633006?hl=uk)

## Під’єднання принтера й встановлення SDK для Node.js

1. Створіть обліковий запис CloudPrint або увійдіть у наявний. Встановіть CloudPrint Agent на комп’ютері, з якого вже можна друкувати на потрібному принтері. Під’єднайте агент до свого облікового запису й перевірте, чи принтер відображається як доступний.
2. У проєкті з Node.js 22.17 або новішою версією виконайте команду.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. В обліковому записі CloudPrint створіть облікові дані клієнта API з дозволами `printers:read`, `documents:write`, `print_jobs:write` і `print_jobs:read`. Зберігайте секрет клієнта на сервері. Щоб дізнатися `printerId` потрібного принтера, викличте `client.printers.iterate()`.

## Як надрукувати PDF з Node.js на віддаленому принтері

Збережіть код прикладу як `print.mjs` і задайте змінні середовища `CLOUDPRINT_CLIENT_ID` та `CLOUDPRINT_CLIENT_SECRET`. Щоб отримати список принтерів, запустіть `node print.mjs`, залишивши `CLOUDPRINT_PRINTER_ID` незаданою. Потім задайте в ній `printerId` вибраного принтера й виберіть унікальний ключ `CLOUDPRINT_PRINT_KEY` для цього завдання. Збережіть готовий до друку PDF як `document.pdf` у робочому каталозі. Ще раз запустіть `node print.mjs --send`, щоб надіслати PDF на друк.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

Метод `client.printJobs.get(printJobId)` повертає стан завдання на момент запиту. Завдання може ще чекати в черзі. Стан `printed` означає, що операційна система прийняла документ у чергу друку.

Якщо час очікування відповіді минув, запишіть у `CLOUDPRINT_DOCUMENT_ID` ідентифікатор, який скрипт вивів після завантаження. Повторіть запит для того самого принтера з тим самим `CLOUDPRINT_PRINT_KEY`. Для нового PDF видаліть змінну `CLOUDPRINT_DOCUMENT_ID` і задайте новий ключ.

Усі кроки й налаштування описано в [інструкції CloudPrint щодо переходу (англійською)](https://cloudprint.me/docs/migration/google-cloud-print/). Пакет доступний у [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
