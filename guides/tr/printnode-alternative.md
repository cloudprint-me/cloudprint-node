# Node.js için PrintNode alternatifi

Node.js sunucunuz PDF belgelerini uzak yazıcılara PrintNode üzerinden gönderiyorsa bu iş akışını CloudPrint’e taşıyabilirsiniz. Sunucunuz CloudPrint API üzerinden yazdırma işini oluşturur. Hedef yazıcıdan çıktı alabilen bir bilgisayarda çalışan CloudPrint Agent da işi seçtiğiniz yazıcıya iletir.

[Bu kılavuzu başka bir dilde okuyun](../README.md#printnode)

## PrintNode’dan geçerken neler değişir?

- **Kimlik doğrulama.** HTTP Basic kimlik doğrulamasında kullandığınız PrintNode API anahtarı yerine CloudPrint’te yeni bir API istemcisi oluşturun. SDK, OAuth 2.0 Client Credentials akışıyla erişim belirtecini alır.
- **Yazıcı seçimi.** CloudPrint yazıcılarını `client.printers.iterate()` ile listeleyin. Her yazıcı için CloudPrint’in verdiği `printerId` değerini kaydedin ve PrintNode’dan gelen `printerId` değerini değiştirin.
- **Belge gönderimi.** PrintNode’a `contentType: 'pdf_base64'` ile `content` alanında gönderdiğiniz Base64 verisini `client.printJobs.fromBase64()` çağrısında `base64` alanına yazın. [PrintNode API başvurusu (İngilizce)](https://www.printnode.com/en/docs/api/curl)

Önce tek bir yazıcıyla deneme yapın. Geçiş sırasında her siparişin yazdırma işini yalnızca bir servis üzerinden göndererek çift çıktı almayı önleyin.

## CloudPrint’i hazırlayın ve SDK’yı kurun

CloudPrint hesabı oluşturun veya mevcut hesabınızla oturum açın. CloudPrint Agent’ı hedef yazıcıdan çıktı alabilen bir bilgisayara kurup hesabınıza bağlayın. Yazıcının çevrimiçi göründüğünü kontrol edin. API istemcinize `printers:read`, `documents:write`, `print_jobs:write` ve `print_jobs:read` izinlerini verin. İstemcinin gizli anahtarını yalnızca sunucunuzda saklayın.

Node.js 22.17 veya daha yeni bir sürüm kullanın ve projenizin dizininde şu komutu çalıştırın.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Node.js ile PDF yazdırma

1. Örneği `print.mjs` olarak kaydedin. `CLOUDPRINT_CLIENT_ID` ve `CLOUDPRINT_CLIENT_SECRET` ortam değişkenlerini ayarlayın. Yazıcıları listelemek için `CLOUDPRINT_PRINTER_ID` ayarlamadan `node print.mjs` komutunu çalıştırın.
2. Seçtiğiniz `printerId` değerini `CLOUDPRINT_PRINTER_ID` değişkenine atayın. Bu yazdırma işine özgü bir `CLOUDPRINT_PRINT_KEY` belirleyin. Yazdırmaya hazır küçük bir PDF dosyasını çalışma dizinine `document.pdf` adıyla koyun. Dosya adını ve Base64 içeriğini tek istekte göndermek için `node print.mjs --send` komutunu tekrar çalıştırın.

[`print.mjs`](../examples/printnode-alternative/print.mjs)

Dönen `printJobId` değerini kaydedip `client.printJobs.get(printJobId)` ile işin o anki durumunu sorgulayın. İş hâlâ bekliyor olabilir. `printed` durumu, işletim sisteminin yazdırma kuyruğunun işi kabul ettiğini gösterir. Fiziksel çıktıyı ayrıca kontrol edin.

Gönderim zaman aşımına uğrarsa PDF içeriğini, dosya adını ve yazıcıyı değiştirmeden aynı isteği ve idempotency anahtarını kullanın. İş kimliği elinizdeyse yeniden göndermeden önce durumu sorgulayın. Bilerek yeni bir çıktı almak istediğinizde yeni bir anahtar kullanın.

[CloudPrint geçiş kılavuzu (İngilizce)](https://cloudprint.me/docs/migration/printnode/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
