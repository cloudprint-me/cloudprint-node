# Jak drukować etykiety ZPL z Node.js

Jeśli Twój system magazynowy lub sklep generuje etykiety ZPL, możesz zlecać ich wydruk z serwera Node.js. Aplikacja przekazuje polecenia jako dane RAW do API CloudPrint, a CloudPrint Agent na komputerze z dostępem do zgodnej drukarki przesyła je do urządzenia.

[Przeczytaj poradnik w innym języku](../README.md#zpl-label-printing)

## Przygotuj drukarkę i zainstaluj SDK

Zaloguj się do CloudPrint. Zainstaluj CloudPrint Agent na komputerze, z którego możesz już drukować etykiety, i połącz go z kontem. Sprawdź, czy agent i drukarka są online. Na liście `capabilities.languageProfiles` drukarki musi być profil `zpl`, a `endpoint.rawPassthroughAvailable` musi mieć wartość `true`. Sprawdź te parametry także w przypadku drukarki Zebra, ponieważ sama marka nie potwierdza zgodności.

Użyj Node.js 22.17 lub nowszej wersji i zainstaluj SDK.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Utwórz klienta API z uprawnieniami `printers:read`, `documents:write`, `print_jobs:write` i `print_jobs:read`. Przechowuj sekret klienta wyłącznie na serwerze.

## Wydrukuj etykietę próbną z kodem kreskowym

1. Zapisz przykład jako `print-zpl.mjs`. Ustaw `CLOUDPRINT_CLIENT_ID` i `CLOUDPRINT_CLIENT_SECRET`, a następnie uruchom `node print-zpl.mjs` bez ustawiania `CLOUDPRINT_PRINTER_ID`. Skrypt wyświetli dostępne drukarki obsługujące ZPL i przesyłanie danych RAW.
2. Przypisz `printerId` wybranej drukarki do `CLOUDPRINT_PRINTER_ID`. Ustaw `CLOUDPRINT_PRINT_KEY` na unikalny klucz idempotencji dla tego wydruku i uruchom `node print-zpl.mjs --send` ponownie.

Skrypt zawiera gotowy szablon ZPL z napisem `CLOUDPRINT DEMO` i kodem kreskowym Code 128 o wartości `ORDER-1042`. Szablon ma 800 × 400 punktów druku, czyli w przybliżeniu 100 × 50 mm przy 203 dpi. Użyj etykiet w tym rozmiarze. Jeśli używasz innego formatu lub rozdzielczości, dopasuj wymiary i położenie elementów w szablonie.

Przykład koduje polecenia ZPL w Base64 i wysyła je metodą `client.printJobs.fromBase64()` z parametrami `language: 'zpl'` oraz `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Zapisz `printJobId` i sprawdź stan zadania przez `client.printJobs.get(printJobId)`. Status `printed` oznacza, że kolejka systemowa przyjęła zadanie. Przed wdrożeniem obejrzyj wydruk i zeskanuj kod kreskowy. Jeśli drukarki nie ma na liście, sprawdź połączenie agenta, kolejkę oraz obsługę ZPL i RAW.

Jeśli żądanie przekroczy limit czasu, wyślij ponownie te same dane z tym samym kluczem. Nowego klucza użyj, gdy chcesz wydrukować kolejną etykietę.

[Drukowanie etykiet i kodów kreskowych w CloudPrint](https://cloudprint.me/pl/docs/guides/label-printing/) · [PDF i języki drukarek RAW](https://cloudprint.me/pl/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
