# طباعة ملصقات ZPL من Node.js

يمكنك إرسال ملصق يحمل رمزًا شريطيًا من خادم Node.js إلى طابعة ملصقات تدعم ZPL باستخدام `cloudprint`. يجهّز تطبيقك أوامر الملصق ويرسلها بصيغة RAW إلى واجهة CloudPrint. ثم يمرّر CloudPrint Agent المهمة إلى الطابعة من جهاز مُعدّ للطباعة عليها.

[قراءة الدليل بلغة أخرى](../README.md#zpl-label-printing)

## إعداد الطابعة وتمرير أوامر ZPL

سجّل الدخول إلى CloudPrint أو أنشئ حسابًا. ثبّت CloudPrint Agent على الجهاز الذي يستطيع الطباعة على الطابعة المطلوبة، ثم اربطه بحسابك وتأكّد من أن الوكيل والطابعة متصلان. تحقّق من إمكانات الطابعة حتى لو كانت من Zebra. يجب أن تتضمّن `capabilities.languageProfiles` ملف تعريف باللغة `zpl`، وأن تكون قيمة `endpoint.rawPassthroughAvailable` هي `true` حتى يمكن تمرير أوامر الطباعة كما هي.

أنشئ بيانات اعتماد لعميل واجهة البرمجة بالصلاحيات `printers:read` و`documents:write` و`print_jobs:write` و`print_jobs:read`. احفظ سرّ العميل على الخادم. ثبّت الحزمة في مشروع يعمل على Node.js 22.17 أو أحدث.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## طباعة ملصق تجريبي برمز شريطي Code 128

1. احفظ المثال باسم `print-zpl.mjs` واضبط `CLOUDPRINT_CLIENT_ID` و`CLOUDPRINT_CLIENT_SECRET`. نفّذ `node print-zpl.mjs` من دون تعيين `CLOUDPRINT_PRINTER_ID` لعرض الطابعات المتصلة التي تدعم ZPL وتمرير RAW. إذا لم تظهر الطابعة، فتحقّق من الوكيل وقائمة انتظار الطباعة وحقلي الإمكانات أعلاه.
2. انسخ `printerId` للطابعة المختارة إلى `CLOUDPRINT_PRINTER_ID`، وعيّن في `CLOUDPRINT_PRINT_KEY` مفتاحًا فريدًا لهذه المهمة لتفادي تكرارها عند إعادة المحاولة. ضع ملصقات بالحجم المناسب في الطابعة ثم نفّذ `node print-zpl.mjs --send` مرة أخرى لإرسال ملصق تجريبي واحد.

يطبع القالب المضمّن عبارة `CLOUDPRINT DEMO` ورمزًا شريطيًا من نوع Code 128 يحمل القيمة `ORDER-1042`. تبلغ أبعاده 800 × 400 نقطة، أي نحو 100 × 50 مم بدقة 203 نقطة في البوصة. عدّل الأبعاد ومواضع العناصر في القالب إذا تغيّر مقاس الملصق أو دقة الطابعة. لا تحتاج إلى ملف ZPL منفصل. يرمّز المثال بايتات ZPL بصيغة Base64 ويرسلها عبر `client.printJobs.fromBase64()` مع `language: 'zpl'` و`base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

احفظ `printJobId` وتابع حالة المهمة باستخدام `client.printJobs.get(printJobId)`. تشير `printed` إلى أن نظام التشغيل قبل المهمة في قائمة انتظار الطباعة. افحص الملصق الناتج وجرّب مسح رمزه الشريطي قبل اعتماد القالب. إذا انتهت مهلة الإرسال، فأعد الطلب بالمحتوى والمفتاح نفسيهما. استخدم مفتاحًا جديدًا عند طلب طباعة إضافية.

[دليل طباعة الملصقات باللغة الإنجليزية](https://cloudprint.me/docs/guides/label-printing/) · [صيغ PDF وRAW باللغة الإنجليزية](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
