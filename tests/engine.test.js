/* Motor testleri: yayımlanmış referans değerlere karşı. Çalıştırma: node tests/engine.test.js */
'use strict';
require('../js/util.js'); require('../js/pk.js'); require('../js/data.js'); require('../js/patient.js');
var AN = globalThis.AN, S = AN.sim, PK = AN.pk, D = AN.data;

var fails = 0, total = 0;
function check(name, value, lo, hi, unit) {
  total++;
  var ok = value >= lo && value <= hi;
  if (!ok) fails++;
  console.log((ok ? 'GEÇTİ  ' : 'KALDI  ') + name + ': ' + (Math.round(value * 1000) / 1000) + (unit ? ' ' + unit : '') + '  [beklenen ' + lo + ' - ' + hi + ']');
}
function run(p, sec, each) { for (var i = 0; i < sec; i++) { S.step(p); if (each && each(p, i) === false) return i + 1; } return sec; }
function std(over) {
  var s = { sex: 'E', age: 40, kg: 70, cm: 170 };
  for (var k in (over || {})) s[k] = over[k];
  return S.createPatient(s);
}
function peakTime(drug, patient) {
  var p = patient || std(), par = p.pkp[drug], st = PK.newState(), t = 0, best = 0, bestT = 0;
  PK.bolus(st, 100);
  while (t < 15) { PK.step(st, par, 0, 1 / 60); t += 1 / 60; if (st.ce > best) { best = st.ce; bestT = t; } }
  return bestT;
}

console.log('\n== Model parametreleri (40 y, 70 kg, 170 cm, E) ==');
var p0 = std();
check('James YVK', p0.d.lbm, 55.2, 55.4, 'kg');
var sch = p0.pkp.propofol;
check('Schnider V2', sch.V2, 23.97, 24.0, 'L');
check('Schnider k10', sch.k10, 0.3830, 0.3842, '/dk');
check('Schnider k12', sch.k12, 0.3746, 0.3758, '/dk');
check('Schnider k21', sch.k21, 0.0664, 0.0672, '/dk');
var min = p0.pkp.remifentanil;
check('Minto V1', min.V1, 5.11, 5.13, 'L');
check('Minto k10', min.k10, 0.5080, 0.5096, '/dk');
check('Minto ke0', min.ke0, 0.594, 0.596, '/dk');

console.log('\n== Bolus sonrası tepe etki süresi ==');
check('Propofol (Schnider 1999: 1,6-1,7 dk; anlık bolusla 1,52)', peakTime('propofol'), 1.4, 1.75, 'dk');
check('Remifentanil (~1,4-1,5 dk)', peakTime('remifentanil'), 1.3, 1.6, 'dk');
check('Fentanil (Shafer: 3,6 dk)', peakTime('fentanyl'), 3.3, 3.8, 'dk');

console.log('\n== Hedef kontrollü infüzyon ==');
(function () {
  var p = std(); S.setTci(p, 'propofol', 4, 'effect');
  var maxCe = 0, tReach = null;
  run(p, 600, function (q) { var ce = q.pk.propofol.ce; if (ce > maxCe) maxCe = ce; if (tReach === null && ce >= 3.8) tReach = q.t / 60; });
  check('Etki yeri hedefi 4 µg/mL: aşım', maxCe, 3.9, 4.15, 'µg/mL');
  check('Etki yeri hedefine ulaşma (%95)', tReach, 1.0, 2.6, 'dk');
  check('10. dakikada Ce', p.pk.propofol.ce, 3.9, 4.1, 'µg/mL');
  var p2 = std(); S.setTci(p2, 'remifentanil', 4, 'plasma'); run(p2, 300);
  check('Plazma hedefi 4 ng/mL: 5. dakikada Cp', p2.pk.remifentanil.a1 / p2.pkp.remifentanil.V1, 3.9, 4.1, 'ng/mL');
})();

