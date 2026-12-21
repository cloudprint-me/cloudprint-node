# Node.js ile ZPL etiket yazdırma

CloudPrint SDK ile bir Node.js sunucusundan ZPL destekli bir etiket yazıcısına barkodlu etiket gönderebilirsiniz. Uygulamanız ZPL komutlarını hazırlar ve CloudPrint API’ye RAW olarak gönderir. CloudPrint Agent, işi hedef yazıcıya erişebilen bir bilgisayardan yazıcıya iletir.

[Bu kılavuzu başka bir dilde okuyun](../README.md#zpl-label-printing)

## Yazıcının ZPL ve RAW desteğini kontrol edin

Bir CloudPrint hesabı oluşturun veya mevcut hesabınızla oturum açın. CloudPrint Agent’ı hedef yazıcıdan çıktı alabilen bir bilgisayara kurup hesabınıza bağlayın. Agent’ın ve yazıcının çevrimiçi olduğunu doğrulayın. Zebra modelleri dahil olmak üzere uyumluluğu yazıcının bildirdiği özelliklerden kontrol edin. `capabilities.languageProfiles` listesinde `zpl` profili yer almalı ve `endpoint.rawPassthroughAvailable` değeri `true` olmalıdır.

CloudPrint’te `printers:read`, `documents:write`, `print_jobs:write` ve `print_jobs:read` izinlerine sahip bir API istemcisi oluşturun. İstemci sırrını sunucunuzda saklayın. Node.js 22.17 veya üzerini kullanan projenizde paketi yükleyin.

```sh
git clone --depth 1 https://github.com/cloudprint-me/cloudprint-node.git
(cd cloudprint-node && npm ci && npm pack)
npm install ./cloudprint-node/cloudprint-*.tgz
```

## Code 128 barkodlu deneme etiketi yazdırın

1. Örneği `print-zpl.mjs` olarak kaydedin. `CLOUDPRINT_CLIENT_ID` ve `CLOUDPRINT_CLIENT_SECRET` değişkenlerini ayarlayın. RAW iletimini destekleyen çevrimiçi ZPL yazıcıları listelemek için `CLOUDPRINT_PRINTER_ID` ayarlanmadan `node print-zpl.mjs` komutunu çalıştırın. Yazıcı listede yoksa Agent’ın durumunu, yazdırma kuyruğunu, ZPL profilini ve RAW iletim desteğini kontrol edin.
2. Seçtiğiniz `printerId` değerini `CLOUDPRINT_PRINTER_ID` değişkenine atayın. Bu iş için benzersiz bir idempotency anahtarını `CLOUDPRINT_PRINT_KEY` değişkenine yazın. Uygun boyutta etiket takın ve bir deneme etiketi göndermek için `node print-zpl.mjs --send` komutunu yeniden çalıştırın.

Betikteki ZPL şablonu `CLOUDPRINT DEMO` yazısını ve `ORDER-1042` için bir Code 128 barkodu basar. Şablon 800 × 400 nokta boyutundadır ve 203 dpi çözünürlükte yaklaşık 100 × 50 mm’ye karşılık gelir. Farklı etiket boyutları ya da baskı çözünürlükleri için ölçüleri ve konumları ayarlayın. Betik ZPL verisini Base64 ile kodlar ve `client.printJobs.fromBase64()` çağrısında `language: 'zpl'` ile `base64` alanlarını gönderir.

[`print-zpl.mjs`](../examples/print-zpl-labels/print-zpl.mjs)

Dönen `printJobId` değerini kaydedin ve durumu `client.printJobs.get(printJobId)` ile sorgulayın. `printed` durumu, işletim sisteminin işi yazdırma kuyruğuna kabul ettiğini gösterir. Kullanıma almadan önce deneme etiketini kontrol edin ve barkodu okutun. Gönderim zaman aşımına uğrarsa aynı verilerle ve aynı anahtarla tekrar deneyin. Bilerek bir etiket daha göndereceğinizde yeni bir anahtar kullanın.

[Etiket yazdırma kılavuzu (İngilizce)](https://cloudprint.me/docs/guides/label-printing/) · [PDF ve RAW yazdırma biçimleri (İngilizce)](https://cloudprint.me/docs/guides/print-formats/) · [CloudPrint SDK](https://github.com/cloudprint-me/cloudprint-node)
