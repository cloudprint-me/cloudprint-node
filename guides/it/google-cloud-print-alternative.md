# Alternativa a Google Cloud Print per Node.js

Se la tua applicazione usava Google Cloud Print per stampare PDF da Node.js su una stampante remota, puoi trasferire questa procedura all’API di CloudPrint. Il server crea il lavoro di stampa e CloudPrint Agent lo invia alla stampante da un computer già configurato per usarla.

[Leggi questa guida in un’altra lingua](../README.md)

## Cosa cambia con la migrazione

Google ha terminato il supporto per Google Cloud Print a gennaio 2021. Per passare a CloudPrint, aggiorna il codice che gestisce la stampa, crea nuove credenziali API e sostituisci i vecchi ID delle stampanti con quelli assegnati da CloudPrint. [Guida alla migrazione di Google](https://support.google.com/chrome/a/answer/9633006?hl=it)

## Collega la stampante e installa l’SDK per Node.js

1. Crea un account CloudPrint o accedi al tuo account. Installa CloudPrint Agent su un computer già configurato per usare la stampante. Collega l’agente al tuo account e verifica che la stampante risulti online.
2. Usa Node.js 22.17 o una versione successiva. Esegui questo comando nel progetto.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Crea le credenziali del client API nel tuo account CloudPrint con i permessi `printers:read`, `documents:write`, `print_jobs:write` e `print_jobs:read`. Conserva il segreto del client sul server. Usa `client.printers.iterate()` per trovare il `printerId` assegnato alla stampante.

## Stampa un PDF su una stampante remota

Copia il codice di esempio in `print.mjs` e imposta `CLOUDPRINT_CLIENT_ID` e `CLOUDPRINT_CLIENT_SECRET`. Esegui `node print.mjs` senza impostare `CLOUDPRINT_PRINTER_ID` per vedere l’elenco delle stampanti disponibili.

Poi usa il `printerId` della stampante scelta come valore di `CLOUDPRINT_PRINTER_ID` e assegna a `CLOUDPRINT_PRINT_KEY` una chiave univoca per il lavoro di stampa. Metti il PDF pronto per la stampa nella directory di lavoro con il nome `document.pdf` ed esegui di nuovo `node print.mjs --send` per inviarlo alla stampante.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` restituisce lo stato del lavoro nel momento in cui lo consulti. Il lavoro potrebbe essere ancora in coda. Lo stato `printed` indica che lo spooler di stampa del sistema operativo ha accettato il documento.

Se la richiesta va in timeout, imposta `CLOUDPRINT_DOCUMENT_ID` sull’identificativo mostrato dopo il caricamento. Riprova con la stessa stampante e la stessa chiave `CLOUDPRINT_PRINT_KEY`. Per un nuovo PDF, elimina la variabile `CLOUDPRINT_DOCUMENT_ID` e usa una nuova chiave.

Per tutti i passaggi della migrazione e i dettagli di configurazione, consulta la [guida alla migrazione di CloudPrint (in inglese)](https://cloudprint.me/docs/migration/google-cloud-print/) e la pagina dell’[CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
