# „PrintNode“ alternatyva Node.js programoms

Jei iš Node.js serverio spausdinate PDF dokumentus per „PrintNode“, šią integraciją galite perkelti į „CloudPrint“. Jūsų serveris sukuria užduotį per „CloudPrint“ API, o „CloudPrint Agent“ ją perduoda pasirinktam spausdintuvui iš kompiuterio, kuris jau gali juo spausdinti.

[Vadovai kitomis kalbomis](../README.md#printnode)

## Kas keičiasi pereinant nuo „PrintNode“

- „PrintNode“ API raktą, naudojamą su HTTP Basic, pakeiskite naujais „CloudPrint“ API kliento prisijungimo duomenimis. SDK pasirūpina autentifikavimu per OAuth 2.0 Client Credentials.
- Pagal `client.printers.iterate()` rezultatą susiekite kiekvieną spausdintuvą su jo nauju `printerId` ir išsaugokite šį identifikatorių savo programoje. Seną `printerId` pakeiskite naująja reikšme.
- Jei per „PrintNode“ siuntėte `contentType: 'pdf_base64'` ir `content`, naudokite `client.printJobs.fromBase64()` ir perduokite PDF duomenis lauke `base64`. [„PrintNode“ API dokumentacija (anglų kalba)](https://www.printnode.com/en/docs/api/curl)

Pirmiausia išbandykite perėjimą su vienu spausdintuvu. Kiekvieną užsakymą siųskite per vieną paslaugą, kad pereinamuoju laikotarpiu jis nebūtų išspausdintas dukart.

## Paruoškite spausdintuvą ir įdiekite SDK

1. Susikurkite „CloudPrint“ paskyrą arba prisijunkite prie turimos. Įdiekite „CloudPrint Agent“ kompiuteryje, iš kurio jau galite spausdinti pasirinktu spausdintuvu. Susiekite agentą su paskyra ir patikrinkite, ar spausdintuvas rodomas kaip pasiekiamas.
2. „CloudPrint“ paskyroje sukurkite API kliento prisijungimo duomenis ir suteikite jam `printers:read`, `documents:write`, `print_jobs:write` ir `print_jobs:read` teises. Kliento slaptąjį raktą laikykite tik serveryje.
3. Naudokite Node.js 22.17 arba naujesnę versiją. Projekto kataloge paleiskite šią komandą.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

## Kaip iš Node.js išspausdinti PDF

Išsaugokite pavyzdį faile `print.mjs` ir nustatykite `CLOUDPRINT_CLIENT_ID` bei `CLOUDPRINT_CLIENT_SECRET`. Paleiskite `node print.mjs` nenustatę `CLOUDPRINT_PRINTER_ID`, kad pamatytumėte spausdintuvų sąrašą. Tada šiam kintamajam priskirkite pasirinkto spausdintuvo `printerId`, o `CLOUDPRINT_PRINT_KEY` nustatykite į unikalią reikšmę šiai užduočiai. Į darbo katalogą įdėkite nedidelį, spausdinti paruoštą `document.pdf` ir vėl paleiskite `node print.mjs --send`.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

Pavyzdys vienu API iškvietimu perduoda failo pavadinimą ir Base64 formatu užkoduotus PDF duomenis. Išsaugokite gautą `printJobId` ir stebėkite užduotį per `client.printJobs.get(printJobId)`. Funkcija grąžina būseną užklausos metu, tad užduotis dar gali laukti eilėje. Būsena `printed` reiškia, kad užduotį priėmė operacinės sistemos spausdinimo eilė.

Jei pateikdami užduotį laiku negavote atsakymo, pakartokite užklausą tuo pačiu idempotentiškumo raktu tik tada, kai failo turinys, jo pavadinimas ir spausdintuvas sutampa. Jei kopiją norite išspausdinti dar kartą, naudokite naują raktą.

Išsamūs perėjimo žingsniai aprašyti [„CloudPrint“ perėjimo nuo „PrintNode“ vadove (anglų kalba)](https://cloudprint.me/docs/migration/printnode/). SDK rasite [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
