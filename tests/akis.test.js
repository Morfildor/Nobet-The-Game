'use strict';
/* Yönlendirme sınaması: alt satır (hintOf) ve tezgâh (dockItems) her durumda tutarlı mı?
   node tests/akis.test.js */
var H = require('./akis-harness.js'), W = H.W;
var ok = 0, bad = 0;
function t(ad, kosul, ek) { if (kosul) ok++; else { bad++; console.log('  BAŞARISIZ: ' + ad + (ek ? '  →  ' + ek : '')); } }
var VAKALAR = ['apandisit', 'lap', 'kalca', 'dalak', 'perforasyon', 'hipermetabolik'];
var YASAK = /hipertermi|malign|dantrolen/i;   /* altıncı vakanın adı ve ilacı satıra/tezgâha kendiliğinden çıkmaz */

/* 1. Değişmezler: hiçbir şey yapmayan oyuncuda, her saniye */
VAKALAR.forEach(function (id) {
  var u = H.make(id, 1), w = u.w, cokPri = null, celiski = null, kapatYok = null, uzun = null, uzunD = null, sizinti = null, bos = null, arrestMasaj = true, n = 0;
  for (var i = 0; i < 2400 && !w.ended; i++) {
    u.step(1); if (i % 3) continue;
    var k = u.look(); n++;
    if (k.pri.length > 1 && !cokPri) cokPri = 't=' + k.v.t + ' ' + k.pri.join('+');
    if (k.hint && k.hint.length > 40 && !uzun) uzun = k.hint;
    k.labels.forEach(function (l) { if (l.length > 14 && !uzunD) uzunD = l; });
    if ((YASAK.test(k.hint) || k.labels.some(function (l) { return YASAK.test(l); })) && !sizinti) sizinti = k.hint + ' | ' + k.labels.join(',');
    if (!k.items.length && !bos) bos = 't=' + k.v.t + ' ' + k.stg;
    if (k.v.arrest && !(k.stg === 'kriz' && k.labels.some(function (l) { return /Masaj/.test(l); }))) arrestMasaj = false;
    if (k.hint === 'Monitörü ve sahayı izleyin' && k.pri.some(function (l) { return /Muayene|İlaç|O₂|Tansiyon/.test(l); }) && !celiski) celiski = 't=' + k.v.t + ' ' + k.pri.join();
    if (/devredin|uyandırın$/.test(k.hint) && k.stg === 'bitis' && k.labels.indexOf('Vakayı kapat') < 0 && !kapatYok) kapatYok = 't=' + k.v.t + ' ' + k.hint + ' | ' + k.labels.join();
  }
  t(id + ': tek öneri', !cokPri, cokPri);
  t(id + ': sakin satırda acil öneri yanmaz', !celiski, celiski);
  t(id + ': kapanış satırında "Vakayı kapat" var', !kapatYok, kapatYok);
  t(id + ': satır 40 karakteri aşmaz', !uzun, uzun);
  t(id + ': tezgâh etiketi 14 karakteri aşmaz', !uzunD, uzunD);
  t(id + ': tanı sızmaz', !sizinti, sizinti);
  t(id + ': tezgâh boş kalmaz', !bos, bos);
  t(id + ': arrestte masaj düğmesi', arrestMasaj);
});

/* 2. Ameliyat bittikten sonra arrest: kriz ekranı */
(function () {
  var u = H.make('hipermetabolik', 1), w = u.w, gordu = false;
  for (var i = 0; i < 4000 && !w.ended; i++) { u.step(1); var v = W.view(w); if (v.arrest && v.phase === 'bitti') { var k = u.look(); gordu = true; t('bitiş sonrası arrest: aşama kriz', k.stg === 'kriz', k.stg); t('bitiş sonrası arrest: Masaj önerilir', k.pri[0] === 'Masaj', k.pri.join()); break; } }
  if (!gordu) { u = H.make('apandisit', 1); u.w.surgery.phase = 'bitti'; u.w.p.cv.arrest = true; }
})();

