# PrintNode-Alternative für Node.js

Wenn Ihr Node.js-Backend PDF-Dateien über PrintNode druckt, können Sie den Druckablauf auf CloudPrint umstellen. Ihr Server legt den Druckauftrag über die CloudPrint-API an. Der CloudPrint Agent leitet ihn von einem Rechner vor Ort an den ausgewählten Drucker weiter.

[Weitere Sprachen und Anleitungen](../README.md#printnode)

## Von PrintNode zu CloudPrint wechseln

- **Anmeldung an der API.** Ersetzen Sie den PrintNode-API-Schlüssel für HTTP Basic durch Zugangsdaten für einen CloudPrint-API-Client. Das SDK übernimmt die Anmeldung per OAuth 2.0 mit Client Credentials.
- **Druckerzuordnung.** Ermitteln Sie mit `client.printers.iterate()` die CloudPrint-`printerId`. Ersetzen Sie damit in der Anwendung die bisherige PrintNode-`printerId`.
- **PDF-Daten.** Wenn Sie bisher `contentType: pdf_base64` und `content` übergeben haben, verwenden Sie jetzt `client.printJobs.fromBase64()` mit `base64`. [PrintNode-API-Referenz (Englisch)](https://www.printnode.com/en/docs/api/curl)

Testen Sie die Umstellung zuerst mit einem Drucker. Schicken Sie jeden Auftrag während des Wechsels nur über einen Anbieter. So vermeiden Sie doppelte Ausdrucke.

## Drucker und Zugangsdaten einrichten

Sie brauchen ein CloudPrint-Konto und Node.js 22.17 oder neuer. Installieren Sie den CloudPrint Agent auf einem Rechner, der bereits auf dem gewünschten Drucker drucken kann. Verbinden Sie den Agent mit dem Konto und prüfen Sie, ob der Drucker online ist. Geben Sie Ihrem API-Client die Berechtigungen `printers:read`, `documents:write`, `print_jobs:write` und `print_jobs:read`. Bewahren Sie das Client-Secret ausschließlich auf dem Server auf.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## PDF aus Node.js drucken

Speichern Sie den Beispielcode als `print.mjs`. Setzen Sie `CLOUDPRINT_CLIENT_ID` und `CLOUDPRINT_CLIENT_SECRET` und starten Sie `node print.mjs` zunächst ohne `CLOUDPRINT_PRINTER_ID`. Das Skript listet die verfügbaren Drucker auf.

Setzen Sie `CLOUDPRINT_PRINTER_ID` auf die gewünschte `printerId` und `CLOUDPRINT_PRINT_KEY` auf einen eindeutigen Schlüssel für den Druckauftrag. Legen Sie eine kleine druckfertige Datei namens `document.pdf` ins Arbeitsverzeichnis und starten Sie erneut `node print.mjs --send`. Das Skript sendet Dateiname und Base64-Daten in einer Anfrage und liest danach mit `client.printJobs.get(printJobId)` den aktuellen Status.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

Wenn die Anfrage zum Anlegen eines Auftrags wegen eines Timeouts unbeantwortet bleibt, wiederholen Sie sie mit demselben Schlüssel nur bei identischem Dateiinhalt, Dateinamen und Drucker. Für einen bewusst neuen Druckauftrag verwenden Sie einen neuen Schlüssel. Speichern Sie die zurückgegebene `printJobId` für weitere Statusabfragen. Ein Auftrag kann zunächst `pending` sein. Bei `printed` hat die Druckwarteschlange des Betriebssystems den Auftrag angenommen.

[Vollständige Anleitung zum Umstieg](https://cloudprint.me/de/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
