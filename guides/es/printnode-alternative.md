# Alternativa a PrintNode para imprimir desde Node.js

Si tu aplicación en Node.js usa PrintNode para enviar PDF a una impresora remota, puedes migrar ese flujo a CloudPrint. Tu servidor crea el trabajo mediante la API y CloudPrint Agent lo envía a la impresora desde una computadora que ya puede imprimir en ella.

[Consultar las guías en otros idiomas](../README.md#printnode)

## Qué cambia al migrar desde PrintNode

- **Autenticación.** Sustituye la clave de API que usabas con autenticación HTTP básica por las credenciales de un cliente de API de CloudPrint. El SDK se encarga de obtener el token mediante OAuth 2.0 Client Credentials.
- **Impresoras.** Busca la impresora con `client.printers.iterate()` y guarda su `printerId` en CloudPrint. Usa ese identificador en lugar del `printerId` de PrintNode al enviar trabajos.
- **Envío del PDF.** Si usabas `contentType: 'pdf_base64'` y `content`, llama a `client.printJobs.fromBase64()` y pasa el PDF codificado en `base64`. [Referencia de la API de PrintNode](https://www.printnode.com/en/docs/api/curl)

Prueba el cambio con una sola impresora. Envía los trabajos de esa impresora por un servicio a la vez para evitar duplicados.

## Preparar el SDK de CloudPrint

1. Crea una cuenta de CloudPrint, instala CloudPrint Agent, conéctalo a tu cuenta y comprueba que la impresora figure en línea.
2. Usa Node.js 22.17 o posterior e instala el SDK.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. Crea credenciales de API con los permisos `printers:read`, `documents:write`, `print_jobs:write` y `print_jobs:read`. Guarda el secreto en el servidor.

## Imprimir un PDF desde Node.js

Guarda el ejemplo como `print.mjs` y configura `CLOUDPRINT_CLIENT_ID` y `CLOUDPRINT_CLIENT_SECRET`. Ejecuta `node print.mjs` sin definir `CLOUDPRINT_PRINTER_ID` para listar las impresoras. Asigna el `printerId` elegido a `CLOUDPRINT_PRINTER_ID` y una clave única para ese trabajo a `CLOUDPRINT_PRINT_KEY`. Coloca un PDF pequeño listo para imprimir en el directorio de trabajo con el nombre `document.pdf` y vuelve a ejecutar `node print.mjs --send`.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

El SDK envía el nombre y el PDF en Base64 en una sola solicitud de creación del trabajo. Guarda el `printJobId` devuelto y consulta el estado con `client.printJobs.get(printJobId)`. El trabajo aún puede estar pendiente. El estado `printed` indica que la cola de impresión del sistema operativo lo aceptó.

Si la solicitud vence sin respuesta, reinténtala con la misma clave, el mismo contenido, nombre de archivo e impresora. Usa una clave nueva si quieres imprimir otra copia.

[Guía de migración a CloudPrint](https://cloudprint.me/es/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