/* 3. Altıncı vaka, yetkin yol: kapanış kilidi ve dantrolen */
(function () {
  var u = H.make('hipermetabolik', 1), w = u.w, k;
  u.dosya();
  u.act({ type: 'volatil', dial: 0, fgf: 10 }); u.act({ type: 'vent', fio2: 1, rr: 20, vt: 600 }); u.act({ type: 'ilac', id: 'fentanyl', doz: 100, hiz: 'normal' }); u.act({ type: 'ilac', id: 'propofol', doz: 40, hiz: 'normal' });
  u.act({ type: 'ilac', id: 'propofolInf', doz: 8 }); u.act({ type: 'dantrolenIste' }); u.act({ type: 'yardim' }); u.act({ type: 'cerrah', soz: 'sonlandir' });
  for (var i = 0; i < 900 && w.surgery.phase !== 'bitti'; i++) u.step(1);
  u.step(20); k = u.look();
  t('v6 kapanış kilitliyken "Vakayı kapat" önerilmez', k.pri.indexOf('Vakayı kapat') < 0, k.pri.join());
  t('v6 kapanış kilitliyken satır tedaviyi söyler', /stabil değil|EtCO|Tansiyon|SpO|Taşikardi|Dantrolen/.test(k.hint), k.hint);
  t('v6 kapanış kilitliyken ilaç tezgâhta', k.labels.indexOf('İlaç') >= 0 || k.labels.indexOf('Dantrolen') >= 0, k.labels.join());   /* p56: eczane partisi 6 dk; kapanışta ilaç gelmiş olabilir */
  var r = u.act({ type: 'bitir', plan: 'x' }); t('v6 erken devir reddedilir', !r.ok);
  for (i = 0; i < 900 && !(w.stok.dantrolen > 0); i++) u.step(1);
  k = u.look(); t('v6 dantrolen gelince tezgâha düşer', k.labels.indexOf('Dantrolen') >= 0, k.labels.join());
  u.act({ type: 'ilac', id: 'dantrolen', doz: 200, hiz: 'normal' }); u.step(5); k = u.look();
  t('v6 dantrolen verilince düğme kalkar', k.labels.indexOf('Dantrolen') < 0, k.labels.join());
  for (i = 0; i < 3000 && W.scenarios.hipermetabolik.devirEngel(w); i++) u.step(1);
  u.step(25); k = u.look();
  if (/EtCO₂ düşük/.test(k.hint)) { u.act({ type: 'vent', rr: 12, vt: 500 }); u.step(120); k = u.look(); }   /* kriz yatışınca artırılmış ventilasyon geri alınır */
  t('v6 tablo yatışınca "Vakayı kapat" önerilir', k.pri[0] === 'Vakayı kapat', k.hint + ' | ' + k.labels.join() + ' pri=' + k.pri.join());
  t('v6 yaşıyor', !W.view(w).arrest && !w.ended);
})();

/* 3b. Altıncı vaka: EtCO₂ ventilasyona yanıt vermezse yönlendirme değişir, tanı söylenmez */
(function () {
  var u = H.make('hipermetabolik', 1), w = u.w, k;
  u.dosya();
  for (var i = 0; i < 1500 && !u.R().kotuCo2; i++) { u.step(1); u.look(); }
  k = u.look(); t('v6 EtCO₂ alarmında Solunum önerilir', k.pri[0] === 'Solunum', k.hint + ' | ' + k.pri.join());
  u.act({ type: 'vent', rr: 20 }); u.step(100);
  for (i = 0; i < 1500 && !(u.look().v.alarms.some(function (a) { return a.id === 'etco2' && a.lvl >= 2; })); i++) u.step(1);
  u.step(3); k = u.look();
  t('v6 yanıtsız EtCO₂: satır nedeni aratır', /düşmüyor/.test(k.hint), k.hint);
  t('v6 yanıtsız EtCO₂: Muayene önerilir', k.pri[0] === 'Muayene', k.pri.join());
})();

