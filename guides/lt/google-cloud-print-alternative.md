# „Google Cloud Print“ alternatyva Node.js programoms

Jei anksčiau PDF dokumentus iš Node.js serverio siuntėte į nuotolinį spausdintuvą per „Google Cloud Print“, šią funkciją galite perkelti į „CloudPrint“ API. Spausdinimo užduotį sukuria jūsų serveris. Ją spausdintuvui perduoda „CloudPrint Agent“, veikiantis kompiuteryje, iš kurio tuo spausdintuvu jau galite spausdinti.

[Skaityti šį vadovą kita kalba](../README.md)

## Kas keičiasi pereinant prie „CloudPrint“

„Google Cloud Print“ palaikymas baigėsi 2021 m. sausį. Pereidami prie „CloudPrint“ atnaujinkite spausdinimo integraciją, sukurkite naujus API prisijungimo duomenis ir senus spausdintuvų identifikatorius pakeiskite „CloudPrint“ identifikatoriais. [Oficialios „Google“ rekomendacijos](https://support.google.com/chrome/a/answer/9633006?hl=lt)

## Prijunkite spausdintuvą ir įdiekite Node.js SDK

1. Susikurkite „CloudPrint“ paskyrą arba prisijunkite prie turimos. Įdiekite „CloudPrint Agent“ kompiuteryje, iš kurio jau galite spausdinti pasirinktu spausdintuvu. Susiekite agentą su paskyra ir patikrinkite, ar paskyroje spausdintuvas rodomas kaip pasiekiamas.
2. Naudokite Node.js 22.17 arba naujesnę versiją. Projekto kataloge paleiskite šią komandą.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. „CloudPrint“ paskyroje sukurkite API kliento prisijungimo duomenis ir suteikite jam `printers:read`, `documents:write`, `print_jobs:write` ir `print_jobs:read` teises. API kliento slaptąjį raktą laikykite serveryje. Spausdintuvo identifikatorių `printerId` rasite iškvietę `client.printers.iterate()`.

## Kaip iš Node.js nusiųsti PDF į nuotolinį spausdintuvą

Išsaugokite pavyzdį faile `print.mjs` ir nustatykite aplinkos kintamuosius `CLOUDPRINT_CLIENT_ID` bei `CLOUDPRINT_CLIENT_SECRET`. Paleiskite `node print.mjs` nenustatę `CLOUDPRINT_PRINTER_ID`, kad pamatytumėte spausdintuvų sąrašą. Tada šiam kintamajam priskirkite pasirinkto spausdintuvo `printerId`, o `CLOUDPRINT_PRINT_KEY` nustatykite į unikalią reikšmę šiai spausdinimo užduočiai. Į darbo katalogą įdėkite spausdinti paruoštą failą `document.pdf` ir dar kartą paleiskite `node print.mjs --send`.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` grąžina užduoties būseną užklausos metu. Užduotis dar gali laukti eilėje. Būsena `printed` reiškia, kad dokumentą priėmė operacinės sistemos spausdinimo eilė.

Jei baigėsi atsakymo laukimo laikas, kintamajam `CLOUDPRINT_DOCUMENT_ID` priskirkite įkėlus failą parodytą identifikatorių. Bandykite dar kartą su tuo pačiu spausdintuvu ir tuo pačiu raktu `CLOUDPRINT_PRINT_KEY`. Norėdami spausdinti naują PDF, pašalinkite kintamąjį `CLOUDPRINT_DOCUMENT_ID` ir naudokite naują raktą.

Išsamūs perėjimo ir sąrankos žingsniai aprašyti [„CloudPrint“ perėjimo vadove (anglų kalba)](https://cloudprint.me/docs/migration/google-cloud-print/). SDK rasite [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
