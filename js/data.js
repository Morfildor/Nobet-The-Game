/* NÖBET — klinik sabitler. Her değer kaynağıyla burada durur; motorun başka hiçbir yerinde klinik sayı yoktur.
   durum: 'yayın'  = yayımlanmış modelden/kılavuzdan alındı (kaynak satırında)
          'kalibre' = yayımlanmış klinik aralığı tutturmak için ayarlandı; oyunda "model notu" olarak gösterilir
          'kabul'   = ders kitabı düzeyinde yaygın kabul; birincil kaynak bu çalışmada açılıp okunmadı */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var D = AN.data = {};

  /* ---------- Beden ölçüleri ---------- */
  D.body = {
    /* James yağsız vücut kütlesi. Schnider ve Minto modellerinin kullandığı formül. BMI > ~42 (E) / ~37 (K) üstünde geçersizleşir. */
    lbmJames: function (sex, kg, cm) {
      var r = kg / cm;
      return sex === 'K' ? 1.07 * kg - 148 * r * r : 1.1 * kg - 128 * r * r;
    },
    /* Öngörülen vücut ağırlığı (ARDSNet). Kaynak: Young ve ark., BJA 2019;123:898. */
    pbw: function (sex, cm) { return (sex === 'K' ? 45.5 : 50) + 0.91 * (cm - 152.4); },
    bloodVolumePerKg: { E: 70, K: 65, durum: 'kabul', src: 'Tahmini kan hacmi 70 mL/kg (E), 65 mL/kg (K); standart ders kitabı değeri' },
    src: 'James 1976; Schnider 1998 ve Minto 1997 ile birlikte kullanıldığı biçim (açık kaynak TCI uygulamalarıyla doğrulandı)'
  };

  /* ---------- Farmakokinetik modeller ---------- */
  D.pk = {
    propofol: {
      ad: 'Propofol', amountUnit: 'mg', concUnit: 'µg/mL', durum: 'yayın',
      src: 'Schnider TW ve ark. Anesthesiology 1998;88:1170 (PK); Schnider TW ve ark. Anesthesiology 1999;90:1502 (ke0 0,456/dk, tepe etki ~1,6 dk)',
      params: function (p) {
        var lbm = D.body.lbmJames(p.sex, p.kg, p.cm);
        return AN.pk.fromClearances(
          4.27,
          18.9 - 0.391 * (p.age - 53),
          238,
          1.89 + 0.0456 * (p.kg - 77) - 0.0681 * (lbm - 59) + 0.0264 * (p.cm - 177),
          1.29 - 0.024 * (p.age - 53),
          0.836,
          0.456);
      }
    },
    remifentanil: {
      ad: 'Remifentanil', amountUnit: 'µg', concUnit: 'ng/mL', durum: 'yayın',
      src: 'Minto CF ve ark. Anesthesiology 1997;86:10',
      params: function (p) {
        var lbm = D.body.lbmJames(p.sex, p.kg, p.cm), a = p.age - 40, l = lbm - 55;
        return AN.pk.fromClearances(
          5.1 - 0.0201 * a + 0.072 * l,
          9.82 - 0.0811 * a + 0.108 * l,
          5.42,
          2.6 - 0.0162 * a + 0.0191 * l,
          2.05 - 0.0301 * a,
          0.076 - 0.00113 * a,
          0.595 - 0.007 * a);
      }
    },
    fentanyl: {
      ad: 'Fentanil', amountUnit: 'µg', concUnit: 'ng/mL', durum: 'yayın',
      src: 'Shafer SL ve ark. Anesthesiology 1990;73:1091 (PK); ke0 0,12/dk tepe etki ~3,6 dk ile uyumlu (Shafer ve Varvel 1991)',
      params: function () { return { V1: 6.09, k10: 0.0827, k12: 0.471, k13: 0.225, k21: 0.102, k31: 0.006, ke0: 0.12 }; }
    },
    rocuronium: {
      ad: 'Roküronyum', amountUnit: 'mg', concUnit: 'µg/mL', durum: 'yayın',
      src: 'Wierda JM ve ark. Can J Anaesth 1991;38:430 (PK, V1 44 mL/kg); Plaud B ve ark. Clin Pharmacol Ther 1995;58:185 (adduktor pollisis t½ke0 4,4 dk, Ce50 0,823 µg/mL)',
      params: function (p) { return { V1: 0.044 * p.kg, k10: 0.1, k12: 0.21, k13: 0.028, k21: 0.13, k31: 0.01, ke0: 0.157 }; }
    },
    /* Ketamin: Domino 1984 üç kompartmanlı model, TCI literatüründe kullanıldığı biçimiyle (kg başına V1 ve hız sabitleri).
       AÇILAN KAYNAK: Domino EF ve ark. Clin Pharmacol Ther 1984;36:645’in orijinal tablosu okunamadı (taranmış PDF). Sayılar, onu kullanan
       Br J Anaesth 2007 gönüllü TKİ çalışmasının Tablo 1’inden alındı (PMC3838936: V1 63,0 mL/kg; k10 0,4381; k12 0,5921; k13 0,5900; k21 0,2470; k31 0,0146 /dk).
       UYARI: stanpumpR deposundaki bir tartışma (PR 602), bu ortalamaların bireysel uyumların ortalaması olduğunu, klirensi (1,66 L/kg/sa) makalenin bildirdiği
       0,848 L/kg/sa’in yaklaşık iki katı verdiğini ve Domino’nun kendi verisini iyi tanımlamadığını belirtir; yani etkisi kısa sürer. İkincil, hakemsiz kaynak.
       ke0 = 0,5/dk: kabul/kalibre. Yayımlanmış tek ke0 (0,238/dk, J Clin Monit Comput 2024, yalnızca özeti görüldü) ağrıkesici etki içindir, tepe etki ~3,5 dk
       verir; hipnotik başlangıç (~1 dk’da tepe) için daha hızlı bir değer seçildi. */
    ketamine: {
      ad: 'Ketamin', amountUnit: 'mg', concUnit: 'µg/mL', durum: 'kabul',
      src: 'Domino 1984 (sayılar Br J Anaesth 2007 gönüllü TKİ çalışmasından, PMC3838936); ke0 kalibre: hipnotik başlangıç için',
      params: function (p) { return { V1: 0.063 * p.kg, k10: 0.4381, k12: 0.5921, k13: 0.5900, k21: 0.2470, k31: 0.0146, ke0: 0.5 }; }
    },
    /* Sugammadeks: tek kompartmana yakın davranır; iki kompartman olarak kuruldu. */
    sugammadex: {
      ad: 'Sugammadeks', amountUnit: 'mg', concUnit: 'µg/mL', durum: 'kalibre',
      src: 'Ürün bilgisi (EMA KÜB / FDA etiketi): Vss 11-14 L, klirens 88 mL/dk, t½ ~2 saat. Kompartman dağılımı etiket değerlerini tutturacak biçimde kuruldu.',
      params: function () { return AN.pk.fromClearances(5.0, 7.5, 0, 0.088, 0.35, 0, 1); }
    },
    succinylcholine: {
      ad: 'Süksinilkolin', amountUnit: 'mg', concUnit: 'µg/mL', durum: 'kalibre',
      src: 'Ürün bilgisi: 0,6 mg/kg ile ~1 dk içinde blok, 4-6 dk içinde derlenme; 1-1,5 mg/kg ile 30-60 sn başlangıç, ~10 dk süre. Tek kompartman + etki yeri bu süreleri tutturacak biçimde ayarlandı.',
      params: function (p) { return { V1: 0.04 * p.kg, k10: 0.55, k12: 0, k21: 0, k13: 0, k31: 0, ke0: 0.4 }; }   /* ke0 1,4 → 0,4: başlangıç 10 sn idi (beklenen 30-60 sn) */
    }
  };

  /* ---------- Farmakodinamik ---------- */
  D.pd = {
    /* BIS: propofol + remifentanil yanıt yüzeyi */
    bis: {
      e0: 97.4, c50Prop: 4.47, c50Remi: 19.3, gamma: 1.43, durum: 'yayın',
      src: 'Bouillon TW ve ark. Anesthesiology 2004;100:1353'
    },
    /* Laringoskopiye yanıtsızlık olasılığı (uyaran toleransı) */
    tol: {
      c50Prop: 8.48, c50Remi: 1.16, gamma: 3.46, durum: 'yayın',
      src: 'Bouillon 2004 hiyerarşik modelinin sadeleştirilmiş biçimi: U = (Ce_prop/8,48)·(1 + Ce_remi/1,16), P = U^γ/(1+U^γ)'
    },
    /* Bilinç kaybı için propofol etki yeri Ce50, yaşa bağlı */
    locCe50: {
      at: function (age) { return Math.max(0.9, 2.9 - 0.022 * age); }, gamma: 6, durum: 'yayın',
      src: 'Schnider 1999: 25/50/75 yaşta Ce50 2,35/1,8/1,25 µg/mL; doğrusal ara değer'
    },
    /* Ketamin: bilinç ve BIS. Anestezik plazma düzeyi ~1-2 µg/mL, uyanma ~0,5-1 µg/mL (ders kitabı düzeyi; birincil kaynak bu çalışmada açılmadı).
       Eşik etki yeri 1,0 µg/mL (aralığın alt ucu; Domino kümesi kısa sürdüğü için), uyanma histerezisi 0,85 ile ortak mantıkta. BIS: ketamin BIS’i güvenilir
       biçimde düşürmez (gama aktivitesini artırır), bu yüzden BIS’e katkısı YOKTUR. */
    ketamine: { locCe: 1.0, durum: 'kabul' },
    /* Opioid eşdeğerliği: etki yeri konsantrasyonunu remifentanil eşdeğerine çevirir */
    opioidToRemi: {
      fentanyl: 0.82, remifentanil: 1, durum: 'kalibre',
      src: 'Lang E ve ark. Anesthesiology 1996;85:721: %50 MAC azalması remifentanil 1,37 ng/mL, fentanil 1,67 ng/mL'
    },
    /* Volatilin hipnotik ve hareketsizlik katkısı, propofol eşdeğeri olarak */
    volatileEquiv: {
      bisPropPerMac: 6.0, tolPropPerMac: 8.48, macAwake: 0.33, durum: 'kalibre',
      src: '1 MAC’ta BIS ~35-45 ve MAC-uyanık ~0,33 MAC yaygın değerlerini tutturacak biçimde ayarlandı'
    },
    /* Nöromüsküler blok: roküronyum etki yeri → tek seğirme (T1) ve TOF oranı */
    nmb: {
      ce50T1: 1.0, gammaT1: 3.5, ce50Tofr: 0.60, gammaTofr: 4.79, durum: 'kalibre',
      /* Değişiklik: ce50T1 0,823 → 1,0; gammaT1 4,79 → 3,5. Plaud 1995 değerleri (0,823; eğim ~4,8) ile model 0,6 mg/kg’da T1 %95 baskıya ~0,9 dk’da ulaşıyordu
         (etiket medyanı 1,8 dk); Ce50’yi sağa, eğimi yataya çekmek başlangıcı ~1,6 dk’ya, %25 derlenmeyi etiket medyanı ~31 dk’ya getirir.
         Gerekçe: bolus sonrası dolaşım gecikmesi ve ilaç dağılımı PK modelinde yok; bu eksik gecikme görünür Ce50’ye yedirildi. */
      src: 'Ce50 Plaud 1995’ten başlangıç değeri alındı; eğim ve TOF oranı eğrisi, etiketteki klinik süreleri (0,6 mg/kg: tam blok ~1,8 dk, %25 derlenme ~31 dk; 1,2 mg/kg: ~67 dk) tutturacak biçimde ayarlandı',
      sux: { ce50: 2.0, gamma: 4 },
      /* Sugammadeks: plazmada 1:1 molar bağlanma; serbest roküronyum düşünce etki yerinden geri çekilir */
      mwRoc: 609.68, mwSug: 2178.01, washoutBoost: 8,   /* 6 → 8: 16 mg/kg’da 3,02 dk idi (etiket medyanı 1,5 dk); şimdi 2/4/16 mg/kg ≈ 1,2/1,7/2,3 dk (etiket 1,4/2,7/1,5). Tek sabit doz-yanıtı sıkıştırır; 16 mg/kg hâlâ yavaş. */
      srcSug: 'EMA KÜB: T2 geri dönüşünde 2 mg/kg ile TOF 0,9 medyan 1,4 dk; 1-2 PTC’de 4 mg/kg ile 2,7 dk; 1,2 mg/kg roküronyumdan 3 dk sonra 16 mg/kg ile 1,5 dk',
      /* Neostigmin: asetilkolinesteraz inhibisyonu; Ce50’yi sağa kaydırır, tavan etkisi vardır */
      neoMaxShift: 2.4,   /* 1,9 → 2,4: T2’de neostigmin TOF 0,9 süresi 32 dk idi (etiket medyanı 17,6; yeni ~23 dk). Derin blokta kazanç ~19 dk: klinik gerçekte daha az olmalı, düzeltilmedi. */ neoOnsetMin: 9, neoDurationMin: 60, neoFullDoseMgKg: 0.05,
      srcNeo: 'Ürün bilgisi: 0,03-0,07 mg/kg, en çok 5 mg; T1 ≥ %10 olmadan verilmez. EMA KÜB: T2’de 50 µg/kg ile TOF 0,9 medyan 17,6 dk (3,7-106,9); derin blokta 49 dk'
    }
  };

  /* ---------- İnhalasyon ajanları ---------- */
  D.volatile = {
    ageFactor: function (age) { return Math.pow(10, -0.00269 * (age - 40)); },
    srcAge: 'Mapleson WW. Br J Anaesth 1996;76:179: MAC = MAC40 × 10^(−0,00269·(yaş−40))',
    agents: {
      sevo: { ad: 'Sevofluran', mac40: 1.80, bloodGas: 0.65, brain: 1.7, muscle: 3.1, fat: 48, vaporPerMl: 183, gwp100: 195, maxDial: 8 },
      des:  { ad: 'Desfluran',  mac40: 6.6,  bloodGas: 0.45, brain: 1.3, muscle: 2.0, fat: 27, vaporPerMl: 210, gwp100: 2590, maxDial: 18 },
      iso:  { ad: 'İzofluran',  mac40: 1.17, bloodGas: 1.4,  brain: 2.6, muscle: 4.0, fat: 45, vaporPerMl: 196, gwp100: 539, maxDial: 5 }
    },
    durum: 'yayın',
    src: 'MAC40: Mapleson 1996 / Nickalls ve Mapleson, Br J Anaesth 2003;91:170. Dağılım katsayıları: standart ders kitabı tabloları. GWP100: IPCC AR6.',
    /* 70 kg erişkin için doku kompartmanları: hacim (L) ve kalp debisinden aldığı pay */
    tissues: {
      vrg: { volPerKg: 0.086, flowFrac: 0.75 },   /* damardan zengin grup: beyin, kalp, karaciğer, böbrek */
      mus: { volPerKg: 0.47,  flowFrac: 0.19 },
      fat: { volPerKg: 0.21,  flowFrac: 0.06 },
      durum: 'kabul', src: 'Klasik dört kompartmanlı alım modeli (Eger); GasMan türü öğretim modelleriyle aynı yapı'
    },
    circuitL: 6
  };

  /* ---------- Solunum ve gaz değişimi ---------- */
  D.resp = {
    vo2PerKg: 3.5, rq: 0.8, durum: 'kabul', src: 'İstirahat VO2 ~3,5 mL/kg/dk, solunum katsayısı 0,8',
    anesthesiaVo2Factor: 0.85,
    frcPerKgIbw: 30, frcAnesthesiaFactor: 0.8, srcFrc: 'FRC ~30 mL/kg; genel anestezide %15-20 azalır',
    /* Obezitede FRC: BMI 30 üstünde her birim için ~%3 azalma (taban %45) */
    frcObesity: function (bmi) { return bmi <= 30 ? 1 : Math.max(0.45, 1 - 0.03 * (bmi - 30)); },
    patm: 760, ph2o: 47,
    /* Severinghaus JW. J Appl Physiol 1979;46:599 */
    so2: function (po2) { if (po2 <= 0) return 0; return 1 / (23400 / (po2 * po2 * po2 + 150 * po2) + 1); },
    shuntAwake: 0.03, shuntAnesthesia: 0.08, srcShunt: 'Uyanık şant %2-5; genel anestezide atelektaziyle ~%10 (Hedenstierna)',
    /* Apnede PaCO2 artışı */
    apneaCo2FirstMin: 12, apneaCo2PerMin: 3.4, srcApnea: 'Stock MC ve ark. J Clin Anesth 1989;1:328: ilk dakika ~12 mmHg, sonra ~3,4 mmHg/dk',
    srcDesat: 'Benumof JL ve ark. Anesthesiology 1997;87:979; Farmery AD, Roe PG. Br J Anaesth 1996;76:284: preoksijenasyon sonrası SpO2 %90’a sağlıklı 70 kg erişkinde ~8 dk, obezde ~2,5-3 dk',
    preoxTargetEtO2: 0.9,
    /* Venöz havuz (kan O2 deposu): dolaşan kan hacminin ~%70’i venöz tarafta (ders kitabı değeri). Apnede SaO2’nin ani düşmesini önler.
       Eklenme nedeni: yalnızca alveoler gaz deposu vardı; preoksijenasyonsuz apnede SaO2 %90’a 0,48 dk’da iniyordu (beklenen ~1 dk; 0,6-2). */
    venousPoolFrac: 0.7, durumVenPool: 'kabul',
    deadSpacePerKg: 2.2,
    /* Pozitif basınçlı ventilasyonda alveoler ölü boşluk (Vt’nin kesri). Eklenme nedeni: model yalnızca anatomik ölü boşluğu kullanıyordu; 460 mL × 12’de
       PaCO2 32,6 çıkıyordu, oysa gösterilen PaCO2-EtCO2 farkı (4 mmHg ≈ %10) alveoler ölü boşluğu zaten varsayıyor. Yani sınır değil, model yanlıştı (tutarsızdı).
       Gerçekte anestezi altında fizyolojik Vd/Vt ~0,3-0,35 (anatomik ~0,23 + alveoler ~0,1). */
    alvDeadSpacePpv: 0.10, durumAlvDs: 'kabul',
    complianceNormal: 55, resistanceNormal: 8, srcMech: 'Anestezi altında solunum sistemi kompliyansı ~50-70 mL/cmH2O; pnömoperitonyumda %20-30 düşer',
    vtPerKgPbw: [6, 8], peepDefault: 5, srcVent: 'Young CC ve ark. Br J Anaesth 2019;123:898: 6-8 mL/kg öngörülen ağırlık, PEEP ~5 cmH2O'
  };

  /* ---------- Asit-baz ---------- */
  D.acidBase = {
    /* Henderson-Hasselbalch: pH = 6,1 + log10(HCO3 / (0,0307 × PaCO2)) */
    ph: function (hco3, paco2) { return 6.1 + Math.log(hco3 / (0.0307 * paco2)) / Math.LN10; },
    hco3Normal: 24, lactateNormal: 1.0, durum: 'yayın', src: 'Henderson-Hasselbalch denklemi; laktat artışı bikarbonatı bire bir düşürür kabulü'
  };

  /* ---------- Hemodinami: kalibrasyon ---------- */
  D.hemo = {
    durum: 'kalibre',
    src: 'Yayımlanmış bir model değildir. Hedefler: propofol indüksiyonu sonrası OAB’de %20-30 düşüş (yaşlı ve hipovolemikte daha fazla); 1 MAC volatilde ~%20 düşüş; laringoskopide OAB ve nabızda %20-40 artış. Zarar eşiği: OAB < 65 mmHg (Salmasi V ve ark. Anesthesiology 2017;126:47; Sessler DI ve ark. Br J Anaesth 2019;122:563).',
    /* Değişiklikler (hepsi 'kalibre'): propEmaxSvr 0,42 → 0,34 ve propEmaxInotropy 0,22 → 0,17: 40 yaş, 2 mg/kg propofolde OAB düşüşü %32,4 idi, hedef %20-30; şimdi ~%25.
       volMac50 1,6 → 1,0: ~0,86 MAC sevofluranda OAB düşüşü %10,8 idi; şimdi ~%18 (1 MAC’ta ~%20, öğretim rakamı). */
    propEmaxSvr: 0.34, propC50: 4.5, propEmaxInotropy: 0.17,
    volEmaxSvr: 0.45, volMac50: 1.0,
    /* Yaşa bağlı kardiyovasküler duyarlılık çarpanı (eskiden patient.js içinde sabit yazılıydı: 1,25 / 1,45). ≥75: 1,45 → 1,3 (80 yaş, 2 mg/kg: %54 → ~%39). */
    sensCvAge: { 65: 1.25, 75: 1.3 },
    /* Ketamin hemodinamisi (kalibre; yayımlanmış model değil). Normal hastada indirekt sempatomimetik: OAB ve nabız ~%15-25 artar. Sempatik rezerv tükenmişse
       (derin hipovolemi, katekolamin tükenmesi) etki kaybolur ve doğrudan miyokard depresyonu açığa çıkar. rezerv = 1 − açık/0,35 (0..1), tr.sympReserve ile çarpılır. */
    ketC50: 1.5, ketSvr: 0.10, ketHr: 0.55, ketIno: 0.12, ketDirectDepression: 0.30, ketReserveDeficit: 0.35,
    opioidHrEmax: 0.28, opioidHrC50: 6, opioidSvrEmax: 0.14,
    stimMapGain: 0.40, stimHrGain: 0.38,
    baroGain: 0.9, baroAnesthesiaBlunt: 0.55,
    mapFloorHarm: 65
  };

  /* ---------- Vazoaktif ilaçlar: etki süreleri ve büyüklükleri (kalibrasyon) ---------- */
  D.vaso = {
    durum: 'kalibre',
    src: 'Dozlar: Association of Anaesthetists Hızlı Başvuru El Kitabı (QRH) 3-11: fenilefrin 50-100 µg, efedrin 6-12 mg (en çok 30 mg), atropin 0,6-1,2 mg. Etki büyüklüğü ve süresi klinik gözlemi tutturacak biçimde ayarlandı.',
    ephedrine:     { unit: 'mg', ref: 10,  svr: 0.14, hr: 0.14, ino: 0.16, onsetMin: 1.0, halfMin: 9, tachyphylaxis: 0.75 },
    phenylephrine: { unit: 'µg', ref: 100, svr: 0.30, hr: -0.08, ino: 0, onsetMin: 0.6, halfMin: 5 },
    atropine:      { unit: 'mg', ref: 0.5, svr: 0, hr: 0.30, ino: 0, onsetMin: 1.0, halfMin: 30 },
    adrenaline:    { unit: 'µg', ref: 50,  svr: 0.35, hr: 0.22, ino: 0.45, onsetMin: 0.4, halfMin: 3 },
    /* infüzyonlar: µg/kg/dk başına kararlı durum etkisi (doygunluklu) */
    noradrenaline: { unit: 'µg/kg/dk', c50: 0.12, svrMax: 1.1, inoMax: 0.25, hrMax: -0.05, halfMin: 2.5 },
    esmolol:       { unit: 'mg', ref: 35, svr: 0, hr: -0.22, ino: -0.15, onsetMin: 1.0, halfMin: 9 }
  };

  /* ---------- Sıcaklık ---------- */
  D.temp = {
    redistributionDrop: 1.2, redistributionTauMin: 35, linearPerHour: 0.35, warmingPerHour: 0.25, hypothermia: 36.0,
    durum: 'kabul', src: 'Sessler DI. Anesthesiology 2000;92:578: ilk saatte yeniden dağılımla 1-1,5 °C düşüş, sonra doğrusal faz. NICE CG65: hipotermi < 36,0 °C.'
  };

  /* ---------- Bulantı-kusma ---------- */
  D.ponv = {
    apfelRisk: [0.10, 0.21, 0.39, 0.61, 0.79],
    rrrPerAgent: 0.26, rrrTiva: 0.19, durum: 'yayın',
    src: 'Apfel CC ve ark. Anesthesiology 1999;91:693 (risk %10/21/39/61/79); Apfel CC ve ark. N Engl J Med 2004;350:2441 (her girişim göreli riski ~%26, TİVA ~%19 azaltır; etkiler bağımsız)'
  };

  /* ---------- Havayolu ---------- */
  D.airway = {
    difficultIntubation: 0.058, impossibleMask: 0.0015, durum: 'yayın',
    src: 'Shiga T ve ark. Anesthesiology 2005;103:429 (zor entübasyon %5,8); Kheterpal S ve ark. Anesthesiology 2009;110:891 (olanaksız maske ventilasyonu %0,15; öngörücüler: boyun ışınlaması, erkek cinsiyet, OSA, Mallampati III-IV, sakal)',
    srcAlgorithm: 'Difficult Airway Society 2025 kılavuzu (Ahmad I ve ark. Br J Anaesth 2026;136:283): Plan A entübasyon, B supraglottik araç, C yüz maskesi, D acil boyun önü girişim; kesintisiz oksijen, ilk denemede başarı, dalga biçimli kapnografi, başarısız basamakta ilerle, olanak varsa videolaringoskop ilk seçenek'
  };

  /* ---------- Kriz kılavuzları (tedavi dozları) ---------- */
  D.guides = {
    anaphylaxis: {
      adrenalineIvUg: 50, adrenalineImMg: 0.5, infusionAfterBoluses: 3, fluidMlKg: 20, glucagonMg: 1, vasopressinU: 2,
      tryptase: 'stabil olunca, 1-2 saat sonra, 24 saatten sonra',
      triggers: { antibiyotik: 0.47, kasGevsetici: 0.33, klorheksidin: 0.09, patentMavi: 0.045 },
      src: 'Association of Anaesthetists QRH 3-1 v5 (2022); Resuscitation Council UK perioperatif anafilaksi algoritması; NAP6 (Harper NJN ve ark. Br J Anaesth 2018;121:159)'
    },
    mh: {
      dantroleneMgKg: 2.5, dantroleneMaxPerDoseMg: 300, repeatMin: 10, cumulativeMgKg: 10, vialsImmediate: 36, hyperventFactor: 2.5,
      coolStopC: 38.5, endpointPaco2Kpa: 6,
      src: 'European Malignant Hyperthermia Group, kriz kılavuzu v2024; stok: Snoeck MMJ ve ark. Br J Anaesth 2020;125:133 (36 flakon hemen, 24 flakon 1 saat içinde)'
    },
    last: {
      lipidBolusMlKg: 1.5, lipidInfusionMlKgH: 15, repeatBolusAtMin: [5, 10], doubleInfusionMlKgH: 30, maxMlKg: 12, arrestAdrenalineUgKg: 1,
      src: 'Association of Anaesthetists QRH 3-10 v2 (2023)'
    },
    bronchospasm: {
      salbutamolNebMg: 5, salbutamolIvUg: 250, magnesiumG: 2, ketamineMg: 20, adrenalineIvUg: [10, 100],
      src: 'Association of Anaesthetists QRH 3-4 v3 (2023)'
    },
    laryngospasm: { suxIvMgKg: [0.25, 0.5], suxImMgKg: 4, src: 'Association of Anaesthetists QRH 3-6 (2018): uyaranı kaldır, çene itme, %100 O2 ile CPAP; sürerse derinleştir ve kas gevşetici' },
    haemorrhage: {
      txaG: 1, calcium: '10 mL %10 kalsiyum klorür', plasmaToRbc: '1:2 veya daha yüksek', fibrinogenTarget: 2,
      src: 'Association of Anaesthetists QRH 3-2; masif transfüzyonda plazma:eritrosit en az 1:2, fibrinojen > 2 g/L'
    },
    highSpinal: { atropineMg: [0.6, 1.2], phenylephrineUg: [50, 100], ephedrineMg: [6, 12], src: 'Association of Anaesthetists QRH 3-11 (2018)' },
    arrest: {
      adrenalineMg: 1, adrenalineEveryMin: [3, 5], titratedUg: [50, 100], amiodaroneMg: [300, 150], shockJ: 150,
      src: 'ERC / Resuscitation Council UK İleri Yaşam Desteği 2025: şoklanamaz ritimde hemen 1 mg adrenalin, 3-5 dk’da bir; arter hattı varsa 50-100 µg’lık artışlarla başla'
    },
    awareness: { overall: 1 / 19600, withNmb: 1 / 8200, src: 'NAP5 (Pandit JJ ve ark. Anaesthesia 2014;69:1089)' },
    residualBlock: { qualitative: 0.30, quantitative: 0.045, src: 'Derlenmede TOF oranı < 0,9: niteliksel izlemle ~%30, akseleromiyografiyle ~%4,5' }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