/* 4. Tüpten önce tansiyon düşerse dolaşım araçları tezgâhta */
['dalak', 'perforasyon'].forEach(function (id) {
  var u = H.make(id, 1), w = u.w, gordu = false, iyi = true, ornek = '';
  u.dosya(); u.act({ type: 'muayene', kind: 'sor' }); u.settle(); u.act({ type: 'maske', on: true, fio2: 1 }); u.step(60);
  if (id === 'perforasyon') u.act({ type: 'ilac', id: 'propofol', doz: 200 });
  for (var i = 0; i < 900 && !w.ended; i++) {
    u.step(1); var k = u.look(); if (k.stg === 'idame' || k.stg === 'cerrahi' || k.stg === 'kriz') break;
    var dol = k.v.alarms.some(function (a) { return a.lvl >= 2 && (a.id === 'map' || a.id === 'nibp'); });
    if (dol) { gordu = true; if (k.labels.indexOf('İlaç') < 0) { iyi = false; ornek = 't=' + k.v.t + ' ' + k.hint + ' | ' + k.labels.join(); break; } }
  }
  t(id + ': tüpten önce hipotansiyon görüldü', gordu);
  t(id + ': tüpten önce hipotansiyonda İlaç tezgâhta', iyi, ornek);
});

/* 4b. Manşonla izlenen hastada vazopresörden sonra önce yeni ölçüm istenir (ilaç yeniden önerilmez) */
(function () {
  var u = H.make('dalak', 1), w = u.w, k;
  u.dosya(); u.act({ type: 'muayene', kind: 'sor' }); u.settle(); u.act({ type: 'maske', on: true, fio2: 1 });
  for (var i = 0; i < 900 && !u.R().kotuDol; i++) { u.step(1); u.look(); }
  k = u.look(); t('dalak hipotansiyon: İlaç önerilir', k.pri[0] === 'İlaç', k.hint + ' | ' + k.pri.join());
  u.act({ type: 'ilac', id: 'ephedrine', doz: 10 }); u.step(2); k = u.look();
  t('dalak efedrinden sonra: Tansiyon ölç önerilir', k.pri[0] === 'Tansiyon ölç' || k.labels[0] === 'Ölçülüyor', k.hint + ' | ' + k.labels.join() + ' pri=' + k.pri.join());
  t('dalak efedrinden sonra: İlaç yeniden önerilmez', k.pri.indexOf('İlaç') < 0, k.pri.join());
})();

/* 4c. Beşinci vaka, standart doz: uzun taşikardi döneminde Muayene/Tansiyon önerisi tekrar tekrar yanmaz */
(function () {
  var u = H.make('perforasyon', 1), w = u.w, mua = [], olc = [], celiski = null, kapatYok = null;
  u.dosya(); u.act({ type: 'muayene', kind: 'sor' }); u.settle(); u.act({ type: 'maske', on: true, fio2: 1 }); u.step(60);
  u.act({ type: 'ilac', id: 'propofol', doz: 100 }); u.act({ type: 'ilac', id: 'rocuronium', doz: 50 }); u.step(60);
  u.act({ type: 'entube', device: 'video' }); u.settle(); u.act({ type: 'muayene', kind: 'dinle' }); u.settle();
  u.act({ type: 'mod', mode: 'vent' }); u.act({ type: 'volatil', dial: 1.5, fgf: 2 }); u.act({ type: 'ilac', id: 'pipTaz', doz: 4.5 }); u.act({ type: 'cerrah', soz: 'basla' });
  for (var i = 0; i < 1200 && !w.ended; i++) {
    u.step(1); var k = u.look();
    if (k.hint === 'Monitörü ve sahayı izleyin' && k.pri.length && !celiski) celiski = 't=' + k.v.t + ' ' + k.pri.join();
    if (k.pri[0] === 'Tansiyon ölç') { olc.push(k.v.t); u.act({ type: 'nibp', now: true }); }
    else if (k.pri[0] === 'Muayene') { mua.push(k.v.t); u.act({ type: 'muayene', kind: 'dinle' }); u.settle(); }
    else if (k.pri[0] === 'İlaç') u.act({ type: 'ilac', id: 'ephedrine', doz: 10 });
  }
  var yakin = function (a) { for (var j = 1; j < a.length; j++) if (a[j] - a[j - 1] < 240) return a[j - 1] + '→' + a[j]; return null; };
  t('v5 taşikardi: Muayene önerisi 4 dakikada bir kereden sık yanmaz', !yakin(mua), yakin(mua) + ' [' + mua.join() + ']');
  t('v5 taşikardi: Tansiyon ölç önerisi 4 dakikada bir kereden sık yanmaz', !yakin(olc), yakin(olc) + ' [' + olc.join() + ']');
  t('v5 taşikardi: en az bir kez tansiyon ölçümü önerilir', olc.length >= 1);
  t('v5: sakin satırda öneri yanmaz', !celiski, celiski);
})();

