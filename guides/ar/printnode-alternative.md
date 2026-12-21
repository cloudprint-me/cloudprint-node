# بديل PrintNode لطباعة ملفات PDF من تطبيقات Node.js

إذا كان خادم Node.js يرسل ملفات PDF إلى طابعات بعيدة عبر PrintNode، يمكنك نقل هذا المسار إلى CloudPrint. ينشئ الخادم مهمة الطباعة عبر واجهة CloudPrint، ويتولى CloudPrint Agent إرسالها إلى الطابعة المحددة من جهاز يمكنه الطباعة عليها بالفعل.

[قراءة الدليل بلغة أخرى](../README.md#printnode)

## ما الذي يتغيّر عند الانتقال من PrintNode؟

- **المصادقة.** بدلًا من مفتاح PrintNode المستخدم مع `HTTP Basic`، أنشئ بيانات اعتماد لعميل CloudPrint. تتولى حزمة SDK الحصول على رمز الوصول عبر `OAuth 2.0 Client Credentials`.
- **معرّف الطابعة.** استدعِ `client.printers.iterate()` واحفظ قيمة `printerId` التي يعيدها CloudPrint للطابعة المطلوبة. استخدم هذا المعرّف في طلبات CloudPrint بدلًا من `printerId` الذي كنت تستخدمه في PrintNode.
- **إرسال الملف.** إذا كنت ترسل إلى PrintNode الحقل `contentType` بقيمة `pdf_base64` وتضع الملف المُرمَّز في `content`، فأرسل القيمة نفسها في `base64` عند استدعاء `client.printJobs.fromBase64()` في CloudPrint. [مرجع واجهة PrintNode بالإنجليزية](https://www.printnode.com/en/docs/api/curl)

ابدأ بطابعة واحدة. وجّه مهمة الطباعة لكل طلب إلى خدمة واحدة فقط أثناء الانتقال حتى لا تُطبع نسختان من الطلب نفسه.

## إعداد CloudPrint على الخادم

أنشئ حساب CloudPrint أو سجّل الدخول. ثبّت CloudPrint Agent على جهاز يمكنه الطباعة على الطابعة المطلوبة، ثم اربطه بالحساب وتحقّق من أن الطابعة متصلة. أنشئ بيانات اعتماد لعميل واجهة البرمجة بالصلاحيات `printers:read` و`documents:write` و`print_jobs:write` و`print_jobs:read`. احفظ سرّ العميل على الخادم فقط.

ثبّت الحزمة في مشروع يعمل على Node.js 22.17 أو إصدار أحدث.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## طباعة ملف PDF باستخدام Node.js

احفظ المثال باسم `print.mjs` واضبط `CLOUDPRINT_CLIENT_ID` و`CLOUDPRINT_CLIENT_SECRET`. نفّذ `node print.mjs` من دون تعيين `CLOUDPRINT_PRINTER_ID` لعرض قائمة الطابعات. ثم اضبط هذا المتغيّر على قيمة `printerId` للطابعة المختارة، وضع مفتاحًا فريدًا لهذه المهمة في `CLOUDPRINT_PRINT_KEY`. ضع ملف PDF صغيرًا جاهزًا للطباعة باسم `document.pdf` في مجلّد العمل، ونفّذ `node print.mjs --send` مجددًا لإرسال اسم الملف ومحتواه المُرمَّز بـ Base64 في طلب واحد.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

احفظ `printJobId` وتابع حالة المهمة باستخدام `client.printJobs.get(printJobId)` بدلًا من إرسالها مجددًا. قد تظل المهمة في الانتظار بعد إرسالها. تعني حالة `printed` أن نظام التشغيل قبل المستند في قائمة انتظار الطباعة.

إذا انتهت مهلة طلب الإرسال، يمكنك إعادة الطلب بالمفتاح نفسه ما دام محتوى الملف واسمه والطابعة المحدّدة على حالها. استخدم مفتاحًا جديدًا إذا أردت الطباعة مرة أخرى.

[دليل الانتقال إلى CloudPrint باللغة الإنجليزية](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
