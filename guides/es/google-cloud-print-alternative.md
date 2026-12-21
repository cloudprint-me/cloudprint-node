# Alternativa a Google Cloud Print para imprimir desde Node.js

Google retiró Google Cloud Print en enero de 2021. Si tu aplicación necesita seguir enviando PDF a una impresora remota, puedes usar CloudPrint, un servicio independiente que combina una API de servidor con un agente instalado en el equipo que imprime. [Aviso de Google](https://support.google.com/chrome/a/answer/9633006?hl=es)

[Leer en otro idioma](../README.md)

Para migrar, sustituye en tu backend las llamadas a la API de Google, crea credenciales OAuth para CloudPrint y guarda el nuevo `printerId` de cada impresora. Tu aplicación envía el documento a la API y CloudPrint Agent lo entrega a la impresora elegida.

## Prepara tu cuenta y tu impresora

1. Crea una cuenta de CloudPrint. Instala CloudPrint Agent en un equipo que ya pueda imprimir en la impresora de destino. Vincula el agente a tu cuenta y comprueba que la impresora aparezca en línea.
2. Crea credenciales de API con los permisos `printers:read`, `documents:write`, `print_jobs:write` y `print_jobs:read`. Guarda el secreto de cliente en el servidor.
3. Usa Node.js 22.17 o posterior e instala el SDK.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Imprime un PDF desde Node.js

Guarda este ejemplo como `print.mjs` y ejecútalo en dos pasos.

1. Define `CLOUDPRINT_CLIENT_ID` y `CLOUDPRINT_CLIENT_SECRET`, y deja `CLOUDPRINT_PRINTER_ID` sin definir. Ejecuta `node print.mjs` para ver las impresoras disponibles.
2. Pon el `printerId` de la impresora elegida en `CLOUDPRINT_PRINTER_ID` y asigna a `CLOUDPRINT_PRINT_KEY` una clave única para este trabajo. Coloca `document.pdf` en el directorio desde el que ejecutas el script y vuelve a ejecutar `node print.mjs --send` para enviar el PDF a la impresora.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

La primera consulta con `client.printJobs.get(printJobId)` puede mostrar que el trabajo sigue en cola. El estado `printed` indica que el servicio de impresión del sistema operativo aceptó el trabajo.

Si se agota el tiempo de espera al enviar el trabajo, asigna a `CLOUDPRINT_DOCUMENT_ID` el identificador que aparece al subir el archivo. Repite el envío con la misma impresora y la misma clave `CLOUDPRINT_PRINT_KEY`. Para imprimir otro PDF, elimina la variable `CLOUDPRINT_DOCUMENT_ID` y usa una clave nueva.

- [Guía de migración desde Google Cloud Print](https://cloudprint.me/es/docs/migration/google-cloud-print/)
- [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
