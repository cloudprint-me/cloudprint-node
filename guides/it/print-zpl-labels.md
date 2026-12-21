# Come stampare etichette ZPL da Node.js

Con CloudPrint puoi stampare etichette da un server Node.js inviando comandi ZPL in formato RAW tramite l’API. CloudPrint Agent inoltra il lavoro alla stampante da un computer già configurato per usarla.

[Leggi la guida in un’altra lingua](../README.md#zpl-label-printing)

## Verifica la compatibilità della stampante

Installa CloudPrint Agent, collegalo al tuo account CloudPrint e verifica che l’agente e la stampante risultino online. Nell’elenco delle stampanti, controlla che `capabilities.languageProfiles` includa `zpl` e che `endpoint.rawPassthroughAvailable` sia `true`. Il supporto per ZPL e l’inoltro RAW dipendono dalla stampante e dalla configurazione della coda di stampa.

Con Node.js 22.17 o successivo, installa l’SDK nel progetto.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Crea un client API CloudPrint con i permessi `printers:read`, `documents:write`, `print_jobs:write` e `print_jobs:read`. Conserva il segreto del client sul server.

## Stampa un’etichetta ZPL con codice a barre

Salva l’esempio in `print-zpl.mjs` e imposta `CLOUDPRINT_CLIENT_ID` e `CLOUDPRINT_CLIENT_SECRET`. Esegui `node print-zpl.mjs` senza impostare `CLOUDPRINT_PRINTER_ID` per elencare le stampanti online compatibili con ZPL e RAW. Imposta `CLOUDPRINT_PRINTER_ID` sul `printerId` scelto e assegna a `CLOUDPRINT_PRINT_KEY` una chiave univoca per il lavoro. Esegui di nuovo `node print-zpl.mjs --send` per inviare un’etichetta di prova.

Il modello ZPL è incluso nel codice e contiene il testo `CLOUDPRINT DEMO` e il codice a barre Code 128 per `ORDER-1042`. Carica etichette di circa 100 × 50 mm per il modello da 800 × 400 punti a 203 dpi. Se cambi formato o risoluzione, adatta dimensioni e posizioni nel modello. L’SDK invia i byte ZPL codificati in Base64 con `client.printJobs.fromBase64()`, `language: 'zpl'` e `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Salva `printJobId` e controlla lo stato con `client.printJobs.get(printJobId)`. Lo stato `printed` indica che la coda del sistema operativo ha accettato il lavoro. Prima di usare l’integrazione in produzione, verifica che sia uscita una sola etichetta e prova a leggere il codice a barre con uno scanner. Se la stampante non compare, controlla agente, coda, profilo ZPL e disponibilità del passaggio RAW. Se la richiesta va in timeout, ripeti l’invio con gli stessi dati e la stessa chiave. Usa una chiave nuova per una ristampa intenzionale.

- [Stampa di etichette via API (in inglese)](https://cloudprint.me/docs/guides/label-printing/)
- [Formati di stampa e linguaggi RAW (in inglese)](https://cloudprint.me/docs/guides/print-formats/)
- [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