console.log('\n== MAC ve oksijen eğrisi ==');
check('Sevofluran MAC 70 yaş (Mapleson: 1,495)', D.volatile.agents.sevo.mac40 * D.volatile.ageFactor(70), 1.49, 1.50, '%');
check('Desfluran MAC 20 yaş (7,47)', D.volatile.agents.des.mac40 * D.volatile.ageFactor(20), 7.45, 7.49, '%');
check('Severinghaus PO2 27 mmHg (P50)', D.resp.so2(27) * 100, 49, 52, '%');
check('Severinghaus PO2 60 mmHg', D.resp.so2(60) * 100, 89.5, 92, '%');
check('Severinghaus PO2 100 mmHg', D.resp.so2(100) * 100, 97, 98, '%');

console.log('\n== Uyanık dinlenim ==');
(function () {
  var p = std(); run(p, 600);
  check('SpO2 oda havası', p.resp.spo2 * 100, 95, 99, '%');
  check('PaCO2', p.resp.paco2, 36, 44, 'mmHg');
  check('Nabız', p.cv.hr, 66, 78, '/dk');
  check('OAB', p.cv.map, 85, 95, 'mmHg');
  check('pH', S.abg(p).ph, 7.37, 7.44, '');
  check('BIS uyanık', p.cns.bis, 93, 98, '');
})();

console.log('\n== Preoksijenasyon ve apne ==');
function preoxThenApnea(spec, preoxSec) {
  var p = S.createPatient(spec);
  run(p, 120);
  if (preoxSec > 0) { p.resp.airway = 'mask'; p.resp.maskSeal = 1; p.resp.fio2 = 1.0; run(p, preoxSec); }
  var et = p.resp.fetO2;
  S.bolus(p, 'propofol', 2 * (spec.doseKg || spec.kg), 20); S.bolus(p, 'rocuronium', 1.0 * (spec.doseKg || spec.kg), 5);
  var tApnea = null, t90 = null, co2At = {};
  run(p, 1500, function (q) {
    if (tApnea === null && !q.resp.breathing) { tApnea = q.t; co2At.start = q.resp.paco2; }
    if (tApnea !== null) {
      if (q.t - tApnea === 60) co2At.m1 = q.resp.paco2;
      if (q.t - tApnea === 180) co2At.m3 = q.resp.paco2;
      if (t90 === null && q.resp.spo2 < 0.90) { t90 = (q.t - tApnea) / 60; }   // SpO2: yayımlanmış apne süreleri (Benumof, Farmery) pulse oksimetreyle ölçülür; probe gecikmesi (~18 sn) modelde var. SaO2 ölçütü probe gecikmesini yok sayıyordu.
      if (t90 !== null && co2At.m3 != null) return false;
    }
  });
  return { etO2: et, t90: t90, co2: co2At };
}
(function () {
  var a = preoxThenApnea({ sex: 'E', age: 40, kg: 70, cm: 170 }, 180);
  check('3 dk preoksijenasyon sonrası EtO2 (hedef > 0,90)', a.etO2, 0.86, 0.96, '');
  check('Apnede SpO2 %90: sağlıklı 70 kg (Benumof: ~8 dk)', a.t90, 6.0, 9.5, 'dk');
  check('Apnede PaCO2 artışı, ilk dakika (~12 mmHg)', a.co2.m1 - a.co2.start, 10, 14, 'mmHg');
  check('Apnede PaCO2 artışı, 1-3. dakika (~3,4/dk)', (a.co2.m3 - a.co2.m1) / 2, 2.9, 3.9, 'mmHg/dk');
  var b = preoxThenApnea({ sex: 'E', age: 40, kg: 127, cm: 170, doseKg: 80 }, 180);
  check('Apnede SpO2 %90: obez 127 kg (Benumof: ~2,5-3 dk)', b.t90, 2.0, 4.0, 'dk');
  var c = preoxThenApnea({ sex: 'E', age: 40, kg: 70, cm: 170 }, 0);
  check('Apnede SpO2 %90: preoksijenasyonsuz (~1 dk)', c.t90, 0.6, 2.0, 'dk');
})();