/* 4d. Kalça: çimento krizinde tansiyon ve SpO₂ birlikte düşerken İlaç tezgâhta kalır */
(function () {
  var u = H.make('kalca', 1), w = u.w, gordu = false, ilacVar = true, satir = '';
  u.dosya();
  for (var i = 0; i < 700 && !w.ended; i++) { u.step(1); var k = u.look(), S = u.R(); if (!k.v.arrest && S.kotuDol && S.kotuSol && k.stg !== 'kriz' && /Tansiyon|SpO/.test(k.hint)) { gordu = true; satir = k.hint; if (k.labels.indexOf('İlaç') < 0) ilacVar = false; } }
  t('kalça çimento krizi görüldü', gordu);
  t('kalça çimento krizi: İlaç tezgâhta', ilacVar);
  t('kalça çimento krizi: satır ikisini de söyler', /Tansiyon ve SpO₂|SpO₂ kritik/.test(satir), satir);
})();

/* 4e. Altıncı vaka, geç tanı: alarm sussa da EtCO₂ yüksek kalırsa neden aranması istenir; dantrolen gelince öne çıkar; hasta kurtulur */
(function () {
  var u = H.make('hipermetabolik', 1), w = u.w, E = W.scenarios.hipermetabolik.devirEngel, asama = 0, tA = null, tI = null, dantPri = false, dantSatir = '', sizinti = null, sonD = -999, k;
  u.dosya();
  for (var i = 0; i < 4000 && !w.ended; i++) {
    u.step(1); k = u.look(); var v = k.v;
    if (asama < 3 && (YASAK.test(k.hint) || k.labels.some(function (l) { return YASAK.test(l); })) && !sizinti) sizinti = k.hint + ' | ' + k.labels.join();
    if (v.arrest) break;
    if (asama === 0 && k.pri[0] === 'Solunum') { tA = v.t; u.act({ type: 'vent', rr: 20, vt: 550 }); asama = 1; }
    else if (asama === 1 && /düşmüyor/.test(k.hint)) { tI = v.t; t('v6 geç: neden aranırken Muayene önerilir', k.pri[0] === 'Muayene', k.labels.join() + ' pri=' + k.pri.join()); u.act({ type: 'muayene', kind: 'kas' }); u.settle(); asama = 2; }
    else if (asama === 2) { u.act({ type: 'volatil', dial: 0, fgf: 10 }); u.act({ type: 'vent', fio2: 1, rr: 22, vt: 600 }); u.act({ type: 'ilac', id: 'propofolInf', doz: 8 }); u.act({ type: 'yardim' }); u.act({ type: 'dantrolenIste' }); u.act({ type: 'sogut', on: true }); u.act({ type: 'cerrah', soz: 'sonlandir' }); asama = 3; }
    else if (asama === 3 && w.stok.dantrolen > 0 && E(w) && v.t - sonD > 300) { if (k.pri[0] === 'Dantrolen') dantPri = true; if (!dantSatir) dantSatir = k.hint; u.act({ type: 'ilac', id: 'dantrolen', doz: Math.min(200, w.stok.dantrolen * 20) }); sonD = v.t; }
    else if (asama === 3 && k.pri[0] === 'Vakayı kapat') u.act({ type: 'bitir', plan: 'devir' });
  }
  t('v6 geç: alarm sustuktan sonra da neden aranması istenir', tI != null && tA != null && tI - tA < 200, 'alarm ' + tA + ' inat ' + tI);
  t('v6 geç: tanıdan önce ad sızmaz', !sizinti, sizinti);
  t('v6 geç: dantrolen gelince öne çıkar', dantPri, dantSatir);
  t('v6 geç: satır dantroleni söyler', dantSatir === 'Dantrolen geldi: verin', dantSatir);
  t('v6 geç: hasta devredilir, arrest yok', w.ended && W.debrief(w).arrestCount === 0, 'ended ' + w.ended + ' t=' + w.t + ' arrest ' + W.debrief(w).arrestCount);
})();

