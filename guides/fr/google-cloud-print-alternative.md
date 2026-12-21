# Alternative à Google Cloud Print pour Node.js

Si votre application Node.js utilisait Google Cloud Print pour imprimer des PDF à distance, vous pouvez reprendre ce flux d’impression avec l’API CloudPrint. Votre serveur crée la tâche d’impression. CloudPrint Agent la transmet ensuite à l’imprimante depuis un ordinateur déjà configuré pour l’utiliser.

[Lire ce guide dans une autre langue](../README.md)

## Ce qui change lors de la migration

Google a mis fin à la prise en charge de Google Cloud Print en janvier 2021. Pour passer à CloudPrint, adaptez votre code d’impression, créez de nouveaux identifiants d’accès à l’API et remplacez les anciens identifiants d’imprimante par ceux de CloudPrint. [Guide de migration de Google](https://support.google.com/chrome/a/answer/9633006?hl=fr)

## Connecter une imprimante et installer le SDK Node.js

1. Créez un compte CloudPrint ou connectez-vous. Installez CloudPrint Agent sur un ordinateur depuis lequel vous pouvez déjà utiliser l’imprimante cible. Associez l’agent à votre compte et vérifiez que l’imprimante apparaît en ligne.
2. Utilisez Node.js 22.17 ou une version ultérieure. Exécutez la commande suivante dans votre projet.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Créez les identifiants du client API dans votre compte CloudPrint avec les autorisations `printers:read`, `documents:write`, `print_jobs:write` et `print_jobs:read`. Conservez le secret client côté serveur. Utilisez `client.printers.iterate()` pour récupérer le `printerId` de votre imprimante dans CloudPrint.

## Imprimer un PDF à distance avec Node.js

Enregistrez l’exemple sous `print.mjs`. Définissez `CLOUDPRINT_CLIENT_ID` et `CLOUDPRINT_CLIENT_SECRET`, laissez `CLOUDPRINT_PRINTER_ID` non définie, puis lancez `node print.mjs` pour afficher les imprimantes disponibles.

Placez un PDF prêt à imprimer dans votre répertoire de travail sous le nom `document.pdf`. Renseignez `CLOUDPRINT_PRINTER_ID` avec le `printerId` de l’imprimante choisie et définissez une valeur `CLOUDPRINT_PRINT_KEY` unique pour cette tâche. Relancez `node print.mjs --send` pour envoyer le PDF à l’imprimante.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

La méthode `client.printJobs.get(printJobId)` renvoie l’état de la tâche au moment de la consultation. Celle-ci peut encore être en attente. L’état `printed` indique que le gestionnaire d’impression du système d’exploitation a accepté le document.

Si le délai de réponse est dépassé, attribuez à `CLOUDPRINT_DOCUMENT_ID` l’identifiant affiché après le chargement du fichier. Réessayez avec la même imprimante et la même clé `CLOUDPRINT_PRINT_KEY`. Pour un nouveau PDF, supprimez la variable `CLOUDPRINT_DOCUMENT_ID` et utilisez une nouvelle clé.

Pour les étapes détaillées de configuration et de migration, consultez le [guide CloudPrint en anglais](https://cloudprint.me/docs/migration/google-cloud-print/). Le [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node).