console.log('\n== İndüksiyon ==');
function induce(spec, mgKg, sec) {
  var p = S.createPatient(spec); run(p, 120);
  p.resp.airway = 'mask'; p.resp.maskSeal = 1; p.resp.fio2 = 1; run(p, 180);
  var map0 = p.cv.map, tLoc = null, minMap = 999, minBis = 99, peakCe = 0;
  S.bolus(p, 'propofol', mgKg * spec.kg, sec || 20);
  p.resp.mode = 'manual';
  run(p, 600, function (q) {
    if (tLoc === null && !q.cns.conscious) tLoc = q.t - 300;
    if (q.cv.map < minMap) minMap = q.cv.map; if (q.cns.bis < minBis) minBis = q.cns.bis; if (q.pk.propofol.ce > peakCe) peakCe = q.pk.propofol.ce;
  });
  return { tLoc: tLoc, drop: (map0 - minMap) / map0 * 100, minBis: minBis, peakCe: peakCe, minMap: minMap };
}
(function () {
  var a = induce({ sex: 'E', age: 40, kg: 70, cm: 170 }, 2, 20);
  check('Propofol 2 mg/kg: bilinç kaybı', a.tLoc, 15, 70, 'sn');
  check('Propofol 2 mg/kg: en düşük BIS', a.minBis, 20, 55, '');
  check('Propofol 2 mg/kg, 40 yaş: OAB düşüşü (%20-30)', a.drop, 17, 32, '%');
  var b = induce({ sex: 'E', age: 80, kg: 70, cm: 170 }, 2, 20);
  check('Propofol 2 mg/kg, 80 yaş: OAB düşüşü (daha fazla)', b.drop, a.drop + 6, 60, '%');
  var c = induce({ sex: 'E', age: 80, kg: 70, cm: 170 }, 1, 40);
  check('Propofol 1 mg/kg yavaş, 80 yaş: OAB düşüşü (daha az)', c.drop, 8, b.drop - 6, '%');
  var d = induce({ sex: 'E', age: 40, kg: 70, cm: 170, hypovolemiaL: 1.0 }, 2, 20);
  check('Propofol 2 mg/kg, 1 L hipovolemi: en düşük OAB', d.minMap, 25, a.minMap - 8, 'mmHg');
})();

console.log('\n== Roküronyum ==');
function rocCourse(mgKg, spec) {
  var p = S.createPatient(spec || { sex: 'E', age: 40, kg: 70, cm: 170 });
  S.bolus(p, 'rocuronium', mgKg * p.kg, 5);
  var r = { tMax: null, t25: null, tTof90: null, minT1: 1 };
  run(p, 60 * 200, function (q) {
    /* Başlangıç süresi = T1’in ilk kez ≤ %5 olduğu an (etiket "maksimum bloğa süre"). Eski ölçüt T1 minimumunu izliyordu; Ce tepeye çıkana dek
       T1 yavaşça sürünür, bu da ölçütü model hatası gibi gösteriyordu. */
    if (r.tMax === null && q.nmb.t1 <= 0.05) r.tMax = q.t / 60;
    if (q.nmb.t1 < r.minT1) r.minT1 = q.nmb.t1;
    if (r.t25 === null && q.t > 300 && q.nmb.t1 >= 0.25) r.t25 = q.t / 60;
    if (r.tTof90 === null && q.t > 300 && q.nmb.tofr >= 0.9) { r.tTof90 = q.t / 60; return false; }
  });
  return r;
}
(function () {
  var a = rocCourse(0.6);
  check('0,6 mg/kg: en derin blokta T1', a.minT1 * 100, 0, 5, '%');
  check('0,6 mg/kg: T1 ≤ %5’e süre (etiket medyan 1,8 dk; 0,6-13)', a.tMax, 1.0, 4.0, 'dk');
  check('0,6 mg/kg: klinik süre, T1 %25 (etiket medyan 31 dk; 15-85)', a.t25, 24, 45, 'dk');
  check('0,6 mg/kg: TOF oranı 0,9 (kendiliğinden)', a.tTof90, 45, 90, 'dk');
  var b = rocCourse(1.2);
  check('1,2 mg/kg: klinik süre (etiket medyan 67 dk; 38-160)', b.t25, 50, 90, 'dk');
})();