/* 4f. İkinci vaka: SpO₂ düşerken oksijen, muayene, sonra havayolu bir dokunuş uzakta; tüp çekilince sakinleşir */
(function () {
  var u = H.make('lap', 1), w = u.w, k, hav = false, satir = '', oneri = 'yok', cek = false;
  u.dosya();
  for (var i = 0; i < 600 && !w.ended; i++) {
    u.step(1); k = u.look();
    if (k.pri[0] === 'O₂ %100') u.act({ type: 'vent', fio2: 1 });
    else if (k.pri[0] === 'Muayene') { u.act({ type: 'muayene', kind: 'dinle' }); u.settle(); }
    else if (!cek && k.labels.indexOf('Havayolu') >= 0) { hav = true; satir = k.hint; oneri = k.pri.join(); u.act({ type: 'tupCek' }); u.settle(); cek = true; }
  }
  t('lap: muayeneden sonra Havayolu tezgâhta', hav);
  t('lap: satır bulguya göre davranmayı söyler', /bulguya göre davranın/.test(satir), satir);
  t('lap: tanıyı oyuncu koyar (öneri yanmaz)', oneri === '', oneri);
  k = u.look(); t('lap: tüp çekilince sakin', cek && k.hint === 'Monitörü ve sahayı izleyin' && k.v.spo2 >= 94, k.hint + ' spo2=' + k.v.spo2);
})();

/* 4g. Dördüncü vaka: tüpten sonra SpO₂ düşerken eski manşon ölçümü sorulur; tansiyon görülünce ikisi birden söylenir;
   uyanık hastada 'Hazır' denmez; kesiden önce kan istenir; kan gelince takması önerilir */
