# Cómo imprimir etiquetas ZPL desde Node.js

Con el SDK de CloudPrint puedes enviar comandos ZPL desde tu servidor Node.js a una impresora de etiquetas. La API recibe los comandos como datos RAW y CloudPrint Agent los entrega a la impresora desde un equipo que ya puede imprimir en ella.

[Leer esta guía en otro idioma](../README.md#zpl-label-printing)

## Prepara la impresora y las credenciales

1. Crea una cuenta de CloudPrint e instala CloudPrint Agent en el equipo que usa la impresora. Vincula el agente a tu cuenta y comprueba que tanto el agente como la impresora aparezcan en línea.
2. Verifica que `capabilities.languageProfiles` incluya `zpl` y que `endpoint.rawPassthroughAvailable` sea `true`. La compatibilidad con el envío directo de comandos RAW depende de la impresora y de su cola de impresión.
3. Usa Node.js 22.17 o posterior. Crea un cliente de API con los permisos `printers:read`, `documents:write`, `print_jobs:write` y `print_jobs:read`. Guarda el secreto en el servidor e instala el SDK.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

## Imprime una etiqueta ZPL con código de barras

Guarda el ejemplo como `print-zpl.mjs` y configura `CLOUDPRINT_CLIENT_ID` y `CLOUDPRINT_CLIENT_SECRET`. Ejecuta `node print-zpl.mjs` sin definir `CLOUDPRINT_PRINTER_ID` para listar las impresoras en línea compatibles con ZPL y RAW. Asigna el `printerId` elegido a `CLOUDPRINT_PRINTER_ID` y una clave única para ese trabajo a `CLOUDPRINT_PRINT_KEY`. Ejecuta `node print-zpl.mjs --send` otra vez para enviar una etiqueta de prueba.

La plantilla incluida mide 800 × 400 puntos, unos 100 × 50 mm a 203 ppp. Contiene el texto `CLOUDPRINT DEMO` y un código de barras Code 128 para `ORDER-1042`. Carga etiquetas del tamaño correspondiente y ajusta las dimensiones y las posiciones si usas otro tamaño o resolución. `client.printJobs.fromBase64()` envía los comandos ZPL codificados en Base64 con `language: 'zpl'` y `base64`.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Si la impresora no aparece en la lista, revisa si el agente está conectado y si la cola admite ZPL en RAW.

Guarda el `printJobId` y consulta el estado con `client.printJobs.get(printJobId)`. El estado `printed` indica que la cola de impresión aceptó el trabajo. Antes de pasar a producción, revisa la etiqueta impresa y escanea el código de barras. Si se agota el tiempo de espera al enviar el trabajo, reinténtalo con los mismos datos y la misma clave. Usa una clave nueva para volver a imprimir de forma intencional.

[Guía de impresión de etiquetas](https://cloudprint.me/es/docs/guides/label-printing/) · [Formatos de impresión y lenguajes RAW](https://cloudprint.me/es/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
