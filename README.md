# Nöbet

Tarayıcıda oynanan bir anestezi nöbeti simülasyonu. Saat 23:42, nöbetçi anestezi uzmanı sizsiniz: gece boyunca gelen altı vakada hastayı uyutur, ameliyat boyunca izler ve uyandırırsınız. Vakalar giderek zorlaşır; hasta kaybedilebilir.

*A browser game (Turkish only): one night on call as the anaesthetist of a teaching hospital. Six cases of increasing difficulty, played in first person in a stylised 3D operating room.*

## Özellikler

- Birinci şahıs, stilize 3B ameliyathane (three.js)
- Canlı hasta monitörü: EKG, SpO₂, kan basıncı, kapnografi
- İlaçlar için basit farmakokinetik model; hasta verdiğiniz doza ve zamana göre tepki verir
- Altı vaka, ilk vakada isteğe bağlı etkileşimli rehber
- Önce telefon için tasarlandı: yatay ekran, dokunmatik
- Monitör ve alarm sesleri tarayıcıda sentezlenir; tek ses dosyası kısık çalan arka plan müziğidir
- Derleme adımı ve bağımlılık yoktur; düz HTML, CSS ve JavaScript

## Çalıştırma

Oyun ES modülleri kullandığı için dosyayı çift tıklayarak değil, bir yerel sunucu üzerinden açın:

```
npx http-server -p 8080 -c-1 .
```

Sonra tarayıcıda `http://localhost:8080` adresine gidin. Telefonda denemek için aynı ağdaki bilgisayarın adresini kullanın ve telefonu yatay tutun.

Yayınlamak için depo içeriğini herhangi bir statik barındırma hizmetine olduğu gibi yükleyebilirsiniz.

## Testler

Simülasyon motoru tarayıcı olmadan Node ile sınanır:

```
node tests/engine.test.js
node tests/world.test.js
node tests/akis.test.js
```

## Klasörler

| Yol | İçerik |
| --- | --- |
| `index.html` | Tek sayfa |
| `js/` | Simülasyon motoru: hasta, ilaçlar, vakalar, dünya adımı |
| `js/app/` | Sunum: sahne, monitör, arayüz, rehber, ses |
| `css/` | Arayüz stilleri |
| `img/` | Açılış görseli |
| `audio/` | Arka plan müziği |
| `vendor/three/` | three.js (MIT lisansı, bkz. `vendor/three/LICENSE`) |
| `tests/` | Node testleri |

## Önemli not

Bu bir oyundur; klinik rehber, eğitim materyali ya da tıbbi tavsiye değildir. İlaç dozları, süreler ve fizyoloji oyun için sadeleştirilmiştir ve bir hekim tarafından gözden geçirilmemiştir. Hastane, hastalar ve çalışanlar kurgusaldır.

## Lisans

Oyunun kodu [MIT lisansı](LICENSE) ile yayımlanır. three.js kendi MIT lisansıyla `vendor/three/` içinde yer alır.