console.log('\n== Geri döndürme ==');
function reversal(rocMgKg, waitUntil, give) {
  var p = std(); S.bolus(p, 'rocuronium', rocMgKg * p.kg, 5);
  var t0 = null, t90 = null;
  run(p, 60 * 240, function (q) {
    if (t0 === null && waitUntil(q)) { give(q); t0 = q.t; }
    if (t0 !== null && q.nmb.tofr >= 0.9) { t90 = (q.t - t0) / 60; return false; }
  });
  return t90;
}
(function () {
  var s2 = reversal(0.6, function (q) { return q.t > 600 && q.nmb.count >= 2; }, function (q) { S.bolus(q, 'sugammadex', 2 * q.kg, 10); });
  check('Sugammadeks 2 mg/kg, T2 dönünce (EMA medyan 1,4 dk; 0,9-5,4)', s2, 0.9, 3.0, 'dk');
  var s4 = reversal(0.6, function (q) { return q.t > 600 && q.nmb.count === 0 && q.nmb.ptc >= 1 && q.nmb.ptc <= 2; }, function (q) { S.bolus(q, 'sugammadex', 4 * q.kg, 10); });
  check('Sugammadeks 4 mg/kg, 1-2 PTC (EMA medyan 2,7 dk; 1,2-16,1)', s4, 1.5, 4.5, 'dk');
  var s16 = reversal(1.2, function (q) { return q.t >= 180; }, function (q) { S.bolus(q, 'sugammadex', 16 * q.kg, 10); });
  check('Sugammadeks 16 mg/kg, 1,2 mg/kg’dan 3 dk sonra (EMA medyan 1,5 dk)', s16, 0.8, 3.0, 'dk');
  var n = reversal(0.6, function (q) { return q.t > 600 && q.nmb.count >= 2; }, function (q) { S.neostigmine(q, 0.05 * q.kg); });
  check('Neostigmin 50 µg/kg, T2 dönünce (EMA medyan 17,6 dk; 3,7-106,9)', n, 8, 28, 'dk');
  var deep = reversal(0.6, function (q) { return q.t >= 300; }, function (q) { S.neostigmine(q, 0.05 * q.kg); });
  var spont = rocCourse(0.6).tTof90 - 5;
  check('Neostigmin derin blokta: kendiliğinden derlenmeye göre kazanç sınırlı', spont - deep, 0, 25, 'dk');
})();
/* Tekrar doz hiçbir aralıkta mevcut geri döndürme etkisini düşürmemeli (31. dk'da ikinci doz T1'i 0,67'den 0,25'e düşürüyordu) */
(function () {
  [29, 31, 40, 60].forEach(function (gap) {
    var p = std(); S.bolus(p, 'rocuronium', 50, 5); run(p, 120);
    S.neostigmine(p, 0.04 * p.kg); run(p, gap * 60);
    var t1Before = p.nmb.t1, minAfter = 9, i;
    S.neostigmine(p, 0.03 * p.kg);
    for (i = 0; i < 60; i++) { S.step(p); if (p.nmb.t1 < minAfter) minAfter = p.nmb.t1; }
    check('Neostigmin tekrar doz ' + gap + ' dk sonra: sonraki 60 sn T1 düşmez', t1Before - minAfter, -1, 0.005, '');
    check('Neostigmin tekrar doz ' + gap + ' dk: toplam ≤ 0,07 mg/kg', p.nmb.neo.mgKg, 0, 0.0700001, 'mg/kg');
  });
})();

