# Alternatywa dla PrintNode w aplikacjach Node.js

Jeśli Twoja aplikacja Node.js wysyła pliki PDF na drukarki przez PrintNode, możesz przenieść ten proces do CloudPrint. Serwer tworzy zadanie przez API CloudPrint. CloudPrint Agent przekazuje je do drukarki dostępnej z komputera, na którym działa.

[Inne języki i poradniki](../README.md#printnode)

## Co zmienić podczas migracji z PrintNode

- **Uwierzytelnianie.** Zastąp klucz API PrintNode używany w HTTP Basic danymi klienta API CloudPrint. SDK sam pobiera token w trybie OAuth 2.0 Client Credentials.
- **Identyfikator drukarki.** Wywołaj `client.printers.iterate()` i zapisz `printerId` wybranej drukarki w CloudPrint. Zastąp nim dotychczasową wartość `printerId` z PrintNode.
- **Wysyłanie PDF.** Zamiast pary `contentType: 'pdf_base64'` i `content` wywołaj `client.printJobs.fromBase64()` i przekaż plik zakodowany w Base64 w polu `base64`. [Dokumentacja API PrintNode](https://www.printnode.com/en/docs/api/curl)

## Podłącz drukarkę i zainstaluj SDK

1. Załóż konto CloudPrint. Zainstaluj CloudPrint Agent na komputerze, który już drukuje na docelowej drukarce. Połącz agenta z kontem i sprawdź, czy drukarka jest online.
2. Utwórz klienta API CloudPrint z uprawnieniami `printers:read`, `documents:write`, `print_jobs:write` i `print_jobs:read`. Przechowuj sekret klienta wyłącznie na serwerze.
3. Użyj Node.js 22.17 lub nowszego i zainstaluj pakiet w swoim projekcie.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

## Jak wydrukować PDF z Node.js

Zapisz przykład w pliku `print.mjs`. Ustaw `CLOUDPRINT_CLIENT_ID` i `CLOUDPRINT_CLIENT_SECRET`, a następnie uruchom `node print.mjs` bez ustawiania `CLOUDPRINT_PRINTER_ID`. Skrypt wyświetli listę drukarek.

Ustaw `CLOUDPRINT_PRINTER_ID` na `printerId` wybranej drukarki i nadaj temu zadaniu unikalny klucz `CLOUDPRINT_PRINT_KEY`. Zapisz niewielki PDF gotowy do druku jako `document.pdf` w katalogu roboczym i ponownie uruchom `node print.mjs --send`. Skrypt wyśle nazwę pliku i jego treść w Base64 w jednym żądaniu, a następnie sprawdzi status zadania.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

Zapisz `printJobId` i sprawdzaj status przez `client.printJobs.get(printJobId)`. Zadanie może wciąż oczekiwać na obsługę. Status `printed` oznacza, że systemowa kolejka wydruku przyjęła zadanie.

Jeśli wysłanie zadania przekroczy limit czasu, ponów żądanie z tym samym kluczem wyłącznie wtedy, gdy treść i nazwa pliku oraz drukarka pozostają bez zmian. Użyj nowego klucza, gdy świadomie zlecasz kolejny wydruk. Przetestuj migrację na jednej drukarce i kieruj każde zadanie tylko do jednego dostawcy, żeby uniknąć podwójnego wydruku.

- [Pełna instrukcja migracji z PrintNode](https://cloudprint.me/pl/docs/migration/printnode/)
- [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