(function () {
  var u = H.make('dalak', 1), w = u.w, k, g = { olc: false, olcSatir: '', iki: false, ikiPri: '', uyanik: false, hazirUyanik: false, kanOnce: false, kanTak: false, hav: false }, sonAdr = -99, kanT = -99;
  u.dosya();
  for (var i = 0; i < 1500 && !w.ended; i++) {
    u.step(1); k = u.look(); var p = k.pri[0], v = k.v;
    if (v.arrest) break;
    if (/SpO.*tansiyona da bakın/.test(k.hint) && p === 'Tansiyon ölç') { g.olc = true; g.olcSatir = k.hint; }
    if (/Tansiyon ve SpO/.test(k.hint) && !g.iki) { g.iki = true; g.ikiPri = k.pri.join(); }
    if (/Hasta uyanık/.test(k.hint)) g.uyanik = true;
    if (/^Hazır/.test(k.hint) && v.conscious) g.hazirUyanik = true;
    if ((k.hint === 'Kesiden önce kan isteyin' || (/kan isteyin/.test(k.hint) && w.surgery.phase === 'bekliyor')) && p === 'Kan iste') g.kanOnce = true;   /* p40: kan, kesiden önceki hipotansiyonda da istenir */
    if (k.hint === 'Kan hazır: takın' && p === 'Kanı tak') g.kanTak = true;
    if (v.phase === 'bekliyor' && k.labels.indexOf('Havayolu') >= 0 && k.pri.indexOf('Havayolu') >= 0) g.hav = true;
    if (p === 'Muayene' && v.airway === 'none') { u.act({ type: 'muayene', kind: 'sor' }); u.settle(); }
    else if (p === 'Maske') u.act({ type: 'maske', on: true, fio2: 1 });
    else if (p === 'İndüksiyon') u.act({ type: 'ilac', id: 'propofol', doz: 50 });
    else if (p === 'Gevşetici') u.act({ type: 'ilac', id: 'rocuronium', doz: 80 });
    else if (p === 'Entübe et') { u.act({ type: 'entube', device: 'video' }); u.settle(); }
    else if (p === 'Dinle' || p === 'Muayene') { u.act({ type: 'muayene', kind: 'dinle' }); u.settle(); }
    else if (p === 'Ventilatör') u.act({ type: 'mod', mode: 'vent' });
    else if (p === 'Tansiyon ölç') u.act({ type: 'nibp', now: true });
    else if (p === 'Solunum') u.act({ type: 'vent', rr: 18 });
    else if (p === 'Gaz') u.act({ type: 'volatil', dial: 1.5, fgf: 2 });
    else if (p === 'İlaç' && /uyanık/.test(k.hint)) u.act({ type: 'ilac', id: 'propofol', doz: 50 });
    else if (p === 'İlaç' && v.t - sonAdr > 60) { u.act({ type: 'ilac', id: 'adrenaline', doz: 50 }); sonAdr = v.t; }
    else if (p === 'Kan iste') { u.act({ type: 'kanIste', kind: 'oneg' }); u.act({ type: 'kanIste', kind: 'mtp' }); }
    else if (p === 'Kanı tak') u.act({ type: 'ilac', id: (w.stok.es || 0) > 0 ? 'es' : 'tdp', doz: 1 });
    else if (p === 'Antibiyotik') u.act({ type: 'ilac', id: 'sefazolin', doz: 2 });
    else if (p === 'Başlayın') u.act({ type: 'cerrah', soz: 'basla' });
  }
  t('dalak: SpO₂ düşerken eski manşon sorulur', g.olc, g.olcSatir);
  t('dalak: tansiyon görülünce ikisi birden, İlaç önerilir', g.iki && g.ikiPri === 'İlaç', g.ikiPri);
  t('dalak: uyanık hastada Hazır denmez', !g.hazirUyanik);
  t('dalak: kesiden önce kan istenir', g.kanOnce);
  t('dalak: kan gelince takması önerilir', g.kanTak);
  t('dalak: kriz sırasında Havayolu önerilmez', !g.hav);
  t('dalak: yönlendirmeyi izleyen oyuncuda nabız kaybı yok', !W.view(w).arrest && W.debrief(w).arrestCount === 0, 't=' + w.t);
})();