console.log('\n== Süksinilkolin ==');
(function () {
  var p = std(); S.bolus(p, 'succinylcholine', 1.0 * p.kg, 5);
  var tOn = null, tOff = null;
  run(p, 1500, function (q) { if (tOn === null && q.nmb.t1 < 0.1) tOn = q.t; if (tOn !== null && tOff === null && q.nmb.t1 > 0.9) { tOff = q.t / 60; return false; } });
  check('1 mg/kg: başlangıç (30-60 sn)', tOn, 25, 70, 'sn');
  check('1 mg/kg: derlenme (~%90 T1, 6-12 dk)', tOff, 6, 12, 'dk');
})();

console.log('\n== Volatil alımı ve mekanik ventilasyon ==');
function volatileRun(agent, dial) {
  var p = std(); run(p, 60);
  S.bolus(p, 'propofol', 140, 20); S.bolus(p, 'rocuronium', 42, 5); run(p, 90);
  p.resp.airway = 'ett'; p.resp.mode = 'vent'; p.resp.fio2 = 0.5; p.vol.agent = agent; p.vol.dial = dial; p.vol.fgf = 6;
  run(p, 30 * 60);
  return p;
}
(function () {
  var s = volatileRun('sevo', 2);
  check('Sevofluran 30 dk: FA/FI (Yasuda: ~0,85)', s.vol.fa / s.vol.fi, 0.78, 0.92, '');
  check('Sevofluran %2, 30 dk: MAC', S.macNow(s), 0.75, 1.05, '');
  check('Sevofluran ~1 MAC: BIS (35-50)', s.cns.bis, 33, 52, '');
  check('Ventilasyon 7 mL/kg × 12: PaCO2', s.resp.paco2, 33, 45, 'mmHg');
  check('EtCO2 - PaCO2 farkı', s.resp.paco2 - s.resp.etco2, 2, 7, 'mmHg');
  check('SpO2 (FiO2 0,5)', s.resp.spo2 * 100, 97, 100, '%');
  check('Sevofluran ~1 MAC: OAB düşüşü (~%20)', (s.tr.map0 - s.cv.map) / s.tr.map0 * 100, 12, 30, '%');
  var m = S.mechanics(s);
  check('Tepe basıncı (normal akciğer)', m.ppeak, 14, 24, 'cmH2O');
  var d = volatileRun('des', 6);
  check('Desfluran 30 dk: FA/FI (Yasuda: ~0,90)', d.vol.fa / d.vol.fi, 0.84, 0.96, '');
  var i = volatileRun('iso', 1.2);
  check('İzofluran 30 dk: FA/FI (Yasuda: ~0,73)', i.vol.fa / i.vol.fi, 0.62, 0.80, '');
})();

console.log('\n== Vazopresör ve kanama ==');
(function () {
  var p = std(); run(p, 60); S.bolus(p, 'propofol', 140, 20); run(p, 150);
  p.resp.airway = 'ett'; p.resp.mode = 'vent'; p.resp.fio2 = 0.5; p.vol.dial = 2; run(p, 900);
  var before = p.cv.map; S.vasoBolus(p, 'ephedrine', 10);
  var peak = 0; run(p, 300, function (q) { if (q.cv.map > peak) peak = q.cv.map; });
  check('Efedrin 10 mg: OAB artışı', peak - before, 6, 22, 'mmHg');
  p.mod.bleedMlMin = 150; run(p, 600);
  check('1500 mL kanama sonrası OAB (belirgin düşük)', p.cv.map, 25, before - 15, 'mmHg');
  check('1500 mL kanama sonrası nabız (taşikardi)', p.cv.hr, 85, 160, '/dk');
  p.mod.bleedMlMin = 0; S.giveFluid(p, 1500); S.giveFluid(p, 0, 'es'); S.giveFluid(p, 0, 'es'); run(p, 300);
  check('Sıvı ve 2 Ü ES sonrası OAB toparlanması', p.cv.map, 50, 110, 'mmHg');
  check('Hemoglobin (dilüsyon sonrası)', S.hb(p), 7.5, 12.5, 'g/dL');
})();

