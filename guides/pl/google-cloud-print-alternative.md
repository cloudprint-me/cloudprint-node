# Alternatywa dla Google Cloud Print w Node.js

Jeśli Twoja aplikacja w Node.js wysyłała pliki PDF na zdalną drukarkę przez Google Cloud Print, możesz przenieść drukowanie do CloudPrint. Serwer tworzy zadanie przez API CloudPrint, a CloudPrint Agent przekazuje je do drukarki z komputera, na którym jest ona już skonfigurowana.

[Przeczytaj poradnik w innym języku](../README.md)

## Co trzeba zmienić przy migracji

Google zakończył obsługę Google Cloud Print w styczniu 2021 roku. Aby przejść na CloudPrint, zaktualizuj integrację, utwórz nowe dane uwierzytelniające API i zastąp dotychczasowe identyfikatory drukarek tymi nadanymi przez CloudPrint. [Informacja Google o zakończeniu usługi](https://support.google.com/chrome/a/answer/9633006?hl=pl)

## Podłącz drukarkę i zainstaluj SDK dla Node.js

1. Załóż konto CloudPrint lub zaloguj się. Zainstaluj CloudPrint Agent na komputerze, który już może drukować na wybranej drukarce. Połącz agenta z kontem i sprawdź, czy drukarka jest widoczna jako online.
2. Użyj Node.js w wersji 22.17 lub nowszej. Uruchom w katalogu projektu polecenie instalacji.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Na koncie CloudPrint utwórz dane uwierzytelniające klienta API z uprawnieniami `printers:read`, `documents:write`, `print_jobs:write` i `print_jobs:read`. Przechowuj sekret klienta na serwerze. Wywołaj `client.printers.iterate()`, aby odczytać `printerId` wybranej drukarki.

## Jak wydrukować PDF z Node.js na zdalnej drukarce

Zapisz poniższy kod jako `print.mjs`. Ustaw `CLOUDPRINT_CLIENT_ID` i `CLOUDPRINT_CLIENT_SECRET`. Pierwszy raz uruchom `node print.mjs` bez zmiennej `CLOUDPRINT_PRINTER_ID`, aby wyświetlić listę drukarek.

Wpisz `printerId` wybranej drukarki do `CLOUDPRINT_PRINTER_ID` i ustaw unikalny dla tego zadania klucz `CLOUDPRINT_PRINT_KEY`. Umieść gotowy do druku plik `document.pdf` w katalogu roboczym i ponownie uruchom `node print.mjs --send`.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

Metoda `client.printJobs.get(printJobId)` zwraca stan zadania w chwili odczytu. Zadanie może wówczas czekać w kolejce. Status `printed` oznacza, że dokument przyjęła kolejka wydruku systemu operacyjnego.

Jeśli minie czas oczekiwania na odpowiedź, ustaw `CLOUDPRINT_DOCUMENT_ID` na identyfikator wyświetlony po przesłaniu pliku. Ponów próbę dla tej samej drukarki z tym samym kluczem `CLOUDPRINT_PRINT_KEY`. Aby wydrukować nowy PDF, usuń zmienną `CLOUDPRINT_DOCUMENT_ID` i ustaw nowy klucz.

Pełny opis przejścia i konfiguracji znajdziesz w [poradniku migracji do CloudPrint](https://cloudprint.me/pl/docs/migration/google-cloud-print/). Pakiet jest dostępny na [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