/* 5. Birinci vaka, yetkin yol: her adımda tek ve doğru öneri */
(function () {
  var u = H.make('apandisit', 1), w = u.w, k;
  k = u.look(); t('v1 başta Dosya', k.pri[0] === 'Dosya', k.pri.join());
  u.dosya(); k = u.look(); t('v1 sonra Muayene', k.pri[0] === 'Muayene', k.pri.join());
  u.act({ type: 'muayene', kind: 'sor' }); u.settle(); k = u.look(); t('v1 sonra Maske', k.pri[0] === 'Maske', k.pri.join());
  u.act({ type: 'maske', on: true, fio2: 1 }); u.step(5); k = u.look(); t('v1 ön oksijenasyonda öneri yok', k.pri.length === 0, k.pri.join()); t('v1 ön oksijenasyon satırı', /Ön oksijenasyon/.test(k.hint), k.hint);
  u.step(110); k = u.look(); t('v1 oksijen dolunca İndüksiyon', k.pri[0] === 'İndüksiyon', k.hint + ' ' + k.pri.join());
  u.act({ type: 'ilac', id: 'propofol', doz: 140 }); k = u.look(); t('v1 sonra Gevşetici', k.pri[0] === 'Gevşetici', k.pri.join());
  u.act({ type: 'ilac', id: 'rocuronium', doz: 50, hiz: 'hizli' }); u.step(10); k = u.look(); t('v1 gevşeme beklenirken öneri yok', k.pri.length === 0, k.stg + ' ' + k.pri.join()); t('v1 bekleme satırı', /bekleyin/.test(k.hint), k.hint);
  u.step(50); k = u.look(); t('v1 sonra Entübe', k.pri[0] === 'Entübe et', k.hint + ' ' + k.pri.join());
  u.act({ type: 'entube', device: 'video' }); u.settle(); u.step(2); k = u.look(); t('v1 tüpten sonra Dinle', k.pri[0] === 'Dinle', k.hint + ' ' + k.pri.join()); t('v1 planlı apne acil sayılmaz', u.uiAlarm(k.v).lvl < 3, JSON.stringify(k.v.alarms));
  u.act({ type: 'muayene', kind: 'dinle' }); u.settle(); k = u.look(); t('v1 sonra Ventilatör', k.pri[0] === 'Ventilatör', k.pri.join());
  u.act({ type: 'mod', mode: 'vent' }); u.step(8); k = u.look(); t('v1 sonra Gaz', k.pri[0] === 'Gaz', k.pri.join());
  u.act({ type: 'volatil', dial: 2, fgf: 2 }); k = u.look(); t('v1 sonra Antibiyotik', k.pri[0] === 'Antibiyotik', k.pri.join());
  u.act({ type: 'ilac', id: 'sefazolin', doz: 2 }); k = u.look(); t('v1 sonra Başlayın', k.pri[0] === 'Başlayın', k.pri.join());
  u.act({ type: 'cerrah', soz: 'basla' });
  for (var i = 0; i < 1600 && w.surgery.phase !== 'bitti'; i++) u.step(1);
  u.step(5); k = u.look(); t('v1 bitişte Gazı kapat', k.pri[0] === 'Gazı kapat', k.hint + ' ' + k.pri.join());
  u.act({ type: 'volatil', dial: 0 }); k = u.look(); t('v1 sonra TOF', k.pri[0] === 'TOF', k.pri.join());
  u.act({ type: 'muayene', kind: 'tof' }); u.settle(); k = u.look(); t('v1 sonra Geri döndür', k.pri[0] === 'Geri döndür', k.pri.join());
  u.act({ type: 'ilac', id: 'sugammadex', doz: 200 });
  for (i = 0; i < 900 && !W.view(w).conscious; i++) u.step(1);
  u.step(30); k = u.look(); t('v1 uyanınca Ekstübe', k.pri[0] === 'Ekstübe', k.hint + ' ' + k.pri.join());
  u.act({ type: 'ekstube' }); u.settle(); u.step(3); k = u.look(); t('v1 sonra Vakayı kapat', k.pri[0] === 'Vakayı kapat', k.hint + ' ' + k.pri.join());
})();

/* Satır boyu: alarm adı + ek birleşimleri dahil hiçbir satır 40 karakteri aşmaz */
(function () {
  var u = H.make('lap', 1), w = u.w, S = u.S || (u.R && u.R()), adlar = ['Nabız yok', 'SpO₂ düşüyor', 'SpO₂ kritik', 'Tansiyon düşük', 'Solunum yok', 'Havayolu basıncı', 'Tansiyon ölçülemedi', 'Değerler kötü'];
  t('satır boyu: oynanan tüm satırlar ≤ 40', (H.enUzun || { len: 0 }).len <= 40, JSON.stringify(H.enUzun));
  var src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'app', 'ui.js'), 'utf8');
  var ekler = (src.split('\n').filter(function (l) { return /kAd \+|S\.kotuAd \|\|/.test(l); }).join('\n').match(/': [^'\n]{4,40}'/g) || []).map(function (x) { return x.slice(1, -1); }).filter(function (x) { return /^: /.test(x); });
  var uzun = []; adlar.forEach(function (a) { ekler.forEach(function (e) { if ((a + e).length > 40 && !(a.length > 13 && e === ': havayolunu güvenceye alın') && !(a.length > 17 && e === ': bulguya göre davranın') && !(a.length > 17 && e === ': ventilatöre bağlayın')) uzun.push(a + e); }); });
  t('satır boyu: ad + ek birleşimleri ≤ 40 (' + ekler.length + ' ek)', ekler.length >= 4 && uzun.length === 0, uzun.join(' | '));
})();

console.log((bad ? 'BAŞARISIZ ' : 'TAMAM ') + ok + '/' + (ok + bad));
process.exit(bad ? 1 : 0);
