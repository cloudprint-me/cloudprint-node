# ZPL etikečių spausdinimas iš Node.js

Su „CloudPrint“ SDK galite iš Node.js serverio nusiųsti etiketę su brūkšniniu kodu į nuotolinį ZPL spausdintuvą. Programa pateikia paruoštas ZPL komandas „CloudPrint“ API kaip RAW duomenis. „CloudPrint Agent“ perduoda užduotį spausdintuvui iš kompiuterio, kuriame jau galima juo spausdinti.

[Skaityti šį vadovą kita kalba](../README.md#zpl-label-printing)

## Patikrinkite, ar spausdintuvas palaiko ZPL ir RAW spausdinimą

Susikurkite „CloudPrint“ paskyrą arba prisijunkite prie turimos. Įdiekite „CloudPrint Agent“ kompiuteryje, iš kurio galite spausdinti pasirinktu spausdintuvu, ir susiekite agentą su paskyra. Patikrinkite, ar agentas ir spausdintuvas pasiekiami.

Suderinamumą tikrinkite pagal API duomenis. Sąraše `capabilities.languageProfiles` turi būti įrašas su `language: 'zpl'`, o `endpoint.rawPassthroughAvailable` reikšmė turi būti `true`.

## Įdiekite SDK ir išspausdinkite bandomąją etiketę

Naudokite Node.js 22.17 arba naujesnę versiją. Projekto kataloge įdiekite paketą.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Sukurkite „CloudPrint“ API kliento prisijungimo duomenis ir suteikite jam `printers:read`, `documents:write`, `print_jobs:write` ir `print_jobs:read` teises. Kliento slaptąjį raktą laikykite serveryje.

1. Išsaugokite pavyzdį faile `print-zpl.mjs` ir nustatykite `CLOUDPRINT_CLIENT_ID` bei `CLOUDPRINT_CLIENT_SECRET`. Paleiskite `node print-zpl.mjs` nenustatę `CLOUDPRINT_PRINTER_ID`. Pavyzdys parodys pasiekiamus spausdintuvus, palaikančius ZPL ir tiesioginį RAW duomenų perdavimą. Jei reikiamo spausdintuvo sąraše nėra, patikrinkite agentą, spausdinimo eilę ir abu suderinamumo laukus.
2. Priskirkite pasirinkto spausdintuvo `printerId` kintamajam `CLOUDPRINT_PRINTER_ID`, o šiai užduočiai skirtą unikalų idempotentiškumo raktą įrašykite į `CLOUDPRINT_PRINT_KEY`. Įdėkite tinkamo dydžio etiketes ir dar kartą paleiskite `node print-zpl.mjs --send`.

Pavyzdyje jau įrašytas 800 × 400 taškų šablonas. Esant 203 dpi raiškai etiketė bus maždaug 100 × 50 mm. Joje yra užrašas `CLOUDPRINT DEMO` ir „Code 128“ brūkšninis kodas su reikšme `ORDER-1042`. Jei naudojate kitokio dydžio etiketes arba kitą spausdintuvo raišką, pakoreguokite šablono matmenis ir elementų koordinates.

Metodas `client.printJobs.fromBase64()` siunčia Base64 formatu užkoduotus ZPL baitus. Užduotyje nurodomi `language: 'zpl'` ir `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Išsaugokite `printJobId` ir tikrinkite būseną per `client.printJobs.get(printJobId)`. Būsena `printed` reiškia, kad užduotį priėmė operacinės sistemos spausdinimo eilė. Prieš pradėdami naudoti integraciją, patikrinkite atspausdintą bandomąją etiketę ir nuskaitykite brūkšninį kodą. Jei pateikdami užduotį laiku nesulaukėte atsakymo, pakartokite užklausą su tais pačiais duomenimis ir tuo pačiu raktu. Naują raktą naudokite, kai norite atspausdinti papildomą etiketę.

[Etikečių spausdinimas (anglų kalba)](https://cloudprint.me/docs/guides/label-printing/) · [PDF ir RAW spausdinimo formatai (anglų kalba)](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