console.log('\n== Ketamin ==');
function ketInduce(spec, drug, mgKg, sec) {
  var p = S.createPatient(spec); run(p, 120);
  p.resp.airway = 'mask'; p.resp.maskSeal = 1; p.resp.fio2 = 1; run(p, 180);
  var map0 = p.cv.map, hr0 = p.cv.hr, t0 = p.t, tLoc = null, tWake = null, mx = 0, mn = 999, hmx = 0, bisMin = 99;
  S.bolus(p, drug, mgKg * spec.kg, sec); p.resp.mode = 'manual';
  run(p, 1200, function (q) {
    if (tLoc === null && !q.cns.conscious) tLoc = q.t - t0;
    if (tLoc !== null && tWake === null && q.cns.conscious) tWake = (q.t - t0) / 60;
    if (q.cv.map > mx) mx = q.cv.map; if (q.cv.map < mn) mn = q.cv.map; if (q.cv.hr > hmx) hmx = q.cv.hr; if (q.cns.bis < bisMin) bisMin = q.cns.bis;
  });
  return { tLoc: tLoc, tWake: tWake, mapMaxRel: mx / map0, mapMinRel: mn / map0, minMap: mn, hrMaxRel: hmx / hr0, bisMin: bisMin };
}
(function () {
  var norm = { sex: 'E', age: 40, kg: 70, cm: 170 };
  var k1 = ketInduce(norm, 'ketamine', 1, 10), k2 = ketInduce(norm, 'ketamine', 2, 10);
  check('Ketamin 1 mg/kg: bilinç kaybı (~30-60 sn; model dolaşım gecikmesini içermez)', k1.tLoc, 10, 60, 'sn');
  check('Ketamin 1 mg/kg: bilinç süresi (5-15 dk)', k1.tWake, 5, 15, 'dk');
  check('Ketamin 2 mg/kg: bilinç süresi (5-15 dk)', k2.tWake, 5, 15, 'dk');
  check('Ketamin 2 mg/kg: normovolemik 40 yaş, OAB düşmez (en düşük/başlangıç)', k2.mapMinRel, 0.97, 2, '');
  check('Ketamin 2 mg/kg: normovolemik 40 yaş, OAB artışı (+%15-35)', k2.mapMaxRel, 1.15, 1.35, '');
  check('Ketamin 2 mg/kg: nabız artışı (+%10-30)', k2.hrMaxRel, 1.10, 1.30, '');
  check('Ketamin: BIS belirgin düşmez (> 85)', k2.bisMin, 85, 100, '');
  var hyp = { sex: 'E', age: 40, kg: 70, cm: 170, hypovolemiaL: 1.2 };
  var hk = ketInduce(hyp, 'ketamine', 1, 10), hp = ketInduce(hyp, 'propofol', 2, 20);
  check('Hipovolemi 1,2 L: ketamin 1 mg/kg en düşük OAB, propofol 2 mg/kg’dan ≥ 15 mmHg yüksek', hk.minMap - hp.minMap, 15, 200, 'mmHg');
  check('Hipovolemi 1,2 L: ketamin 1 mg/kg, OAB çökmez (en düşük/başlangıç)', hk.mapMinRel, 0.85, 2, '');
})();

console.log('\n== Yardımcı: vasoLevel ==');
(function () {
  var p = std(); check('vasoLevel: bolus yokken 0', S.vasoLevel(p, 'adrenaline'), 0, 0, '');
  S.vasoBolus(p, 'adrenaline', 50); run(p, 40);
  check('vasoLevel: adrenalin 50 µg, 40 sn sonra > 0', S.vasoLevel(p, 'adrenaline'), 0.2, 1.5, '');
  run(p, 1200); check('vasoLevel: 20 dk sonra ~0', S.vasoLevel(p, 'adrenaline'), 0, 0.02, '');
})();

console.log('\n' + (total - fails) + ' / ' + total + ' test geçti.');
process.exit(fails ? 1 : 0);
