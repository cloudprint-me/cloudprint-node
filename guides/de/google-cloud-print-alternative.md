# Google Cloud Print ersetzen und PDFs aus Node.js drucken

Wenn Ihre Anwendung bisher über Google Cloud Print gedruckt hat, können Sie den Druck aus dem Node.js-Backend auf den eigenständigen Dienst CloudPrint umstellen. Ihr Server legt den Druckauftrag über die CloudPrint-API an. Der CloudPrint Agent gibt ihn auf einem Rechner vor Ort an den ausgewählten Drucker weiter. Google hat die Unterstützung für Google Cloud Print im Januar 2021 eingestellt. [Hinweise von Google zur Umstellung](https://support.google.com/chrome/a/answer/9633006?hl=de)

[Weitere Sprachen](../README.md)

## Drucker und API-Zugang einrichten

1. Legen Sie ein CloudPrint-Konto an. Installieren Sie den CloudPrint Agent auf einem Rechner, der bereits auf dem gewünschten Drucker drucken kann. Verbinden Sie den Agent mit dem Konto und prüfen Sie, ob der Drucker dort als online angezeigt wird.
2. Erstellen Sie in CloudPrint API-Zugangsdaten für Ihr Backend. Für den Ablauf brauchen Sie die Berechtigungen `printers:read`, `documents:write`, `print_jobs:write` und `print_jobs:read`. Speichern Sie das Client-Secret ausschließlich auf dem Server.
3. Stellen Sie den bisherigen Druckaufruf in Ihrer Anwendung auf das CloudPrint SDK um. Aktualisieren Sie dabei die OAuth-Zugangsdaten und die Zuordnung der gespeicherten Drucker-IDs.

## Eine PDF-Datei aus Node.js senden

Installieren Sie das Paket unter Node.js 22.17 oder neuer.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Speichern Sie den Beispielcode als `print.mjs`. Setzen Sie `CLOUDPRINT_CLIENT_ID` und `CLOUDPRINT_CLIENT_SECRET` auf die Werte Ihres API-Clients und lassen Sie `CLOUDPRINT_PRINTER_ID` zunächst ungesetzt. Starten Sie `node print.mjs`. Das Skript ruft mit `client.printers.iterate()` die verfügbaren Drucker ab und zeigt deren IDs an.

Legen Sie dann eine druckfertige Datei namens `document.pdf` in das Arbeitsverzeichnis. Setzen Sie `CLOUDPRINT_PRINTER_ID` auf die `printerId` des gewünschten Druckers und `CLOUDPRINT_PRINT_KEY` auf einen eindeutigen Schlüssel für diesen Druckauftrag. Führen Sie `node print.mjs --send` erneut aus.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` liefert den aktuellen Status. Direkt nach dem Absenden kann der Auftrag noch auf die Verarbeitung warten. Der Status `printed` bedeutet, dass die Druckwarteschlange des Betriebssystems den Auftrag angenommen hat.

Bei einer Zeitüberschreitung setzen Sie `CLOUDPRINT_DOCUMENT_ID` auf die nach dem Hochladen angezeigte ID. Wiederholen Sie den Auftrag mit demselben Drucker und demselben Schlüssel `CLOUDPRINT_PRINT_KEY`. Entfernen Sie für eine neue PDF-Datei die Variable `CLOUDPRINT_DOCUMENT_ID` und verwenden Sie einen neuen Schlüssel.

[Vollständige Anleitung zum Umstieg](https://cloudprint.me/de/docs/migration/google-cloud-print/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
