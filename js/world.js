/* NÖBET — dünya: vaka akışı, ilaç arabası, eylemler, muayene, tetkik, odadaki insanlar, gözlem (monitörün gördüğü) ve kayıt.
   Saf mantık; arayüz yalnızca dispatch() ile komut verir ve view() ile okur. Eylem listesi vakadan ve krizden bağımsızdır. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var U = AN.util, S = AN.sim, C = AN.cond, D = AN.data;
  var W = AN.world = {};

  W.TITLE = 'Nöbet';   /* çalışma adı; tek yerden değişir */

  /* ---------- İlaç arabası: her vakada aynı ---------- */
  /* tur: iv (farmakokinetik model), vazo (bolus vazoaktif), ozel (dünya katmanında işlenir), inf (sürekli infüzyon) */
  W.catalog = [
    { id: 'propofol', ad: 'Propofol', etiket: '%1 · 10 mg/mL', grup: 'İndüksiyon', tur: 'iv', birim: 'mg', dozlar: [30, 50, 100, 150, 200], renk: '#f4f1e6' },
    { id: 'ketamine', ad: 'Ketamin', etiket: '50 mg/mL', grup: 'İndüksiyon', tur: 'iv', birim: 'mg', dozlar: [20, 50, 70, 100, 140], renk: '#f2c94c' },
    { id: 'fentanyl', ad: 'Fentanil', etiket: '50 µg/mL', grup: 'Opioid', tur: 'iv', birim: 'µg', dozlar: [50, 100, 150, 250], renk: '#5aa9e6' },
    { id: 'remifentanil', ad: 'Remifentanil', etiket: 'infüzyon', grup: 'Opioid', tur: 'inf', birim: 'µg/kg/dk', dozlar: [0, 0.05, 0.1, 0.2, 0.3], renk: '#5aa9e6' },
    { id: 'rocuronium', ad: 'Roküronyum', etiket: '10 mg/mL', grup: 'Kas gevşetici', tur: 'iv', birim: 'mg', dozlar: [10, 30, 50, 70, 100], renk: '#e5484d' },
    { id: 'succinylcholine', ad: 'Süksinilkolin', etiket: '20 mg/mL', grup: 'Kas gevşetici', tur: 'iv', birim: 'mg', dozlar: [50, 80, 100, 150], renk: '#e5484d' },
    { id: 'sugammadex', ad: 'Sugammadeks', etiket: '200 mg flakon', grup: 'Geri döndürme', tur: 'iv', birim: 'mg', dozlar: [200, 400], stok: 'sugammadeks', renk: '#b0b6c2' },
    { id: 'neoAtropin', ad: 'Neostigmin + Atropin', etiket: '2,5 mg + 1 mg', grup: 'Geri döndürme', tur: 'ozel', birim: 'mg', dozlar: [2.5], renk: '#b0b6c2' },
    { id: 'ephedrine', ad: 'Efedrin', etiket: '5 mg/mL (sulandırılmış)', grup: 'Dolaşım', tur: 'vazo', birim: 'mg', dozlar: [5, 10, 15], renk: '#a78bfa' },
    { id: 'adrenaline', ad: 'Adrenalin', etiket: '10 µg/mL (sulandırılmış)', grup: 'Dolaşım', tur: 'vazo', birim: 'µg', dozlar: [10, 20, 50, 100], renk: '#a78bfa' },
    { id: 'adrenalin1mg', ad: 'Adrenalin 1 mg', etiket: '1 mg/mL ampul, IV', grup: 'Dolaşım', tur: 'vazo', birim: 'mg', dozlar: [1], renk: '#a78bfa' },
    { id: 'adrenalinIM', ad: 'Adrenalin IM', etiket: '1 mg/mL, uyluk', grup: 'Dolaşım', tur: 'ozel', birim: 'mg', dozlar: [0.5], renk: '#a78bfa' },
    { id: 'adrenalinInf', ad: 'Adrenalin infüzyonu', etiket: 'pompa', grup: 'Dolaşım', tur: 'inf', birim: 'µg/kg/dk', dozlar: [0, 0.02, 0.05, 0.1, 0.2], renk: '#a78bfa' },
    { id: 'noradrenaline', ad: 'Noradrenalin infüzyonu', etiket: 'pompa', grup: 'Dolaşım', tur: 'inf', birim: 'µg/kg/dk', dozlar: [0, 0.05, 0.1, 0.2, 0.4], renk: '#a78bfa' },
    { id: 'atropine', ad: 'Atropin', etiket: '0,5 mg/mL', grup: 'Dolaşım', tur: 'vazo', birim: 'mg', dozlar: [0.5, 1], renk: '#7ccf8a' },
    { id: 'kristaloid', ad: 'Laktatlı Ringer', etiket: '500 mL', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'mL', dozlar: [250, 500, 1000], renk: '#cfe8ff' },
    { id: 'sf', ad: 'Serum fizyolojik %0,9', etiket: '500 mL', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'mL', dozlar: [250, 500, 1000], renk: '#cfe8ff' },
    { id: 'es', ad: 'Eritrosit süspansiyonu', etiket: 'ES · ünite', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'ünite', dozlar: [1, 2], stok: 'es', renk: '#b3261e' },
    { id: 'tdp', ad: 'Taze donmuş plazma', etiket: 'TDP · ünite', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'ünite', dozlar: [1, 2], stok: 'tdp', renk: '#e9c46a' },
    { id: 'trombosit', ad: 'Trombosit süspansiyonu', etiket: 'aferez ünitesi', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'ünite', dozlar: [1], stok: 'trombosit', renk: '#f0d9a0' },
    { id: 'fibrinojen', ad: 'Fibrinojen konsantresi', etiket: '2 g flakon', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'g', dozlar: [2, 4], stok: 'fibrinojen', renk: '#e8e0c8' },
    { id: 'kalsiyum', ad: 'Kalsiyum glukonat', etiket: '%10 · 10 mL = 1 g', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'g', dozlar: [1, 2], renk: '#d9d9d9' },
    { id: 'kalsiyumKlorur', ad: 'Kalsiyum klorür', etiket: '%10 · 10 mL = 1 g (büyük ven)', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'g', dozlar: [0.5, 1], renk: '#d9d9d9' },
    { id: 'txa', ad: 'Traneksamik asit', etiket: '1 g', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'g', dozlar: [1], renk: '#d9d9d9' },
    { id: 'magnezyum', ad: 'Magnezyum sülfat', etiket: '%15 · 1,5 g/10 mL', grup: 'Diğer', tur: 'ozel', birim: 'g', dozlar: [2], renk: '#d9d9d9' },
    { id: 'salbutamol', ad: 'Ventolin (salbutamol)', etiket: 'inhaler, devreden', grup: 'Diğer', tur: 'ozel', birim: 'puf', dozlar: [10], renk: '#8ecae6' },
    { id: 'steroid', ad: 'Prednol-L (metilprednizolon)', etiket: '250 mg flakon', grup: 'Diğer', tur: 'ozel', birim: 'mg', dozlar: [80, 125], renk: '#d9d9d9' },
    { id: 'feniramin', ad: 'Avil (feniramin)', etiket: '45,5 mg/2 mL ampul', grup: 'Diğer', tur: 'ozel', birim: 'mg', dozlar: [45.5], renk: '#d9d9d9' },
    { id: 'sefazolin', ad: 'Sefazolin', etiket: '1 g flakon', grup: 'Diğer', tur: 'ozel', birim: 'g', dozlar: [2], renk: '#d9d9d9' },
    { id: 'pipTaz', ad: 'Piperasilin-tazobaktam', etiket: '4,5 g flakon', grup: 'Diğer', tur: 'ozel', birim: 'g', dozlar: [4.5], renk: '#d9d9d9' },
    { id: 'propofolInf', ad: 'Propofol infüzyonu', etiket: 'pompa', grup: 'İndüksiyon', tur: 'inf', birim: 'mg/kg/sa', dozlar: [0, 4, 6, 8, 10], renk: '#f4f1e6' },
    { id: 'dantrolen', ad: 'Dantrolen', etiket: '20 mg flakon', grup: 'Diğer', tur: 'ozel', birim: 'mg', dozlar: [100, 200, 300], stok: 'dantrolen', renk: '#e8a33d' },
    { id: 'sfSoguk', ad: 'Soğuk serum fizyolojik', etiket: '4 °C · 1000 mL', grup: 'Sıvı ve kan', tur: 'ozel', birim: 'mL', dozlar: [500, 1000], renk: '#9ad0f5' },
    { id: 'insulinGlukoz', ad: 'İnsülin + glukoz', etiket: '10 IU + 25 g', grup: 'Diğer', tur: 'ozel', birim: 'set', dozlar: [1], renk: '#d9d9d9' },
    { id: 'bikarbonat', ad: 'Sodyum bikarbonat', etiket: '%8,4 · 50 mmol', grup: 'Diğer', tur: 'ozel', birim: 'mmol', dozlar: [50], renk: '#d9d9d9' }
  ];
  W.drug = function (id) { for (var i = 0; i < W.catalog.length; i++) if (W.catalog[i].id === id) return W.catalog[i]; return null; };

  /* Odadaki insanlar (kişi kimlikleri arayüz için) */
  W.people = {
    hasan: { ad: 'Hasan', unvan: 'Anestezi teknikeri' },
    elif: { ad: 'Dr. Elif', unvan: 'Nöbetçi anestezi asistanı' },
    sevgi: { ad: 'Sevgi', unvan: 'Sirküle hemşire' },
    mustafa: { ad: 'Op. Dr. Mustafa', unvan: 'Cerrah' }
  };

  /* ---------- Vakalar ---------- */
  W.scenarios = {
    dalak: {
      seviye: 4,
      ad: 'Dalak yaralanması', oda: 'Acil Salon 1', saat: 24 * 60 + 210 /* 03:30; gece vakadan vakaya ilerler */,
      hasta: { id: 'dalak', sex: 'E', age: 36, kg: 82, cm: 178, hb: 10.4, hypovolemiaL: 1.25, temp: 36.1, hr0: 78 },
      kimlik: { ad: 'S. K.', protokol: '2471-A', kan: 'A Rh(+)', yas: 36, cins: 'E' },
      intro: [
        { who: 'hasan', text: 'Hocam, otuz altı yaşında erkek, trafik kazası, dalak kanaması. Hasta masada.' },
        { who: 'hasan', text: 'İki geniş damar yolu var, monitör takılı. Dosyası yan masada.' },
        { who: 'mustafa', text: 'Hocam hasta kanıyor. Siz hazır olunca hemen giriyoruz.', mood: 'sert' }
      ],
      cerrahDurum: { bekliyor: 'Sizi bekliyoruz hocam.', insizyon: 'Giriyoruz.', acik: 'Karın kan dolu, dalağa ulaşmaya çalışıyorum. Tansiyonu tutun.', kontrol: 'Pedikül klempte. Şimdilik kuru.',
        splenektomi: 'Dalağı çıkarıyorum. On dakika.', kapama: 'Kapatıyoruz. Yedi dakika.', bitti: 'Bitti hocam.' },
      fazlar: {
        insizyon: { ad: 'Cilt insizyonu', sure: 75, stim: 0.85, next: 'acik', saha: 'Cilt ve fasya açılıyor.' },
        acik: { ad: 'Karın açıldı', sure: 330, stim: 0.9, next: 'kontrol', saha: 'Karın kanla dolu; cerrah eliyle dalağı kavramaya çalışıyor, iki aspiratör çalışıyor.' },
        kontrol: { ad: 'Dalak pedikülü klemplendi', sure: 60, stim: 0.6, next: 'splenektomi', saha: 'Dalak pedikülü klemplenmiş; saha görece kuru.' },
        splenektomi: { ad: 'Splenektomi', sure: 540, stim: 0.6, next: 'kapama', saha: 'Splenektomi sürüyor; sızıntı tarzında kanama.' },
        kapama: { ad: 'Karın kapatılıyor', sure: 420, stim: 0.5, next: 'bitti', saha: 'Karın kapatılıyor.' },
        bekliyor: { saha: 'Karın boyanmış, örtülmüş; cerrahlar bekliyor. Karın gergin ve distandü.' },
        bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
      },
      aspirator: true, arrestDurdur: true, ilkNibp: { sys: 80, dia: 61 }, ilkCv: { hr: 97, map: 66 },
      tup: { normal: 23, endo: 27 },
      ilkLab: { lactate: 3.4, k: 4.0, glucose: 128 },
      grafiKemik: 'Sol 9. ve 10. kotlarda kırık, belirgin deplase değil.', grafiKalp: 'Mediasten genişlemesi yok, kalp gölgesi sınırlarda.',
      rem: [
        { k: 'f1', who: 'mustafa', text: ['Karın kanla dolu hocam; aspiratörler yetişmiyor.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'acik' && w.surgery.phaseT >= 15; } },
        { k: 'f2', who: 'mustafa', text: ['Pedikülü tuttum; saha biraz görünüyor.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kontrol'; } },
        { k: 'f3', who: 'mustafa', text: ['Kapamaya geçiyorum hocam.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kapama'; } },
        { k: 'bekle', who: 'mustafa', text: ['Hocam, hasta kötüleşiyor. Ne zaman başlayabiliriz?', 'Hocam, tansiyon düşüyor. Karnı açmamız lazım; hazır mısınız?', 'Ben hazırım hocam; siz söyleyin, hemen giriyoruz.'], seq: true, cd: 300, max: 3, test: function (w) { return w.surgery.phase === 'bekliyor' && w.t >= 300 && w.p.resp.airway !== 'ett'; } }
      ],
      conds: ['dalakKanamasi', 'rokAnafilaksi', 'tokMide'],
      stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 2 },
      koag: { fib: 238, plt: 212, act: 90, ica: 1.17 },   /* başlangıç: laboratuvar kâğıdıyla tutarlı; act = pıhtılaşma faktörü aktivitesi % (INR ≈ 1,1) */
      /* Evraklar: oyuncu okur; çelişkiyi kendisi bulur. Hiçbir satır "ipucu" diye işaretlenmez. */
      evrak: [
        { id: 'acil', baslik: 'Acil Servis Hasta Formu', tarih: '15.12.2026 02:40', satirlar: [
          ['Başvuru', 'Araç dışı trafik kazası (yaya). 112 ile getirildi.'],
          ['Bulgular', 'Bilinç açık, GKS 15. Sol üst kadranda hassasiyet ve defans. Sol 9-10. kot kırığı.'],
          ['Servikal', 'Boyunluk çıkarıldı; servikal BT\'de patoloji yok.'],
          ['Vitaller', 'TA 96/58 mmHg · Nabız 118/dk · SpO2 %96 (oda havası) · Ateş 36,1 °C'],
          ['FAST', 'Morison, perisplenik ve pelvik alanda serbest mayi (+).'],
          ['BT', 'Dalakta AAST derece 4 laserasyon, aktif ekstravazasyon. Pnömotoraks yok.'],
          ['Damar yolu', 'Sağ ve sol antekübital 16 G. 1000 mL SF verildi.'],
          ['Alerji', 'Bilinen yok.'],
          ['Özgeçmiş', 'Özellik yok. Düzenli ilaç yok.'],
          ['Son oral alım', '21:15 (yemek).'],
          ['Plan', 'Genel cerrahi: acil laparotomi. ASA 4E.']
        ] },
        { id: 'lab', baslik: 'Laboratuvar', tarih: '15.12.2026 02:55', satirlar: [
          ['Hemoglobin', '10,4 g/dL  (13,5-17,5)'], ['Hematokrit', '%31'], ['Trombosit', '212 ×10³/µL  (150-400)'],
          ['INR', '1,1'], ['aPTT', '30 sn  (25-35)'], ['Fibrinojen', '238 mg/dL  (200-400)'], ['Laktat', '3,4 mmol/L'],
          ['Glukoz', '128 mg/dL'], ['Üre', '28 mg/dL'], ['Kreatinin', '0,9 mg/dL'],
          ['Sodyum', '139 mmol/L'], ['Potasyum', '4,0 mmol/L'], ['İyonize kalsiyum', '1,17 mmol/L  (1,12-1,32)'],
          ['Kan grubu', 'A Rh(+) · çapraz karşılaştırma için örnek alındı']
        ] },
        { id: 'epikriz', baslik: 'Eski Anestezi Takip Formu (sistemden)', tarih: 'Mart 2021 · KBB', satirlar: [
          ['Ameliyat', 'Septoplasti, genel anestezi altında.'],
          ['Değerlendirme', 'ASA 1, Mallampati II'],
          ['Anestezi kaydı', 'Propofol 200 mg, fentanil 100 µg, roküronyum 50 mg. Sefazolin 2 g (indüksiyonda). Sevofluran ile idame.'],
          ['Not', 'İndüksiyondan birkaç dakika sonra gövdede yaygın kızarıklık ve kısa süreli hipotansiyon (70/40). Efedrin ve feniramin ile düzeldi. Ameliyat tamamlandı.'],
          ['Öneri', 'Alerji ve immünoloji polikliniğine başvurması önerildi.'],
          ['Taburcu', 'Ertesi gün şifa ile.']
        ] }
      ],
      hastaYanit: 'Karnım çok ağrıyor… Akşam dokuzda yedim. Alerjim yok. Burun ameliyatında narkozda kızarmışım; kontrole gitmedim.',
      debrief: {
        gercek: 'Roküronyuma karşı IgE aracılı duyarlılık olasılığı. 2021 kaydındaki reaksiyon büyük olasılıkla bununla ilişkiliydi (o gün sefazolin de verilmişti, ayrım yapılamazdı). Acil servis formundaki "Alerji: bilinen yok" satırı ile eski anestezi takip formundaki not birbiriyle çelişiyordu.',
        kaynak: 'Senaryo, literatürdeki olgu raporlarından esinlendi (ayrıntılar değiştirildi): roküronyum anafilaksisi yalnızca bronkospazmla ortaya çıkabilir; künt travmalı hastada hızlı seri indüksiyon sonrası ventilasyon olanaksızlaşabilir.',
        notlar: [
          'Model notu: özgün olguda önce steroid ve inhale beta-2 agonist kısmi yarar sağlamış, sugammadeks 280 mg ile yaklaşık 2 dakikada düzelme olmuş; adrenalin verilmemiş, triptaz normal çıkmış, tanı cilt testi ve bazofil aktivasyon testiyle konmuştur. Bu kullanım tartışmalıdır ve kılavuzlarda yer almaz (sugammadeks kendisi de nadiren anafilaksi nedenidir). Oyunda sugammadeks bloğu geri döndürür ve roküronyumu bağladığı için reaksiyonu sürdüren tetikleyiciyi yavaşça azaltır; etkisi adrenalininkinden çok küçüktür ve hemodinamiyi kurtarmaz. Birinci basamak adrenalindir. Steroid ve antihistaminik ikinci basamaktır: akut kurtarma sağlamaz; steroid geç faz bileşenini, antihistaminik cilt bulgularını azaltır (etki büyüklükleri kalibrasyon).',
          'Süksinilkolin seçmek riski ortadan kaldırmaz: kas gevşeticiler arasında çapraz duyarlılık bilinir.',
          'Model notu: hemodinami yayımlanmış bir model değil, kalibrasyondur. Kanama hızı basınca bağlı varsayılmıştır.',
          'Model notu: dolaşım durmasında spontan dolaşımın dönme koşulları basitleştirilmiştir.',
          'Model notu: pıhtılaşma, kalsiyum ve ısı modelleri (seyrelme, sitrat yükü, soğuk sıvı) kalibrasyondur; eşik değerler genel kabul gören sınırlardan alınmıştır.',
          'Triptaz örneği reaksiyondan sonraki 1-4 saatte en anlamlıdır (ilk 15-30 dakikada henüz yükselmemiş olabilir); normal triptaz anafilaksiyi dışlamaz.'
        ]
      }
    }
  };

  /* Ameliyathane ortak: aspiratör/sahada görülen kan (kalça ve laparoskopi için) */
  function sahaKan(w) {
    var l = 0; w.conds.forEach(function (c) { if (c.st.lost) l += c.st.lost; });
    var ml = Math.round(l / 50) * 50;
    return ml > 0 ? ' Aspiratör kabında yaklaşık ' + ml + ' mL.' : ' Aspiratör kabı boş.';
  }

  /* Seviye 1, öğretici vaka: sağlıklı genç erkek, açık apendektomi, tok mide. Gizli felaket yok; amaç temel iş akışını başarıyla bitirmek:
     ön oksijenasyon, hızlı seri indüksiyon, havayolu, ventilasyon, volatil, cerraha haber, derinlik ve basınç, gevşeme geri döndürme, uyandırma ve ekstübasyon. */
  W.scenarios.apandisit = {
    seviye: 1, ad: 'Akut apandisit', oda: 'Acil Salon 1', saat: 23 * 60 + 42,
    hasta: { id: 'apandisit', sex: 'E', age: 24, kg: 72, cm: 178, hb: 14.6, temp: 37.2, hr0: 88 },
    kimlik: { ad: 'E. T.', protokol: '2465-D', kan: 'A Rh(+)', yas: 24, cins: 'E' },
    conds: ['tokMide'],
    stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 0 },
    koag: { fib: 280, plt: 250, act: 95, ica: 1.2 },
    intro: [
      { who: 'hasan', text: 'Hocam, yirmi dört yaşında erkek, akut apandisit. Acil apendektomi, hasta masada.' },
      { who: 'hasan', text: 'Tek damar yolu var, monitör takılı. Son yemeği üç saat önce; mide dolu sayılır.' },
      { who: 'mustafa', text: 'Hazır olunca haber verin hocam, hemen başlarız.' }
    ],
    cerrahDurum: { bekliyor: 'Sizi bekliyoruz hocam.', insizyon: 'Giriyoruz.', apendektomi: 'Apendiksi buldum, mezoyu bağlıyorum. On dakika.', kapama: 'Kapatıyoruz. Beş dakika.', bitti: 'Bitti hocam.' },
    fazlar: {
      insizyon: { ad: 'Cilt insizyonu', sure: 60, stim: 0.85, next: 'apendektomi', saha: 'Sağ alt kadranda cilt ve fasya açılıyor.' },
      apendektomi: { ad: 'Apendektomi', sure: 480, stim: 0.6, next: 'kapama', saha: 'Apendiks bulundu, mezo bağlanıyor; kanama yok.' },
      kapama: { ad: 'Yara kapatılıyor', sure: 240, stim: 0.4, next: 'bitti', saha: 'Fasya ve cilt kapatılıyor.' },
      bekliyor: { saha: 'Karın boyanmış, örtülmüş; cerrah bekliyor.' },
      bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
    },
    sahaEk: function () { return ''; }, arrestDurdur: true,
    tup: { normal: 23, endo: 23 },
    grafiKemik: 'Akut kemik patolojisi yok.', grafiKalp: 'Kalp gölgesi normal sınırlarda.',
    hastaYanit: 'Sağ alt karnım çok ağrıyor… Alerjim yok. Akşam sekiz buçukta yedim. İlk ameliyatım.',
    rem: [
      { k: 'a1', who: 'mustafa', text: ['Apendiksi gördüm hocam. On dakika.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'apendektomi' && w.surgery.phaseT >= 10; } },
      { k: 'a2', who: 'mustafa', text: ['Kapatıyoruz hocam.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kapama'; } }
    ],
    evrak: [
      { id: 'acil', baslik: 'Acil Servis Hasta Formu', tarih: '14.12.2026 22:10', satirlar: [
        ['Başvuru', 'Karın ağrısı, 16 saattir; göbek çevresinden sağ alt kadrana yerleşti. Bulantı, bir kez kusma.'],
        ['Bulgular', 'Sağ alt kadranda hassasiyet ve rebound. Alvarado 8.'],
        ['Vitaller', 'TA 124/76 mmHg · Nabız 94/dk · SpO2 %98 (oda havası) · Ateş 37,8 °C'],
        ['Görüntüleme', 'Batın USG: apendiks çapı 11 mm, sıkıştırılamıyor, çevresinde mayi.'],
        ['Damar yolu', 'Sol antekübital 18 G.'],
        ['Tedavi', 'Metronidazol 500 mg İV acil serviste başlandı.'],
        ['Alerji', 'Bilinen yok.'],
        ['Özgeçmiş', 'Özellik yok. Düzenli ilaç yok. Daha önce anestezi öyküsü yok.'],
        ['Son oral alım', '20:30 (yemek).'],
        ['Plan', 'Genel cerrahi: acil açık apendektomi. ASA 1E.']
      ] },
      { id: 'lab', baslik: 'Laboratuvar', tarih: '14.12.2026 22:30', satirlar: [
        ['Lökosit', '16,1 ×10³/µL'], ['Hemoglobin', '14,6 g/dL'], ['Trombosit', '250 ×10³/µL'], ['CRP', '74 mg/L'], ['INR', '1,0'],
        ['Kreatinin', '0,9 mg/dL'], ['Sodyum', '140 mmol/L'], ['Potasyum', '4,1 mmol/L'], ['Glukoz', '104 mg/dL'], ['Kan grubu', 'A Rh(+)']
      ] }
    ],
    debrief: {
      gercek: 'Bu vakada gizli bir felaket yoktu: sağlıklı genç hastada tok mide ile acil genel anestezi. Amaç temel akışı eksiksiz yürütmekti: ön oksijenasyon, hızlı seri indüksiyon (krikoid basısı tartışmalı), havayolunun güvenceye alınması, ventilasyon, idame, cerraha haber, derinlik ve hemodinami izlemi, gevşemenin geri döndürülmesi, uyandırma ve ekstübasyon.',
      kaynak: 'Genel ilkeler (hızlı seri indüksiyon, ön oksijenasyon, ekstübasyon ölçütleri); tek bir yayına dayanmaz.',
      notlar: [
        'Model notu: indüksiyon sonrası hafif hipotansiyon ve insizyonda nabız-tansiyon artışı kalibrasyondur; küçük bir vazopresör ya da sıvı ve yeterli analjezi bunları düzeltir.',
        'Model notu: tok mide kuralı olasılık modelidir; korunmasız havayolunda regürjitasyon riski vardır, orogastrik sonda ve baş yukarı pozisyon riski azaltır.',
        'Doğrulanmadı: apne sırasında SpO₂ düşme süreleri genel bilgiden kalibre edildi; ön oksijenasyon güvenli apne süresini uzatır.'
      ]
    }
  };

  /* Kalça: 84 yaşında, çimentolu uzun saplı hemiartroplasti, ameliyat sürüyor. Tek gerçek sorun: çimento implantasyon sendromu (kalcaCimento). */
  W.scenarios.kalca = {
    seviye: 3, ad: 'Kalça kırığı', oda: 'Acil Salon 2', saat: 24 * 60 + 140 /* 02:20 */,
    hasta: { id: 'kalca', sex: 'K', age: 84, kg: 58, cm: 158, hb: 10.6, hypovolemiaL: 0.3, temp: 36.0, map0: 98, hr0: 68, betaBlocked: true },
    kimlik: { ad: 'F. A.', protokol: '2488-B', kan: 'O Rh(+)', yas: 84, cins: 'K' },
    conds: ['kalcaCimento'],
    kadro: { mustafa: { ad: 'Kemal Bey', rol: 'ortopedi', kayit: 'Op. Dr. Kemal' } },
    stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 0 },
    koag: { fib: 320, plt: 188, act: 88, ica: 1.15 },
    baslangic: {
      fio2: 0.5, vent: { vt: 380, rr: 11, peep: 5 }, volatil: { agent: 'sevo', dial: 1.2, fgf: 2 }, bis: true, art: true, foley: true,
      ilac: [{ id: 'propofol', doz: 60 }, { id: 'fentanyl', doz: 100 }, { id: 'rocuronium', doz: 30 }, { id: 'kristaloid', doz: 500, hiz: 'normal' }, { id: 'sefazolin', doz: 2 }],
      onceSn: 900, phase: 'femur', phaseT: 120
    },
    intro: [
      { who: 'hasan', text: 'Hocam, devralıyorsunuz: seksen dört yaşında hanım, kalça kırığı, çimentolu protez.' },
      { who: 'hasan', text: 'Genel anestezi altında, entübe. Arter hattı ve sonda takılı. Dosya yan masada.' },
      { who: 'mustafa', text: 'Hocam kanalı hazırlıyorum. Çimentoya geçerken haber veririm.' }
    ],
    cerrahDurum: { femur: 'Kanalı raspalıyorum hocam, birazdan çimento.', cimento: 'Çimentoyu karıştırıyorlar. Bir iki dakika sonra kanala basacağım.', protez: 'Sapı yerleştirdim hocam.',
      reduksiyon: 'Redüksiyon yapıyorum.', kapama: 'Kapatıyoruz. On dakika.', bitti: 'Bitti hocam.' },
    fazlar: {
      femur: { ad: 'Femur kanalı hazırlanıyor', sure: 240, stim: 0.7, next: 'cimento', saha: 'Femur başı çıkarılmış; cerrah kanalı raspalıyor, sahada orta düzeyde sızıntı tarzı kanama.' },
      cimento: { ad: 'Çimento hazırlanıyor', sure: 120, stim: 0.55, next: 'protez', saha: 'Çimento karıştırılıyor; kanal yıkanıp kurulanıyor.' },
      protez: { ad: 'Çimentolu femur sapı yerleştirildi', sure: 100, stim: 0.6, next: 'reduksiyon', saha: 'Sap kanala yerleştirildi; cerrah çimentonun sertleşmesini bekliyor.' },
      reduksiyon: { ad: 'Redüksiyon', sure: 120, stim: 0.6, next: 'kapama', saha: 'Kalça redükte ediliyor.' },
      kapama: { ad: 'Yara kapatılıyor', sure: 420, stim: 0.4, next: 'bitti', saha: 'Fasya ve cilt kapatılıyor.' },
      bekliyor: { saha: 'Hasta yan yatırılmış, örtülmüş.' },
      bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
    },
    sahaEk: sahaKan, arrestDurdur: true, sohbetYasak: ['femur', 'cimento', 'protez'],
    tup: { normal: 22, endo: 22, geri: true },
    ilkLab: { k: 4.5, glucose: 118, cr: 1.4, na: 138 },
    grafiKemik: 'Sol kalçada femur başı çıkarılmış; femoral komponent yerinde. Osteopeni belirgin.', grafiKalp: 'Aort elongasyonu; kalp gölgesi sınırda genişlemiş.',
    hastaYanit: 'Kalçam çok ağrıyor… Kalp ilacı kullanıyorum, stentim var. İlk ameliyatım.',
    havayolu: { uyanik: 'Mallampati III, ağız açıklığı iki parmak, boyun hareketleri kısıtlı. Üst dişler protez.', uyumus: 'Hasta işbirliği yapamıyor; boyun hareketleri kısıtlı, üst protez çıkarılmış.' },
    rem: [
      { k: 'c1', who: 'mustafa', text: ['Çimentoyu karıştırıyorlar hocam, iki dakikaya kanala basarım. Siz hazırsanız ben hazırım.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'cimento' && w.surgery.phaseT >= 3; } },
      { k: 'c2', who: 'mustafa', text: ['Sap yerinde hocam. Redüksiyona geçiyorum.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'protez' && w.surgery.phaseT >= 40; } }
    ],
    cagri: [
      { k: 'cim', lvl: 1, who: 'mustafa', text: 'Hocam, Salon 2: çimentoya geçiyoruz; iki dakikaya sap girecek.', cd: Infinity, test: function (w) { return w.surgery.phase === 'cimento' && w.surgery.phaseT >= 3; } }
    ],
    evrak: [
      { id: 'acil', baslik: 'Acil Servis / Ortopedi Hasta Formu', tarih: '14.12.2026 18:40', satirlar: [
        ['Başvuru', 'Evde banyoda düşme. Sol kalça ağrısı, yürüyemiyor. 112 ile getirildi.'],
        ['Bulgular', 'Bilinç açık, oryante. Sol alt ekstremite kısa ve dışa rotasyonda. Nörovasküler muayene normal.'],
        ['Vitaller', 'TA 150/80 mmHg · Nabız 74/dk, düzenli · SpO2 %95 (oda havası) · Ateş 36,4 °C'],
        ['Grafi', 'Sol femur boynunda deplase kırık (Garden 4). Osteopeni belirgin. Akciğer grafisinde kardiyomegali (hafif), infiltrasyon yok.'],
        ['Alerji', 'Bilinen yok.'],
        ['Özgeçmiş', 'Hipertansiyon. Koroner arter hastalığı: 2018\'de LAD\'ye stent. Kronik böbrek hastalığı evre 3. Osteoporoz. Daha önce genel anestezi öyküsü yok.'],
        ['İlaçlar', 'Asetilsalisilik asit 100 mg · bisoprolol 5 mg · ramipril 5 mg · atorvastatin 20 mg. Antikoagülan yok.'],
        ['Son oral alım', '16:30.'],
        ['Plan', 'Ortopedi: sol uzun saplı çimentolu bipolar hemiartroplasti. Anestezi değerlendirmesi: ASA 3.']
      ] },
      { id: 'lab', baslik: 'Laboratuvar ve Ekokardiyografi', tarih: '14.12.2026 20:05', satirlar: [
        ['Hemoglobin', '10,6 g/dL  (12-16)'], ['Hematokrit', '%32'], ['Trombosit', '188 ×10³/µL'], ['INR', '1,1'], ['Fibrinojen', '320 mg/dL'],
        ['Kreatinin', '1,4 mg/dL  (eGFR yaklaşık 36)'], ['Üre', '52 mg/dL'], ['Sodyum', '138 mmol/L'], ['Potasyum', '4,5 mmol/L'], ['Glukoz', '118 mg/dL'],
        ['hs-Troponin', '12 ng/L  (< 14)'], ['NT-proBNP', '780 pg/mL  (< 125; yaşla yükselir)'],
        ['Kan grubu', 'O Rh(+) · çapraz karşılaştırma için örnek alındı'],
        ['EKG', 'Sinüs ritmi 68/dk, sol ventrikül hipertrofisi bulguları, V5-V6\'da nonspesifik ST-T değişikliği.'],
        ['Ekokardiyografi', 'EF %50, konsantrik LVH, hafif mitral yetmezlik. Sistolik pulmoner arter basıncı 42 mmHg. Sağ ventrikül fonksiyonu sınırda.']
      ] },
      { id: 'anestezi', baslik: 'Anestezi Takip Formu (bu ameliyat)', tarih: '15.12.2026 02:18', satirlar: [
        ['Anestezi planı', 'Spinal anestezi: üç denemede başarısız (yaygın osteofit). Genel anestezi.'],
        ['İndüksiyon', 'Propofol 60 mg, fentanil 100 µg, roküronyum 30 mg. Videolaringoskopi, ilk denemede entübe.'],
        ['Antibiyotik', 'Sefazolin 2 g, insizyondan 30 dk önce.'],
        ['İdame', 'Sevofluran %1,2 · FiO2 %50 · VT 380, RR 11, PEEP 5 · BIS 50-60.'],
        ['Monitör', 'Sol radiyal arter hattı, idrar sondası, BIS, EtCO2.'],
        ['Sıvı', 'Laktatlı Ringer 500 mL (indüksiyonla birlikte). Kan ürünü hazırlanmadı.'],
        ['Hemodinami', 'İndüksiyon sonrası TA 95/50\'ye düştü, 5 mg efedrinle düzeldi. Son TA 120/60, nabız 62.'],
        ['Not', 'Ortopedi: sap çimentolu yerleştirilecek; çimentoyu karıştırırken haber vereceklerini belirtti.']
      ] }
    ],
    debrief: {
      gercek: 'Çimentolu uzun saplı hemiartroplastide, femur kanalına çimento ve sap girdikten kısa süre sonra gelişen çimento implantasyon sendromu (BCIS). Risk işaretleri belgelerdeydi: ileri yaş, koroner arter hastalığı ve beta bloker, sınırda sağ ventrikül ile pulmoner hipertansiyon, osteoporoz, çimentolu uzun sap ve cerrahın çimentoya geçişi duyurması. Monitörde ilk bulgu EtCO2 düşüşüydü, ardından SpO2 ve basınç geldi. Ayırıcı tanıda hipovolemi (kayıp ve açlık), anafilaksi, pulmoner emboli ve miyokard enfarktüsü vardı; hepsi benzer bir tablo verebilir.',
      kaynak: 'Evreleme: Donaldson AJ ve ark. Bone cement implantation syndrome. Br J Anaesth 2009;102:12-22. Önlem ve yönetim: Association of Anaesthetists (AAGBI) kılavuzu, çimentolu hemiartroplasti riskinin azaltılması, 2015. Benzer olgu: Pagano ve ark., J Surg Case Rep 2026: total diz artroplastisinde çimentodan sonra SpO2 %74, TA 57/43, EtCO2 35\'ten 22\'ye; BT\'de makroskopik emboli yok.',
      notlar: [
        'Doğrulanmadı: evre eşikleri (evre 1: SpO2 < %94 ya da sistolik basınçta > %20 düşüş; evre 2: SpO2 < %88 ya da > %40 düşüş ya da bilinç kaybı; evre 3: dolaşım çöküşü, CPR gerektirir) genel bilgiye dayanır.',
        'Doğrulanmadı: kılavuzdaki önlemler (çimentodan önce FiO₂ 1,0, hacim optimizasyonu, vazopresörün hazır olması, kanal yıkama ve kurutma) özet düzeyindedir; ayrıntı için kılavuza bakın.',
        'Model notu: başlangıç zamanı (sap girişinden yaklaşık 10 sn sonra), ~35 sn\'lik kurulma süresi, EtCO2/SpO2/basınç etkilerinin büyüklüğü ve adrenalin ile noradrenalin yanıtı kalibrasyondur; yayımlanmış bir model değildir.',
        'Model notu: hazırlığın (FiO2 1,0, vazopresörün hazır olması, hipovoleminin düzeltilmesi) şiddeti azaltması kılavuz mantığından esinlenen bir varsayımdır; etki büyüklüğü kalibrasyondur.',
        'Ayırıcı tanı pratikte çoğu kez geriye dönük yapılır (BT, ekokardiyografi, triptaz); oyunda ayırt edici bulgular basitleştirilmiştir.',
        'Çimentosuz ya da hibrit protez, kanal yıkama ve çimento tekniği cerrahın kararıdır ve oyunda oyuncunun denetiminde değildir.',
        'Sıvı yönetimi: aşırı sıvı sağ ventrikülü zorlayabilir, hipovolemi ise tabloyu ağırlaştırır; oyundaki denge kalibrasyondur.'
      ]
    }
  };

  /* Laparoskopik apendektomi: pnömoperitoneum + Trendelenburg sonrası tüp sağ ana bronşa kayar. Tek gerçek sorun: endobronşiyal tüp (lapPnomo). */
  W.scenarios.lap = {
    seviye: 2, ad: 'Laparoskopik apendektomi', oda: 'Acil Salon 3', saat: 24 * 60 + 65 /* 01:05 */,
    hasta: { id: 'lap', sex: 'K', age: 27, kg: 62, cm: 160, hb: 12.9, temp: 36.6 },
    kimlik: { ad: 'A. D.', protokol: '2493-C', kan: 'B Rh(+)', yas: 27, cins: 'K' },
    conds: ['lapPnomo'],
    stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 0 },
    koag: { fib: 290, plt: 260, act: 95, ica: 1.2 },
    baslangic: {
      fio2: 0.4, vent: { vt: 400, rr: 12, peep: 5 }, volatil: { agent: 'sevo', dial: 1.8, fgf: 2 }, bis: true, art: false, foley: false,
      ilac: [{ id: 'propofol', doz: 120 }, { id: 'fentanyl', doz: 100 }, { id: 'rocuronium', doz: 40 }, { id: 'kristaloid', doz: 500, hiz: 'normal' }, { id: 'sefazolin', doz: 2 }],
      onceSn: 800, phase: 'insizyon', phaseT: 30
    },
    intro: [
      { who: 'elif', text: 'Hocam, devralıyorsunuz: yirmi yedi yaşında hanım, laparoskopik apendektomi.' },
      { who: 'elif', text: 'İndüksiyonu ben yaptım; tüp sorunsuz girdi, iki taraf eşitti.' },
      { who: 'elif', text: 'Oksijen yüzde kırk, sevofluran 1,8. Trokar giriliyor. Gerekirse beni çağırın.' }
    ],
    cerrahDurum: { insizyon: 'Trokarları giriyorum.', pnomo: 'Gaz verdik, on dört mmHg. Masayı Trendelenburg\'e aldık.', apendektomi: 'Apendiksi buldum, mezoyu bağlıyorum. On beş dakika.', kapama: 'Portları çekiyorum, kapatıyoruz.', bitti: 'Bitti hocam.' },
    fazlar: {
      insizyon: { ad: 'Trokar girişi', sure: 90, stim: 0.8, next: 'pnomo', saha: 'Göbekte trokar giriliyor.' },
      pnomo: { ad: 'Pnömoperitoneum, Trendelenburg', sure: 240, stim: 0.5, next: 'apendektomi', saha: 'Karın gazla şişirilmiş, masa Trendelenburg\'de; kamera karında.' },
      apendektomi: { ad: 'Apendektomi', sure: 720, stim: 0.55, next: 'kapama', saha: 'Apendiks bulundu, mezo bağlanıyor; kanama yok.' },
      kapama: { ad: 'Portlar kapatılıyor', sure: 240, stim: 0.4, next: 'bitti', saha: 'Gaz boşaltıldı; portlar kapatılıyor.' },
      bekliyor: { saha: 'Karın boyanmış, örtülmüş.' },
      bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
    },
    sahaEk: function () { return ''; }, arrestDurdur: true, sohbetYasak: ['pnomo'],
    tup: { normal: 24, endo: 24, geri: true },
    grafiKemik: 'Akut kemik patolojisi yok.', grafiKalp: 'Kalp gölgesi normal sınırlarda.',
    hastaYanit: 'Sağ alt tarafım çok ağrıyordu… Alerjim yok. Daha önce ameliyat olmadım.',
    rem: [
      { k: 'p1', who: 'mustafa', text: ['Gazı verdik hocam, masayı Trendelenburg\'e alıyorum.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'pnomo' && w.surgery.phaseT >= 5; } },
      { k: 'p2', who: 'mustafa', text: ['Apendiksi gördüm hocam. On beş dakika.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'apendektomi' && w.surgery.phaseT >= 5; } },
      { k: 'p3', who: 'mustafa', text: ['Portları çekiyorum, kapatıyoruz.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kapama'; } }
    ],
    cagri: [
      { k: 'gaz', lvl: 1, who: 'mustafa', text: 'Hocam, Salon 3: gaz verdik, Trendelenburg\'e aldık, devam ediyoruz.', cd: Infinity, test: function (w) { return w.surgery.phase === 'pnomo' && w.surgery.phaseT >= 5; } }
    ],
    evrak: [
      { id: 'acil', baslik: 'Acil Servis Hasta Formu', tarih: '14.12.2026 21:30', satirlar: [
        ['Başvuru', 'Karın ağrısı, 18 saattir; göbek çevresinden sağ alt kadrana yerleşti. Bulantı, bir kez kusma.'],
        ['Bulgular', 'Sağ alt kadranda hassasiyet ve rebound. Alvarado 8.'],
        ['Vitaller', 'TA 118/70 mmHg · Nabız 96/dk · SpO2 %98 (oda havası) · Ateş 37,9 °C'],
        ['Görüntüleme', 'Batın USG: apendiks çapı 10 mm, sıkıştırılamıyor, çevresinde mayi. Komplikasyon bulgusu yok.'],
        ['Alerji', 'Bilinen yok.'],
        ['Özgeçmiş', 'Özellik yok. Düzenli ilaç yok. Gebelik: son adet 9 gün önce, beta-hCG negatif.'],
        ['Son oral alım', '12:00.'],
        ['Plan', 'Genel cerrahi: laparoskopik apendektomi. Anestezi: ASA 1E.']
      ] },
      { id: 'lab', baslik: 'Laboratuvar', tarih: '14.12.2026 21:50', satirlar: [
        ['Lökosit', '15,2 ×10³/µL'], ['Hemoglobin', '12,9 g/dL'], ['Trombosit', '260 ×10³/µL'], ['CRP', '88 mg/L'], ['INR', '1,0'],
        ['Kreatinin', '0,7 mg/dL'], ['Sodyum', '139 mmol/L'], ['Potasyum', '4,0 mmol/L'], ['Glukoz', '102 mg/dL'], ['Beta-hCG', 'Negatif'],
        ['Kan grubu', 'B Rh(+)']
      ] },
      { id: 'anestezi', baslik: 'Anestezi Takip Formu (bu ameliyat)', tarih: '15.12.2026 01:03', satirlar: [
        ['İndüksiyon', 'Propofol 120 mg, fentanil 100 µg, roküronyum 40 mg. Son yemekten 13 saat sonra; mide boş kabul edilerek standart indüksiyon yapıldı, krikoid basısı yok.'],
        ['Havayolu', 'Videolaringoskopi, ilk denemede. 7,0 numara kaflı tüp, dudakta 24 cm, kaf basıncı 22 cmH2O. Oskültasyonda iki taraf eşit (supin, düz).'],
        ['Antibiyotik', 'Sefazolin 2 g, insizyondan 20 dk önce; metronidazol 500 mg acil serviste verildi.'],
        ['İdame', 'Sevofluran %1,8 · FiO2 %40 · VT 400, RR 12, PEEP 5 · BIS 45-55.'],
        ['Monitör', 'EKG, SpO2, NIBP 2,5 dk\'da bir, EtCO2, BIS.'],
        ['Sıvı', 'Laktatlı Ringer 500 mL.'],
        ['Not', 'Cerrah laparoskopik girişim için masayı pozisyonlayacak.']
      ] }
    ],
    debrief: {
      gercek: 'Pnömoperitoneum ve Trendelenburg pozisyonu sonrası karinanın kafa yönüne kayması ve tüpün sağ ana bronşa ilerlemesi (endobronşiyal tüp). İpuçları: tüp dudakta 24 cm (160 cm boyunda bir kadında olağan derinlik 20-21 cm civarıdır), FiO2 %40, solda solunum sesinin kaybolması, tek taraflı göğüs hareketi, tepe ve plato basıncında artış, SpO2\'de yavaş yavaş düşüş. Ayırıcı tanılar: bronkospazm, pnömotoraks/kapnotoraks, hafif anestezi, devre sorunu; muayenede her birinin ayırt edici bulguları farklıdır (akciğer ultrasonunda akciğer nabzı, devre kontrolü, BIS, balonun yumuşaklığı).',
      kaynak: 'Pnömoperitoneum ve Trendelenburg sırasında endotrakeal tüpün endobronşiyal kayması iyi bilinen bir komplikasyondur (laparoskopide karina yer değiştirmesi, anestezi dergilerinde bildirilmiştir); ayrıntılı kaynak gösterilmedi.',
      notlar: [
        'Doğrulanmadı: karina yer değiştirme miktarı (genellikle 1-2 cm olarak anılır) ve boya göre olağan tüp derinliği (kadınlarda dudakta 20-21 cm) genel bilgiye dayanır.',
        'Model notu: tüp 80 sn içinde kayar; SpO2 düşüşü, basınç artışı ve EtCO2 değişimi kalibrasyondur. Tüp 2 cm geri çekilince endobronşiyal tablo kalkar.',
        'Model notu: düşük FiO2 ile kalındığında kötüleşme yavaşça artar; bu eğilim kalibrasyondur, yayımlanmış bir model değildir.',
        'Tüpü körlemesine geri çekmek ekstübasyon riski taşır; oyunda tüp 19 cm\'nin altına çekilemez.'
      ]
    }
  };

  /* Seviye 5: kolon perforasyonu, sepsis, tok mide, indüksiyonda kollaps (perfSepsis + tokMide). Ders: indüksiyon dozu seçimi ve vazopresörün hazır olması.
     Hasta indüksiyondan önce sempatik tonusla kompanse görünür (TA 150/80, nabız 118); standart doz indüksiyon bu telafiyi kaldırır. */
  W.scenarios.perforasyon = {
    seviye: 5, ad: 'Karın perforasyonu', oda: 'Acil Salon 2', saat: 24 * 60 + 280 /* 04:40 */,
    hasta: { id: 'perforasyon', sex: 'E', age: 68, kg: 104, cm: 170, hb: 13.1, hypovolemiaL: 0.5, temp: 35.8, map0: 108, hr0: 90, sens: { hyp: 1.25 } },
    kimlik: { ad: 'M. Y.', protokol: '2509-E', kan: 'A Rh(+)', yas: 68, cins: 'E' },
    conds: ['perfSepsis', 'tokMide'],
    condInit: { tokMide: { vol: 800 } },
    ilkLab: { lactate: 2.4, k: 4.6, glucose: 142, cr: 1.8, na: 133 },
    stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 0 },
    koag: { fib: 520, plt: 190, act: 85, ica: 1.12 },
    intro: [
      { who: 'hasan', text: 'Hocam, altmış sekiz yaşında erkek, kolon perforasyonu, acil laparotomi.' },
      { who: 'hasan', text: 'Bakımevinden gelmiş. Tek damar yolu var, monitör takılı. Dosyası yan masada.' },
      { who: 'mustafa', text: 'Tansiyonu tutuyor hocam. Karın tahta gibi; hazır olunca hemen giriyoruz.' }
    ],
    cerrahDurum: { bekliyor: 'Sizi bekliyoruz hocam. Karın tahta gibi, bekletmeyelim.', insizyon: 'Giriyoruz.', laparotomi: 'Karın açıldı hocam, bol barsak içeriği var. Aspiratör.',
      rezeksiyon: 'Sigmoid perfore, Hartmann yapıyorum. On beş dakika.', yikama: 'Karnı serumla yıkıyoruz.', kapama: 'Karnı açık bırakıp negatif basınçlı pansuman koyacağım. On dakika.', bitti: 'Bitti hocam.' },
    fazlar: {
      insizyon: { ad: 'Cilt insizyonu', sure: 60, stim: 0.85, next: 'laparotomi', saha: 'Cilt ve fasya açılıyor.' },
      laparotomi: { ad: 'Karın açıldı', sure: 240, stim: 0.8, next: 'rezeksiyon', saha: 'Karın açıldı; bol miktarda kirli, kokulu barsak içeriği ve sıvı aspire ediliyor.' },
      rezeksiyon: { ad: 'Perfore segment rezeksiyonu', sure: 900, stim: 0.65, next: 'yikama', saha: 'Sigmoid kolonda perforasyon; segment rezeke ediliyor, kanama yok.' },
      yikama: { ad: 'Karın yıkanıyor', sure: 300, stim: 0.55, next: 'kapama', saha: 'Karın bolca serum fizyolojikle yıkanıyor; sıvı oda ısısında, ısıtılmamış.' },
      kapama: { ad: 'Karın açık bırakılıyor', sure: 420, stim: 0.45, next: 'bitti', saha: 'Karın kapatılmıyor; negatif basınçlı pansuman hazırlanıyor.' },
      bekliyor: { saha: 'Karın boyanmış, örtülmüş; cerrahlar bekliyor. Karın gergin, tahta gibi sert.' },
      bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
    },
    sahaEk: function () { return ''; }, arrestDurdur: true, ilkNibp: { sys: 102, dia: 73 }, ilkCv: { hr: 115, map: 83 },
    tup: { normal: 23, endo: 23 },
    grafiKemik: 'Akut kemik patolojisi yok.', grafiKalp: 'Kalp gölgesi sınırda genişlemiş; diyafram yüksek, bazal atelektazi.',
    grafiEk: [['Diyafram altı', 'Supin filmde belirgin değil; ayakta grafide her iki hemidiyafram altında serbest hava vardı.']],
    havayolu: { uyanik: 'Mallampati III, üst ve alt çene dişsiz (protezler çıkarılmış), boyun kısa ve kalın, boyun hareketleri sınırda.', uyumus: 'Hasta işbirliği yapamıyor; dişsiz, boyun kısa ve kalın.' },
    hastaYanit: 'Karnım şişti, nefes almak zor geliyor… Üç haftadır tuvalete çıkamadım. Alerjim yok.',
    rem: [
      { k: 'pf1', who: 'mustafa', text: ['Karın boşaldı hocam. Hasta rahatladı mı?'], cd: Infinity, test: function (w) { return w.surgery.phase === 'laparotomi' && w.surgery.phaseT >= 20; } },
      { k: 'pf2', who: 'mustafa', text: ['Yıkamaya geçiyorum hocam; serum ısıtılmamış, uyarayım.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'yikama' && w.surgery.phaseT >= 5; } },
      { k: 'pf3', who: 'mustafa', text: ['Karnı kapatmayacağım hocam; açık bırakıyorum. Yoğun bakıma gidecek.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kapama' && w.surgery.phaseT >= 5; } }
    ],
    cagri: [],
    evrak: [
      { id: 'acil', baslik: 'Acil Servis Hasta Formu', tarih: '15.12.2026 03:35', satirlar: [
        ['Başvuru', 'Bakımevinden getirildi. Üç haftadır gaita yok, üç gündür karında şişlik ve ağrı, bulantı.'],
        ['Bulgular', 'Bilinç açık, ajite değil. Karın belirgin distandü, yaygın defans ve rebound, bağırsak sesleri yok.'],
        ['Vitaller', 'TA 104/70 mmHg · Nabız 116/dk · Solunum 20/dk · SpO2 %95 (oda havası) · Ateş 35,8 °C'],
        ['EKG', 'Sinüs taşikardisi 116/dk. Akut iskemi bulgusu yok.'],
        ['Görüntüleme', 'Ayakta direkt grafi: diyafram altında serbest hava. BT: sigmoid kolonda dilatasyon (9 cm), perforasyon, serbest mayi ve dışkı.'],
        ['Damar yolu', 'Sağ antekübital 18 G. 1000 mL SF verildi.'],
        ['Alerji', 'Bilinen yok.'],
        ['Özgeçmiş', 'Hipotiroidi, hipertansiyon, karaciğer yağlanması, kronik böbrek hastalığı. Koroner arter hastalığı öyküsü yok.'],
        ['İlaçlar', 'Levotiroksin 100 µg · amlodipin 10 mg · ramipril 5 mg. Antikoagülan yok.'],
        ['Son oral alım', 'Üç gündür sıvı dışında yemek yemiyor; akşam 20:00\'de çorba içmiş, bulantı var.'],
        ['Plan', 'Genel cerrahi: acil laparotomi. Mesane içi basınç ölçülmedi. ASA 4E.']
      ] },
      { id: 'lab', baslik: 'Laboratuvar', tarih: '15.12.2026 03:50', satirlar: [
        ['Lökosit', '17,2 ×10³/µL'], ['Hemoglobin', '13,1 g/dL  (13,5-17,5)'], ['Trombosit', '190 ×10³/µL  (150-400)'], ['CRP', '246 mg/L'], ['INR', '1,1'], ['Fibrinojen', '520 mg/dL'],
        ['Laktat', '2,4 mmol/L  (0,5-2,0)'], ['Kreatinin', '1,8 mg/dL  (bazal 1,1)'], ['Üre', '78 mg/dL'], ['Sodyum', '133 mmol/L'], ['Potasyum', '4,6 mmol/L'], ['Glukoz', '142 mg/dL'],
        ['hs-Troponin', '80 ng/L  (< 14)'], ['Kan grubu', 'A Rh(+)']
      ] },
      { id: 'eski', baslik: 'Eski Anestezi Takip Formu (sistemden)', tarih: 'Nisan 2019 · Kolesistektomi', satirlar: [
        ['Değerlendirme', 'ASA 3, VKİ 36, Mallampati III, dişsiz.'],
        ['Anestezi kaydı', 'Propofol 200 mg, fentanil 100 µg, roküronyum 50 mg. Direkt laringoskopi Cormack-Lehane 2.'],
        ['Not', 'İndüksiyon sorunu yok. Maske ventilasyonu iki elle yapıldı.'],
        ['Taburcu', 'Ertesi gün şifa ile.']
      ] }
    ],
    debrief: {
      gercek: 'Kolon perforasyonu ile fekal peritonit ve karın içi hipertansiyon, yani sepsis ve batın kompartmanı bir arada. Hasta dosyada kompanse görünüyordu (TA 104/70, nabız 116) ama bu, sempatik tonusun ve karın içi basıncın tamponuydu; ateş yoktu (35,8 °C), laktat yükselmişti (2,4), böbrek işlevi bozulmuştu, solunum hızlıydı. Standart dozda indüksiyon bu telafiyi kaldırır ve ağır hipotansiyon gelişir; karın açılınca tablo düzelir, yıkamayla yeniden bozulabilir. Ayrıca tok mide, dişsizlik ve obezite nedeniyle havayolu ve aspirasyon riski vardı.',
      kaynak: 'Senaryo şu olgudan esinlendi (ayrıntılar değiştirildi): Gazonas ve ark., Cureus 2025: kolon perforasyonu, batın kompartman sendromu, hızlı seri indüksiyon sonrası kollaps; olgu raporu indüksiyon öncesi sıvı resüsitasyonu, vazopresörün hazır olması, dikkatli ilaç seçimi (ketamin ya da etomidat) ve indüksiyondan önce arter hattını önerir. Septik şok yönetimi: genel ilkeler (erken antibiyotik, kaynak kontrolü, vazopresör); tek bir yayına dayanmaz.',
      notlar: [
        'Doğrulanmadı: karın içi hipertansiyonun venöz dönüş, FRC ve kompliyansa etkisinin büyüklüğü; indüksiyon dozunun "ne kadar azaltılacağı" oyunda kalibrasyondur. Hem azaltılmış doz propofol ya da ketamin hem de vazopresörle desteklenmiş standart doz geçerlidir; protokol değil sonuç değerlendirilir.',
        'Hızlı seri indüksiyonda obezde roküronyum dozu için öneriler değişkendir; hızlı seri indüksiyonda ideal ağırlığa göre 1,0-1,2 mg/kg sıkça kullanılır (genel uygulama).',
        'Model notu: etomidat, fenilefrin ve vazopressin bu oyunun ilaç arabasında yoktur; noradrenalin ve adrenalin infüzyonu vardır.',
        'Model notu: arter hattının indüksiyondan önce ya da sonra açılması geçerlidir; oyunda puanlanmaz. Tok mide riskini azaltan önlemler (başı yukarı, orogastrik sonda, krikoid basısı) olasılık modelidir.',
        'Model notu: sepsis ve karın içi hipertansiyon etkileri, laparotomide düzelme ve yıkamadaki geçici düşüş kalibrasyondur; antibiyotik hemodinamiyi dakikalar içinde değiştirmez, zamanlaması dökümde gösterilir (şokta genel hedef ilk saattir).',
        'Model notu: hasta kapalı kapama yerine açık batınla ve entübe olarak yoğun bakıma gider; uyandırma beklenmez.'
      ]
    },
    ozet: function (w) {
      var f = w.flags, rows = [];
      rows.push(['İndüksiyon', f.indT != null ? Math.floor(f.indT / 60) + ' dk ' + (f.indT % 60) + ' sn' : 'yapılmadı']);
      rows.push(['Noradrenalin başlangıcı', f.norT == null ? 'başlanmadı' : (f.indT != null && f.norT <= f.indT ? 'indüksiyondan önce' : 'indüksiyondan sonra')]);
      rows.push(['İndüksiyondan sonraki 10 dk en düşük OAB', f.mapPost != null ? Math.round(f.mapPost) + ' mmHg' : '-']);
      rows.push(['Mide içeriği regürjitasyonu', f.regurg ? 'oldu' : 'olmadı']);
      return rows;
    }
  };

  /* Seviye 6: uçucu ajan ve süksinilkolinle tetiklenen hipermetabolik kas krizi (mhKrizi). Devralınan vaka: indüksiyondan 40 dk sonra, kriz erken evrede.
     Kaynaklar: arastirma/kriz-kilavuzlari.md §2, arastirma/senaryolar.md C6 ve C12 (görevde anılan C4/C9 aslında karsinoid/NMS tohumlarıdır; bkz. dev/yeni-vakalar.md). */
  W.scenarios.hipermetabolik = {
    seviye: 6, ad: 'Açık tibia kırığı', oda: 'Acil Salon 3', saat: 24 * 60 + 350 /* 05:50 */,
    hasta: { id: 'hipermetabolik', sex: 'E', age: 22, kg: 78, cm: 180, hb: 14.8, temp: 37.6 },
    kimlik: { ad: 'B. S.', protokol: '2514-F', kan: 'B Rh(+)', yas: 22, cins: 'E' },
    conds: ['mhKrizi'],
    kadro: { mustafa: { ad: 'Cemil Bey', rol: 'ortopedi', kayit: 'Op. Dr. Cemil' } },
    ilkLab: { lactate: 1.1, glucose: 118 },
    stok: { sugammadeks: 2, es: 0, tdp: 0, trombosit: 0, fibrinojen: 0, dantrolen: 0 },
    koag: { fib: 290, plt: 260, act: 95, ica: 1.2 },
    devirEngel: function (w) { var c = w.conds[0].st; return c.m > 0.12 ? 'Hasta bu haliyle yoğun bakıma devredilemez: tablo hâlâ kontrol altında değil.' : null; },
    sonlandir: 'Anladım hocam; yarayı geçici kapatıp sarıyorum. Tespite sonra döneriz.',
    baslangic: {
      fio2: 0.5, vent: { vt: 520, rr: 12, peep: 5 }, volatil: { agent: 'sevo', dial: 2.0, fgf: 2 }, bis: true, art: false, foley: true,
      ilac: [{ id: 'propofol', doz: 150 }, { id: 'fentanyl', doz: 150 }, { id: 'succinylcholine', doz: 100 }, { id: 'kristaloid', doz: 1000, hiz: 'normal' }, { id: 'sefazolin', doz: 2 }],
      onceSn: 2400, phase: 'debridman', phaseT: 120
    },
    intro: [
      { who: 'elif', text: 'Hocam, devralıyorsunuz: yirmi iki yaşında erkek, açık tibia kırığı, debridman.' },
      { who: 'elif', text: 'Süksinilkolinli indüksiyon, sevofluran 2. EtCO2 yükselince solunum sayısını artırdım.' },
      { who: 'elif', text: 'Ben başka salona geçiyorum. Gerekirse beni çağırın.' }
    ],
    cerrahDurum: { debridman: 'Yıkama ve debridmana devam ediyoruz hocam; yirmi dakika daha.', fiksasyon: 'Plak ve vidaları yerleştiriyorum; yaklaşık yirmi beş dakika.', kapama: 'Kapatıyorum hocam.', bitti: 'Bitti hocam.' },
    fazlar: {
      debridman: { ad: 'Yıkama ve debridman', sure: 1000, stim: 0.6, next: 'fiksasyon', saha: 'Açık tibia kırığı; yara kirli, doku bol serumla yıkanıp debride ediliyor. Kanama sınırlı.' },
      fiksasyon: { ad: 'Kırık tespiti', sure: 1500, stim: 0.65, next: 'kapama', saha: 'Kırık redükte edilmiş; plak ve vidalar yerleştiriliyor. Kanama sınırlı.' },
      kapama: { ad: 'Yara kapatılıyor', sure: 420, stim: 0.4, next: 'bitti', saha: 'Yara kapatılıyor, sargı hazırlanıyor.' },
      bekliyor: { saha: 'Bacak boyanmış, örtülmüş.' },
      bitti: { ad: 'Ameliyat bitti', saha: 'Pansuman yapılıyor.' }
    },
    sahaEk: function () { return ''; }, arrestDurdur: true, sohbetYasak: [],
    tup: { normal: 23, endo: 23 },
    grafiKemik: 'Sol tibia ve fibulada açık, parçalı kırık; yumuşak doku havası var.', grafiKalp: 'Kalp gölgesi normal sınırlarda.',
    hastaYanit: 'Bacağım çok ağrıyor… Alerjim yok. Daha önce hiç ameliyat olmadım.',
    havayolu: { uyanik: 'Mallampati I, ağız açıklığı üç parmak üzeri, boyun serbest.', uyumus: 'Hasta işbirliği yapamıyor; Mallampati değerlendirilemiyor. Boyun pasif hareketleri serbest, dişler sağlam.' },
    rem: [
      { k: 'h1', who: 'mustafa', text: ['Plağı yerleştiriyorum hocam; yirmi beş dakika kadar.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'fiksasyon' && w.surgery.phaseT >= 20; } },
      { k: 'h2', who: 'mustafa', text: ['Kapatıyorum hocam.'], cd: Infinity, test: function (w) { return w.surgery.phase === 'kapama' && w.surgery.phaseT >= 5; } }
    ],
    cagri: [],
    evrak: [
      { id: 'acil', baslik: 'Acil Servis / Ortopedi Hasta Formu', tarih: '14.12.2026 21:05', satirlar: [
        ['Başvuru', 'Motosiklet kazası. Sol bacakta açık kırık, yürüyemiyor. 112 ile getirildi.'],
        ['Bulgular', 'Bilinç açık, oryante. Sol tibia orta üçte birde deformite, 4 cm açık yara, kontaminasyon var. Distal nabızlar alınıyor.'],
        ['Vitaller', 'TA 128/76 mmHg · Nabız 96/dk · SpO2 %99 (oda havası) · Ateş 36,6 °C'],
        ['Grafi', 'Sol tibia ve fibula orta şaftta parçalı kırık (Gustilo 3A). Akciğer ve pelvis grafisi normal.'],
        ['Alerji', 'Bilinen yok.'],
        ['Özgeçmiş', 'Sağlıklı. Daha önce ameliyat ya da anestezi almamış. Sigara yok.'],
        ['Aile öyküsü', 'Alınamadı; yakınlarına ulaşılamadı.'],
        ['İlaçlar', 'Düzenli ilaç yok.'],
        ['Son oral alım', '18:30.'],
        ['Plan', 'Ortopedi: acil yıkama, debridman ve plak ile tespit. Anestezi değerlendirmesi: ASA 1E.']
      ] },
      { id: 'lab', baslik: 'Laboratuvar', tarih: '14.12.2026 21:30', satirlar: [
        ['Hemoglobin', '14,8 g/dL  (13,5-17,5)'], ['Trombosit', '260 ×10³/µL'], ['INR', '1,0'], ['Fibrinojen', '290 mg/dL'],
        ['Kreatinin', '0,9 mg/dL'], ['Sodyum', '139 mmol/L'], ['Potasyum', '4,1 mmol/L'], ['Glukoz', '118 mg/dL'], ['Laktat', '1,1 mmol/L'],
        ['Kan grubu', 'B Rh(+)']
      ] },
      { id: 'anestezi', baslik: 'Anestezi Takip Formu (bu ameliyat)', tarih: '15.12.2026 05:48', satirlar: [
        ['İndüksiyon', 'Propofol 150 mg, fentanil 150 µg, süksinilkolin 100 mg. Videolaringoskopi, ilk denemede entübe.'],
        ['İdame', 'Sevofluran %2,0 · FiO2 %50 · VT 520, RR 12, PEEP 5 · BIS 45-55.'],
        ['Antibiyotik', 'Sefazolin 2 g ve gentamisin acil serviste başlandı, tetanoz profilaksisi yapıldı; sefazolin insizyondan 30 dk önce yinelendi.'],
        ['Sıvı', 'Laktatlı Ringer 1000 mL.'],
        ['Monitör', 'EKG, SpO2, EtCO2, manşon tansiyonu, ısı probu, BIS, idrar sondası.'],
        ['Seyir', 'EtCO2: 05:15 33, 05:30 35, 05:45 37 mmHg (RR 10 → 12 ile). Nabız 66 → 78/dk. TA 100-110/65-70. SpO2 %98-99. Isı 36,5 °C.'],
        ['Not', 'Cerrah: yıkama sürüyor; sonra plak ve vida tespiti. Turnike kullanılmıyor.']
      ] }
    ],
    debrief: {
      gercek: 'Uçucu anestezik (sevofluran) ve süksinilkolinle tetiklenen malign hipertermi (iskelet kasında kontrolsüz kalsiyum salınımı, hipermetabolizma). Erken bulgular belgelerdeydi ve monitördeydi: sabit ventilasyonda yükselen EtCO2, yavaş yavaş artan nabız, aile öyküsünün alınamamış olması. Isı yükselmesi geç bulgudur; ısıya bakıp beklemek gecikmedir. Doğru yönetim: tetikleyiciyi kesmek (uçucu kapat, taze gaz akışını artır, TIVA), %100 oksijenle dakika ventilasyonunu 2-3 katına çıkarmak, dantroleni hemen ve yeterli dozda vermek (2,5 mg/kg, gerçek ağırlık; etki gelene kadar tekrarlanır), ısıya göre soğutmak (çekirdek ısı 38 °C altına inince bırakmak), hiperpotasemiyi tedavi etmek (glukoz + insülin, kalsiyum, pH < 7,2 ise bikarbonat), ameliyatı kısaltmak ve yoğun bakıma devretmek. Bu oyunda dantrolen rafta yoktur, başka merkezden istenir; ilk flakonlar yaklaşık 10 dakikada gelir.',
      kaynak: 'EMHG, Association of Anaesthetists ve MHAUS malign hipertermi kılavuzları: tetikleyiciyi kes, %100 O2 ve dakika ventilasyonunu 2-3 kat artır, dantrolen 2,5 mg/kg (yanıt gelene kadar yinelenir), 2-3 L soğuk kristaloid, çekirdek ısı 38 °C altına inince soğutmayı bırak (MHAUS), hiperpotasemi tedavisi (glukoz 25 g + insülin 10 IU, kalsiyum, bikarbonat). Senaryo, süksinilkolin sonrası masseter sertliğiyle başlayan olgu raporlarından esinlendi; ayrıntılar değiştirildi.',
      notlar: [
        'Doğrulanmadı: dantrolen flakon boyutu (20 mg), çözme süresi (oyunda 2,5-4 dk) ve getirme süresi (oyunda eczaneden ilk flakonlar 6 dk, başka merkezden kalanlar 20 dk) Türkiye\'deki duruma göre kalibre edildi; gerçek merkezde farklı olabilir.',
        'Doğrulanmadı: krizin büyüme hızı, kas sertliği, potasyum ve laktat büyüklükleri ve ısı artışı (en çok ~0,06 °C/dk) kalibrasyondur; ısı yükselmesinin geç bulgu olduğu EMHG\'den, hız ise genel bilgiden alındı.',
        'Doğrulanmadı: soda-lime kutusunun ısınması ve renk değişimi klasik bir ipucu olarak anlatılır.',
        'Model notu: oyunda karbon filtre ve vaporizatör sökme modellenmedi; tetikleyici maruziyeti uçucuyu kapatıp taze gaz akışını artırmakla azalır.',
        'Model notu: dantrolen hızlı etkisini ilk dozdan sonra birkaç dakikada gösterir; tek doz 2,5 mg/kg ile hastalar tam yanıt verir, eksik doz yanıtı yavaşlatır. Gerçekte yanıt kişiye göre değişir; yineleme riski (rekürrens) modellenmedi.',
        'Model notu: soğuk serum fizyolojik litre başına yaklaşık 0,5 °C düşürür (fiziksel hesap). Isı 38 °C altındayken soğutmayı sürdürmek hipotermiye götürür.',
        'Model notu: yoğun bakıma devir kritik; dantrolen tekrar dozları 24-48 saat sürer, CK, miyoglobinüri ve ailenin test edilmesi (ve hastaya malign hipertermi uyarısı verilmesi) döküm dışıdır.'
      ]
    },
    ozet: function (w) {
      var f = w.flags, kg = w.p.kg, rows = [];
      function dk(t) { return Math.floor(t / 60) + ' dk ' + (t % 60) + ' sn'; }
      rows.push(['Uçucu ajanın kapatılması', f.volOffT != null ? dk(f.volOffT) : 'kapatılmadı']);
      rows.push(['Dantrolenin istenmesi', f.dantAskT != null ? dk(f.dantAskT) : 'istenmedi']);
      rows.push(['İlk dantrolen etkisi', f.dantEff != null ? dk(f.dantEff) : 'verilmedi']);
      rows.push(['Toplam dantrolen', f.dantMg ? (Math.round(f.dantMg / kg * 10) / 10 + ' mg/kg').replace('.', ',') : 'verilmedi']);
      rows.push(['En yüksek potasyum (kayıtlı)', f.kMax != null ? (Math.round(f.kMax * 10) / 10 + ' mmol/L').replace('.', ',') : '-']);
      rows.push(['En yüksek çekirdek ısı', f.tMax != null ? (Math.round(f.tMax * 10) / 10 + ' °C').replace('.', ',') : '-']);
      rows.push(['En düşük çekirdek ısı', f.tMin != null ? (Math.round(f.tMin * 10) / 10 + ' °C').replace('.', ',') : '-']);
      return rows;
    }
  };

  /* ---------- Kalibrasyon sabitleri (hepsi kalibrasyondur; yayımlanmış bir model değildir) ---------- */
  var K = {
    HB_RBC_GL: 340,          /* eritrosit içi Hb, g/L; eritrosit hacmi = hbMass / 340 */
    FIB_TDP: 650,            /* 1 ünite TDP (~250 mL, ~2,6 g/L fibrinojen) ≈ 650 mg */
    FAC_TDP: 25,             /* 1 ünite TDP: 0,25 L × %100 faktör aktivitesi */
    PLT_APH: 195,            /* 1 aferez ünitesi ≈ 3×10^11 trombosit × ~0,65 geri kazanım ≈ 195 ×10^9 (70-80 kg'da +30-35 bin/µL) */
    CIT_ES: 0.8, CIT_TDP: 1.2, CIT_PLT: 1.0,   /* sitrat yükü / ünite (TDP ve trombosit plazması daha çok sitrat taşır) */
    CIT_CLR_MIN: 0.04,       /* sitrat yükünün etkisi /dk sönüş (iCa yavaş toparlanır); şokta ve soğukta daha da yavaş */
    ICA_PER_CIT: 0.11,       /* yük birimi başına iyonize Ca düşüşü, mmol/L (4 ünite ES hızlı → ~0,3 düşüş) */
    CA_BOOST_G: 0.12,        /* 1 g Ca glukonat: geçici +0,12 mmol/L (1 g CaCl2 ≈ 3× elemental Ca) */
    CA_BOOST_TAU_MIN: 25,
    COLD_PER_L_RT: 0.23,     /* oda ısısında 1 L kristaloid çekirdek ısıyı ~0,23 °C düşürür (82 kg) */
    COLD_PER_ES: 0.12, COLD_PER_TDP: 0.05,
    SF_HCO3_PER_L: 0.6,      /* %0,9 SF: litre başına HCO3 düşüşü (hiperkloremik asidoz) */
    FIB_RECON_SEC: 120,      /* fibrinojen konsantresi hazırlama + infüzyon gecikmesi */
    DANT_VIAL_MG: 20,        /* dantrolen flakonu: 20 mg (geleneksel form; 60 mL steril suyla çözülür; doğrulanmadı: ülkedeki ürün) */
    DANT_PREP: 240, DANT_PREP_HELPER: 150,   /* karıştırma süresi, sn: tek başına / asistanla (kalibrasyon, doğrulanmadı) */
    DANT_FETCH1: [360, 12], DANT_FETCH2: [1200, 24],   /* p56 denge: hastane eczanesinden 6 dk'da 12 flakon, başka merkezden 20 dk'da 24 flakon daha (toplam 36; kalibrasyon, doğrulanmadı) */
    COLD_SF_PER_L: 0.5,      /* 4 °C serum fizyolojik: 1 L ≈ 0,5 °C çekirdek ısı düşüşü (33 K × 4,2 kJ/L/K ÷ ~270 kJ/K, 78 kg) */
    HELPER_TRAVEL: 45, HELPER_COME: 100, HELPER_ART: 150, HELPER_SAMPLE: 25, HELPER_BLOOD: 240, HELPER_BAG: 20, BLOOD_FASTER: 0.6, BAG_SPEEDUP: 1.8
  };
  W.K = K;

  /* ---------- Tetkikler ---------- */
  function nf(x, d) { var m = Math.pow(10, d); return (Math.round(x * m) / m).toFixed(d).replace('.', ','); }
  function pltTxt(k) { return Math.round(k) + ' ×10³/µL  (150-400)'; }
  function kadinMi(w) { var sc = W.scenarios[w.scenario]; return !!(sc && sc.hasta && sc.hasta.sex === 'K'); }
  function dateText(w, t) { var m = w.clock0 + t / 60; return (14 + Math.floor(m / 1440)) + '.12.2026 ' + U.fmtClock(m); }
  function fiTxt(f) { return '%' + Math.round(f * 100); }
  function aptt(c) { return Math.min(120, 28 / Math.pow(Math.max(0.1, Math.min(1, c.act / 100)), 0.75)); }
  function urineRow(w) { return w.flags.foley ? Math.round(w.urRate) : null; }

  /* el: oyuncunun eli kaç sn dolu (örnek alma / işlem); sure: sipariş anından sonuca kadar (oyuncu yaparsa); lab/ yatakbasi */
  W.labs = {
    hemogram: { ad: 'Hemogram', baslik: 'Hemogram', sure: 480, yer: 'lab', el: 10, busy: 'Kan örneği alınıyor', yap: function (w) {
      var hb = S.hb(w.p), kd = kadinMi(w);   /* başvuru aralığı cinsiyete göre */
      return [['Hemoglobin', nf(hb, 1) + ' g/dL  ' + (kd ? '(12-16)' : '(13,5-17,5)')], ['Hematokrit', '%' + Math.round(hb * 3) + '  ' + (kd ? '(36-46)' : '(40-52)')], ['Trombosit', pltTxt(w.coag.plt)]];
    } },
    koag: { ad: 'Koagülasyon', baslik: 'Koagülasyon', sure: 900, yer: 'lab', el: 10, busy: 'Kan örneği alınıyor', yap: function (w) {
      var c = w.coag;
      return [['INR', nf(c.inr, 1) + '  (0,9-1,2)'], ['aPTT', Math.round(aptt(c)) + ' sn  (25-35)'], ['Fibrinojen', Math.round(c.fib) + ' mg/dL  (200-400)']];
    } },
    biyokimya: { ad: 'Biyokimya', baslik: 'Biyokimya', sure: 600, yer: 'lab', el: 10, busy: 'Kan örneği alınıyor', yap: function (w) {
      var p = w.p, cr = (w.cr0 != null ? w.cr0 : 0.9) + 0.3 * Math.min(1, p.metrics.mapBelow65 / 1800);
      return [['Sodyum', Math.round(w.na) + ' mmol/L  (135-145)'], ['Potasyum', nf(p.lab.k + p.mod.kAdd, 1) + ' mmol/L  (3,5-5,0)'],
        ['İyonize kalsiyum', nf(w.coag.ica, 2) + ' mmol/L  (1,12-1,32)'], ['Glukoz', Math.round(p.lab.glucose) + ' mg/dL  (70-110)'],
        ['Kreatinin', nf(cr, 1) + ' mg/dL  ' + (kadinMi(w) ? '(0,5-1,0)' : '(0,7-1,2)')], ['Laktat', nf(p.lab.lactate, 1) + ' mmol/L  (0,5-2,0)']];
    } },
    kanGazi: { ad: 'Arter kan gazı', baslik: 'Arter Kan Gazı', sure: 120, yer: 'yatakbasi', el: 15, busy: 'Arter kan gazı alınıyor', yap: function (w) {
      var g = S.abg(w.p);
      return [['pH', nf(g.ph, 2) + '  (7,35-7,45)'], ['PaCO2', Math.round(g.pco2) + ' mmHg  (35-45)'], ['PaO2', Math.round(g.po2) + ' mmHg  (FiO2 ' + fiTxt(w.p.resp.fio2) + ')'],
        ['HCO3', nf(g.hco3, 1) + ' mmol/L  (22-26)'], ['Baz fazlası', nf(g.be, 1) + ' mmol/L  (-2 ile +2)'], ['Laktat', nf(g.lactate, 1) + ' mmol/L  (0,5-2,0)'],
        ['Hemoglobin', nf(g.hb, 1) + ' g/dL'], ['Potasyum', nf(g.k, 1) + ' mmol/L'], ['Sodyum', Math.round(w.na) + ' mmol/L'],
        ['İyonize kalsiyum', nf(w.coag.ica, 2) + ' mmol/L  (1,12-1,32)'], ['Glukoz', Math.round(g.glucose) + ' mg/dL']];
    } },
    triptaz: { ad: 'Serum triptaz', baslik: 'Serum Triptaz', sure: 10, yer: 'lab', el: 10, busy: 'Kan örneği alınıyor', gecikmeli: true },
    grafi: { ad: 'Akciğer grafisi (portatif)', baslik: 'Portatif Akciğer Grafisi', sure: 480, yer: 'yatakbasi', el: 0, yap: function (w) {
      var p = w.p, r = p.resp, sg = C.signs(w), rows = [], air = [];
      rows.push(['Teknik', 'Portatif, supin, AP.']);
      if (r.airway === 'ett') air.push(r.endobronchial ? 'Endotrakeal tüpün ucu sağ ana bronşta.' : 'Endotrakeal tüpün ucu karinanın yaklaşık 4 cm üzerinde.');
      else if (r.airway === 'lma') air.push('Supraglottik araç hipofarenks düzeyinde.');
      else air.push('Havayolu aracı yok.');
      if (w.flags.og) air.push('Orogastrik sonda mide içinde.');
      rows.push(['Araçlar', air.join(' ')]);
      var par = [];
      if (sg.wheeze > 0.35) par.push('Her iki akciğerde havalanma belirgin artmış, diyafram düzleşmiş.');
      else if (sg.wheeze > 0.15) par.push('Hafif havalanma artışı.');
      if (r.endobronchial) par.push('Sol akciğerde hacim kaybı, mediasten sola kaymış, sol hemidiyafram yüksek.');
      if (sg.crackles > 0.3) par.push('Sağ alt zonda yamalı infiltrasyon.');
      if (!par.length) par.push('Akciğer alanları havalı, infiltrasyon yok.');
      rows.push(['Akciğer parankimi', par.join(' ')]);
      rows.push(['Plevra', 'Pnömotoraks yok. Plevral sıvı yok.']);
      var scg = W.scenarios[w.scenario];
      (scg.grafiEk || []).forEach(function (r2) { rows.push(r2); });
      rows.push(['Kemik yapılar', scg.grafiKemik]);
      rows.push(['Mediasten ve kalp', scg.grafiKalp]);
      return rows;
    } },
    akcigerUsg: { ad: 'Akciğer ultrasonu', baslik: 'Yatak Başı Akciğer Ultrasonu', sure: 40, yer: 'yatakbasi', el: 40, busy: 'Akciğer ultrasonu', yap: function (w) {
      var p = w.p, r = p.resp, sg = C.signs(w), rows = [];
      var moving = r.va > 0.3 || r.vtNow * p.mod.patency > 60;
      var rightB = sg.crackles > 0.3 ? (sg.crackles > 0.7 ? 'Sağ alt-lateralde birleşik B çizgileri, subplevral konsolidasyon alanları.' : 'Sağ alt-lateralde çok sayıda B çizgisi.') : 'B çizgisi yok.';
      if (!moving) {
        rows.push(['Sağ akciğer', 'Akciğer kayması yok; akciğer nabzı (+). ' + rightB]);
        rows.push(['Sol akciğer', 'Akciğer kayması yok; akciğer nabzı (+). B çizgisi yok.']);
      } else {
        rows.push(['Sağ akciğer', 'Akciğer kayması ' + (sg.wheeze > 0.7 ? '(+), zayıf. ' : '(+). ') + rightB]);
        rows.push(['Sol akciğer', r.endobronchial ? 'Akciğer kayması yok; akciğer nabzı (+). B çizgisi yok.' : 'Akciğer kayması ' + (sg.wheeze > 0.7 ? '(+), zayıf. ' : '(+). ') + 'B çizgisi yok.']);
      }
      rows.push(['Plevra', 'Her iki tarafta plevral sıvı yok. Barkod işareti ve akciğer noktası yok.']);
      return rows;
    } },
    ekg12: { ad: '12 derivasyonlu EKG', baslik: '12 Derivasyonlu EKG', sure: 90, yer: 'yatakbasi', el: 0, yap: function (w) {
      var p = w.p, cv = p.cv, m = p.metrics, rows = [];
      if (cv.arrest) {
        rows.push(['Ritim', cv.rhythm === 'asystole' ? 'Düz çizgi (asistoli)' : 'Organize elektriksel aktivite var, nabız yok' + (cv.cpr ? '; kompresyon artefaktı' : '')]);
        rows.push(['Hız', cv.rhythm === 'asystole' ? '-' : Math.round(w.arrest ? w.arrest.hr : 40) + '/dk']);
        return rows;
      }
      var hr = Math.round(cv.hr);
      rows.push(['Ritim', hr > 100 ? 'Sinüs taşikardisi' : hr < 50 ? 'Sinüs bradikardisi' : 'Sinüs ritmi']);
      rows.push(['Hız', hr + '/dk']);
      rows.push(['Aks', 'Normal']);
      var sc = U.clamp(m.mapBelow55 / 400 + m.spo2Below90 / 200 + (p.resp.sao2 < 0.85 ? 1 : 0) + (cv.lowSec > 20 ? 0.5 : 0), 0, 3);
      rows.push(['ST-T', sc < 0.6 ? (w.scenario === 'kalca' ? 'Sol ventrikül hipertrofisi bulguları; V5-V6\'da nonspesifik ST-T değişikliği (bazalden farklı değil).' : 'ST segmentleri izoelektrik, T dalgaları olağan.') : sc < 1.5 ? 'II, III, aVF ve V4-V6\'da yaygın 1 mm ST çökmesi.' : 'II, III, aVF ve V3-V6\'da yaygın 2 mm ST çökmesi.']);
      var k = p.lab.k + p.mod.kAdd, ic = w.coag.ica;
      var extra = [];
      if (k > 5.5) extra.push('T dalgaları sivrileşmiş.');
      if (k > 6.5) extra.push('QRS genişlemiş; sık ventriküler ekstrasistol.');
      rows.push(['QTc', (ic < 0.9 ? '480 ms (uzamış)' : '420 ms')]);
      if (extra.length) rows.push(['Ek', extra.join(' ')]);
      return rows;
    } }
  };

  /* ---------- Kurulum ---------- */
  function plasmaL(p) { return Math.max(0.8, p.cv.vol + 0.9 * p.cv.fluidExtra - p.cv.hbMass / K.HB_RBC_GL); }
  function bloodL(p) { return Math.max(0.8, p.cv.vol + 0.9 * p.cv.fluidExtra); }
  function coagCalc(w) {
    var p = w.p, c = w.coag, pl = plasmaL(p);
    c.fib = c.fibM / (pl * 10); c.plt = c.pltM / bloodL(p); c.act = c.facM / pl;
    c.inr = Math.pow(U.clamp(c.act / 100, 0.1, 1), -0.8);   /* aktivite %90 → INR 1,1; %50 → 1,7; %30 → 2,6 */
  }

  /* Gecenin ortak kaynakları: tek laboratuvar teknisyeni, tek portatif röntgen, kan bankası, tek nöbetçi asistan. Odalar aynı saniyede (kilit adımda) adımlanmalıdır. */
  W.createShared = function (seed) {
    var s = { seed: seed || 1, lab: { q: [] }, rad: { q: [] },
      bank: { oneg: 6, grup: { 'A Rh(+)': 6, 'O Rh(+)': 8, 'B Rh(+)': 4, 'AB Rh(+)': 2, 'A Rh(-)': 1, 'O Rh(-)': 0, 'B Rh(-)': 1, 'AB Rh(-)': 0 }, tdp: 8, trombosit: 3, resupply: [] },
      elif: {} };
    Object.defineProperty(s, 'rooms', { value: {}, enumerable: false });   /* dairesel başvuru: kayıt (JSON) dışı */
    return s;
  };
  var RESUPPLY = { oneg: [2700, 4], es: [2400, 6], tdp: [3000, 8], trombosit: [5400, 2] };   /* sn, ünite: bölge kan merkezinden; kalibrasyon */

  W.create = function (scenarioId, seed, opts) {
    var sc = W.scenarios[scenarioId];
    opts = opts || {};
    var w = {
      scenario: scenarioId, seed: seed || 1, t: 0, t0: opts.t0 || 0, clock0: sc.saat, attended: true, testCount: 0, kanVerilen: { es: 0, tdp: 0, trombosit: 0, fibrinojen: 0 }, tupBack: 0,
      p: S.createPatient(sc.hasta),
      conds: sc.conds.map(function (id) { var st = C.rows[id].init(), ci = sc.condInit && sc.condInit[id]; if (ci) Object.keys(ci).forEach(function (k) { st[k] = ci[k]; }); return { id: id, st: st }; }),
      surgery: { phase: 'bekliyor', phaseT: 0, nag: 0 },
      flags: {}, stok: JSON.parse(JSON.stringify(sc.stok)), orders: [],
      fluidQ: [], adrInf: 0, imQ: [], stimPulse: 0, suctionMl: 0, oozeMl: 0,
      busy: null, pending: [], results: [], na: 139, urRate: 0, urineMl: 0,
      helper: { present: false, comingAt: null, busy: null, kpr: false },
      obs: { nibp: null, nibpInterval: 150, nibpNext: 20, nibpBusyUntil: 0, art: false, bis: false, bisAt: null, temp: false, alarms: [], pressureLimited: false },
      findings: [], log: [], events: [], intubationAttempts: 0, arrest: null, outcome: null, ended: false
    };
    w.rng = new U.Rng(w.seed);
    w.rngRoom = new U.Rng(((w.seed * 2654435761) ^ 0x5bd1e995) >>> 0);   /* oda sohbeti ayrı akış: ana rng dizisini bozmaz */
    w.emit = function (type, data) { w.events.push({ type: type, data: data || null, t: w.t }); };
    w.p.resp.vent.pmax = 40;
    /* Sahnedeki Hb, hipovolemiden sonraki ölçülen değerdir (laboratuvar kâğıdındaki 10,4): hbMass buna göre kurulur */
    if (sc.hasta.hb) w.p.cv.hbMass = sc.hasta.hb * w.p.cv.vol * 10;
    w.frc0 = w.p.d.frcAwake;
    w.flags.poz = 'duz';
    var kg = sc.koag || { fib: 238, plt: 212, act: 90, ica: 1.17 }, pl = plasmaL(w.p);
    w.coag = { fibM: kg.fib * pl * 10, pltM: kg.plt * bloodL(w.p), facM: kg.act * pl, cit: 0, boost: 0, ica0: kg.ica, ica: kg.ica, fib: 0, plt: 0, act: 0, inr: 1 };
    coagCalc(w);
    w.room = { cd: {}, cnt: {}, last: -99, calm: 0, nextTalk: Math.round(w.rngRoom.range(300, 420)), used: [], esGiven: 0, pawSec: 0, hypoSec: 0, satSec: 0, urLow: 0, rash: 0, al2: 0, al3: 0, cc: {}, doneSec: 0 };
    if (opts.shared) {
      Object.defineProperty(w, 'shared', { value: opts.shared, enumerable: false, writable: true });
      opts.shared.rooms[scenarioId] = w;
    }
    if (sc.ilkLab) {   /* dosyadaki laboratuvar değerleriyle tutarlı başlangıç: kâğıt ile model çelişmesin */
      if (sc.ilkLab.lactate != null) w.p.lab.lactate = sc.ilkLab.lactate;
      if (sc.ilkLab.k != null) w.p.lab.k = sc.ilkLab.k;
      if (sc.ilkLab.glucose != null) w.p.lab.glucose = sc.ilkLab.glucose;
      if (sc.ilkLab.na != null) w.na = sc.ilkLab.na;
      if (sc.ilkLab.cr != null) w.cr0 = sc.ilkLab.cr;
    }
    if (sc.ilkCv) { w.p.cv.hr = sc.ilkCv.hr; w.p.cv.map = sc.ilkCv.map; }   /* oyuncu girdiğinde hasta zaten bu durumda: ilk saniyelerde 'oturma' geçişi görünmesin */
    if (sc.baslangic) applyStart(w, sc.baslangic);
    ilkNibp(w);
    return w;
  };

  /* Oyuncu odaya girdiğinde manşon zaten bir kez ölçmüştür: monitörde tansiyon ilk saniyeden görünür. */
  function ilkNibp(w) {
    var pr = S.pressures(w.p), ilk = W.scenarios[w.scenario].ilkNibp;   /* ilkNibp: model ilk yarım dakikada oturana kadarki geçişi monitöre yansıtmamak için */
    if (ilk) pr = { sys: ilk.sys, dia: ilk.dia, map: ilk.dia + (ilk.sys - ilk.dia) / 3 };
    if (!(pr.map > 34)) return;
    w.obs.nibp = { sys: Math.round(pr.sys), dia: Math.round(pr.dia), map: Math.round(pr.map), at: 0 };
    w.obs.nibpNext = 60;
  }

  /* Vaka sürerken devralınan hasta: gerçek bir "önceki öykü" sessizce oynatılır, sonra sayaçlar sıfırlanır (saat devir anıdır). */
  function applyStart(w, b) {
    var p = w.p, r = p.resp, i;
    r.airway = 'ett'; r.mode = 'vent'; r.oesophageal = false; r.endobronchial = false;
    if (b.vent) ['vt', 'rr', 'peep'].forEach(function (k) { if (b.vent[k] != null) r.vent[k] = b.vent[k]; });
    r.fio2 = b.fio2 != null ? b.fio2 : 0.5;
    if (b.volatil) { p.vol.agent = b.volatil.agent; p.vol.dial = b.volatil.dial; p.vol.fgf = b.volatil.fgf; }
    (b.ilac || []).forEach(function (x) { W.dispatch(w, { type: 'ilac', id: x.id, doz: x.doz, hiz: x.hiz || 'normal' }); });
    w.obs.temp = true;
    if (b.bis) { w.obs.bis = true; w.obs.bisAt = -1; }
    if (b.art) w.obs.art = true;
    if (b.foley) { w.flags.foley = true; w.urRate = 40; }
    for (i = 0; i < (b.onceSn || 600); i++) W.step(w);
    w.t = 0; w.log = []; w.events = []; w.findings = []; w.results = []; w.pending = []; w.orders = []; w.fluidQ = [];
    if ((b.ilac || []).some(function (x) { return x.id === 'sefazolin'; })) { w.flags.sefT = 0; w.flags.sefOnce = true; }
    w.flags.kMax = null; w.flags.tMax = null; w.flags.tMin = null;
    w.flags.tryptase = null; w.intubationAttempts = 0; w.testCount = 0; w.suctionMl = 0; w.oozeMl = 0; w.urineMl = 0;
    p.metrics = { mapBelow65: 0, mapBelow55: 0, spo2Below90: 0, spo2Below80: 0, minSpo2: 1, minMap: 999, bisOver60Paralysed: 0, moved: 0, hypothermicMin: 0, etco2Over50: 0 };
    p.trend = [];
    w.conds.forEach(function (c) { if (c.st.lost != null) c.st.lost = 0; });
    w.obs.nibp = null; w.obs.nibpNext = 20; w.obs.nibpBusyUntil = 0;
    w.room.cd = {}; w.room.cnt = {}; w.room.last = -99; w.room.calm = 0; w.room.satSec = 0; w.room.hypoSec = 0; w.room.pawSec = 0;
    w.surgery = { phase: b.phase || 'bekliyor', phaseT: b.phaseT || 0, nag: 0 };
    w.stimPulse = 0;
  }

  /* Gecenin ortak saati: oda kendi t'sini (0'dan) sayar; oda gecenin t0. saniyesinde kurulduysa ortak kaynaklar bu saatle çalışır. */
  function sharedNow(w) { return w.t + (w.t0 || 0); }
  /* Aynı tetkik zaten yolda mı (sırada, örnek alınıyor ya da asistan alıyor)? */
  function testInFlight(w, id) {
    return w.pending.some(function (pe) { return pe.type === 'tetkik' && pe.doc && pe.doc.id === id; }) ||
      !!(w.busy && w.busy.done && w.busy.done.type === 'tetkikBitti' && w.busy.done.id === id) ||
      !!(w.helper.busy && w.helper.busy.kind === 'ornek' && w.helper.busy.id === id);
  }
  function log(w, kind, text) { w.log.push({ t: w.t, k: kind, text: text }); }
  W.clockText = function (w) { return U.fmtClock(w.clock0 + w.t / 60); };

  /* ---------- Komutlar ---------- */
  var HIZ = { yavas: 60, normal: 20, hizli: 5 };
  function fmt(n) { return String(n).replace('.', ','); }
  var RITIM_AD = { pea: 'NEA', asystole: 'asistoli', vf: 'VF', vt: 'nabızsız VT' };

  function addOrder(w, o) {
    var dt = o.at - w.t;
    if (w.helper.busy && w.helper.busy.kind === 'kanMerkezi') o.at = w.t + Math.round(dt * K.BLOOD_FASTER);
    w.orders.push(o);
  }

  /* Ortak kan bankası: istek anında ayrılır (çapraz karşılaştırılan ünite başkasına gitmez). Stok bitince kalan kadarı verilir; sıfırsa istek reddedilir. */
  var KAN_AD = { oneg: 'O Rh(-) eritrosit', es: 'grup uyumlu eritrosit', tdp: 'taze donmuş plazma', trombosit: 'aferez trombosit' };
  function bankTake(w, key, n) {
    var b = w.shared.bank, grp = W.scenarios[w.scenario].kimlik.kan, avail, g;
    avail = key === 'oneg' ? b.oneg : key === 'es' ? (b.grup[grp] || 0) : b[key];
    g = Math.min(n, avail);
    if (key === 'oneg') b.oneg -= g; else if (key === 'es') b.grup[grp] = avail - g; else b[key] -= g;
    if (avail - g <= 0 && !b.resupply.some(function (r) { return r.key === key && (key !== 'es' || r.group === grp); })) {
      var rs = RESUPPLY[key]; b.resupply.push({ key: key, group: grp, at: sharedNow(w) + rs[0], n: rs[1] });
    }
    return g;
  }
  function bankWait(w, key) {
    var b = w.shared.bank, grp = W.scenarios[w.scenario].kimlik.kan, at = null;
    b.resupply.forEach(function (r) { if (r.key === key && (key !== 'es' || r.group === grp) && (at === null || r.at < at)) at = r.at; });
    return at === null ? RESUPPLY[key][0] : Math.max(60, at - sharedNow(w));
  }
  function bankFail(w, key) {
    var dk = Math.round(bankWait(w, key) / 60);
    return 'Kan merkezi: ' + KAN_AD[key] + ' kalmadı. Yeni ünite en erken yaklaşık ' + dk + ' dakika sonra gelir.';
  }
  /* istenen ürünleri ayırır; gerçekte verilen {es,tdp,trombosit} ve eksik kalanlar döner */
  function bankReserve(w, want) {
    var got = {}, short = [];
    Object.keys(want).forEach(function (k) {
      var g = bankTake(w, k, want[k]), kk = k === 'oneg' ? 'es' : k;
      got[kk] = (got[kk] || 0) + g;
      if (g < want[k]) short.push(k);
    });
    return { got: got, short: short };
  }
  function kanSharedOrder(w, c) {
    var grp = W.scenarios[w.scenario].kimlik.kan, res = { ok: true }, msgs = [], any = false, ad, rv, k;
    var T = {
      oneg: { want: { oneg: 2 }, at: 150, ad: ' ünite O Rh(-) eritrosit', lg: ' ünite O Rh(-) ES istendi' },
      es: { want: { es: 4 }, at: 840, ad: ' ünite çapraz karşılaştırmalı eritrosit', lg: ' ünite çapraz karşılaştırmalı ES istendi' },
      grup: { want: { es: 4 }, at: 600, ad: ' ünite ' + grp + ' grup uyumlu eritrosit (çapraz karşılaştırmasız)', lg: ' ünite ' + grp + ' grup uyumlu ES istendi (çapraz karşılaştırmasız)' },
      tdp: { want: { tdp: 4 }, at: 1200, ad: ' ünite taze donmuş plazma', lg: ' ünite TDP istendi (çözdürülecek)' },
      trombosit: { want: { trombosit: 2 }, at: 1500, ad: ' ünite aferez trombosit', lg: ' ünite aferez trombosit istendi' }
    };
    if (c.kind === 'mtp') {
      if (w.flags.mtpAsked) return { ok: false, msg: 'Masif transfüzyon protokolü zaten başlatıldı.' };
      [[420, 1], [960, 2], [1500, 3]].forEach(function (pk) {
        var r2 = bankReserve(w, { es: 4, tdp: 4, trombosit: 1 }), g = r2.got;
        if ((g.es || 0) + (g.tdp || 0) + (g.trombosit || 0) > 0) { any = true; addOrder(w, { items: g, at: w.t + pk[0], ad: 'Masif transfüzyon paketi ' + pk[1] + ': ' + (g.es || 0) + ' ünite ES, ' + (g.tdp || 0) + ' ünite TDP, ' + (g.trombosit || 0) + ' ünite trombosit' }); }
        r2.short.forEach(function (s) { if (msgs.indexOf(s) < 0) msgs.push(s); });
      });
      if (!any) return { ok: false, msg: bankFail(w, 'es') };
      w.flags.mtpAsked = true; log(w, 'eylem', 'Masif transfüzyon protokolü başlatıldı');
    } else {
      var t = T[c.kind]; if (!t) return { ok: false, msg: 'Bilinmeyen kan isteği' };
      if (c.kind === 'oneg' && w.flags.onegAsked) return { ok: false, msg: 'O Rh(-) üniteler zaten istendi.' };
      rv = bankReserve(w, t.want); k = Object.keys(t.want)[0];
      var gk = rv.got[k === 'oneg' ? 'es' : k] || 0;
      if (gk <= 0) return { ok: false, msg: bankFail(w, k) };
      if (c.kind === 'oneg') w.flags.onegAsked = true; if (c.kind === 'es') w.flags.crossAsked = true;
      ad = gk + t.ad; addOrder(w, { items: rv.got, at: w.t + t.at, ad: ad });
      log(w, 'eylem', (c.kind === 'oneg' ? 'Kan merkezinden ' : '') + gk + t.lg);
      rv.short.forEach(function (s) { msgs.push(s); });
    }
    if (msgs.length) { res.msg = bankFail(w, msgs[0]); w.emit('kanYetersiz', { urun: msgs[0], mesaj: res.msg }); log(w, 'olay', res.msg); }
    return res;
  }

  W.dispatch = function (w, c) {
    var p = w.p, r = p.resp, d, res = { ok: true }, h = w.helper;
    function fail(msg) { return { ok: false, msg: msg }; }
    if (w.ended) return fail(w.outcome === 'ex' ? 'Dolaşım geri döndürülemedi; vaka kapandı.' : 'Vaka kapandı.');
    switch (c.type) {
      case 'ilac':
        d = W.drug(c.id); if (!d) return fail('Bilinmeyen ilaç');
        if (d.tur === 'iv' && !p.pk[d.id]) return fail('İlaç kullanılamıyor.');
        if (d.stok && d.tur !== 'inf') {
          var need = d.id === 'sugammadex' ? Math.ceil(c.doz / 200) : d.id === 'fibrinojen' ? Math.ceil(c.doz / 2) : d.id === 'dantrolen' ? Math.ceil(c.doz / K.DANT_VIAL_MG) : c.doz;
          if (d.id === 'dantrolen' && (w.stok.dantrolen || 0) < need) return fail(w.flags.dantAsked ? ((w.stok.dantrolen || 0) > 0 ? 'Hazır flakon yetmiyor; kalan kadar verin.' : 'Dantrolen henüz gelmedi ya da flakon kalmadı.') : 'Dolapta dantrolen yok. Başka merkezden istenir.');
          if ((w.stok[d.stok] || 0) < need) return fail(d.stok === 'sugammadeks' ? 'Dolapta yeterli sugammadeks yok.' : d.stok === 'fibrinojen' ? 'Dolapta fibrinojen konsantresi kalmadı.' : 'Hazır ünite yok. Kan merkezinden isteyin.');
          w.stok[d.stok] -= need;
        }
        giveDrug(w, d, c.doz, c.hiz || 'normal');
        break;
      case 'dantrolenIste':
        if (w.stok.dantrolen == null) return fail('Bu vakada böyle bir istek gerekmiyor.');
        if (w.flags.dantAsked) return fail('Dantrolen zaten istendi; yolda.');
        w.flags.dantAsked = true; w.flags.dantAskT = w.t;
        w.pending.push({ at: w.t + K.DANT_FETCH1[0], type: 'dantrolenGeldi', n: K.DANT_FETCH1[1] });
        w.pending.push({ at: w.t + K.DANT_FETCH2[0], type: 'dantrolenGeldi', n: K.DANT_FETCH2[1] });
        log(w, 'eylem', 'Dantrolen istendi (eczane ve başka merkez)'); say(w, 'hasan', 'Dantrolen istedim hocam. Eczanedeki flakonlar altı dakikaya burada; kalanı başka merkezden gelecek.');
        break;
      case 'sogut':
        w.flags.sogut = !!c.on;
        if (c.on) { p.temp.warming = false; w.flags.fluidWarmer = false; if (w.flags.sogutT == null) w.flags.sogutT = w.t; }
        log(w, 'eylem', c.on ? 'Yüzey soğutma başlatıldı (buz paketleri, fan; ısıtıcılar kapatıldı)' : 'Yüzey soğutma durduruldu');
        break;
      case 'kanIste':
        if (w.shared) return kanSharedOrder(w, c);
        if (c.kind === 'oneg') { if (w.flags.onegAsked) return fail('O Rh(-) üniteler zaten istendi.'); w.flags.onegAsked = true; addOrder(w, { items: { es: 2 }, at: w.t + 150, ad: '2 ünite O Rh(-) eritrosit' }); log(w, 'eylem', 'Kan merkezinden 2 ünite O Rh(-) ES istendi'); }
        else if (c.kind === 'es') { addOrder(w, { items: { es: 4 }, at: w.t + 840, ad: '4 ünite çapraz karşılaştırmalı eritrosit' }); w.flags.crossAsked = true; log(w, 'eylem', '4 ünite çapraz karşılaştırmalı ES istendi'); }
        else if (c.kind === 'grup') { addOrder(w, { items: { es: 4 }, at: w.t + 600, ad: '4 ünite A Rh(+) grup uyumlu eritrosit (çapraz karşılaştırmasız)' }); log(w, 'eylem', '4 ünite A Rh(+) grup uyumlu ES istendi (çapraz karşılaştırmasız)'); }
        else if (c.kind === 'tdp') { addOrder(w, { items: { tdp: 4 }, at: w.t + 1200, ad: '4 ünite taze donmuş plazma' }); log(w, 'eylem', '4 ünite TDP istendi (çözdürülecek)'); }
        else if (c.kind === 'trombosit') { addOrder(w, { items: { trombosit: 2 }, at: w.t + 1500, ad: '2 ünite aferez trombosit' }); log(w, 'eylem', '2 ünite aferez trombosit istendi'); }
        else if (c.kind === 'mtp') {
          if (w.flags.mtpAsked) return fail('Masif transfüzyon protokolü zaten başlatıldı.');
          w.flags.mtpAsked = true;
          [[420, 1], [960, 2], [1500, 3]].forEach(function (pk) { addOrder(w, { items: { es: 4, tdp: 4, trombosit: 1 }, at: w.t + pk[0], ad: 'Masif transfüzyon paketi ' + pk[1] + ': 4 ünite ES, 4 ünite TDP, 1 ünite trombosit' }); });
          log(w, 'eylem', 'Masif transfüzyon protokolü başlatıldı');
        }
        else return fail('Bilinmeyen kan isteği');
        break;
      case 'maske':
        if (r.airway === 'ett' || r.airway === 'lma') return fail('Havayolu aracı takılı.');
        if (c.on) { r.airway = 'mask'; r.maskSeal = 0.95; if (c.fio2 != null) r.fio2 = c.fio2; log(w, 'eylem', 'Yüz maskesi, ' + fiTxt(r.fio2) + ' O2'); }
        else { r.airway = 'none'; r.maskSeal = 0; r.mode = 'spont'; log(w, 'eylem', 'Maske kaldırıldı'); }
        break;
      case 'mod':
        if (c.mode === 'vent' && r.airway !== 'ett' && r.airway !== 'lma') return fail('Ventilatör için tüp ya da supraglottik araç gerekli.');
        if (c.mode === 'manual' && r.airway === 'none') return fail('Önce maske ya da havayolu aracı.');
        r.mode = c.mode; log(w, 'eylem', { spont: 'Spontan solunum', manual: 'Balonla ventilasyon', vent: 'Ventilatör (hacim kontrollü)' }[c.mode]);
        break;
      case 'vent':
        ['vt', 'rr', 'peep', 'pmax', 'ie'].forEach(function (k) { if (c[k] != null) r.vent[k] = c[k]; });
        if (c.fio2 != null) r.fio2 = U.clamp(c.fio2, 0.21, 1);
        break;
      case 'volatil':
        if (c.agent) { if (c.agent !== p.vol.agent && (p.vol.fa > 0.05 || p.vol.dial > 0)) return fail('Önce mevcut ajanı kapatıp yıkayın.'); p.vol.agent = c.agent; }
        if (c.dial != null) { p.vol.dial = c.dial; if (!(c.dial > 0) && w.flags.volOffT == null) w.flags.volOffT = w.t; log(w, 'eylem', (p.vol.agent === 'sevo' ? 'Sevofluran' : p.vol.agent === 'des' ? 'Desfluran' : 'İzofluran') + ' %' + fmt(c.dial)); }
        if (c.fgf != null) p.vol.fgf = c.fgf;
        break;
      case 'entube':
        if (w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        if (r.airway === 'ett') return fail('Hasta entübe.');
        if (p.cns.conscious) return fail('Hasta uyanık.');
        r.airway = 'none'; r.maskSeal = 0; r.mode = 'spont';
        w.stimPulse = Math.max(w.stimPulse, 0.95);
        setBusy(w, c.device === 'video' ? 'Videolaringoskopi' : 'Laringoskopi', c.device === 'video' ? 30 : 24, { type: 'entubeBitti', device: c.device, bougie: !!c.bougie });
        break;
      case 'lma':
        if (w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        if (r.airway === 'ett') return fail('Hastada tüp takılı.');
        if (r.airway === 'lma') return fail('Supraglottik araç zaten takılı.');
        if (p.cns.conscious) return fail('Hasta uyanık.');
        r.airway = 'none'; setBusy(w, 'Supraglottik araç', 12, { type: 'lmaBitti' });
        break;
      case 'ekstube':
        if (r.airway !== 'ett' && r.airway !== 'lma') return fail('Takılı araç yok.');
        r.airway = 'none'; r.mode = 'spont'; log(w, 'eylem', 'Havayolu aracı çıkarıldı');
        break;
      case 'tupCek': /* tüpü 2 cm geri çek */
        if (r.airway !== 'ett') return fail('Tüp yok.');
        if (W.scenarios[w.scenario].tup.geri) {
          if (W.scenarios[w.scenario].tup.normal - 2 * (w.tupBack + 1) < 19) return fail('Tüp daha fazla geri çekilemez; kaf glottise yaklaşır.');
          w.tupBack++;
        }
        r.endobronchial = false; log(w, 'eylem', 'Tüp 2 cm geri çekildi');
        break;
      case 'arter':
        if (w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        if (w.obs.art) return fail('Arter hattı var.');
        if (h.busy && h.busy.kind === 'arter') return fail('Asistan arter hattını yapıyor.');
        setBusy(w, 'Radiyal arter kanülasyonu', p.cv.map < 50 ? 150 : 90, { type: 'arterBitti' });
        break;
      case 'bis': w.obs.bis = true; w.obs.bisAt = w.t + 25; log(w, 'eylem', 'BIS sensörü takıldı'); break;
      case 'nibp':
        if (c.interval) w.obs.nibpInterval = c.interval;
        if (c.now) w.obs.nibpNext = w.t;
        break;
      case 'cerrah':
        if (c.soz === 'basla') {
          if (w.surgery.phase !== 'bekliyor') return fail('Ameliyat zaten başladı.');
          if (p.cns.conscious) return fail('Hasta uyanık.');
          w.surgery.phase = 'insizyon'; w.surgery.phaseT = 0; w.surgery.incT = w.t; w.emit('cerrahBasladi'); log(w, 'olay', 'Cerrahi başladı');
        } else if (c.soz === 'sonlandir') {
          var sc2 = W.scenarios[w.scenario];
          if (!sc2.sonlandir) return fail('Cerrahi bu aşamada durdurulamaz.');
          if (w.surgery.phase === 'bekliyor' || w.surgery.phase === 'kapama' || w.surgery.phase === 'bitti') return fail('Cerrahi zaten bitmek üzere ya da henüz başlamadı.');
          w.surgery.phase = 'kapama'; w.surgery.phaseT = 0; w.flags.sonlandirT = w.t; w.emit('faz', 'kapama'); log(w, 'olay', 'Cerrahi kısaltıldı: yara geçici kapatılıyor');
          w.emit('cerrahDurum', { who: 'mustafa', text: sc2.sonlandir });
        } else if (c.soz === 'sor') { w.emit('cerrahDurum', { who: 'mustafa', text: (W.scenarios[w.scenario].cerrahDurum || {})[w.surgery.phase] || null }); }
        break;
      case 'kpr':
        p.cv.cpr = !!c.on; log(w, 'eylem', c.on ? 'Göğüs masajı başlatıldı' : 'Masaj durduruldu');
        break;
      case 'muayene':
        if (w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        var ex = W.exams[c.kind]; if (!ex) return fail('Bilinmeyen muayene');
        if (ex.gerek) { var g = ex.gerek(w); if (g) return fail(g); }
        setBusy(w, ex.ad, ex.sure, { type: 'muayeneBitti', kind: c.kind });
        break;
      case 'tetkik':
        var lb = W.labs[c.id]; if (!lb) return fail('Bilinmeyen tetkik');
        if (testInFlight(w, c.id)) return fail('Bu tetkik zaten istendi; sonucu bekleyin.');
        if (lb.el > 0 && w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        log(w, 'eylem', lb.ad + ' istendi');
        if (lb.el > 0) setBusy(w, lb.busy, lb.el, { type: 'tetkikBitti', id: c.id });
        else sampleTest(w, c.id);
        break;
      case 'yardim':
        if (h.present) return fail('Asistan zaten odada.');
        if (h.comingAt != null) return fail('Asistan yolda; birkaç dakikaya kadar burada.');
        h.comingAt = w.t + K.HELPER_COME; log(w, 'eylem', 'Nöbetçi asistan çağrıldı');
        if (w.shared) {
          /* Tek asistan: başka odadaysa (ya da oraya gidiyorsa) oradan ayrılır; yol payı eklenir */
          Object.keys(w.shared.rooms).forEach(function (id) {
            var o = w.shared.rooms[id], oh = o.helper;
            if (o === w || !(oh.present || oh.comingAt != null)) return;
            if (oh.present) h.comingAt += K.HELPER_TRAVEL;
            oh.present = false; oh.comingAt = null; oh.busy = null;
            if (oh.kpr) { oh.kpr = false; o.p.cv.cpr = false; log(o, 'olay', 'Asistan ayrıldı; kompresyon durdu'); }
            o.emit('yardimGitti', { to: W.scenarios[w.scenario].oda }); log(o, 'olay', 'Nöbetçi asistan (Dr. Elif) odadan ayrıldı: ' + W.scenarios[w.scenario].oda);
          });
        }
        break;
      case 'gorev':
        if (!h.present) return fail(h.comingAt != null ? 'Asistan henüz gelmedi.' : 'Odada yardım edecek kimse yok. Önce asistanı çağırın.');
        if (h.busy) return fail('Asistan meşgul: ' + h.busy.label);
        if (c.kind === 'arter') {
          if (w.obs.art) return fail('Arter hattı var.');
          if (w.busy && w.busy.done && w.busy.done.type === 'arterBitti') return fail('Arter hattını siz yapıyorsunuz.');
          helperStart(w, 'arter', 'Asistan: arter hattı', K.HELPER_ART);
        } else if (c.kind === 'ornek') {
          var lo = W.labs[c.id];
          if (!lo || !(lo.yer === 'lab' || c.id === 'kanGazi')) return fail('Bu tetkik için asistandan örnek istenmez.');
          if (testInFlight(w, c.id)) return fail('Bu tetkik zaten istendi; sonucu bekleyin.');
          helperStart(w, 'ornek', 'Asistan: ' + lo.ad + ' örneği', K.HELPER_SAMPLE, { id: c.id });
        } else if (c.kind === 'kpr') {
          if (!p.cv.arrest && !p.cv.cpr) return fail('Şu an masaj gerekmiyor.');
          h.kpr = true; if (p.cv.arrest) p.cv.cpr = true;
          helperStart(w, 'kpr', 'Asistan: göğüs masajı', 1e9); log(w, 'eylem', 'Asistan masajı devraldı');
        } else if (c.kind === 'kanMerkezi') {
          if (!w.orders.length) return fail('Kan merkezinden beklenen bir istek yok.');
          w.orders.forEach(function (o) { o.at = w.t + Math.round((o.at - w.t) * K.BLOOD_FASTER); });
          helperStart(w, 'kanMerkezi', 'Asistan: kan merkezinde', K.HELPER_BLOOD);
        } else if (c.kind === 'sivi') {
          if (!w.fluidQ.length) return fail('Hızlandırılacak sıvı yok.');
          helperStart(w, 'sivi', 'Asistan: sıvıyı basınçlıyor', K.HELPER_BAG);
        } else return fail('Bilinmeyen görev');
        break;
      case 'isit':
        var kind = c.kind || 'hepsi';
        if (kind === 'hava' || kind === 'hepsi') p.temp.warming = !!c.on;
        if (kind === 'sivi' || kind === 'hepsi') w.flags.fluidWarmer = !!c.on;
        log(w, 'eylem', c.on ? 'Isıtma açıldı (' + (kind === 'hava' ? 'sıcak hava örtüsü' : kind === 'sivi' ? 'sıvı ısıtıcı' : 'sıcak hava örtüsü ve sıvı ısıtıcı') + ')' : 'Isıtma kapatıldı');
        break;
      case 'sonda':
        if (w.busy) return fail('Eliniz dolu: ' + w.busy.label);
        if (c.kind === 'og') {
          if (r.airway !== 'ett') return fail('Orogastrik sonda için önce tüp takılı olmalı.');
          if (w.flags.og) return fail('Orogastrik sonda zaten takılı.');
          setBusy(w, 'Orogastrik sonda', 20, { type: 'ogBitti' });
        } else if (c.kind === 'idrar') {
          if (w.flags.foley) return fail('İdrar sondası zaten takılı.');
          if (p.cns.conscious) return fail('Hasta uyanık.');
          setBusy(w, 'İdrar sondası', 20, { type: 'foleyBitti' });
        } else return fail('Bilinmeyen sonda');
        break;
      case 'pozisyon':
        if (['basYukari', 'duz', 'trendelenburg'].indexOf(c.kind) < 0) return fail('Bilinmeyen pozisyon');
        w.flags.poz = c.kind;
        /* Baş yukarı 25°: FRC +%12; Trendelenburg: FRC -%8. Kalibrasyon. */
        p.d.frcAwake = w.frc0 * (c.kind === 'basYukari' ? 1.12 : c.kind === 'trendelenburg' ? 0.92 : 1);
        log(w, 'eylem', { basYukari: 'Başı 25° yukarı pozisyon', duz: 'Düz supin pozisyon', trendelenburg: 'Trendelenburg pozisyonu' }[c.kind]);
        break;
      case 'krikoid':
        if (r.airway === 'ett' && c.on) return fail('Hasta entübe.');
        w.flags.krikoid = !!c.on; log(w, 'eylem', c.on ? 'Krikoid basısı (Hasan)' : 'Krikoid basısı bırakıldı');
        break;
      case 'bitir':
        if (w.surgery.phase !== 'bitti' && !w.outcome) return fail('Ameliyat sürüyor.');
        if (p.cv.arrest) return fail('Hastanın dolaşımı durmuş; vaka bu halde devredilemez.');
        var eng = W.scenarios[w.scenario].devirEngel && W.scenarios[w.scenario].devirEngel(w); if (eng) return fail(eng);
        if (c.uyandir && !w.outcome) {
          var eksik = [];
          if (p.cns.conscious === false) eksik.push('hasta henüz uyanık değil');
          if (r.airway === 'ett' || r.airway === 'lma') eksik.push('havayolu aracı takılı');
          if (eksik.length) { var m0 = eksik.join('; '); return fail('Uyandırılıp devredilemez: ' + m0.charAt(0).toUpperCase() + m0.slice(1) + '.'); }
        }
        if (w.shared) {   /* kullanılmayan ürünler 10 dk içinde bankaya döner (O Rh(-) üniteler grup ESsi olarak geri yazılır: kabul edilmiş yaklaşıklık) */
          var grp = W.scenarios[w.scenario].kimlik.kan, bk = w.shared.bank;
          ['es', 'tdp', 'trombosit'].forEach(function (k) { if ((w.stok[k] || 0) > 0) bk.resupply.push({ key: k, group: grp, at: w.t + w.t0 + 600, n: w.stok[k] }); });
        }
        w.iade = { es: w.stok.es || 0, tdp: w.stok.tdp || 0, trombosit: w.stok.trombosit || 0 };
        w.kapanis = { dial: p.vol.dial, tup: r.airway === 'ett', lma: r.airway === 'lma', uyanik: !!p.cns.conscious, hb: S.hb(p), temp: p.temp.core, uyandirIstendi: !!c.uyandir };
        w.ended = true; w.plan = c.plan || null; log(w, 'eylem', 'Vaka kapatıldı' + (c.plan ? ': ' + c.plan : ''));
        break;
      default: return fail('Bilinmeyen komut');
    }
    return res;
  };

  function setBusy(w, label, sec, done) { w.busy = { label: label, until: w.t + sec, total: sec, done: done }; }
  function helperStart(w, kind, label, sec, extra) {
    w.helper.busy = { kind: kind, label: label, until: w.t + sec, total: sec, id: extra && extra.id };
  }

  function giveDrug(w, d, doz, hiz) {
    var p = w.p, txt = d.ad + ' ' + fmt(doz) + ' ' + d.birim;
    if (d.tur === 'iv') {
      S.bolus(p, d.id, doz, HIZ[hiz]);
      if (hiz !== 'normal') txt += hiz === 'yavas' ? ' (yavaş)' : ' (hızlı)';
    } else if (d.tur === 'vazo') {
      var ug = d.id === 'adrenalin1mg' ? doz * 1000 : doz;
      if (d.id === 'adrenaline' || d.id === 'adrenalin1mg') S.vasoBolus(p, 'adrenaline', ug); else S.vasoBolus(p, d.id, doz);
      if (w.arrest && (d.id === 'adrenaline' || d.id === 'adrenalin1mg') && ug >= 500) w.arrest.adr++;
    } else if (d.tur === 'inf') {
      if (d.id === 'remifentanil') S.setInfusion(p, 'remifentanil', doz * p.kg);
      else if (d.id === 'noradrenaline') { p.cont.noradrenaline = doz; if (doz > 0 && w.flags.norT == null) w.flags.norT = w.t; }
      else if (d.id === 'adrenalinInf') w.adrInf = doz;
      else if (d.id === 'propofolInf') { S.setInfusion(p, 'propofol', doz * p.kg / 60); w.flags.propInf = doz; }
    } else {
      if (d.id === 'dantrolen') {
        var hz = w.helper.present && !w.helper.busy, sec = hz ? K.DANT_PREP_HELPER : K.DANT_PREP;
        w.pending.push({ at: w.t + sec, type: 'dantrolenVer', mg: doz });
        if (w.flags.dantT == null) w.flags.dantT = w.t;
        say(w, 'hasan', 'Flakonları karıştırıyorum hocam, her biri yirmi miligram, sulandırması zaman alıyor.');
        log(w, 'ilac', txt); return;
      }
      if (d.id === 'insulinGlukoz') { if (w.flags.insT == null) w.flags.insT = w.t; p.lab.glucose += 10; }
      else if (d.id === 'bikarbonat') { w.flags.bikN = (w.flags.bikN || 0) + 1; p.lab.hco3Base += 2; }
      else if (d.id === 'sfSoguk') w.fluidQ.push({ kind: 'k', sf: true, soguk: true, left: doz, perSec: hiz === 'hizli' ? 500 / 120 : 500 / 420 });
      else
      if (d.id === 'neoAtropin') { S.neostigmine(p, doz); S.vasoBolus(p, 'atropine', 1); }
      else if (d.id === 'kristaloid') w.fluidQ.push({ kind: 'k', left: doz, perSec: hiz === 'hizli' ? 500 / 120 : 500 / 420 });
      else if (d.id === 'sf') w.fluidQ.push({ kind: 'k', sf: true, left: doz, perSec: hiz === 'hizli' ? 500 / 120 : 500 / 420 });
      else if (d.id === 'es') { w.kanVerilen.es += doz; w.fluidQ.push({ kind: 'es', left: doz, perSec: hiz === 'hizli' ? 1 / 120 : 1 / 360 }); }
      else if (d.id === 'tdp') { w.kanVerilen.tdp += doz; w.fluidQ.push({ kind: 'tdp', left: doz, perSec: hiz === 'hizli' ? 1 / 120 : 1 / 360 }); }
      else if (d.id === 'trombosit') { w.kanVerilen.trombosit += doz; w.fluidQ.push({ kind: 'plt', left: doz, perSec: hiz === 'hizli' ? 1 / 180 : 1 / 600 }); }
      else if (d.id === 'fibrinojen') { w.kanVerilen.fibrinojen += doz; w.pending.push({ at: w.t + K.FIB_RECON_SEC, type: 'fibVer', mg: doz * 1000 }); }
      else if (d.id === 'kalsiyum') w.coag.boost += K.CA_BOOST_G * doz;
      else if (d.id === 'kalsiyumKlorur') w.coag.boost += 3 * K.CA_BOOST_G * doz;
      else if (d.id === 'magnezyum') w.flags.mgAt = p.t;
      else if (d.id === 'adrenalinIM') w.imQ.push({ next: p.t + 90, left: 24, amount: 5 });   /* IM: ~3-5 dk'da etki, 15-20 dk sürer; kalibrasyon: 30 sn'de bir küçük bolus */
      else if (d.id === 'txa') w.flags.txa = true;
      else if (d.id === 'salbutamol') w.flags.salbutamolAt = p.t;
      else if (d.id === 'steroid') { if (w.flags.steroidAt == null) { w.flags.steroidAt = p.t; w.flags.steroidT = w.t; } }
      else if (d.id === 'feniramin') { if (w.flags.feniraminAt == null) { w.flags.feniraminAt = p.t; w.flags.feniraminT = w.t; } }
      else if (d.id === 'sefazolin' || d.id === 'pipTaz') { if (w.flags.sefT == null) { w.flags.sefT = w.t; w.flags.sefOnce = w.surgery.incT == null && W.scenarios[w.scenario].baslangic == null; } }
      else w.flags[d.id] = true;
    }
    log(w, 'ilac', txt);
  }

  /* ---------- Muayeneler: bulgu metni o anki fizyolojiden üretilir ---------- */
  function finding(w, kaynak, text) {
    var f = { t: w.t, kaynak: kaynak, text: text };
    w.findings.push(f); w.emit('bulgu', f); log(w, 'bulgu', kaynak + ': ' + text);
    return f;
  }
  W.exams = {
    sor: { ad: 'Hastayla konuş', sure: 8, gerek: function (w) { return w.p.cns.conscious && w.p.resp.airway !== 'ett' ? null : 'Hasta yanıt verecek durumda değil.'; },
      yap: function (w) { return W.scenarios[w.scenario].hastaYanit; } },
    havayolu: { ad: 'Havayolunu değerlendir', sure: 12, gerek: function (w) { return w.p.resp.airway === 'ett' ? 'Hasta entübe.' : null; }, yap: function (w) {
      /* Bu hastada değerler olağan (Mallampati II); ağız açıklığı ve Mallampati için işbirliği gerekir */
      var hv = W.scenarios[w.scenario].havayolu;
      if (hv) return w.p.cns.conscious ? hv.uyanik : hv.uyumus;
      if (w.p.cns.conscious) return 'Mallampati II, ağız açıklığı üç parmak üzeri, tiromental mesafe 7 cm, boyun fleksiyon ve ekstansiyonu serbest. Dişler sağlam, protez ya da sallanan diş yok.';
      return 'Hasta işbirliği yapamıyor; Mallampati ve ağız açıklığı değerlendirilemiyor. Boyun pasif hareketleri serbest, dişler sağlam.';
    } },
    dinle: { ad: 'Akciğerleri dinle', sure: 9, yap: function (w) {
      var p = w.p, r = p.resp, sg = C.signs(w), a = [];
      var moving = r.va > 0.3 || r.vtNow * p.mod.patency > 60;
      if (r.oesophageal) a.push('Akciğer alanlarında solunum sesi yok; epigastriumda gurultu var.');
      else if (!moving && r.vtNow < 60) a.push('Solunum sesi alınmıyor; hasta solumuyor ya da ventile edilmiyor.');
      else if (sg.wheeze > 0.7) a.push('İki tarafta solunum sesleri çok azalmış; hava girişi güçlükle duyuluyor, zayıf ekspiratuvar wheezing.');
      else if (sg.wheeze > 0.2) a.push('İki tarafta eşit; ekspiryumu uzatan yaygın wheezing.');
      else if (r.endobronchial) a.push('Sağda solunum sesi var, solda alınmıyor.');
      else a.push('İki tarafta eşit, temiz solunum sesleri.');
      if (sg.crackles > 0.3) a.push('Sağ alt zonda kaba raller.');
      a.push(p.cv.arrest ? 'Kalp sesi alınmıyor.' : p.cv.hr > 110 ? 'Kalp sesleri ritmik, taşikardik.' : p.cv.hr < 50 ? 'Kalp sesleri ritmik, bradikardik.' : 'Kalp sesleri ritmik.');
      return a.join(' ');
    } },
    cilt: { ad: 'Cilde ve yüze bak', sure: 7, yap: function (w) {
      var p = w.p, sg = C.signs(w), a = [];
      var deficit = (p.d.ebv - p.cv.vol - p.cv.fluidExtra) / p.d.ebv;
      if (p.resp.sao2 < 0.85) a.push('Dudaklar ve tırnak yatakları siyanotik.');
      if (sg.rash > 0.25) a.push('Örtülerin altında göğüste ve kollarda yaygın kızarıklık, yer yer kabarık plaklar.');
      else if (deficit > 0.15 || p.cv.map < 60) a.push('Cilt soluk ve soğuk' + (deficit > 0.2 ? ', soğuk terleme var' : '') + '; kapiller dolum ' + (deficit > 0.28 ? '4' : '3') + ' saniyenin üzerinde.');
      else a.push(sg.sweat > 0.35 ? 'Yüzde, boyunda ve gövdede terleme; cilt sıcak, kapiller dolum 2 saniye.' : 'Cilt ılık, rengi olağan; kapiller dolum 2 saniye.');
      if (sg.faceOedema) a.push('Göz kapaklarında ve dudaklarda şişlik.');
      if (sg.rash <= 0.25) a.push('Döküntü görülmüyor.');
      if (p.temp.core < 35.5) a.push('Ciltte genel soğukluk.');
      return a.join(' ');
    } },
    pupil: { ad: 'Pupillere bak', sure: 5, yap: function (w) {
      var p = w.p;
      if (p.cv.arrest && w.arrest && w.t - w.arrest.t0 > 240) return 'Pupiller geniş, ışık yanıtı zayıf.';
      return (p.cns.remiEq > 2 ? 'Pupiller iğne ucu, ' : 'Pupiller orta genişlikte, izokorik, ') + 'ışık yanıtı ' + (p.cns.conscious ? 'canlı.' : 'var.');
    } },
    agiz: { ad: 'Ağız içine bak, aspire et', sure: 8, yap: function (w) {
      var sg = C.signs(w);
      if (sg.gastricInMouth) { w.flags.suctioned = true; return 'Orofarinkste mide içeriği var; aspire edildi.'; }
      return 'Orofarinks temiz; sekresyon yok.';
    } },
    devre: { ad: 'Tüpü ve devreyi kontrol et', sure: 10, gerek: function (w) { return w.p.resp.airway === 'none' ? 'Bağlı devre yok.' : null; }, yap: function (w) {
      var r = w.p.resp, a = [];
      if (r.airway === 'ett') {
        var tp = W.scenarios[w.scenario].tup, cm = (r.endobronchial ? tp.endo : tp.normal) - (tp.geri ? 2 * w.tupBack : 0);
        a.push(r.endobronchial && tp.endo === tp.normal ? 'Tüp dudakta ' + cm + ' cm, kaf basıncı uygun.' : r.endobronchial ? 'Tüp dudakta ' + cm + ' cm.' : 'Tüp dudakta ' + cm + ' cm, kaf basıncı uygun.');
        a.push(w.flags.tubeKinked ? 'Tüp ağız içinde katlanmış.' : 'Katlanma yok; aspirasyon sondası tüpten rahat geçiyor, sekresyon gelmiyor.');
      } else if (r.airway === 'lma') a.push('Supraglottik araç yerinde, kaçak az.');
      else a.push('Maske yüze oturuyor.');
      a.push(C.signs(w).hotSoda ? 'Devre bağlantıları sağlam, kaçak yok; valfler çalışıyor. Soda-lime kutusu dokunulunca sıcak, renk değişimi belirgin.' : 'Devre bağlantıları sağlam, kaçak yok; soda-lime rengi olağan, valfler çalışıyor.');
      return a.join(' ');
    } },
    balon: { ad: 'Balonu elle hisset', sure: 8, gerek: function (w) { return w.p.resp.airway === 'none' ? 'Bağlı devre yok.' : null; }, yap: function (w) {
      var m = w.p.mod, res = m.resMul, comp = m.compMul;
      if (w.p.resp.oesophageal) return 'Balon kolay boşalıyor ama göğüs kalkmıyor.';
      if (res > 4) return 'Balon çok sert; hava güçlükle gidiyor, geri dönüşü belirgin yavaş ve eksik.';
      if (res > 1.8) return 'Balon sertleşmiş; ekspiryum uzun sürüyor.';
      if (comp < 0.7) return 'Balon sert ama geri dönüşü hızlı; göğüs az kalkıyor.';
      return 'Balon yumuşak; göğüs rahat kalkıp iniyor.';
    } },
    gogus: { ad: 'Göğüs hareketini izle', sure: 6, yap: function (w) {
      var r = w.p.resp, m = w.p.mod;
      if (r.vtNow * m.patency < 80) return r.mode === 'spont' ? 'Göğüs hareketi yok.' : 'Göğüs belirgin kalkmıyor.';
      if (r.endobronchial) return 'Sağ hemitoraks kalkıyor, sol geride kalıyor.';
      if (m.resMul > 2.5) return 'Göğüs az kalkıyor, iki taraf simetrik; ekspiryum bitmeden yeni soluk geliyor.';
      return 'Göğüs iki tarafta simetrik kalkıp iniyor' + (r.mode === 'spont' ? ', solunum sayısı ' + Math.round(r.rrNow) + '/dk.' : '.');
    } },
    saha: { ad: 'Cerrahi sahaya ve aspiratöre bak', sure: 6, yap: function (w) {
      var sc = W.scenarios[w.scenario], ph = w.surgery.phase, ml = Math.round((w.suctionMl || 0) / 50) * 50;
      var t = sc.fazlar[ph].saha;
      if (sc.sahaEk) return t + sc.sahaEk(w);
      return t + (ml > 0 ? ' Aspiratör kabında yaklaşık ' + ml + ' mL.' : ' Aspiratör kabı boş.');
    } },
    kas: { ad: 'Kas tonusuna bak', sure: 8, yap: function (w) {
      var sg = C.signs(w), n = w.p.nmb;
      if (w.p.cns.conscious) return 'Hasta uyanık; kaslarını gevşek tutuyor.';
      if (n.t1 < 0.25) return 'Kas gevşemesi sürüyor; tonus değerlendirilemiyor.';
      if (sg.rig > 0.5) return 'Çene, kollar ve bacak kasları sert; pasif harekete direnç var, anestezi derinliğine rağmen gevşemiyor.';
      if (sg.rig > 0.15) return 'Çene ve kol kaslarında artmış tonus; pasif hareket olağandan zor.';
      return 'Kas tonusu olağan; kollar ve çene gevşek.';
    } },
    tof: { ad: 'TOF bak', sure: 6, yap: function (w) {
      var n = w.p.nmb;
      if (w.p.cns.conscious) return 'Hasta uyanık; uyarı verilmedi.';
      if (n.count === 0) return 'TOF sayısı 0; post-tetanik sayım (PTC) ' + n.ptc + '.';
      if (n.count < 4) return 'TOF sayısı ' + n.count + '.';
      return 'TOF sayısı 4, oran %' + Math.round(n.tofr * 100) + '.';
    } },
    kanGazi: { ad: 'Arter kan gazı al', sure: 15, yap: function (w) {
      var g = S.abg(w.p), at = w.t + 110; w.testCount++;
      w.pending.push({ at: at, type: 'kanGazi', g: g, t0: w.t, ica: w.coag.ica, na: w.na, fio2: w.p.resp.fio2 });
      return 'Örnek alındı, cihaza gönderildi (yaklaşık 2 dakika).';
    } },
    triptaz: { ad: 'Serum triptaz örneği gönder', sure: 10, yap: function (w) {
      var sg = C.signs(w); w.testCount++; w.flags.tryptase = { t: w.t, v: sg.tryptase };
      return 'Örnek alındı; sonuç dış merkezden, birkaç gün sonra gelir.';
    } }
  };

  /* Tetkik örneği: o andaki durumdan belge üretilir; sonuç sure - el sn sonra gelir */
  function sampleTest(w, id) {
    var lb = W.labs[id];
    if (id === 'triptaz') { w.testCount++; var sg = C.signs(w); w.flags.tryptase = { t: w.t, v: sg.tryptase }; finding(w, 'Triptaz', 'Örnek alındı; sonuç dış merkezden, birkaç gün sonra gelir.'); return; }
    var doc = { id: id, ad: lb.ad, baslik: lb.baslik, tarih: dateText(w, w.t), t0: w.t, satirlar: lb.yap(w) };
    var dur = Math.max(0, lb.sure - lb.el);
    w.testCount++;
    if (lb.yer === 'lab' || id === 'grafi') {
      /* Tek gece teknisyeni / tek portatif cihaz: kuyruktaki her iş sıradakini geciktirir (lab %35, röntgen %50).
         Ortak gecede kuyruk odalar arasında paylaşılır (ortak saat); tek odalı gecede kuyruk yereldir. */
      var res = w.shared || (w.localQ = w.localQ || { lab: { q: [] }, rad: { q: [] } }), qq = id === 'grafi' ? res.rad : res.lab, now = sharedNow(w);
      qq.q = qq.q.filter(function (e) { return e > now; });
      dur = Math.round(dur + lb.sure * (id === 'grafi' ? 0.5 : 0.35) * Math.min(qq.q.length, 8));
      qq.q.push(now + dur);
    }
    w.pending.push({ at: w.t + dur, type: 'tetkik', doc: doc });
  }

  /* ---------- Bir saniyelik adım ---------- */
  function sharedTick(w) {
    var b = w.shared.bank, i;
    for (i = b.resupply.length - 1; i >= 0; i--) if (sharedNow(w) >= b.resupply[i].at) {
      var rs = b.resupply.splice(i, 1)[0];
      if (rs.key === 'oneg') b.oneg += rs.n; else if (rs.key === 'es') b.grup[rs.group] = (b.grup[rs.group] || 0) + rs.n; else b[rs.key] += rs.n;
      w.emit('kanStokGeldi', { key: rs.key, n: rs.n });
    }
  }

  W.step = function (w) {
    if (w.ended) return w;
    var p = w.p, i;
    w.t += 1;
    if (w.shared) sharedTick(w);
    /* Cerrahi akış */
    var fz = W.scenarios[w.scenario].fazlar, ph = fz[w.surgery.phase], stim = 0;
    if (ph && ph.next && W.scenarios[w.scenario].arrestDurdur && p.cv.arrest) ph = null;   /* dolaşım durunca cerrah durur */
    if (ph && ph.next) {
      w.surgery.phaseT += 1; stim = ph.stim;
      if (w.surgery.phaseT >= ph.sure) { w.surgery.phase = ph.next; w.surgery.phaseT = 0; w.emit('faz', ph.next); log(w, 'olay', 'Cerrahi: ' + fz[ph.next].ad); }
    } else if (w.surgery.phase === 'bekliyor' && p.resp.airway === 'ett') {
      w.surgery.nag += 1;
      if (w.surgery.nag === 100 || (w.surgery.nag > 100 && (w.surgery.nag - 100) % 120 === 0)) w.emit('cerrahSabirsiz');
    }
    w.stimPulse *= Math.exp(-1 / 45);
    p.stim = Math.max(stim, w.stimPulse);
    /* Koşullar */
    C.apply(w);
    /* Sıvılar ve infüzyonlar */
    var cold = w.flags.fluidWarmer ? 0.15 : 1;
    for (i = w.fluidQ.length - 1; i >= 0; i--) {
      var f = w.fluidQ[i], g = Math.min(f.left, f.perSec);
      if (!f.total) f.total = f.left;
      if (f.kind === 'k') {
        S.giveFluid(p, g); p.temp.core -= (f.soguk ? K.COLD_SF_PER_L : K.COLD_PER_L_RT) * g / 1000 * (f.soguk ? 1 : cold);
        if (f.sf) p.lab.hco3Base = Math.max(20, p.lab.hco3Base - K.SF_HCO3_PER_L * g / 1000);
      } else if (f.kind === 'es') { p.cv.vol += 0.30 * g; p.cv.hbMass += 58 * g; w.coag.cit += K.CIT_ES * g; w.room.esGiven += g; p.temp.core -= K.COLD_PER_ES * g * cold; }
      else if (f.kind === 'tdp') { p.cv.vol += 0.25 * g; w.coag.facM += K.FAC_TDP * g; w.coag.fibM += K.FIB_TDP * g; w.coag.cit += K.CIT_TDP * g; p.temp.core -= K.COLD_PER_TDP * g * cold; }
      else { p.cv.vol += 0.25 * g; w.coag.pltM += K.PLT_APH * g; w.coag.cit += K.CIT_PLT * g; }
      f.left -= g; if (f.left <= 1e-9) w.fluidQ.splice(i, 1);
    }
    /* Adrenalin infüzyonu: 10 sn'de bir küçük bolus. vasoEffects bolus büyüklüğünü rel^0,75 ile ölçekler; küçük dilimler bu yüzden orantısız güçlü
       olurdu (0,02 µg/kg/dk ile MAP > 170). Dilim, etkisi doz oranıyla DOĞRUSAL olacak biçimde seçilir: tepe düzeyi ≈ 0,084 × µg/dk
       (50 µg bolusun tepe etkisi = 1; eğri altı ≈ 4,2 dk). */
    if (w.adrInf > 0 && w.t % 10 === 0) S.vasoBolus(p, 'adrenaline', 50 * Math.pow(w.adrInf * p.kg / 300, 4 / 3));
    for (i = w.imQ.length - 1; i >= 0; i--) {
      var im = w.imQ[i];
      if (p.t >= im.next) { S.vasoBolus(p, 'adrenaline', im.amount); im.next += 30; im.left--; if (im.left <= 0) w.imQ.splice(i, 1); }
    }
    /* Fizyoloji */
    S.step(p);
    coagTick(w);
    urineTick(w);
    /* İşler */
    if (w.busy && w.t >= w.busy.until) { var done = w.busy.done; w.busy = null; finish(w, done); }
    for (i = w.pending.length - 1; i >= 0; i--) if (w.t >= w.pending[i].at) { var pe = w.pending.splice(i, 1)[0]; finishPending(w, pe); }
    for (i = w.orders.length - 1; i >= 0; i--) if (w.t >= w.orders[i].at) {
      var o = w.orders.splice(i, 1)[0];
      Object.keys(o.items).forEach(function (k) { w.stok[k] = (w.stok[k] || 0) + o.items[k]; });
      w.emit('kanGeldi', o.ad); log(w, 'olay', 'Kan merkezi: ' + o.ad + ' geldi');
    }
    helperTick(w);
    /* Hasta hareketi: yetersiz derinlik ve gevşeme */
    if (p.stim > 0.5 && p.nmb.t1 > 0.3 && !p.cv.arrest && w.rng.chance(U.hazard(1.2 * p.stim * (1 - p.cns.pNoResp), 1 / 60))) { p.metrics.moved++; w.emit('hareket'); log(w, 'olay', 'Hasta hareket etti'); }
    arrestLogic(w);
    observe(w);
    roomTick(w);
    /* Döküm için işaretler (yalnızca kayıt; fizyolojiyi etkilemez) */
    if (w.flags.indT == null && !p.cns.conscious) w.flags.indT = w.t;
    if (w.flags.indT != null && w.t - w.flags.indT <= 600 && !(w.flags.mapPost <= p.cv.map)) w.flags.mapPost = p.cv.map;
    var kNow = p.lab.k + p.mod.kAdd;
    if (!(w.flags.kMax >= kNow)) w.flags.kMax = kNow;
    if (!(w.flags.tMax >= p.temp.core)) w.flags.tMax = p.temp.core;
    if (!(w.flags.tMin <= p.temp.core)) w.flags.tMin = p.temp.core;
    if (w.surgery.phase === 'bitti' && !w.flags.bittiSaid) { w.flags.bittiSaid = true; w.emit('ameliyatBitti'); }
    return w;
  };

  /* Pıhtılaşma ve kalsiyum: kütle dengesi. Kanama, kütlenin dolaşım hacmiyle orantılı bir kısmını götürür (S.step ile aynı oran);
     kristaloid, ES ve plazma dışı sıvılar hacmi artırıp konsantrasyonu seyreltir; kristaloid damar dışına çıkınca konsantrasyon toparlanır.
     Eşikler: fibrinojen < 150-200 mg/dL, trombosit < 50-75 bin/µL, iyonize Ca < 0,9-1,0 mmol/L (masif transfüzyon, 1:1:1 mantığı). */
  function coagTick(w) {
    var p = w.p, c = w.coag, bl = p.mod.bleedMlMin;
    if (bl > 0) {
      var frac = bl / 60000 / Math.max(0.5, p.cv.vol + p.cv.fluidExtra);
      c.fibM *= 1 - frac; c.pltM *= 1 - frac; c.facM *= 1 - frac;
    }
    coagCalc(w);
    var perf = U.clamp(p.cv.map / 70, 0.3, 1) * (p.temp.core < 35 ? 0.7 : 1) * (p.cv.arrest ? 0.15 : 1);
    c.cit -= c.cit * (K.CIT_CLR_MIN / 60) * perf;
    c.boost -= c.boost / (K.CA_BOOST_TAU_MIN * 60);
    c.ica = U.clamp(c.ica0 - K.ICA_PER_CIT * c.cit + c.boost, 0.45, 1.6);
  }
  function urineTick(w) {
    if (!w.flags.foley) return;
    var p = w.p, tgt = p.cv.arrest ? 0 : 1.0 * p.kg * U.clamp((p.cv.map - 40) / 30, 0, 1);   /* ~1 mL/kg/sa; ortalama basınç 70 üstünde tam, 40 altında anürik */
    w.urRate = U.approach(w.urRate, tgt, 1, 120);
    w.urineMl += w.urRate / 3600;
  }

  function finish(w, d) {
    var p = w.p, r = p.resp;
    if (d.type === 'muayeneBitti') { var ex = W.exams[d.kind]; finding(w, ex.ad, ex.yap(w)); }
    else if (d.type === 'tetkikBitti') sampleTest(w, d.id);
    else if (d.type === 'ogBitti') {
      var tm = w.conds.filter(function (x) { return x.id === 'tokMide'; })[0], asp = 30;
      if (tm) { asp = Math.round(tm.st.vol * 0.8 / 10) * 10; tm.st.vol -= asp; }
      w.flags.og = true;
      finding(w, 'Orogastrik sonda', asp > 60 ? 'Sonda mideye ilerletildi; yaklaşık ' + asp + ' mL yeşilimsi-kahverengi mide içeriği boşaldı.' : 'Sonda mideye ilerletildi; az miktarda mide içeriği geldi.');
    }
    else if (d.type === 'foleyBitti') { w.flags.foley = true; w.urRate = Math.max(w.urRate, 20); log(w, 'eylem', 'İdrar sondası takıldı'); w.emit('sondaTakildi'); }
    else if (d.type === 'entubeBitti') {
      w.intubationAttempts++;
      var good = !p.cns.conscious && (p.nmb.t1 < 0.3 || p.cns.hyp > 2.2);
      var pr = good ? (d.device === 'video' ? 0.97 : 0.9) + (d.bougie ? 0.04 : 0) : 0.35;
      if (w.flags.krikoid) pr -= 0.04;   /* krikoid basısı laringoskopik görüşü bozabilir; tartışmalı, kalibrasyon */
      if (w.rng.chance(Math.min(0.99, pr))) {
        r.airway = 'ett'; r.mode = 'manual'; r.oesophageal = false; w.emit('entube', { ok: true, n: w.intubationAttempts }); log(w, 'eylem', 'Entübasyon başarılı (' + w.intubationAttempts + '. deneme), ' + (((W.scenarios[w.scenario] || {}).hasta || {}).sex === 'K' ? '7,0' : '8,0') + ' numara tüp, dudakta ' + (((W.scenarios[w.scenario] || {}).tup || {}).normal || 23) + ' cm'); if (!w.obs.temp) w.obs.temp = true;
        if (w.flags.krikoid) { w.flags.krikoid = false; log(w, 'eylem', 'Krikoid basısı bırakıldı'); }
      }
      else { w.emit('entube', { ok: false, good: good }); log(w, 'eylem', 'Entübasyon denemesi başarısız'); }
    } else if (d.type === 'lmaBitti') { r.airway = 'lma'; r.mode = 'manual'; w.emit('lma'); log(w, 'eylem', 'Supraglottik araç (i-gel) yerleştirildi'); }
    else if (d.type === 'arterBitti') { w.obs.art = true; w.emit('arter'); log(w, 'eylem', 'Radiyal arter hattı takıldı'); }
  }
  function finishPending(w, pe) {
    if (pe.type === 'kanGazi') {
      var g = pe.g;
      var text = 'pH ' + g.ph.toFixed(2).replace('.', ',') + ' · PaCO2 ' + Math.round(g.pco2) + ' · PaO2 ' + Math.round(g.po2) + ' mmHg · HCO3 ' + g.hco3.toFixed(1).replace('.', ',') +
        ' · BE ' + g.be.toFixed(1).replace('.', ',') + ' · Laktat ' + g.lactate.toFixed(1).replace('.', ',') + ' mmol/L · Hb ' + g.hb.toFixed(1).replace('.', ',') + ' g/dL · K ' + g.k.toFixed(1).replace('.', ',') +
        ' mmol/L · iCa ' + nf(pe.ica, 2) + ' mmol/L · Na ' + Math.round(pe.na) + ' mmol/L · Glukoz ' + Math.round(g.glucose) + ' mg/dL' +
        ' (örnek: ' + U.fmtClock(w.clock0 + pe.t0 / 60) + ', FiO2 ' + fiTxt(pe.fio2) + ')';
      finding(w, 'Kan gazı', text);
    } else if (pe.type === 'tetkik') {
      w.results.push(pe.doc); w.emit('tetkik', pe.doc); log(w, 'bulgu', pe.doc.baslik + ' sonucu geldi');
    } else if (pe.type === 'fibVer') { w.coag.fibM += pe.mg; }
    else if (pe.type === 'dantrolenVer') {
      w.flags.dantMg = (w.flags.dantMg || 0) + pe.mg; if (w.flags.dantEff == null) w.flags.dantEff = w.t;
      say(w, 'hasan', 'Dantrolen verildi hocam, ' + Math.round(pe.mg) + ' miligram.');
    } else if (pe.type === 'dantrolenGeldi') {
      w.stok.dantrolen = (w.stok.dantrolen || 0) + pe.n; say(w, 'hasan', 'Dantrolen geldi hocam, ' + pe.n + ' flakon.');
    }
  }

  function surgeonOn(w) { return !!W.scenarios[w.scenario].arrestDurdur && w.attended && w.surgery.phase !== 'bekliyor' && w.surgery.phase !== 'bitti'; }
  function arrestLogic(w) {
    var p = w.p, cv = p.cv;
    if (cv.arrest && !w.arrest) { w.arrest = { t0: w.t, cpr: 0, noCpr: 0, adr: 0, hr: Math.max(30, Math.round(cv.hr * 0.6)) }; w.emit('arrest'); log(w, 'olay', 'Dolaşım durdu (' + (RITIM_AD[cv.rhythm] || cv.rhythm) + ')');
      if (surgeonOn(w)) say(w, 'mustafa', 'Elimi çektim hocam. Masaj sizde, ben sahayı tutuyorum.'); }
    if (!w.arrest || w.outcome) return;
    var a = w.arrest;
    if (cv.cpr) a.cpr++; else a.noCpr++;
    var deficit = (p.d.ebv - cv.vol - cv.fluidExtra) / p.d.ebv;
    var oxygenating = p.resp.va > 1.5 && p.resp.fao2 > 0.3;
    var adr = S.vasoLevel ? S.vasoLevel(p, 'adrenaline') : (a.adr > 0 ? 1 : 0);
    if (cv.cpr && a.cpr >= 110 && oxygenating && deficit < 0.5 && adr > 0.5 && !(p.mod && p.mod.noRosc)) {
      cv.arrest = false; cv.cpr = false; cv.lowSec = 0; cv.map = 48; cv.hr = 118; cv.rhythm = 'sinus';
      p.lab.lactate += 3; w.arrestCount = (w.arrestCount || 0) + 1; w.arrestSec = (w.arrestSec || 0) + (w.t - a.t0);
      w.arrest = null; w.emit('rosc'); log(w, 'olay', 'Spontan dolaşım geri döndü');
      if (surgeonOn(w)) say(w, 'mustafa', 'Nabız geldi mi? Devam ediyorum hocam.');
    } else if (a.noCpr > 300 || w.t - a.t0 > 1500) {
      /* Kullanıcı kararı (14.12.2026): hasta kaybedilebilir; oyunun kazanma-kaybetme ekseni budur. */
      w.arrestCount = (w.arrestCount || 0) + 1; w.arrestSec = (w.arrestSec || 0) + (w.t - a.t0);
      w.outcome = 'ex'; w.ended = true; w.emit('ex'); log(w, 'olay', 'Resüsitasyon sonlandırıldı');
    }
  }

  /* ---------- Yardımcı asistan ---------- */
  function helperTick(w) {
    var h = w.helper, p = w.p, b = h.busy;
    if (!h.present && h.comingAt != null && w.t >= h.comingAt) { h.present = true; w.emit('yardimGeldi'); log(w, 'olay', 'Nöbetçi asistan (Dr. Elif) odaya geldi'); }
    if (!b) return;
    if (b.kind === 'kpr') {
      if (p.cv.cpr) return;
      h.kpr = false; h.busy = null; w.emit('gorevBitti', { kind: 'kpr' }); return;
    }
    if (w.t < b.until) return;
    h.busy = null;
    if (b.kind === 'arter') { w.obs.art = true; w.emit('arter'); log(w, 'eylem', 'Radiyal arter hattı takıldı (asistan)'); }
    else if (b.kind === 'ornek') { log(w, 'eylem', W.labs[b.id].ad + ' örneği alındı (asistan)'); sampleTest(w, b.id); }
    else if (b.kind === 'sivi') { w.fluidQ.forEach(function (f) { if (!f.bag) { f.bag = true; f.perSec *= K.BAG_SPEEDUP; } }); log(w, 'eylem', 'Sıvılar basınç torbasına alındı'); }
    else if (b.kind === 'kanMerkezi') log(w, 'olay', 'Asistan kan merkezinden döndü');
    w.emit('gorevBitti', b.id ? { kind: b.kind, id: b.id } : { kind: b.kind });
  }

  /* ---------- Odadaki sesler: gözlenebilir tetikleyiciler, tanı ya da öneri yok ---------- */
  var NAME = { hasan: 'Hasan', elif: 'Dr. Elif', sevgi: 'Sevgi Hemşire', mustafa: 'Op. Dr. Mustafa' };
  function who2(w) { return w.helper.present ? 'elif' : 'hasan'; }
  var REM = [
    { k: 'sat', who: who2, seq: true, text: ['Satürasyon seksenlere indi hocam.', 'Satürasyon düzelmiyor hocam; seksen sekiz, seksen dokuz arasında geziniyor.', 'Hocam, satürasyon hâlâ düşük seyrediyor.'], cd: 420, max: 4, test: function (w) { return w.room.satSec >= 20; } },
    { k: 'hipo', who: who2, seq: true, text: ['Tansiyon elli beşin altına indi hocam.', 'Tansiyon hâlâ aşağıda hocam, altmışa çıkmıyor.', 'Hocam, tansiyon düşük seyrediyor; manşonu bir daha mı alayım?'], cd: 420, max: 4, test: function (w) { return w.room.hypoSec >= 25; } },
    { k: 'nibp', who: 'hasan', text: ['Manşon ölçemiyor hocam.'], cd: 360, test: function (w) { return w.obs.nibp && w.obs.nibp.fail && !w.obs.art; } },
    { k: 'balon', who: 'hasan', text: ['Balon çok sertleşti hocam.'], cd: 480, test: function (w) { return w.p.resp.mode === 'manual' && w.p.resp.airway !== 'none' && w.p.mod.resMul > 3; } },
    { k: 'paw', who: 'hasan', text: ['Ventilatör basınç sınırına dayanıp duruyor hocam.'], cd: 600, test: function (w) { return w.room.pawSec >= 20; } },
    { k: 'ooze', who: 'mustafa', text: ['Hocam, her yerden sızıyor; koter tutmuyor.', 'Dikiş yerlerinin hepsi sızıyor, pıhtı atmıyor.'], cd: 720, max: 3, test: function (w) { return (w.coagIdx || 0) > 0.35 && w.surgery.phase !== 'bekliyor'; } },
    { k: 'kanBitti', who: 'sevgi', text: ['Hazırdaki kanın hepsi bitti hocam.'], cd: 600, max: 3, test: function (w) { return w.room.esGiven >= 1 - 1e-6 && w.stok.es <= 0 && !w.fluidQ.some(function (f) { return f.kind === 'es'; }); } },
    { k: 'u2', who: 'hasan', text: ['İkinci ünite bitti hocam.'], cd: Infinity, test: function (w) { return w.room.esGiven >= 2 - 1e-6 && !w.fluidQ.some(function (f) { return f.kind === 'es'; }); } },
    { k: 'u4', who: 'hasan', text: ['Dördüncü ünite bitti hocam.'], cd: Infinity, test: function (w) { return w.room.esGiven >= 4 - 1e-6 && !w.fluidQ.some(function (f) { return f.kind === 'es'; }); } },
    { k: 'u6', who: 'hasan', text: ['Altıncı ünite bitti hocam.'], cd: Infinity, test: function (w) { return w.room.esGiven >= 6 - 1e-6 && !w.fluidQ.some(function (f) { return f.kind === 'es'; }); } },
    { k: 's1', who: 'sevgi', text: ['Aspiratör kabı bin mililitreyi geçti hocam.'], cd: Infinity, test: function (w) { return w.suctionMl >= 1000; } },
    { k: 's2', who: 'sevgi', text: ['Aspiratör kabı iki bini geçti hocam; ikinci kabı takıyorum.'], cd: Infinity, test: function (w) { return w.suctionMl >= 2000; } },
    { k: 'soguk', who: 'sevgi', text: ['Hasta ele buz gibi geliyor hocam.'], cd: 900, max: 2, test: function (w) { return w.p.temp.core < 35.3 && w.p.resp.airway === 'ett'; } },
    { k: 'abx', who: 'sevgi', seq: true, text: ['Hocam, cerrah antibiyotiği soruyor; yapıldı mı?', 'Hocam, antibiyotik hâlâ yapılmadı; cerrah tekrar sordu.'], cd: 420, max: 2,
      test: function (w) { var s = w.surgery; return w.flags.sefT == null && s.phase !== 'bekliyor' && s.phase !== 'bitti' && w.obs.alarms.length === 0 && (s.incT != null ? w.t - s.incT >= 40 : w.t >= 120); } },
    { k: 'idrar', who: 'sevgi', text: ['İdrar çıkışı çok azaldı hocam; torbada neredeyse hiçbir şey birikmiyor.'], cd: 900, max: 2, test: function (w) { return w.flags.foley && w.room.urLow >= 240; } }
  ];
  function nameOf(w, who) { var k = W.scenarios[w.scenario].kadro; return (k && k[who] && k[who].kayit) || NAME[who]; }
  var TALK = [
    { who: 'sevgi', text: 'Hocam, çay taze demlendi. Bu saatte ameliyathanenin tek güvenilir işi çay.' },
    { who: 'hasan', text: 'Asansör yine "geliyorum" dedi ama gelmedi. On dakikadır dördüncü katta takılı.' },
    { who: 'mustafa', text: 'On beş dakikaya biter hocam. Her zamanki on beş dakika yani.' },
    { who: 'sevgi', text: 'Bir geminin düdüğünü duydunuz mu hocam? Boğazda sis varmış galiba.' },
    { who: 'hasan', text: 'Yemekhane yarın kuru fasulye çıkarmış. Öğlen kuyruk uzar, şimdiden söyleyeyim.' },
    { who: 'elif', text: 'Yarınki nöbetçi kim, biliyor musunuz hocam? Liste iki kere değişti.' },
    { who: 'hasan', text: 'Otomat yine para yutmuş. Yirmi lira gitti, bisküvi çıkmadı.' },
    { who: 'sevgi', text: 'Birinin telefonu çalıyor, üç gündür aynı zil sesi. Kafayı yiyeceğim.' },
    { who: 'mustafa', text: 'Her nöbet sonrası eve gidip yatacağım diyorum. Sonunda simit alıp Boğaz\'da oturuyorum.' },
    { who: 'hasan', text: 'Simitçi sabaha doğru açıyormuş. O saate dayanırsak gerisi kolay.' },
    { who: 'sevgi', text: 'Odadaki saat beş dakika geri. Üç yıldır biliyoruz, üç yıldır kimse düzeltmiyor.' },
    { who: 'mustafa', text: 'Yan salonda ameliyat bitmiş, ekip yemeğe gitmiş. Biz de yemeği hayal ediyoruz.' },
    { who: 'elif', text: 'Bana ilk nöbette "gece üçle dört arası saat durur" demişlerdi. Doğru çıktı.' },
    { who: 'hasan', text: 'Kahve makinesindeki not hâlâ duruyor: "Bozuk ama umutlu."' },
    { who: 'sevgi', text: 'Dolap kapısı yine kapanmıyor. Teknik servise on kez söyledim, onlar da asansör gibi: "geliyoruz".' }
  ];
  function say(w, who, text, type) {
    w.emit(type || 'katki', { who: who, text: text }); log(w, 'olay', nameOf(w, who) + ': ' + text); w.room.last = w.t;
  }
  /* Oyuncu başka odadayken ekip telefonla arar: yalnızca gözlem, tanı ya da öneri yok. lvl 1 bilgi, 2 endişeli, 3 acil. */
  var CAGRI_REM = ['ooze', 'kanBitti', 's1', 's2', 'idrar'];
  function obsParts(w) {
    var p = w.p, o = w.obs, al = o.alarms, pr = S.pressures(p), parts = [];
    var has = function (id) { return al.some(function (a) { return a.id === id; }); };
    if (p.cv.arrest) return ['monitörde nabız yok, ritim ' + (RITIM_AD[p.cv.rhythm] || 'yok')];
    if (has('map') || has('nibp') || !al.length) {
      if (o.art) parts.push('tansiyon ' + Math.round(pr.sys) + '/' + Math.round(pr.dia));
      else if (o.nibp) parts.push(o.nibp.fail ? 'manşon tansiyonu ölçemiyor' : 'tansiyon ' + o.nibp.sys + '/' + o.nibp.dia);
    }
    if (has('spo2') || !al.length) parts.push('satürasyon ' + Math.round(p.resp.spo2 * 100));
    if (has('etco2') && p.resp.airway !== 'none') parts.push('EtCO2 ' + Math.round(p.resp.etco2));
    if (has('hr')) parts.push('nabız ' + Math.round(p.cv.hr));
    if (has('paw')) parts.push('ventilatör basınç sınırına dayanıyor');
    if (has('apne')) parts.push('solunum yok');
    if (!parts.length) { if (o.art) parts.push('tansiyon ' + Math.round(pr.sys) + '/' + Math.round(pr.dia)); parts.push('satürasyon ' + Math.round(p.resp.spo2 * 100)); }
    return parts;
  }
  function cagriTick(w, sc) {
    var rm = w.room, p = w.p, pre = 'Hocam, ' + (sc.oda || '').replace('Acil ', '') + ': ', i;
    function call(k, lvl, who, text, cd) {
      if ((rm.cc[k] || 0) > w.t) return false;
      rm.cc[k] = w.t + cd; w.emit('cagri', { who: who, text: text, lvl: lvl, oda: sc.oda }); log(w, 'olay', nameOf(w, who) + ' (telefonla): ' + text);
      return true;
    }
    if (p.cv.arrest) { call('arrest', 3, 'hasan', pre + obsParts(w).join(', ') + '.', 45); return; }
    if (rm.al3 > 20 && call('a3', 3, 'hasan', pre + obsParts(w).join(', ') + '.', 60)) return;
    if (rm.al2 > 20 && call('a2', 2, 'hasan', pre + obsParts(w).join(', ') + '.', 90)) return;
    var lst = (sc.rem ? REM.concat(sc.rem) : REM);
    for (i = 0; i < lst.length; i++) {
      var r = lst[i];
      if (CAGRI_REM.indexOf(r.k) < 0 || !r.test(w)) continue;
      if (call('rem_' + r.k, 2, typeof r.who === 'function' ? r.who(w) : r.who, pre + r.text[0].replace(/^Hocam, /, '').replace(/,? hocam\./, '.'), r.cd === Infinity ? 1e9 : r.cd)) return;
    }
    (sc.cagri || []).forEach(function (cg) { if (cg.test(w)) call(cg.k, cg.lvl, cg.who, cg.text, cg.cd === Infinity ? 1e9 : cg.cd); });
    if (w.surgery.phase === 'bitti') { rm.doneSec++; call('bitti', rm.doneSec > 300 ? 2 : 1, 'mustafa', pre + 'ameliyat bitti, sizi bekliyoruz.', 150); }
  }
  W.setAttended = function (w, on) {
    w.attended = on !== false;
    if (w.attended) { w.room.al2 = 0; w.room.al3 = 0; }
    return w;
  };

  function roomTick(w) {
    var rm = w.room, p = w.p, o = w.obs, i;
    var al = o.alarms;
    rm.calm = al.length === 0 ? rm.calm + 1 : 0;
    var has = function (id, lvl) { return al.some(function (a) { return a.id === id && a.lvl >= lvl; }); };
    rm.satSec = has('spo2', 3) ? rm.satSec + 1 : 0;
    rm.hypoSec = has('map', 3) ? rm.hypoSec + 1 : 0;
    rm.pawSec = o.pressureLimited ? rm.pawSec + 1 : 0;
    rm.urLow = (w.flags.foley && w.urRate < 30) ? rm.urLow + 1 : 0;
    if (w.t % 5 === 0) rm.rash = C.signs(w).rash;
    rm.al2 = o.alarmLvl >= 2 ? rm.al2 + 1 : 0; rm.al3 = o.alarmLvl >= 3 ? rm.al3 + 1 : 0;
    var sc = W.scenarios[w.scenario];
    if (!w.attended) { if (!w.ended) cagriTick(w, sc); return; }
    if (p.cv.arrest || w.ended) return;
    if (w.t - rm.last < 8) return;
    var lst = sc.rem ? REM.concat(sc.rem) : REM;
    for (i = 0; i < lst.length; i++) {
      var r = lst[i];
      if ((rm.cd[r.k] || 0) > w.t) continue;
      if ((r.max || Infinity) <= (rm.cnt[r.k] || 0)) continue;
      if (!r.test(w)) continue;
      var who = typeof r.who === 'function' ? r.who(w) : r.who;
      rm.cd[r.k] = w.t + r.cd; rm.cnt[r.k] = (rm.cnt[r.k] || 0) + 1;
      say(w, who, r.text.length > 1 ? (r.seq ? r.text[Math.min(rm.cnt[r.k] - 1, r.text.length - 1)] : w.rngRoom.pick(r.text)) : r.text[0]);
      return;
    }
    /* Seyrek sohbet: sakin, alarm yok, karın açıkken değil, en az 4-6 dk arayla */
    if (w.t >= rm.nextTalk && rm.calm > 90 && w.t - rm.last > 40 && (sc.sohbetYasak || ['acik']).indexOf(w.surgery.phase) < 0 && p.resp.airway === 'ett') {
      var pool = [];
      for (i = 0; i < TALK.length; i++) if (rm.used.indexOf(i) < 0 && (TALK[i].who !== 'elif' || w.helper.present)) pool.push(i);
      if (!pool.length) { rm.nextTalk = Infinity; return; }
      var k = pool[Math.floor(w.rngRoom.next() * pool.length)];
      rm.used.push(k); rm.nextTalk = w.t + Math.round(w.rngRoom.range(240, 360));
      say(w, TALK[k].who, TALK[k].text, 'sohbet');
    }
  }

  /* ---------- Gözlem: monitörün gördüğü ---------- */
  function observe(w) {
    var p = w.p, o = w.obs, pr = S.pressures(p), al = [];
    if (o.nibpBusyUntil && w.t >= o.nibpBusyUntil) {
      o.nibpBusyUntil = 0;
      o.nibp = (p.cv.map < 34 || p.cv.arrest) ? { fail: true, at: w.t } : { sys: Math.round(pr.sys), dia: Math.round(pr.dia), map: Math.round(pr.map), at: w.t };
      o.nibpNext = w.t + o.nibpInterval;
    } else if (!o.nibpBusyUntil && w.t >= o.nibpNext) o.nibpBusyUntil = w.t + 28;
    var map = o.art ? pr.map : (o.nibp && !o.nibp.fail ? o.nibp.map : null);
    var spo2 = Math.round(p.resp.spo2 * 100), hr = Math.round(p.cv.hr), et = Math.round(p.resp.etco2);
    var hasCo2 = p.resp.airway !== 'none';
    if (p.cv.arrest) al.push({ id: 'arrest', lvl: 3, text: p.cv.rhythm === 'asystole' ? 'ASİSTOLİ' : 'NABIZ YOK' });
    if (spo2 < 90) al.push({ id: 'spo2', lvl: 3, text: 'SpO2 DÜŞÜK' }); else if (spo2 < 94) al.push({ id: 'spo2', lvl: 2, text: 'SpO2' });
    if (map != null && map < 55) al.push({ id: 'map', lvl: 3, text: 'OAB DÜŞÜK' }); else if (map != null && map < 65) al.push({ id: 'map', lvl: 2, text: 'OAB' });
    if (o.nibp && o.nibp.fail && !o.art) al.push({ id: 'nibp', lvl: 2, text: 'NIBP ölçülemedi' });
    if (hr > 135 || (hr < 45 && !p.cv.arrest)) al.push({ id: 'hr', lvl: 2, text: hr > 135 ? 'Taşikardi' : 'Bradikardi' });
    if (hasCo2 && p.resp.apneaSec > 30 && !p.cv.arrest) al.push({ id: 'apne', lvl: 3, text: 'APNE' });
    else if (hasCo2 && et > 0 && (et < 25 || et > 55)) al.push({ id: 'etco2', lvl: 2, text: et < 25 ? 'EtCO2 düşük' : 'EtCO2 yüksek' });
    if (o.pressureLimited) al.push({ id: 'paw', lvl: 3, text: 'HAVAYOLU BASINCI YÜKSEK' });
    if (o.bis && w.t > o.bisAt && p.cns.bis > 60 && p.resp.airway === 'ett') al.push({ id: 'bis', lvl: 1, text: 'BIS > 60' });
    o.alarms = al;
    o.alarmLvl = al.reduce(function (m, a) { return Math.max(m, a.lvl); }, 0);
  }

  function sharedView(w) {
    var sh = w.shared, b = sh.bank, grp = W.scenarios[w.scenario].kimlik.kan, elOda = null;
    Object.keys(sh.rooms).forEach(function (id) { var o = sh.rooms[id]; if (o.helper.present) elOda = W.scenarios[id].oda; });
    return { labKuyruk: sh.lab.q.filter(function (e) { return e > sharedNow(w); }).length, radKuyruk: sh.rad.q.filter(function (e) { return e > sharedNow(w); }).length,
      kan: { oneg: b.oneg, grup: b.grup[grp] || 0, tdp: b.tdp, trombosit: b.trombosit, bekleyen: b.resupply.map(function (r) { return { urun: r.key, sec: Math.max(0, r.at - sharedNow(w)) }; }) },
      elif: { burada: w.helper.present, yolda: !w.helper.present && w.helper.comingAt != null, baskaOdada: !w.helper.present && elOda !== null, oda: elOda } };
  }

  /* Arayüz için okunur özet. Dalga biçimi parametreleri de buradan gelir. */
  W.view = function (w) {
    var p = w.p, r = p.resp, o = w.obs, pr = S.pressures(p), m = S.mechanics(p), h = w.helper;
    var perf = p.cv.arrest ? (p.cv.cpr ? 0.3 : 0) : U.clamp((p.cv.map - 28) / 45, 0, 1);
    var deliveredVt = r.vtNow;
    return {
      clock: W.clockText(w), t: w.t,
      hr: p.cv.arrest ? (p.cv.rhythm === 'pea' && w.arrest ? w.arrest.hr : 0) : Math.round(p.cv.hr), rhythm: p.cv.arrest ? (p.cv.rhythm === 'pea' ? 'sinus' : p.cv.rhythm) : 'sinus', arrest: p.cv.arrest, cpr: p.cv.cpr,
      spo2: (perf < 0.08 || p.cv.arrest) ? null : Math.round(p.resp.spo2 * 100), perf: perf,
      nibp: o.nibp, nibpBusy: !!o.nibpBusyUntil, nibpInterval: o.nibpInterval,
      art: o.art ? { sys: Math.round(pr.sys), dia: Math.round(pr.dia), map: Math.round(pr.map) } : null,
      hasCo2: r.airway !== 'none', etco2: r.airway === 'none' ? null : Math.round(r.etco2 * (r.airway === 'mask' ? 0.85 * r.maskSeal : 1)),
      rr: Math.round(r.rrNow), breathing: r.breathing, apneaSec: r.apneaSec,
      temp: o.temp ? p.temp.core : null, bis: o.bis && w.t > o.bisAt ? Math.round(p.cns.bis) : null, bisOn: o.bis,
      fio2: r.fio2, etO2: r.airway === 'none' ? null : r.fetO2, agent: p.vol.agent, dial: p.vol.dial, fiAgent: p.vol.fi, etAgent: p.vol.fa, mac: S.macNow(p), fgf: p.vol.fgf,
      airway: r.airway, mode: r.mode, vent: r.vent, vt: Math.round(deliveredVt), mv: r.mv,
      ppeak: r.mode === 'vent' ? Math.min(m.ppeak, r.vent.pmax || 40) : null, pplat: r.mode === 'vent' ? Math.min(m.pplat, r.vent.pmax || 40) : null,
      mech: m, obstruct: U.clamp((p.mod.resMul - 1) / 5, 0, 1), cleft: (p.nmb.t1 > 0.15 && p.nmb.t1 < 0.7 && r.mode === 'vent') ? 0.5 : 0,
      conscious: p.cns.conscious, alarms: o.alarms, alarmLvl: o.alarmLvl || 0,
      busy: w.busy ? { label: w.busy.label, frac: 1 - (w.busy.until - w.t) / w.busy.total } : null,
      helper: { present: h.present, coming: !h.present && h.comingAt != null, busy: h.busy ? { label: h.busy.label, frac: 1 - (h.busy.until - w.t) / h.busy.total } : null },
      results: w.results.length,
      warmer: { hava: !!p.temp.warming, sivi: !!w.flags.fluidWarmer }, poz: w.flags.poz, krikoid: !!w.flags.krikoid, og: !!w.flags.og, foley: !!w.flags.foley,
      idrarMlSaat: urineRow(w), idrarMl: w.flags.foley ? Math.round(w.urineMl) : null,
      phase: w.surgery.phase, stok: w.stok, fluids: w.fluidQ.length, inf: { remi: p.inf.remifentanil.rate / p.kg, nor: p.cont.noradrenaline, adr: w.adrInf },
      running: {
        fluids: w.fluidQ.map(function (f) { return { kind: f.sf ? 'sf' : f.kind, frac: f.total ? f.left / f.total : 1, left: f.left, bag: !!f.bag }; }),
        orders: w.orders.map(function (o) { return { label: o.ad, sec: Math.max(0, o.at - w.t) }; }),
        labs: w.pending.filter(function (pe) { return pe.type === 'tetkik' || pe.type === 'kanGazi'; }).map(function (pe) { return { label: pe.doc ? (pe.doc.ad || pe.doc.baslik) : 'Kan gazı', sec: Math.max(0, pe.at - w.t) }; })
      },
      sao2: p.resp.sao2, moving: p.metrics.moved, chestVt: deliveredVt, suctionMl: w.suctionMl || 0, ended: w.ended, outcome: w.outcome,
      scenario: w.scenario, ad: W.scenarios[w.scenario].ad, oda: W.scenarios[w.scenario].oda, attended: w.attended,
      ortak: w.shared ? sharedView(w) : null
    };
  };

  /* Döküm: sayılar ve zaman çizelgesi; yorum yok, övgü yok. */
  W.debrief = function (w) {
    var p = w.p, m = p.metrics, sc = W.scenarios[w.scenario], loss = w.oozeMl || 0;
    w.conds.forEach(function (c) { if (c.st.lost) loss += c.st.lost; });
    return {
      sure: w.t, outcome: w.outcome, plan: w.plan,
      minSpo2: Math.round(m.minSpo2 * 100), spo2Below90: m.spo2Below90, minMap: Math.round(m.minMap), mapBelow65: m.mapBelow65, mapBelow55: m.mapBelow55,
      awareSec: m.awareParalysed || 0, moved: m.moved, kanKaybi: Math.round(loss / 50) * 50, hbSon: S.hb(p), laktat: p.lab.lactate, temp: p.temp.core,
      arrestCount: w.arrestCount || 0, arrestSec: w.arrestSec || 0, attempts: w.intubationAttempts,
      tryptase: w.flags.tryptase || null, tetkikler: w.results.map(function (d) { return d.id; }), log: w.log, trend: p.trend, findings: w.findings, metin: sc.debrief,
      ad: sc.ad, oda: sc.oda, tetkikSayisi: w.testCount, kanUrunu: { es: w.kanVerilen.es, tdp: w.kanVerilen.tdp, trombosit: w.kanVerilen.trombosit, fibrinojen: w.kanVerilen.fibrinojen },
      sonuc: w.outcome === 'ex' ? 'ex' : 'yasiyor',
      ikinciBasamak: { steroidSn: w.flags.steroidT != null ? w.flags.steroidT : null, feniraminSn: w.flags.feniraminT != null ? w.flags.feniraminT : null },
      antibiyotik: { sn: w.flags.sefT != null ? w.flags.sefT : null, durum: w.flags.sefT == null ? 'verilmedi' : w.flags.sefOnce ? 'once' : 'gec', insizyonSn: w.surgery.incT != null ? w.surgery.incT : null },
      kapanis: w.kapanis || { dial: p.vol.dial, tup: p.resp.airway === 'ett', lma: p.resp.airway === 'lma', uyanik: !!p.cns.conscious, hb: S.hb(p), temp: p.temp.core, uyandirIstendi: false },
      kanArta: w.iade || { es: w.stok.es || 0, tdp: w.stok.tdp || 0, trombosit: w.stok.trombosit || 0 },
      ozel: sc.ozet ? sc.ozet(w) : []   /* vakaya özgü döküm satırları [[etiket, değer], ...] */
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
