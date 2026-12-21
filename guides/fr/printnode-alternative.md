# Alternative à PrintNode pour Node.js

CloudPrint permet d’imprimer des PDF à distance depuis un serveur Node.js. Votre application crée une tâche via l’API CloudPrint. CloudPrint Agent l’envoie à l’imprimante choisie depuis un ordinateur déjà configuré pour l’utiliser.

[Lire ce guide dans une autre langue](../README.md#printnode)

## Migrer depuis PrintNode

- Remplacez la clé API PrintNode utilisée avec l’authentification HTTP Basic par des identifiants de client API CloudPrint. Le SDK obtient le jeton OAuth 2.0 avec le flux Client Credentials.
- Remplacez chaque `printerId` PrintNode par le `printerId` renvoyé par `client.printers.iterate()` dans CloudPrint.
- Si votre intégration envoie un PDF avec `contentType` à `pdf_base64`, transmettez la valeur de `content` dans `base64` via `client.printJobs.fromBase64()`.

Commencez par une seule imprimante et acheminez chaque tâche par un seul service pendant la bascule pour éviter les doubles impressions. [Référence de l’API PrintNode (en anglais)](https://www.printnode.com/en/docs/api/curl)

## Installer le SDK et connecter l’imprimante

Créez un compte CloudPrint. Installez CloudPrint Agent sur l’ordinateur qui a accès à l’imprimante, associez-le à votre compte et vérifiez que l’imprimante est en ligne. Utilisez Node.js 22.17 ou une version ultérieure.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Créez un client API CloudPrint avec les autorisations `printers:read`, `documents:write`, `print_jobs:write` et `print_jobs:read`. Conservez le secret client côté serveur.

## Imprimer un PDF avec Node.js

Enregistrez l’exemple sous `print.mjs`. Définissez `CLOUDPRINT_CLIENT_ID` et `CLOUDPRINT_CLIENT_SECRET`, puis lancez `node print.mjs` sans définir `CLOUDPRINT_PRINTER_ID` pour lister les imprimantes.

Placez un petit PDF prêt à imprimer dans le répertoire de travail sous le nom `document.pdf`. Renseignez `CLOUDPRINT_PRINTER_ID` avec le `printerId` choisi et attribuez une clé unique à cette tâche via `CLOUDPRINT_PRINT_KEY`. Relancez `node print.mjs --send`.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

L’exemple transmet le nom du fichier et le PDF encodé en Base64 dans une même requête. Enregistrez le `printJobId` renvoyé pour consulter l’état de la tâche avec `client.printJobs.get(printJobId)`. Elle peut être encore en attente. L’état `printed` indique que le gestionnaire d’impression du système a accepté le document.

Si l’envoi expire, renvoyez la même requête avec la même clé uniquement si le contenu, le nom du fichier et l’imprimante sont identiques. Pour lancer une nouvelle impression, utilisez une nouvelle clé.

[Guide de migration CloudPrint (en anglais)](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
