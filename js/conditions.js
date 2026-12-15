/* NÖBET — koşullar (hastanın gizli gerçeği ve krizler).
   Her koşul bir veri satırıdır: hastanın durumunu okur, her adımda fizyoloji değiştiricisine (p.mod) katkı yapar ve muayenede görülecek
   belirtileri üretir. Koşullar arayüze asla adını söylemez; oyuncuya sunulan eylemler koşuldan bağımsız olarak hep aynıdır. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var U = AN.util, S = AN.sim;
  var C = AN.cond = {};
  var DT = 1 / 60;

  /* Adrenalin düzeyi: ~1 = 50 µg bolusun tepesi. S.vasoLevel varsa o kullanılır; yoksa p.vaso kayıtlarından aynı zaman eğrisiyle hesaplanır. */
  function adrLevel(p) {
    if (S.vasoLevel) return S.vasoLevel(p, 'adrenaline');
    var d = AN.data && AN.data.vaso && AN.data.vaso.adrenaline, lv = 0, i;
    if (!d) return 0;
    for (i = 0; i < p.vaso.length; i++) {
      var v = p.vaso[i]; if (v.drug !== 'adrenaline') continue;
      var el = (p.t - v.t0) / 60;
      lv += Math.pow(v.rel, 0.75) * (1 - Math.exp(-el / (d.onsetMin / 2.5))) * Math.pow(0.5, el / d.halfMin);
    }
    return lv;
  }

  /* Magnezyum 2 g IV: ~20 dk süren hafif bronkodilatasyon ve hafif vazodilatasyon (kalibrasyon). 0..1 */
  C.mgEffect = function (w, p) {
    if (w.flags.mgAt == null) return 0;
    var el = (p.t - w.flags.mgAt) / 60;
    return (1 - Math.exp(-el / 1.5)) * (el < 20 ? 1 : Math.exp(-(el - 20) / 6));
  };

  /* Koagülopati indeksi (0 = normal): fibrinojen < 150-200 mg/dL, trombosit < 50-75 bin/µL, INR > 1,5, hipotermi ve düşük iyonize Ca sızıntıyı artırır. */
  var OOZE_ML_MIN = 50;   /* indeks 1'de yaygın sızıntı hızı, mL/dk (kalibrasyon) */
  C.coagIndex = function (w) {
    var c = w.coag, p = w.p;
    var f = U.clamp((200 - c.fib) / 120, 0, 1.2);
    var pl = U.clamp((75 - c.plt) / 50, 0, 1.2);
    var iv = U.clamp((c.inr - 1.5) / 1.5, 0, 1);
    var cold = U.clamp((36 - p.temp.core) / 2, 0, 1);
    var ca = U.clamp((0.9 - c.ica) / 0.3, 0, 1);
    return (0.6 * f + 0.4 * pl + 0.3 * iv + 0.15 * ca) * (1 + 0.4 * cold) + 0.12 * cold;
  };

  C.rows = {
    /* Künt travma, dalak yaralanması. Kanama hızı basınca bağlıdır (pıhtı ve tamponad): tansiyonu normale zorlamak kanamayı artırır. */
    dalakKanamasi: {
      init: function () { return { lost: 0 }; },
      tick: function (w, p, st, mod) {
        var ph = w.surgery.phase, base;
        if (ph === 'acik') base = 290;
        else if (ph === 'bekliyor' || ph === 'insizyon') base = 28;
        else if (ph === 'kapama') base = 6;   /* karın kapanırken sızıntı azalır; ameliyat bitince hemen hemen durur */
        else if (ph === 'bitti') base = 1;
        else base = 10;
        var press = U.clamp(p.cv.map / 75, 0.3, 1.5);
        var rate = base * (ph === 'acik' ? 0.6 + 0.4 * press : press) * (w.flags.txa ? 0.9 : 1);
        if (p.cv.arrest && !p.cv.cpr) rate = 0;
        mod.bleedMlMin += rate;
        st.lost += rate * DT;
        /* Laparotomiden önce karın içi kan aspiratörde görünmez; açılınca birikmiş kan da gelir */
        if (ph !== 'bekliyor' && ph !== 'insizyon') w.suctionMl = Math.min(st.lost + 1200 + (w.oozeMl || 0), (w.suctionMl || 0) + (ph === 'acik' ? 9 : 0.6));
      },
      signs: function (w, p, st, sg) { sg.abdomen = w.surgery.phase === 'bekliyor' ? 'distandu' : null; }
    },

    /* Roküronyuma bağlı anafilaksi; başlangıçta baskın bulgu bronkospazmdır, cilt bulguları geç gelir.
       Tohum: De La Cruz ve ark., Turk J Anaesthesiol Reanim 2019 (PMC6598661). Zaman seyri ve büyüklükler kalibrasyondur. */
    rokAnafilaksi: {
      init: function () { return { t0: null, m: 0, drive: 1, leaked: 0 }; },
      tick: function (w, p, st, mod) {
        if (st.t0 === null) {
          if (p.inf.rocuronium.given > 0) st.t0 = p.t + 55;
          return;
        }
        if (p.t < st.t0) return;
        var a = adrLevel(p), antag = a / (a + 0.6);
        /* Sugammadeks: roküronyumu kapsülleyip tetikleyiciyi plazmadan çeker; olgu bildirimlerinde bazı hastalarda hızlı düzelme (De La Cruz 2019), ama kılavuz tedavisi değil
           ve adrenalinin çok altında (kalibrasyon: ek sönüm 0,08/dk × bağlanma düzeyi; adrenalin 0,35/dk). */
        var sugA = p.pk.sugammadex ? p.pk.sugammadex.a1 : 0, sugE = sugA / (sugA + 60);
        /* Kortikosteroid: geç faz (ikinci dalga) bileşenini azaltır, akut kurtarma değildir; etki ~15 dk sonra kurulur. */
        var stE = w.flags.steroidAt != null ? U.clamp((p.t - w.flags.steroidAt) / 900, 0, 1) : 0;
        st.drive -= st.drive * (0.02 + 0.35 * antag + 0.08 * sugE) * DT;
        st.peak = Math.max(st.peak || 0, st.m);
        var late = 0.08 * st.peak * Math.exp(-(p.t - st.t0) / 2400) * (1 - 0.75 * stE);   /* mediyatör artığı: adrenalin etkisi geçince hafif sürebilir */
        if (st.drive < late) st.drive = late;
        st.m += (st.drive - st.m) / 50;
        var bronch = st.m * (1 - 0.9 * antag);
        if (w.flags.salbutamolAt != null && p.t - w.flags.salbutamolAt < 1500) bronch *= 0.8;
        bronch *= 1 - 0.2 * Math.min(1, p.cns.volMac);
        bronch *= 1 - 0.2 * Math.min(1, (p.pk.ketamine ? p.pk.ketamine.ce : 0) / 1.0);   /* ketamin: hafif bronkodilatör (kalibrasyon) */
        bronch *= 1 - 0.18 * C.mgEffect(w, p);                                           /* magnezyum */
        var vasc = st.m * (1 - 0.5 * antag);
        mod.resMul *= 1 + 10 * bronch; mod.compMul *= 1 - 0.4 * bronch;
        mod.patency *= 1 - 0.45 * bronch;   /* hava hapsi / dinamik hiperinflasyon: hacim kontrollü modda bile verilen hacim düşer */
        mod.shuntAdd += 0.38 * bronch; mod.deadSpaceAdd += 180 * bronch; mod.etGradAdd += 12 * bronch;
        mod.svr *= 1 - 0.6 * vasc; mod.hrAdd += 30 * vasc;
        if (st.leaked < 1.2) { var l = 0.08 * vasc * DT; p.cv.vol -= l; st.leaked += l; }   /* kapiller kaçak: plazma kaybı, hemokonsantrasyon */
        st.bronch = bronch; st.vasc = vasc;
      },
      signs: function (w, p, st, sg) {
        if (st.t0 === null || p.t < st.t0) return;
        sg.wheeze = Math.max(sg.wheeze, st.bronch || 0);
        /* H1 antihistaminik: kızarıklık ve kabarık plaklar azalır (hemodinamik kurtarma değil) */
        var hE = w.flags.feniraminAt != null ? U.clamp((p.t - w.flags.feniraminAt) / 300, 0, 1) : 0;
        if (p.t > st.t0 + 240 && st.m > 0.25) sg.rash = Math.max(sg.rash, st.m * (1 - 0.5 * hE));
        if (p.t > st.t0 + 420 && st.m > 0.4) sg.faceOedema = true;
        /* Triptaz: başlangıçtan 15-60 dk içinde yükselir, yarı ömrü ~2 sa */
        var el = (p.t - st.t0) / 60;
        sg.tryptase = Math.round(4 + 82 * U.clamp((el - 5) / 55, 0, 1) * Math.pow(0.5, Math.max(0, el - 60) / 120));
      }
    },

    /* Kemik çimentosu implantasyon sendromu (BCIS), çimentolu hemiartroplasti.
       Kaynaklar: Donaldson AJ ve ark. Br J Anaesth 2009;102:12 (evre 1: SpO2 < %94 ya da sistolik düşüş > %20; evre 2: SpO2 < %88 ya da düşüş > %40 ya da bilinç kaybı;
       evre 3: kardiyovasküler kollaps, CPR gerektirir); Association of Anaesthetists çimento güvenliği kılavuzu 2015 (riskli hasta: ileri yaş, kardiyopulmoner hastalık,
       uzun saplı çimentolu protez; çimentodan önce FiO2 1,0, hacim, vazopresör hazır; kanal yıkama). Zaman seyri ve büyüklükler kalibrasyondur.
       Çimentolu sap yerleşince 10 sn sonra başlar; ~35 sn zaman sabitiyle kurulur. Düzelme adrenalin/noradrenalin ile hızlanır. */
    kalcaCimento: {
      init: function () { return { lost: 0, t0: null, drive: 0, d0: 0, m: 0, eff: 0, tTreat: null }; },
      tick: function (w, p, st, mod) {
        var ph = w.surgery.phase;
        var rate = ph === 'femur' ? 22 : (ph === 'cimento' || ph === 'protez') ? 14 : (ph === 'bekliyor' || ph === 'bitti') ? 0 : 9;
        if (p.cv.arrest && !p.cv.cpr) rate = 0;
        mod.bleedMlMin += rate; st.lost += rate * DT;
        var a = adrLevel(p), nor = p.cont.noradrenaline || 0;
        if (st.t0 === null) {
          if (ph === 'protez' && w.surgery.phaseT >= 10) {
            var deficit = (p.d.ebv - p.cv.vol - p.cv.fluidExtra) / p.d.ebv;
            st.d0 = 0.95 * (p.resp.fio2 >= 0.9 ? 0.8 : 1) * ((nor > 0 || a > 0.1) ? 0.85 : 1) * (deficit > 0.1 ? 1.15 : 1);
            st.t0 = p.t; st.drive = st.d0;
          } else return;
        }
        var antA = a / (a + 0.5), antN = nor / (nor + 0.12);
        st.drive -= st.drive * (0.0008 + 0.012 * Math.max(antA, antN));   /* /sn */
        st.m += (st.drive - st.m) / 40;
        var e = st.m * (1 - 0.5 * antA) * (1 - 0.35 * antN);
        st.eff = e;
        mod.deadSpaceAdd += 240 * e; mod.etGradAdd += 8 * e; mod.shuntAdd += 0.30 * e;
        mod.ino *= 1 - 0.72 * e; mod.svr *= 1 - 0.62 * e; mod.preloadMul *= 1 - 0.12 * e; mod.hrAdd += 12 * e;
      },
      signs: function () {}
    },

    /* Laparoskopi: pnömoperitoneum + Trendelenburg sonrası karina yukarı kayar, tüp sağ ana bronşa kayar (tek akciğer ventilasyonu).
       Kaynak: karinanın pnömoperitoneum ve Trendelenburg ile sefalad kayması ve endobronşiyal tüp: Lobato 1998 (Anesthesiology), Chen 2011 (yayımlanan çalışmaların özeti; sayılar doğrulanmadı).
       Zaman seyri kalibrasyondur: tüp önce kısmen kayar (80 sn rampa), sonra tam endobronşiyal olur. Tüp 2 cm geri çekilmişse (w.tupBack > 0) göç olmaz. */
    lapPnomo: {
      init: function () { return { pn: 0, poz: false, tMig: null, ramp: 0, done: false, drift: 0 }; },
      tick: function (w, p, st, mod) {
        var ph = w.surgery.phase, r = p.resp;
        var on = ph === 'pnomo' || ph === 'apendektomi';
        st.pn = U.approach(st.pn, on ? 1 : 0, 1, 25);
        if (on && !st.poz) { st.poz = true; w.flags.poz = 'trendelenburg'; p.d.frcAwake = w.frc0 * 0.92; st.tMig = p.t + 25; }
        if (!on && st.poz && ph === 'kapama') { st.poz = false; w.flags.poz = 'duz'; p.d.frcAwake = w.frc0; }
        mod.compMul *= 1 - 0.2 * st.pn; mod.resMul *= 1 + 0.12 * st.pn; mod.vco2Mul *= 1 + 0.22 * st.pn; mod.preloadMul *= 1 - 0.04 * st.pn; mod.svr *= 1 + 0.08 * st.pn;
        if (st.tMig !== null && !st.done && r.airway === 'ett') {
          if ((w.tupBack || 0) > 0) st.done = true;   /* tüp erken geri çekildi: göç yok */
          else {
            var k = U.clamp((p.t - st.tMig) / 80, 0, 1);
            if (k < 1) { mod.shuntAdd += 0.08 * k; mod.compMul *= 1 - 0.08 * k; }
            else { r.endobronchial = true; st.done = 'goc'; }
          }
        }
        if (st.done === 'goc' && r.endobronchial) {
          /* ventile edilen akciğerde yavaş atelektazi/hiperinflasyon: düşük FiO2'de düzenli kötüleşme */
          st.drift = Math.min(0.18, st.drift + 0.18 / 1500 * (1 - 0.7 * U.clamp((r.fio2 - 0.4) / 0.6, 0, 1)));
          mod.shuntAdd += st.drift;
        }
      },
      signs: function () {}
    },

    /* Kolon perforasyonu: sepsis (vazopleji, hafif septik kardiyomiyopati) + karın içi hipertansiyon (venöz dönüş azalır, FRC ve kompliyans düşer).
       Hasta indüksiyondan önce sempatik tonusla "kompanse" görünür; indüksiyon bu telafiyi kaldırır. Laparotomide karın içi basınç düşer;
       kaynak kontrolünden sonra sepsis yavaş geriler; peritoneal yıkama (soğuk sıvı) kısa süreli ikinci düşüş yapar.
       Kaynak olgu: Gazonas ve ark., Cureus 2025 (PMC12583609) (arastirma/senaryolar.md A1): kolon perforasyonu, batın kompartman sendromu, RSI sonrası kollaps,
       kesiden sonra düzelme, yıkamadan sonra yeniden hipotansiyon; vazopresör gereksinimi 3 ajana kadar. Büyüklükler ve zaman seyri kalibrasyondur (doğrulanmadı). */
    perfSepsis: {
      init: function () { return { sep: 0.56, iap: 0.65, an: 0 }; },
      tick: function (w, p, st, mod) {
        /* Anestezi altında sempatik telafi kaybolur: vazoplejik hastada ek tonus düşüşü ve kontraktilite kaybı (kalibrasyon; vazopresör bunu kapatır) */
        st.an = U.approach(st.an, p.cns.conscious ? 0 : 1, DT, 25);   /* zaman sabitleri dakika cinsinden (DT = 1/60 dk) */
        mod.svr *= 1 - 0.50 * st.an * st.sep; mod.ino *= 1 - 0.12 * st.an * st.sep;
        /* Ağır hipotansiyon sürerse koroner perfüzyon bozulur (yaşlı, troponin yüksek): kontraktilite düşer, basınç daha da düşer (kısır döngü); basınç düzelirse geri döner */
        st.low = (!p.cns.conscious && p.cv.map < 48) ? Math.min(900, (st.low || 0) + DT * 60) : Math.max(0, (st.low || 0) - DT * 90);
        mod.ino *= 1 - 0.65 * U.clamp((st.low - 90) / 300, 0, 1);
        var ph = w.surgery.phase, open = ph === 'laparotomi' || ph === 'rezeksiyon' || ph === 'yikama' || ph === 'kapama' || ph === 'bitti';
        st.iap = U.approach(st.iap, open ? 0.12 : 0.65, DT, 20);
        if (ph === 'yikama' || ph === 'kapama' || ph === 'bitti') st.sep = Math.max(0.3, st.sep - 0.00012);       /* kaynak kontrolü: yavaş gerileme */
        else if (!open) st.sep = Math.min(0.95, st.sep + 0.00005);                                               /* kontrolsüz kaynak: yavaş ağırlaşma (~0,003/dk) */
        var vent = p.resp.mode === 'vent' || p.resp.mode === 'manual';
        mod.svr *= 1 - 0.26 * st.sep; mod.ino *= 1 - 0.10 * st.sep; mod.hrAdd += 5 * st.sep;
        mod.preloadMul *= 1 - 0.16 * st.iap * (vent && p.resp.airway !== 'none' ? 1.3 : 1);
        mod.compMul *= 1 - 0.30 * st.iap; mod.resMul *= 1 + 0.15 * st.iap; mod.frcMul *= 1 - 0.18 * st.iap;
        mod.vco2Mul *= 1 + 0.15 * st.sep;
        mod.lactatePerMin += 0.03 * st.sep;
        /* Barsak manipülasyonu ve peritoneal temizlik mediyatör salınımını artırır (vazodilatasyon); soğuk yıkama sıvısı kısa süreli ek düşüş yapar */
        st.sx = U.approach(st.sx || 0, (ph === 'rezeksiyon' || ph === 'yikama') ? 1 : 0, DT, 60);
        mod.svr *= 1 - 0.40 * st.sx * st.sep;
        /* Açık batında evaporasyon ve üçüncü boşluk kaybı: ~13 mL/dk (≈ 800 mL/sa; majör batın cerrahisinde 8-10 mL/kg/sa'lik klasik tahminden düşük, kalibrasyon, doğrulanmadı) */
        if (open && ph !== 'bitti') p.cv.vol -= 0.013 * DT;
        if (ph === 'yikama') { mod.svr *= 0.78; mod.tempPerMin -= 0.008; }
      },
      signs: function () {}
    },

    /* Hipermetabolik kas krizi (tetikleyici ajan: uçucu anestezik ± süksinilkolin). Tek durum değişkeni m (0-1: kriz şiddeti), lojistik büyür;
       büyüme uçucu ajan varlığıyla hızlanır (kapatmak yavaşlatır, bitirmez), dantrolen (2,5 mg/kg'da tam) büyümeyi keser ve m'yi geriletir.
       Erken ve öncü bulgular: EtCO2 (ventilasyon artırılsa da yükselir), taşikardi, terleme; sonra kas sertliği, hiperpotasemi ve asidoz; ısı artışı GEÇ bulgudur
       (EMHG: ilk saatte ortalama ~0,4 °C/10 dk).
       Kaynak: arastirma/kriz-kilavuzlari.md §2 (EMHG/AAGBI), arastirma/senaryolar.md C6 ve C12. Eğri biçimi, hız sabitleri, K ve laktat büyüklükleri kalibrasyondur (doğrulanmadı). */
    mhKrizi: {
      init: function () { return { m: 0.04, sup: 0, rh: 0, kx: 0, ins: 0, bic: 0 }; },
      tick: function (w, p, st, mod) {
        var live = w.surgery.phase !== 'bekliyor', fl = w.flags;
        var mgkg = (fl.dantMg || 0) / p.kg;
        st.sup = U.approach(st.sup, U.clamp(mgkg / 2.5, 0, 1), DT, 2.5);            /* dantrolen etkisi ~dakikalar içinde kurulur */
        if (live) {
          var vol = U.clamp(S.macNow(p) / 0.5, 0, 1), expo = 0.8 + 0.2 * vol;   /* tetikleyici kapanınca büyüme hafif yavaşlar, durmaz (dantrolen gerekir) */
          st.m += 0.0045 * st.m * (1 - st.m) * expo * (1 - st.sup) * 1;            /* /sn */
          st.m -= 0.0045 * st.sup * st.m * 1;
          if (st.m < 0.003) st.m = 0.003;
          if (st.m > 0.6) st.rh += (st.m - 0.6) / 0.4 * (1 - st.sup);              /* kas yıkımı birikir (sn eşdeğeri) */
        }
        var m = st.m;
        mod.vco2Mul *= 1 + 2.2 * m; mod.vo2Mul *= 1 + 1.3 * m; mod.hrAdd += 45 * m;
        var rig = U.clamp((m - 0.35) / 0.5, 0, 1);
        mod.compMul *= 1 - 0.18 * rig;
        mod.tempPerMin += 0.10 * m;
        mod.lactatePerMin += 0.5 * m * m;
        /* Potasyum: kas hücresi sızıntısı; hızlı yükselir, yavaş geriler */
        var tgt = Math.min(5, 1.6 * U.clamp((m - 0.3) / 0.5, 0, 1) + 0.004 * st.rh);
        st.kx = U.approach(st.kx, tgt, DT, tgt > st.kx ? 1 : 25);   /* zaman sabitleri dakika cinsinden */
        st.ins = U.approach(st.ins, fl.insT != null ? 1 : 0, DT, 10);               /* insülin + glukoz: ~15-30 dk'da -0,8 (kalibrasyon) */
        st.bic = U.approach(st.bic, (fl.bikN || 0) > 0 ? 1 : 0, DT, 2);
        var kAdd = st.kx - 0.8 * st.ins - 0.3 * st.bic;
        mod.kAdd += kAdd;
        var kS = p.lab.k + kAdd;
        /* Soğutma: yüzey soğutma (buz paketleri, fan) ~0,04 °C/dk (kalibrasyon) */
        if (fl.sogut) mod.tempPerMin -= 0.04;
        /* Geç dönem: şiddetli hiperpotasemi ve kas yıkımı kalp çıkışını ve damar tonusunu çökertir; kalsiyum membranı korur */
        var late = U.clamp((st.rh - 240) / 500, 0, 1);
        var kc = U.clamp((kS - 7.0) / 2, 0, 1) * (1 - 0.7 * U.clamp(w.coag.boost / 0.12, 0, 1));
        mod.ino *= 1 - 0.8 * Math.max(late * (1 - 0.5 * st.sup), kc); mod.svr *= 1 - 0.4 * late * (1 - 0.5 * st.sup);
        /* Kullanıcı kararı (15.12.2026): tanı konmayan krizde hasta sonunda kaybedilir. Kriz ilerlemiş ve dantrolen etkisi kurulmamışken dolaşım geri dönmez; dantrolen verilirse yol yeniden açılır. */
        if (st.m > 0.5 && st.sup < 0.35 && (!fl.dantAsked || st.rh > 2600)) mod.noRosc = true;   /* p56: ilaç istenmişse (tanı konmuş) masaj ve adrenalinle dolaşım dönebilir; beklerken oyuncu masaja kilitlenmez */
      },
      signs: function (w, p, st, sg) {
        sg.mh = st.m; sg.rig = U.clamp((st.m - 0.35) / 0.5, 0, 1); sg.sweat = U.clamp(st.m * 1.6, 0, 1); sg.hotSoda = st.m > 0.45;
      }
    },

    /* Tok mide: korunmasız havayolunda regürjitasyon ve aspirasyon. Olasılıklar kabuldür. */
    tokMide: {
      init: function () { return { done: false, sev: 0, vol: 450 } /* mide içeriği, mL (son yemek 21:15, travma gastrik boşalmayı geciktirir) */; },
      tick: function (w, p, st, mod) {
        var r = p.resp;
        if (!st.done && !p.cns.conscious && r.airway !== 'ett') {
          var perMin = (r.mode === 'manual' && r.airway === 'mask') ? 0.15 : 0.02;
          if (r.airway === 'lma') perMin = 0.06;
          /* Risk çarpanları (kalibrasyon): orogastrik sonda boş mide → ×0,25; baş yukarı ×0,6, Trendelenburg ×1,5;
             krikoid basısı ×0,7 (etkisi tartışmalı). */
          perMin *= (w.flags.og ? Math.max(0.25, st.vol / 450) : 1) * (w.flags.poz === 'basYukari' ? 0.6 : w.flags.poz === 'trendelenburg' ? 1.5 : 1) * (w.flags.krikoid ? 0.7 : 1);
          if (w.rng.chance(U.hazard(perMin, DT))) { st.done = true; st.t0 = p.t; st.vol = Math.round(st.vol * 0.6); w.flags.regurg = true; w.emit('regurjitasyon'); }
        }
        if (st.done) {
          st.sev = U.approach(st.sev, w.flags.suctioned ? 0.55 : 1, DT, 2);
          mod.shuntAdd += 0.16 * st.sev; mod.resMul *= 1 + 0.9 * st.sev; mod.compMul *= 1 - 0.2 * st.sev;
        }
      },
      signs: function (w, p, st, sg) {
        if (st.done) { sg.crackles = Math.max(sg.crackles, st.sev); sg.wheeze = Math.max(sg.wheeze, 0.25 * st.sev); sg.gastricInMouth = !w.flags.suctioned; }
      }
    }
  };

  /* Bütün koşulları uygular ve p.mod'u yeniden kurar. Her adımda S.step'ten ÖNCE çağrılır. */
  C.apply = function (w) {
    var p = w.p, mod = S.neutralMod(), i;
    for (i = 0; i < w.conds.length; i++) C.rows[w.conds[i].id].tick(w, p, w.conds[i].st, mod);
    /* Tüp sorunları (koşul değil, oyuncunun eyleminin sonucu) */
    if (w.flags.tubeKinked) mod.resMul *= 5;
    var r = p.resp;
    /* Pıhtılaşma, kalsiyum, magnezyum, pozisyon, krikoid */
    var cg = w.coag;
    if (cg) {
      var dC = Math.max(0, 1.05 - cg.ica);   /* iyonize Ca < ~1,0 mmol/L: kontraktilite ve damar tonusu hafif düşer */
      mod.ino *= 1 - 0.9 * dC; mod.svr *= 1 - 0.35 * dC;
      var idx = C.coagIndex(w); w.coagIdx = idx;
      var ph = w.surgery.phase, open = ph === 'bekliyor' ? 0 : ph === 'insizyon' ? 0.5 : ph === 'kapama' ? 0.6 : ph === 'bitti' ? 0.1 : 1;
      if (idx > 0 && open > 0 && !(p.cv.arrest && !p.cv.cpr)) {
        var ooze = OOZE_ML_MIN * idx * open * U.clamp(p.cv.map / 75, 0.3, 1.2) * (w.flags.txa ? 0.8 : 1);
        mod.bleedMlMin += ooze; w.oozeMl = (w.oozeMl || 0) + ooze * DT;
      }
    }
    /* Seyrelme ve sıvı yüklenmesi (kalibrasyon): sınırsız kristaloid "kazanan strateji" olmamalı.
       (1) Hb × SaO2 çok düşükse (oksijen taşıma kapasitesi) doku hipoksisi: laktat artar; daha da düşükse miyokard iskemisi kasılmayı bastırır
           (Hb ~4,5 g/dL altında laktat, ~3,5 altında inotropi düşüşü; ~2 civarında dolaşım çöküşü). Ders kitabı resüsitasyonunda (Hb ≥ 6,5) devreye girmez.
       (2) Tutulan kristaloid ~60 mL/kg'ı geçerse akciğer ödemi: kompliyans ve oksijenasyon düşer (~110 mL/kg'da tam). Durum yavaş kurulur ve çözülür. */
    var hx = w.hemo = w.hemo || { ih: 0, lac: 0, ov: 0 };
    if (!p.cv.arrest) {
      var hbEff = S.hb(p) * p.resp.sao2 / 0.97;
      hx.lac = U.approach(hx.lac, U.clamp((4.5 - hbEff) / 2, 0, 1), DT, 1);
      hx.ih = U.approach(hx.ih, U.clamp((3.5 - hbEff) / 1.7, 0, 1), DT, 1);
      hx.ov = U.approach(hx.ov, U.clamp((p.cv.fluidExtra * 1000 / p.kg - 60) / 50, 0, 1), DT, 2);
    }
    if (hx.lac > 0.001) mod.lactatePerMin += 0.5 * hx.lac;
    if (hx.ih > 0.001) mod.ino *= 1 - 0.95 * hx.ih * Math.sqrt(hx.ih);
    if (hx.ov > 0.001) { mod.compMul *= 1 - 0.4 * hx.ov; mod.shuntAdd += 0.25 * hx.ov; mod.resMul *= 1 + 0.25 * hx.ov; }
    var mg = C.mgEffect(w, p); if (mg > 0) mod.svr *= 1 - 0.05 * mg;
    if (w.flags.poz === 'basYukari') mod.preloadMul *= 0.97; else if (w.flags.poz === 'trendelenburg') mod.preloadMul *= 1.04;
    if (w.flags.krikoid && r.airway !== 'ett') mod.patency *= 0.93;   /* krikoid basısı maske ventilasyonunu hafif zorlaştırır; kalibrasyon */
    p.mod = mod;
    /* Basınç sınırı: tepe basıncı sınırı aşarsa ventilatör soluğu keser, verilen hacim düşer */
    if (r.mode === 'vent' && r.airway !== 'none') {
      var m = S.mechanics(p), pmax = r.vent.pmax || 40;
      if (m.ppeak > pmax) mod.patency *= U.clamp((pmax - r.vent.peep) / (m.ppeak - r.vent.peep), 0.08, 1);
      w.obs.pressureLimited = m.ppeak > pmax;
    } else {
      if (r.mode === 'manual') mod.patency *= 1 / (1 + 0.22 * (mod.resMul - 1));
      w.obs.pressureLimited = false;
    }
    return mod;
  };

  C.signs = function (w) {
    var sg = { wheeze: 0, crackles: 0, rash: 0, faceOedema: false, gastricInMouth: false, abdomen: null, tryptase: 4 }, i;
    for (i = 0; i < w.conds.length; i++) C.rows[w.conds[i].id].signs(w, w.p, w.conds[i].st, sg);
    if (w.hemo && w.hemo.ov > 0.15) sg.crackles = Math.max(sg.crackles, w.hemo.ov);   /* sıvı yüklenmesi: bilateral raller */
    return sg;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
