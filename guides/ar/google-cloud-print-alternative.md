# بديل Google Cloud Print لتطبيقات Node.js

إذا كان خادم Node.js يرسل ملفات PDF إلى طابعة في موقع آخر عبر خدمة الطباعة السحابية من Google، يمكنك نقل مسار الطباعة إلى واجهة CloudPrint البرمجية. ينشئ خادمك مهمة الطباعة، ثم يرسلها CloudPrint Agent إلى الطابعة من جهاز مُعدّ مسبقًا للطباعة عليها.

[اقرأ هذا الدليل بلغة أخرى](../README.md)

## ما الذي يتغيّر عند الانتقال إلى CloudPrint؟

أوقفت Google خدمة Google Cloud Print في يناير 2021. للانتقال إلى CloudPrint، حدّث تكامل الطباعة، وأنشئ بيانات اعتماد جديدة لواجهة API، واستبدل معرّفات الطابعات القديمة بالمعرّفات التي يخصّصها CloudPrint. [إرشادات الانتقال من Google](https://support.google.com/chrome/a/answer/9633006?hl=ar)

## توصيل الطابعة وتثبيت حزمة Node.js

1. أنشئ حسابًا على CloudPrint أو سجّل الدخول. ثبّت CloudPrint Agent على جهاز يمكنه الطباعة على الطابعة التي تريد استخدامها. اربط البرنامج بحسابك وتأكّد من ظهور الطابعة على أنها متصلة.
2. استخدم Node.js 22.17 أو إصدارًا أحدث. نفّذ الأمر التالي في مجلّد مشروعك.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. أنشئ بيانات اعتماد عميل لواجهة API في حسابك على CloudPrint، وامنح العميل الصلاحيات `printers:read` و`documents:write` و`print_jobs:write` و`print_jobs:read`. احتفظ بالمفتاح السري للعميل على خادمك. استخدم الدالة `client.printers.iterate()` للعثور على معرّف الطابعة `printerId` في CloudPrint.

## طباعة ملف PDF عن بُعد من Node.js

احفظ المثال باسم `print.mjs` واضبط متغيّرَي البيئة `CLOUDPRINT_CLIENT_ID` و`CLOUDPRINT_CLIENT_SECRET`. نفّذ `node print.mjs` من دون ضبط `CLOUDPRINT_PRINTER_ID` لعرض قائمة الطابعات. بعد ذلك، اضبط `CLOUDPRINT_PRINTER_ID` على معرّف الطابعة المختارة، وحدّد مفتاحًا فريدًا لهذه المهمة في `CLOUDPRINT_PRINT_KEY`، وضع ملف PDF جاهزًا للطباعة باسم `document.pdf` في مجلّد العمل. نفّذ `node print.mjs --send` مرة أخرى لإرسال الملف للطباعة.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

تعرض الدالة `client.printJobs.get(printJobId)` حالة المهمة لحظة الاستعلام عنها. قد تظل المهمة في قائمة الانتظار عند التحقّق منها. تعني الحالة `printed` أن خدمة الطباعة في نظام التشغيل قبلت المستند.

إذا انتهت مهلة إرسال المهمة، فاضبط `CLOUDPRINT_DOCUMENT_ID` على المعرّف الذي ظهر بعد رفع الملف. أعد المحاولة بالطابعة نفسها وبالقيمة نفسها للمفتاح `CLOUDPRINT_PRINT_KEY`. لطباعة ملف PDF جديد، احذف المتغير `CLOUDPRINT_DOCUMENT_ID` واستخدم مفتاحًا جديدًا.

للاطّلاع على خطوات الانتقال والإعداد بالتفصيل، راجع [دليل الانتقال إلى CloudPrint باللغة الإنجليزية](https://cloudprint.me/docs/migration/google-cloud-print/) و[CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
