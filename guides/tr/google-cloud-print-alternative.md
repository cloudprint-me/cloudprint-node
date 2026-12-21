# Node.js için Google Cloud Print alternatifi

Node.js sunucunuz Google Cloud Print üzerinden uzak bir yazıcıya PDF gönderiyorsa bu iş akışını CloudPrint API’ye taşıyabilirsiniz. Sunucunuz yazdırma işini oluşturur. CloudPrint Agent ise işi, yazıcıyı zaten kullanabilen bir bilgisayardan yazıcıya gönderir.

[Bu kılavuzu başka bir dilde okuyun](../README.md)

## CloudPrint’e geçerken neler değişir?

Google, Cloud Print desteğini Ocak 2021’de sonlandırdı. CloudPrint’e geçmek için yazdırma entegrasyonunuzu güncelleyin, yeni API kimlik bilgileri oluşturun ve eski yazıcı kimlikleri yerine CloudPrint’in verdiği kimlikleri kullanın. [Google’ın geçiş kılavuzu](https://support.google.com/chrome/a/answer/9633006?hl=tr)

## Yazıcıyı bağlayın ve Node.js SDK’sını kurun

1. CloudPrint hesabı oluşturun veya mevcut hesabınızla oturum açın. CloudPrint Agent’ı hedef yazıcıdan çıktı alabilen bir bilgisayara kurun. Agent’ı hesabınıza bağlayın ve yazıcının çevrimiçi göründüğünü kontrol edin.
2. Node.js 22.17 veya daha yeni bir sürüm kullanın. Projenizin dizininde şu komutu çalıştırın.

   ```sh
   git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
   (cd cloudprint-node && npm ci && npm pack)
   npm install ./cloudprint-node/cloudprint-*.tgz
   ```

3. CloudPrint hesabınızda `printers:read`, `documents:write`, `print_jobs:write` ve `print_jobs:read` izinleriyle API istemci kimlik bilgileri oluşturun. İstemci sırrını sunucunuzda saklayın. Yazıcının CloudPrint `printerId` değerini `client.printers.iterate()` ile bulabilirsiniz.

## Node.js ile uzak bir yazıcıda PDF yazdırma

Örneği `print.mjs` adıyla kaydedin ve `CLOUDPRINT_CLIENT_ID` ile `CLOUDPRINT_CLIENT_SECRET` ortam değişkenlerini ayarlayın. Yazıcıları listelemek için `CLOUDPRINT_PRINTER_ID` ayarlamadan `node print.mjs` komutunu çalıştırın. Ardından bu değişkeni seçtiğiniz `printerId` değerine ayarlayın ve yazdırma işi için benzersiz bir `CLOUDPRINT_PRINT_KEY` belirleyin. Yazdırmaya hazır PDF’yi çalışma dizinine `document.pdf` adıyla koyun. PDF’yi göndermek için `node print.mjs --send` komutunu tekrar çalıştırın.

[`print.mjs`](../examples/google-cloud-print-alternative/print.mjs)

`client.printJobs.get(printJobId)` işin o anki durumunu döndürür. Sorguladığınız anda iş hâlâ kuyrukta olabilir. `printed` durumu, işletim sisteminin yazdırma kuyruğunun belgeyi kabul ettiğini gösterir.

İsteğin zaman aşımına uğraması durumunda `CLOUDPRINT_DOCUMENT_ID` değişkenine dosya yüklendikten sonra gösterilen kimliği atayın. Aynı yazıcı ve aynı `CLOUDPRINT_PRINT_KEY` değeriyle yeniden deneyin. Yeni bir PDF için `CLOUDPRINT_DOCUMENT_ID` değişkenini kaldırın ve yeni bir anahtar kullanın.

Kurulum ve geçiş adımlarının tamamı için [CloudPrint geçiş kılavuzuna (İngilizce)](https://cloudprint.me/docs/migration/google-cloud-print/) ve [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node) bakın.
