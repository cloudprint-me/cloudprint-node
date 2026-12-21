# Imprimer des étiquettes ZPL avec Node.js

Votre application Node.js envoie les commandes ZPL à l’API CloudPrint en mode RAW. CloudPrint Agent les transmet à l’imprimante d’étiquettes depuis un ordinateur déjà configuré pour imprimer sur ce périphérique.

[Lire ce guide dans une autre langue](../README.md#zpl-label-printing)

## Vérifier la compatibilité de l’imprimante

Créez un compte CloudPrint. Installez CloudPrint Agent sur l’ordinateur qui a accès à l’imprimante, associez-le à votre compte et vérifiez que l’agent et l’imprimante sont en ligne. Dans la liste renvoyée par l’API, recherchez un profil `zpl` dans `capabilities.languageProfiles` et vérifiez que `endpoint.rawPassthroughAvailable` vaut `true`. Vérifiez ces deux critères sur votre imprimante Zebra ou sur tout autre modèle compatible ZPL.

Utilisez Node.js 22.17 ou une version ultérieure.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

Créez un client API CloudPrint avec les autorisations `printers:read`, `documents:write`, `print_jobs:write` et `print_jobs:read`. Conservez le secret client côté serveur.

## Imprimer une étiquette avec un code-barres Code 128

Enregistrez l’exemple sous `print-zpl.mjs`. Définissez `CLOUDPRINT_CLIENT_ID` et `CLOUDPRINT_CLIENT_SECRET`, puis lancez `node print-zpl.mjs` sans définir `CLOUDPRINT_PRINTER_ID` pour lister les imprimantes compatibles en ligne.

Renseignez `CLOUDPRINT_PRINTER_ID` avec le `printerId` choisi et attribuez à cette tâche une clé unique via `CLOUDPRINT_PRINT_KEY`. Chargez des étiquettes d’environ 100 × 50 mm pour une imprimante à 203 ppp, puis relancez `node print-zpl.mjs --send` pour envoyer une étiquette de test.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Le script contient le modèle ZPL de 800 × 400 points avec le texte `CLOUDPRINT DEMO` et un code-barres pour `ORDER-1042`. Aucun fichier ZPL local n’est nécessaire. Adaptez les dimensions et les positions dans le modèle si le support ou la résolution change. `client.printJobs.fromBase64()` transmet les octets du ZPL encodés en Base64 avec `language: 'zpl'` et `base64`.

Conservez le `printJobId` pour suivre la tâche avec `client.printJobs.get(printJobId)`. L’état `printed` indique que la file d’impression du système a accepté la tâche. Avant le déploiement, contrôlez l’étiquette imprimée et scannez le code-barres. Si aucune imprimante n’apparaît, vérifiez l’agent, la file d’impression, le profil ZPL et le mode RAW.

Si l’envoi expire, renvoyez les mêmes données avec la même clé. Pour une nouvelle impression volontaire, utilisez une nouvelle clé.

[Imprimer des étiquettes avec CloudPrint (en anglais)](https://cloudprint.me/docs/guides/label-printing/) · [Formats et langages d’impression RAW (en anglais)](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
