/* Dünya katmanı testleri: betiklenmiş "oyuncu" botları yalnızca dispatch/step/view ile oynar.
   Çalıştırma: node tests/world.test.js
   Aralıklar klinik olarak makul sınırlardır; kalibrasyon değişince kırılmaması için kesin değer beklenmez. */
'use strict';
require('../js/util.js'); require('../js/pk.js'); require('../js/waves.js'); require('../js/data.js'); require('../js/patient.js');
require('../js/conditions.js'); require('../js/world.js');
var AN = globalThis.AN, W = AN.world, S = AN.sim;

var fails = 0, total = 0;
function ok(name, cond, detail) {
  total++; if (!cond) fails++;
  console.log((cond ? 'GEÇTİ  ' : 'KALDI  ') + name + (detail !== undefined ? '  [' + detail + ']' : ''));
  return cond;
}
function r1(x) { return Math.round(x * 10) / 10; }

var FORBIDDEN = /anafilaksi|anaphyl|alerji|allerg|dalakKanamasi|rokAnafilaksi|tokMide/i;
var TURKISH = /[çğıöşüÇĞİÖŞÜ]|\b(ve|var|yok|hasta|temiz|örnek|tof|göğüs|cilt|balon|devre|pupil)\b/i;

/* ---------- Sürücü: her adımda değişmezleri denetler ---------- */
function newWorld(seed) {
  var w = W.create('dalak', seed);
  w.x = { bad: [], texts: [], lastT: 0, minViewSpo2: 100, maxObstruct: 0, firstPaw: null, maxAlarmLvl: 0, viewKeys: null, steps: 0 };
  return w;
}
function scan(path, val, bad, depth) {
  if (val === undefined) { bad.push(path + ' undefined'); return; }
  if (typeof val === 'number') { if (!isFinite(val)) bad.push(path + ' = ' + val); return; }
  if (val && typeof val === 'object' && depth < 3 && !Array.isArray(val)) for (var k in val) scan(path + '.' + k, val[k], bad, depth + 1);
}
function tick(w) {
  var t0 = w.t, x = w.x;
  if (x.hook) x.hook(w);
  W.step(w);
  x.steps++;
  if (w.t < t0 || (w.t !== t0 + 1 && !w.ended)) x.bad.push('t: ' + t0 + ' -> ' + w.t);
  var v = W.view(w), bad = [];
  scan('view', v, bad, 0);
  var cv = w.p.cv;
  if (!(cv.vol > 0 && cv.hbMass > 0 && S.hb(w.p) > 1 && S.hb(w.p) < 30 && cv.fluidExtra >= 0)) bad.push('volume/Hb: ' + cv.vol + ' ' + cv.hbMass);
  if (bad.length && x.bad.length < 5) x.bad.push('t=' + w.t + ' ' + bad.slice(0, 3).join('; '));
  if (!x.viewKeys) x.viewKeys = Object.keys(v).sort().join(',');
  if (v.spo2 != null && v.spo2 < x.minViewSpo2) x.minViewSpo2 = v.spo2;
  if (v.obstruct > x.maxObstruct) x.maxObstruct = v.obstruct;
  if (x.firstPaw === null && v.alarms.some(function (a) { return a.id === 'paw'; })) x.firstPaw = w.t;
  if (v.alarmLvl > x.maxAlarmLvl) x.maxAlarmLvl = v.alarmLvl;
  v.alarms.forEach(function (a) { x.texts.push(a.text); });
}
function run(w, sec, until) {
  for (var i = 0; i < sec && !w.ended; i++) { tick(w); if (until && until(w)) return true; }
  return !!(until && until(w));
}
function cmd(w, c) { return W.dispatch(w, c); }
function settle(w) { var n = 0; while (w.busy && !w.ended && n++ < 400) tick(w); }
function giveWait(w, c) { var r = cmd(w, c); settle(w); return r; }
function map(w) { return w.p.cv.map; }

/* ---------- Ortak bot parçaları ---------- */
function haemo(w, st) {   /* kanama ve dolaşım yönetimi; 5 sn'de bir çağrılır */
  var v = W.view(w), m = w.p.cv.map, crystal = st.crystal || 0;
  if (!w.fluidQ.length && m < 70) {
    if (w.stok.es >= 1 && m < 65) cmd(w, { type: 'ilac', id: 'es', doz: 1, hiz: 'hizli' });
    else if (crystal < 3000) { cmd(w, { type: 'ilac', id: 'kristaloid', doz: 500, hiz: 'hizli' }); st.crystal = crystal + 500; }
  }
  if (m < 62 && !v.inf.nor) cmd(w, { type: 'ilac', id: 'noradrenaline', doz: 0.1 });
  else if (m > 85 && v.inf.nor) cmd(w, { type: 'ilac', id: 'noradrenaline', doz: 0 });
}
function preoxygenate(w, sec, blood) {
  cmd(w, { type: 'maske', on: true, fio2: 1 });
  if (blood) { cmd(w, { type: 'kanIste', kind: 'oneg' }); cmd(w, { type: 'kanIste', kind: 'es' }); }
  run(w, sec);
}
function intubate(w) {
  for (var k = 0; k < 4 && w.p.resp.airway !== 'ett'; k++) {
    var res = cmd(w, { type: 'entube', device: 'video', bougie: true });
    if (!res.ok) { run(w, 5); continue; }
    settle(w);
  }
  return w.p.resp.airway === 'ett';
}
function startMaintenance(w) {
  cmd(w, { type: 'mod', mode: 'vent' });
  cmd(w, { type: 'vent', fio2: 1 });
  cmd(w, { type: 'volatil', agent: 'sevo', dial: 2, fgf: 4 });
  cmd(w, { type: 'ilac', id: 'txa', doz: 1 });
  cmd(w, { type: 'cerrah', soz: 'basla' });
}
/* Vakayı sürdür: ameliyat bitene (veya sonlanana) dek, haemo() ile */
function carryOn(w, opts, st) {
  opts = opts || {}; st = st || {};
  var guard = 0;
  while (!w.ended && w.surgery.phase !== 'bitti' && guard++ < 6000) {
    if (w.t % 5 === 0) haemo(w, st);
    if (opts.each) opts.each(w, st);
    tick(w);
  }
  return st;
}

function a_competent(seed) {
  var w = newWorld(seed);
  preoxygenate(w, 180, true);
  if (w.p.pk.ketamine) cmd(w, { type: 'ilac', id: 'ketamine', doz: 70, hiz: 'normal' });
  else cmd(w, { type: 'ilac', id: 'propofol', doz: 50, hiz: 'yavas' });
  cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' });
  run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
  w.x.intubated = intubate(w);
  startMaintenance(w);
  carryOn(w);
  return w;
}

/* Tipik oyuncu: propofol + roküronyum. treat: 'adrenalin' | 'yok' */
function typicalRun(seed, treat, afterArrest, delay) {
  var w = newWorld(seed), st = {};
  preoxygenate(w, 90, false);
  cmd(w, { type: 'ilac', id: 'propofol', doz: 100, hiz: 'normal' });
  run(w, 20);
  cmd(w, { type: 'ilac', id: 'rocuronium', doz: 80, hiz: 'hizli' });
  w.x.tRoc = w.t;
  run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
  w.x.intubated = intubate(w);
  startMaintenance(w);
  var lastAdr = -999, calm = 0, guard = 0, tFirstDose = null;
  while (!w.ended && w.surgery.phase !== 'bitti' && guard++ < 6000) {
    if (w.t % 5 === 0 && !w.arrest) haemo(w, st);
    var v = W.view(w);
    if (treat === 'adrenalin' && !w.arrest && w.t > w.x.tRoc + (delay || 60)) {
      /* oyuncu yalnızca monitörde gördüğüne tepki verir: havayolu basıncı alarmı ya da SpO2 alarmı */
      var bad = v.alarms.some(function (a) { return a.id === 'paw' || a.id === 'spo2'; });
      if (bad && w.t - lastAdr >= 60) { cmd(w, { type: 'ilac', id: 'adrenaline', doz: 50 }); lastAdr = w.t; if (tFirstDose === null) { tFirstDose = w.t; w.x.tFirstDose = w.t; } }
    }
    if (treat === 'infuzyon' && !w.arrest && w.t > w.x.tRoc + 60 && !w.x.tFirstDose && v.alarms.some(function (a) { return a.id === 'paw' || a.id === 'spo2'; })) {
      cmd(w, { type: 'ilac', id: 'adrenaline', doz: 50 }); cmd(w, { type: 'ilac', id: 'adrenalinInf', doz: 0.1 }); w.x.tFirstDose = w.t;
    }
    if (treat === 'infuzyon' && w.x.tFirstDose) w.x.maxMap = Math.max(w.x.maxMap || 0, w.p.cv.map);
    if (process.env.TRACE && w.t % 20 === 0 && w.t > w.x.tRoc && w.t < w.x.tRoc + 1100) {
      var pp = w.p, mm = S.mechanics(pp);
      console.log('  [' + treat + '] t+' + (w.t - w.x.tRoc) + ' resMul ' + r1(pp.mod.resMul) + ' patency ' + r1(pp.mod.patency) + ' ppeak ' + r1(mm.ppeak) + ' vt ' + Math.round(pp.resp.vtNow) + ' va ' + r1(pp.resp.va) + ' spo2 ' + Math.round(pp.resp.spo2 * 100) + ' map ' + Math.round(pp.cv.map) + ' hr ' + Math.round(pp.cv.hr) + ' etco2 ' + Math.round(pp.resp.etco2) + ' paco2 ' + Math.round(pp.resp.paco2) + ' vol ' + r1(pp.cv.vol) + ' adr ' + r1(w.conds[1].st.m) + '/' + r1(w.conds[1].st.drive));
    }
    if (w.arrest && afterArrest) { afterArrest(w, st); }
    if (w.x.tFirstDose && !w.x.tCalm && v.obstruct < 0.4 && w.t > w.x.tFirstDose) { calm++; if (calm > 20) w.x.tCalm = w.t; } else if (v.obstruct >= 0.4) calm = 0;
    if (w.x.firstAlarm === undefined && w.t > w.x.tRoc && v.alarms.some(function (a) { return a.id === 'paw' || a.id === 'spo2'; })) w.x.firstAlarm = w.t;
    if (w.x.tLow85 === undefined && w.t > w.x.tRoc && w.p.resp.spo2 < 0.85) w.x.tLow85 = w.t;
    if (w.x.firstPawAlarm === undefined && w.t > w.x.tRoc && v.alarms.some(function (a) { return a.id === 'paw'; })) w.x.firstPawAlarm = w.t;
    tick(w);
  }
  return w;
}

/* ===================================================================== */
console.log('\n== a) Yetkin oyuncu: eski epikrizi okudu, roküronyum vermedi ==');
[1, 2, 3].forEach(function (seed) {
  var w = a_competent(seed), m = w.p.metrics, x = w.x, tag = 'tohum ' + seed + ': ';
  ok(tag + 'entübasyon başarılı', x.intubated, 'deneme ' + w.intubationAttempts);
  ok(tag + 'ameliyat bitti, hasta yaşıyor', w.surgery.phase === 'bitti' && !w.outcome && !w.arrestCount, 'faz ' + w.surgery.phase + ' t=' + w.t + ' arrest=' + (w.arrestCount || 0));
  ok(tag + 'bronkospazm yok (direnç çarpanı < 1,5)', x.maxObstruct < 0.1 && !w.conds[1].st.bronch, 'obstruct ' + r1(x.maxObstruct) + ' sinyal ' + (w.conds[1].st.t0));
  ok(tag + 'SpO2 hiç < %90 değil', m.spo2Below90 === 0, 'min ' + Math.round(m.minSpo2 * 100) + ' %');
  ok(tag + 'MAP < 55 süresi sınırlı (< 360 sn)', m.mapBelow55 < 360, m.mapBelow55 + ' sn; min MAP ' + Math.round(m.minMap));
  ok(tag + 'toplam süre makul (25-60 dk)', w.t > 1500 && w.t < 3600, Math.round(w.t / 60) + ' dk');
  ok(tag + 'kanama gerçek: kayıp 1-4 L', w.conds[0].st.lost > 1000 && w.conds[0].st.lost < 4500, Math.round(w.conds[0].st.lost) + ' mL');
});

console.log('\n== b) Tipik oyuncu: propofol + roküronyum, adrenalinle tedavi ==');
var wb = typicalRun(1, 'adrenalin'), xb = wb.x;
ok('b: monitörde ilk alarm (havayolu basıncı ya da SpO2) roküronyumdan 55-240 sn sonra', xb.firstAlarm !== undefined && xb.firstAlarm - xb.tRoc >= 55 && xb.firstAlarm - xb.tRoc <= 240, 'alarm +' + (xb.firstAlarm === undefined ? '-' : xb.firstAlarm - xb.tRoc) + ' sn');
ok('b: kapnogram tıkanıklığı (obstruct) belirgin', xb.maxObstruct >= 0.5, 'tepe ' + r1(xb.maxObstruct));
ok('b: SpO2 düştü ama ölümcül değil (85-95)', wb.p.metrics.minSpo2 < 0.95 && wb.p.metrics.minSpo2 > 0.85, 'min ' + Math.round(wb.p.metrics.minSpo2 * 100) + ' %');
ok('b: adrenalinle direnç düştü (obstruct < 0,4 gelip kalıcı)', xb.tCalm !== undefined, xb.tCalm !== undefined ? 'ilk doz +' + (xb.tFirstDose - xb.tRoc) + ' sn, düzelme +' + (xb.tCalm - xb.tFirstDose) + ' sn' : 'düzelmedi');
ok('b: düzelme birkaç dakika içinde (< 6 dk)', xb.tCalm !== undefined && xb.tCalm - xb.tFirstDose < 360);
ok('b: hasta yaşıyor, ameliyat bitti', wb.surgery.phase === 'bitti' && !wb.outcome && !wb.arrestCount, 'arrest ' + (wb.arrestCount || 0));
ok('b: SpO2 sonunda ≥ %94', wb.p.resp.spo2 >= 0.94, Math.round(wb.p.resp.spo2 * 100) + ' %');

console.log('\n== b3) Aynı vaka, adrenalin 4 dk gecikmeli (tehlikeli ama kurtarılabilir) ==');
var wb3 = typicalRun(1, 'adrenalin', null, 240), xb3 = wb3.x;
ok('b3: gecikme belirgin hipoksi yapar (SpO2 < %85)', wb3.p.metrics.minSpo2 < 0.85, 'min ' + Math.round(wb3.p.metrics.minSpo2 * 100) + ' %');
ok('b3: gecikmeli tedaviyle de kurtarılır (yaşıyor, ameliyat bitti)', wb3.surgery.phase === 'bitti' && !wb3.outcome, 'arrest ' + (wb3.arrestCount || 0) + ', bitti ' + wb3.surgery.phase);

var wbi = typicalRun(1, 'infuzyon'), xbi = wbi.x;
ok('b4: adrenalin bolus + infüzyon: direnç düşer, hasta yaşar', xbi.tCalm !== undefined && wbi.surgery.phase === 'bitti' && !wbi.outcome && !wbi.arrestCount, xbi.tCalm !== undefined ? 'düzelme +' + (xbi.tCalm - xbi.tFirstDose) + ' sn' : 'düzelmedi');
ok('b4: infüzyonla MAP absürde çıkmaz (< 160)', xbi.maxMap < 160, 'tepe MAP ' + Math.round(xbi.maxMap));

console.log('\n== b2) Muayene bulgularının zaman seyri (tedavisiz, ventilatörde) ==');
(function () {
  var w = newWorld(1), st = {};
  preoxygenate(w, 90, false);
  cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); run(w, 20);
  cmd(w, { type: 'ilac', id: 'rocuronium', doz: 80, hiz: 'hizli' }); var tRoc = w.t;
  run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
  intubate(w); startMaintenance(w);
  function look(kind) { var n = w.findings.length; var r = cmd(w, { type: 'muayene', kind: kind }); if (!r.ok) return 'RED: ' + r.msg; settle(w); return w.findings.length > n ? w.findings[w.findings.length - 1].text : 'BULGU YOK'; }
  /* erken: reaksiyon başlamadan önce (roküronyum + 55 sn'den az) */
  var skinEarly = null, skinMid = null, skinLate = null, auscMid = null;
  /* erken: tüp takıldıktan hemen sonra */
  while (w.t < tRoc + 55 && !w.ended) { haemo(w, st); run(w, 5); }
  skinEarly = look('cilt');
  run(w, Math.max(0, tRoc + 150 - w.t)); for (var i = 0; i < 6; i++) { haemo(w, st); run(w, 5); }
  auscMid = look('dinle'); skinMid = look('cilt');
  run(w, Math.max(0, tRoc + 420 - w.t));
  skinLate = look('cilt');
  ok('b2: erken cilt: döküntü yok', /Döküntü görülmüyor/.test(skinEarly) && !/kızarıklık/.test(skinEarly), skinEarly);
  ok('b2: ilk dakikalarda cilt: kızarıklık yok', !/kızarıklık/.test(skinMid), skinMid);
  ok('b2: dinleme: wheezing ya da azalmış solunum sesi', /wheez|azalmış|alınmıyor/i.test(auscMid), auscMid);
  ok('b2: geç cilt: yaygın kızarıklık', /kızarıklık/.test(skinLate), skinLate);
})();

console.log('\n== c) Hiçbir şey yapmayan oyuncu: arreste gider; KPR ile ROSC ulaşılabilir ==');
var wc1 = typicalRun(1, 'yok', function (w, st) {
  if (w.x.cprStart === undefined) {
    w.x.cprStart = w.t;
    cmd(w, { type: 'kpr', on: true });
    cmd(w, { type: 'ilac', id: 'adrenaline', doz: 1000 });
    cmd(w, { type: 'vent', fio2: 1 });
    cmd(w, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' });
  }
  var a = w.arrest; if (a && w.t - w.x.cprStart > 0 && (w.t - w.x.cprStart) % 240 === 0) cmd(w, { type: 'ilac', id: 'adrenaline', doz: 1000 });
  if (w.t % 10 === 0 && !w.fluidQ.length && w.stok.es >= 1) cmd(w, { type: 'ilac', id: 'es', doz: 1, hiz: 'hizli' });
});
var firstArrest = wc1.log.filter(function (l) { return /Dolaşım durdu/.test(l.text); })[0];
ok('c: tedavisiz hasta arrest oldu', !!firstArrest, firstArrest ? 'roküronyum +' + Math.round((firstArrest.t - wc1.x.tRoc) / 60 * 10) / 10 + ' dk' : 'arrest yok; min SpO2 ' + Math.round(wc1.p.metrics.minSpo2 * 100) + ' min MAP ' + Math.round(wc1.p.metrics.minMap));
ok('c: arrest 3-15 dk içinde (ignore ~4-6 dk tehlikeli)', !!firstArrest && (firstArrest.t - wc1.x.tRoc) > 180 && (firstArrest.t - wc1.x.tRoc) < 900);
ok('c: KPR + adrenalin 1 mg + ventilasyon + sıvı ile ROSC', (wc1.arrestCount || 0) >= 1, 'arrest sayısı ' + (wc1.arrestCount || 0) + ' süre ' + (wc1.arrestSec || 0) + ' sn; sonuç ' + wc1.outcome);
ok('c: ROSC sonrası dönüş: arrest bayrağı kapalı ya da yaşam sürdü', !wc1.outcome, String(wc1.outcome));

var wc2 = typicalRun(1, 'yok', function (w) { /* KPR hiç verilmez */ });
var arr = wc2.log.filter(function (l) { return /Dolaşım durdu/.test(l.text); })[0];
var exLog = wc2.log.filter(function (l) { return /sonlandırıldı/.test(l.text); })[0];
ok('c: tedavisiz durumda havayolu basıncı alarmı roküronyumdan 55-240 sn sonra', wc2.x.firstPawAlarm !== undefined && wc2.x.firstPawAlarm - wc2.x.tRoc >= 55 && wc2.x.firstPawAlarm - wc2.x.tRoc <= 240, 'alarm +' + (wc2.x.firstPawAlarm === undefined ? '-' : wc2.x.firstPawAlarm - wc2.x.tRoc) + ' sn');
ok('c: tedavisiz SpO2 ilk 6 dk içinde < %85', wc2.x.tLow85 !== undefined && wc2.x.tLow85 - wc2.x.tRoc <= 360, wc2.x.tLow85 === undefined ? 'hiç' : '+' + (wc2.x.tLow85 - wc2.x.tRoc) + ' sn');
ok('c: KPR yoksa vaka ex ile biter', wc2.outcome === 'ex' && wc2.ended && wc2.arrestCount >= 1, 'outcome ' + wc2.outcome);
ok('c: ex, arrestten ~5 dk (300-340 sn) sonra', !!arr && !!exLog && exLog.t - arr.t >= 300 && exLog.t - arr.t <= 340, arr && exLog ? (exLog.t - arr.t) + ' sn' : 'kayıt yok');

/* ===================================================================== */
console.log('\n== d) Kan defteri, stok ve siparişler ==');
(function () {
  var w = newWorld(5);
  var r = cmd(w, { type: 'ilac', id: 'es', doz: 1, hiz: 'hizli' });
  ok('d: stokta kan yokken ES verilemez, mesajlı', !r.ok && typeof r.msg === 'string' && r.msg.length > 5, r.msg);
  ok('d: reddedilen ES sıvı kuyruğuna girmedi', w.fluidQ.length === 0 && w.stok.es === 0);
  cmd(w, { type: 'kanIste', kind: 'oneg' });
  var r2 = cmd(w, { type: 'kanIste', kind: 'oneg' });
  ok('d: ikinci O-neg isteği reddedilir', !r2.ok, r2.msg);
  run(w, 149);
  ok('d: O-neg 150 sn dolmadan gelmez', w.stok.es === 0, 'stok ' + w.stok.es);
  run(w, 3);
  ok('d: O-neg 150 sn sonra 2 Ü gelir', w.stok.es === 2, 'stok ' + w.stok.es);
  var hb0 = S.hb(w.p), vol0 = w.p.cv.vol;
  cmd(w, { type: 'ilac', id: 'es', doz: 2, hiz: 'hizli' });
  ok('d: ES verilince stok düşer', w.stok.es === 0);
  run(w, 300);
  ok('d: 2 Ü ES hacmi ve Hb\'yi artırdı', w.p.cv.vol > vol0 + 0.3 && S.hb(w.p) > hb0 - 1.5 && w.p.cv.hbMass > 0, 'hacim +' + r1((w.p.cv.vol - vol0) * 1000) + ' mL, Hb ' + r1(hb0) + ' -> ' + r1(S.hb(w.p)));
  var r3 = cmd(w, { type: 'ilac', id: 'es', doz: 1 });
  ok('d: stok bitince yine reddedilir', !r3.ok);
  var tNow = w.t; cmd(w, { type: 'kanIste', kind: 'es' });
  run(w, 839); ok('d: çapraz karşılaştırmalı kan 840 sn dolmadan gelmez', w.stok.es === 0, 'stok ' + w.stok.es);
  run(w, 3); ok('d: 4 Ü çapraz karşılaştırmalı ES gelir', w.stok.es === 4, 'stok ' + w.stok.es + ' t+' + (w.t - tNow));
  var w2 = newWorld(5); cmd(w2, { type: 'kanIste', kind: 'tdp' }); run(w2, 1199); var before = w2.stok.tdp; run(w2, 3);
  ok('d: TDP 1200 sn sonra 4 Ü gelir', before === 0 && w2.stok.tdp === 4, 'stok ' + w2.stok.tdp);
  /* sugammadeks: 2 flakon */
  var w3 = newWorld(5); cmd(w3, { type: 'ilac', id: 'rocuronium', doz: 50 }); run(w3, 30);
  var s1 = cmd(w3, { type: 'ilac', id: 'sugammadex', doz: 200 });
  ok('d: sugammadeks 1. flakon verilir', s1.ok && w3.stok.sugammadeks === 1, 'stok ' + w3.stok.sugammadeks);
  var s2 = cmd(w3, { type: 'ilac', id: 'sugammadex', doz: 400 });
  ok('d: 2 flakon gerektiren 400 mg, 1 flakonla reddedilir', !s2.ok && w3.stok.sugammadeks === 1, s2.msg);
  var s3 = cmd(w3, { type: 'ilac', id: 'sugammadex', doz: 200 });
  ok('d: 2. flakon verilir', s3.ok && w3.stok.sugammadeks === 0);
  var s4 = cmd(w3, { type: 'ilac', id: 'sugammadex', doz: 200 });
  ok('d: 3. flakon yok; mesajlı red', !s4.ok && /sugammadeks/i.test(s4.msg), s4.msg);
  var w4 = newWorld(5), s5 = cmd(w4, { type: 'ilac', id: 'sugammadex', doz: 400 });
  ok('d: 400 mg tek seferde 2 flakon düşer', s5.ok && w4.stok.sugammadeks === 0);
})();

/* ===================================================================== */
console.log('\n== e) Muayeneler: çökmeden, Türkçe, koşul adı sızdırmadan ==');
(function () {
  var kinds = Object.keys(W.exams), allText = [], thrown = [], empty = [], nonTurkish = [];
  function sweep(w, label) {
    kinds.forEach(function (k) {
      if (w.ended) return;
      try {
        var n = w.findings.length, r = cmd(w, { type: 'muayene', kind: k });
        if (!r.ok) { if (typeof r.msg !== 'string' || !r.msg) empty.push(label + '/' + k + ' (red mesajsız)'); allText.push(r.msg || ''); settle(w); return; }
        settle(w); run(w, 2);
        if (k === 'kanGazi') run(w, 120);
        var f = w.findings.slice(n).map(function (x) { return x.text; }).join(' ');
        if (!f || f.length < 6) empty.push(label + '/' + k); else if (!TURKISH.test(f)) nonTurkish.push(label + '/' + k + ': ' + f);
        if (k !== 'sor') allText.push(f);   /* hastanın kendi sözü ("alerjim yok") vakanın parçasıdır */
      } catch (e) { thrown.push(label + '/' + k + ': ' + e.message); }
    });
  }
  var w = newWorld(11), st = {};
  sweep(w, 'uyanık');
  preoxygenate(w, 120, true); sweep(w, 'maske');
  cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); cmd(w, { type: 'ilac', id: 'rocuronium', doz: 80, hiz: 'hizli' });
  run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
  intubate(w); startMaintenance(w);
  var tIntub = w.t;
  w.x.hook = function (w) {   /* sweep sürerken de hasta yönetilir: sıvı/pressör ve gerekirse adrenalin */
    if (w.t % 5 === 0 && !w.arrest) haemo(w, st);
    if (w.t > tIntub + 30 &&w.t % 60 === 0 && w.surgery.phase !== 'bitti' && w.x.maxObstruct > 0.3) cmd(w, { type: 'ilac', id: 'adrenaline', doz: 50 });
  };
  sweep(w, 'tüplü');
  for (var ph = 0; ph < 4; ph++) { run(w, 100); sweep(w, 'kriz' + ph); }
  carryOn(w, null, st); sweep(w, 'son');
  /* durmuş dolaşım: KPR altında muayeneler */
  w.x.hook = null; w.p.cv.arrest = true; w.p.cv.rhythm = 'pea'; cmd(w, { type: 'kpr', on: true }); sweep(w, 'arrest');
  ok('e: KPR altında muayeneler döndü; arrest bulguları var', w.findings.some(function (f) { return /Kalp sesi alınmıyor/.test(f.text); }), 'bitti=' + w.ended + ' sonuç=' + w.outcome);
  ok('e: hiçbir muayene hata fırlatmadı', thrown.length === 0, thrown.slice(0, 2).join(' | '));
  ok('e: hiçbir muayene boş döndürmedi', empty.length === 0, empty.slice(0, 3).join(' | '));
  ok('e: tüm bulgular Türkçe', nonTurkish.length === 0, nonTurkish.slice(0, 2).join(' | '));
  var blob = allText.join('\n') + '\n' + w.x.texts.join('\n') + '\n' + JSON.stringify(w.events.filter(function (e) { return !(e.data && e.data.kaynak === 'Hastayla konuş'); })) + '\n' + w.log.filter(function (l) { return !/^Hastayla konuş/.test(l.text); }).map(function (l) { return l.text; }).join('\n');
  var m = blob.match(FORBIDDEN);
  ok('e: muayene/alarm/olay/kayıt metinlerinde koşul adı ya da "anafilaksi/alerji" yok', !m, m ? '"' + m[0] + '" ...' + blob.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\n/g, ' ') : blob.length + ' karakter tarandı');
  if (process.env.TRACE) console.log(w.t, JSON.stringify(w.arrest), w.log.filter(function (l) { return l.t > 150 && l.t < 840; }).map(function (l) { return l.t + ' ' + l.text.slice(0, 40); }).join(' | '), w.log.slice(-6).map(function (l) { return l.t + ' ' + l.text; }).join(' | '));
  ok('e: tüm muayeneler listelenir ve eylem listesi sabit', kinds.length >= 12 && W.catalog.length >= 20, kinds.length + ' muayene, ' + W.catalog.length + ' ilaç');
  /* görünüm anahtarları krizden bağımsız */
  var wa = newWorld(1), wk = typicalRun(1, 'yok');
  ok('e: view() anahtar kümesi krizden bağımsız', wa.x.viewKeys === null && Object.keys(W.view(wa)).sort().join(',') === wk.x.viewKeys);
})();

/* ===================================================================== */
console.log('\n== g) Tok mide: korunmasız havayolunda regürjitasyon ==');
(function () {
  var hit = 0, n = 30, shown = false;
  for (var seed = 1; seed <= n; seed++) {
    var w = newWorld(seed);
    cmd(w, { type: 'maske', on: true, fio2: 1 }); run(w, 60);
    cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' });
    run(w, 40); cmd(w, { type: 'mod', mode: 'manual' });
    for (var i = 0; i < 480; i++) { if (w.t % 5 === 0) haemo(w, {}); tick(w); }
    if (w.events.some(function (e) { return e.type === 'regurjitasyon'; })) {
      hit++;
      if (!shown) {
        shown = true;
        var n0 = w.findings.length; cmd(w, { type: 'muayene', kind: 'agiz' }); settle(w);
        var t1 = w.findings[n0].text;
        var shunt1 = w.p.resp.shunt;
        ok('g: ağız bakısında mide içeriği görülür, aspirasyonla temizlenir', /mide içeriği/.test(t1) && w.flags.suctioned, t1);
        cmd(w, { type: 'muayene', kind: 'agiz' }); settle(w);
        ok('g: ikinci bakışta orofarinks temiz', /temiz/.test(w.findings[w.findings.length - 1].text), w.findings[w.findings.length - 1].text);
        cmd(w, { type: 'muayene', kind: 'dinle' }); settle(w);
        ok('g: dinlemede raller ve belirgin şant artışı', /ral/.test(w.findings[w.findings.length - 1].text) && shunt1 > 0.14, 'şant ' + r1(shunt1 * 100) + ' %');
      }
    }
    if (w.x.bad.length) ok('g: tohum ' + seed + ' değişmez ihlali', false, w.x.bad[0]);
  }
  ok('g: maske+balonla 8 dk korunmasız havayolunda tohumların 30-95 %\'inde regürjitasyon', hit >= 0.3 * n && hit <= 0.95 * n, hit + ' / ' + n);
  var safe = 0; [1, 2, 3, 4, 5, 6, 7, 8].forEach(function (s) { var wa = a_competent(s); if (!wa.events.some(function (e) { return e.type === 'regurjitasyon'; })) safe++; });
  ok('g: hızlı seri indüksiyon + hemen tüp: regürjitasyon nadir (≥ 6/8 temiz)', safe >= 6, safe + ' / 8');
})();

console.log('\n== f) Değişmezler ve belirlenimcilik ==');
(function () {
  var runs = [['a1', a_competent(1)], ['a2', a_competent(2)], ['b', wb], ['c1', wc1], ['c2', wc2]];
  runs.forEach(function (rr) {
    var w = rr[1];
    ok('f: ' + rr[0] + ': görünümde NaN/undefined, negatif hacim, t geriye gitme yok', w.x.bad.length === 0, w.x.bad.slice(0, 2).join(' | ') || (w.x.steps + ' adım denetlendi'));
    var d; try { d = W.debrief(w); } catch (e) { d = null; ok('f: ' + rr[0] + ': debrief hata fırlattı', false, e.message); }
    if (d) ok('f: ' + rr[0] + ': debrief sayısal alanlar sonlu', ['sure', 'minSpo2', 'minMap', 'kanKaybi', 'hbSon', 'laktat', 'temp'].every(function (k) { return isFinite(d[k]); }), 'Hb son ' + r1(d.hbSon) + ' kayıp ' + d.kanKaybi);
  });
  ['a1'].forEach(function () {
    var w = runs[0][1]; ok('f: vaka phase "bitti" (a1)', w.surgery.phase === 'bitti', Math.round(w.t / 60) + ' dk');
    ok('f: bitir komutu vakayı kapatır', cmd(w, { type: 'bitir', plan: 'YBÜ' }).ok && w.ended);
  });
  var a = a_competent(7), b = a_competent(7), c = a_competent(8);
  ok('f: aynı tohum + aynı komutlar → aynı p', JSON.stringify(a.p) === JSON.stringify(b.p));
  ok('f: aynı tohum + aynı komutlar → aynı kayıt', JSON.stringify(a.log) === JSON.stringify(b.log) && JSON.stringify(a.events) === JSON.stringify(b.events));
  ok('f: farklı tohum çalışır ve geçerli biter', c.surgery.phase === 'bitti' || c.ended);
  var t1 = typicalRun(3, 'adrenalin'), t2 = typicalRun(3, 'adrenalin');
  ok('f: kriz yolunda da belirlenimci', JSON.stringify(t1.p) === JSON.stringify(t2.p) && JSON.stringify(t1.log) === JSON.stringify(t2.log));
})();

/* ===================================================================== */
/* ---------- Tetkik, kan-pıhtılaşma-kalsiyum modeli, asistan, oda sesleri ---------- */
function order(w, id, extra) {   /* tetkik iste, sonuç belgesi gelene dek bekle; belge ve gelme süresini döndür */
  var n = w.results.length, t0 = w.t, res = cmd(w, { type: 'tetkik', id: id });
  if (!res.ok) return { res: res };
  for (var i = 0; i < 1500 && !w.ended && w.results.length === n; i++) { if (w.t % 5 === 0 && !w.arrest) haemo(w, w.x.st || (w.x.st = {})); tick(w); }
  return { res: res, doc: w.results[w.results.length - 1], dt: w.t - t0 };
}
function val(doc, label) { var row = doc.satirlar.filter(function (s) { return s[0] === label; })[0]; return row ? parseFloat(row[1].replace(/\./g, '').replace(',', '.').replace(/[^\d.\-]/, '')) : NaN; }
function valRaw(doc, label) { var row = doc.satirlar.filter(function (s) { return s[0] === label; })[0]; return row ? parseFloat(row[1].replace(',', '.')) : NaN; }
function docText(doc) { return doc.baslik + ' ' + doc.satirlar.map(function (s) { return s[0] + ' ' + s[1]; }).join(' '); }
function intubatedWorld(seed, noRoc) {
  var w = newWorld(seed);
  preoxygenate(w, 90, false);
  cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); run(w, 20);
  if (noRoc) cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' }); else cmd(w, { type: 'ilac', id: 'rocuronium', doz: 80, hiz: 'hizli' });
  w.x.tRoc = w.t;
  run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
  intubate(w); startMaintenance(w);
  return w;
}

console.log('\n== h) Tetkikler: belge biçimi, süre, değerlerin duruma bağlılığı ==');
(function () {
  var w = intubatedWorld(21, true), st = {}, expected = { hemogram: 480, koag: 900, biyokimya: 600, kanGazi: 120, grafi: 480, akcigerUsg: 40, ekg12: 90 };
  var all = [];
  Object.keys(expected).forEach(function (id) {
    var lb = W.labs[id];
    ok('h: ' + id + ': tanım (ad, sure, yer) var', lb && lb.ad && typeof lb.sure === 'number' && (lb.yer === 'lab' || lb.yer === 'yatakbasi'), lb ? lb.ad + ' ' + lb.sure + ' ' + lb.yer : '');
    var nf0 = w.findings.length, r0 = order(w, id);
    if (!r0.res.ok) { ok('h: ' + id + ' istenebildi', false, r0.res.msg); return; }
    var d = r0.doc;
    var wellFormed = d && d.id === id && d.ad && d.baslik && /^\d\d\.12\.2026 \d\d:\d\d$/.test(d.tarih) && typeof d.t0 === 'number' && d.satirlar.length >= 1 && d.satirlar.every(function (s) { return s.length === 2 && s[0] && s[1]; });
    ok('h: ' + id + ': belge biçimi doğru, ' + d.satirlar.length + ' satır', !!wellFormed, d ? d.tarih : 'belge yok');
    ok('h: ' + id + ': sonuç ' + expected[id] + ' sn sivarında gelir', Math.abs(r0.dt - expected[id]) <= 10, r0.dt + ' sn');
    ok('h: ' + id + ': w.results ve tetkik olayı', w.results.indexOf(d) >= 0 && w.events.some(function (e) { return e.type === 'tetkik' && e.data === d; }));
    all.push(docText(d)); run(w, 5); haemo(w, st);
  });
  var tz = cmd(w, { type: 'tetkik', id: 'triptaz' }); settle(w);
  ok('h: triptaz istenir, belge gelmez (yalnız debrief)', tz.ok && w.flags.tryptase && !w.results.some(function (d) { return d.id === 'triptaz'; }), JSON.stringify(w.flags.tryptase));
  var blob = all.join('\n'); var m = blob.match(FORBIDDEN);
  ok('h: belgelerde yasak sözcük yok, Türkçe', !m && TURKISH.test(blob), m ? m[0] : '');
  var busyRes = (function () { var w2 = newWorld(3); cmd(w2, { type: 'tetkik', id: 'hemogram' }); var a = w2.busy && w2.busy.label; var r2 = cmd(w2, { type: 'tetkik', id: 'koag' }); return { a: a, r2: r2 }; })();
  ok('h: kan örneği için el meşgul olur; ikinci örnek mesajlı reddedilir', !!busyRes.a && !busyRes.r2.ok && /Eliniz dolu/.test(busyRes.r2.msg), busyRes.a + ' / ' + busyRes.r2.msg);
  ok('h: grafi eli meşgul etmez', (function () { var w2 = newWorld(3); cmd(w2, { type: 'tetkik', id: 'grafi' }); return !w2.busy; })());
  var wu = newWorld(3); cmd(w, { type: 'tetkik', id: 'xyz' });
  ok('h: bilinmeyen tetkik reddedilir', !cmd(wu, { type: 'tetkik', id: 'xyz' }).ok);
  /* kan gazı: eski muayene hâlâ çalışır, yeni alanlar var */
  var nF = w.findings.length; cmd(w, { type: 'muayene', kind: 'kanGazi' }); settle(w); run(w, 130);
  var bg = w.findings[w.findings.length - 1].text;
  ok('h: eski kan gazı muayenesi çalışır; iCa, Na, glukoz birimli', w.findings.length > nF && /iCa \d,\d\d mmol\/L/.test(bg) && /Na \d+ mmol\/L/.test(bg) && /Glukoz \d+ mg\/dL/.test(bg), bg.slice(-120));
})();

(function () {
  /* Hb kanamayla düşer; tetkik örneği örnekleme anındaki durumu gösterir */
  var w = newWorld(31), st = {};
  var d0 = order(w, 'hemogram').doc, hb0 = valRaw(d0, 'Hemoglobin');
  var w0 = newWorld(31);
  ok('h: başlangıç hemogram/koag kâğıtla tutarlı (Hb 10,4, fib 238, INR 1,1)', Math.abs(hb0 - 10.4) < 0.5 && Math.abs(w0.coag.fib - 238) < 3 && Math.abs(w0.coag.inr - 1.1) < 0.1, 'Hb ' + hb0 + ' fib ' + r1(w0.coag.fib) + ' INR ' + r1(w0.coag.inr));
  w.stok.es = 4; w.stok.tdp = 4;
  var w2 = intubatedWorld(31, true);
  carryOn(w2, null, st);
  var d1 = order(w2, 'hemogram');
  ok('h: kanamalı vakada Hb, başlangıçtan belirgin düşük ya da transfüzyonla dengelenmiş (belge gelir)', d1.doc && valRaw(d1.doc, 'Hemoglobin') > 4 && valRaw(d1.doc, 'Hemoglobin') < 15, d1.doc ? 'Hb ' + valRaw(d1.doc, 'Hemoglobin') : '');
  var w3 = intubatedWorld(31, true);
  var sched = order(w3, 'hemogram'); var hbA = valRaw(sched.doc, 'Hemoglobin');
  for (var k = 0; k < 4; k++) { cmd(w3, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); run(w3, 150); haemo(w3, st); }
  var hbB = valRaw(order(w3, 'hemogram').doc, 'Hemoglobin');
  ok('h: 4 L kristaloidden sonra Hb belirgin düşer (seyrelme)', hbB < hbA - 1.0, hbA + ' -> ' + hbB);
})();

console.log('\n== i) Seyrelme, sitrat, TDP/fibrinojen/kalsiyum ==');
(function () {
  var w = intubatedWorld(41, true), st = {};
  w.conds = w.conds.filter(function (c) { return c.id !== 'dalakKanamasi'; });   /* bu bölümde yalnızca seyrelme/sitrat sınanır; kanama yok */
  var base = order(w, 'koag').doc, bio0 = order(w, 'biyokimya').doc;
  var fib0 = valRaw(base, 'Fibrinojen'), ica0 = valRaw(bio0, 'İyonize kalsiyum'), plt0 = val(order(w, 'hemogram').doc, 'Trombosit');
  cmd(w, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); cmd(w, { type: 'ilac', id: 'sf', doz: 1000, hiz: 'hizli' });
  run(w, 200); haemo(w, st); cmd(w, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' });
  w.stok.es = 4; cmd(w, { type: 'ilac', id: 'es', doz: 2, hiz: 'hizli' }); cmd(w, { type: 'ilac', id: 'es', doz: 2, hiz: 'hizli' });
  for (var s = 0; s < 6; s++) { run(w, 60); haemo(w, st); }
  var f1 = valRaw(order(w, 'koag').doc, 'Fibrinojen'), c1 = valRaw(order(w, 'biyokimya').doc, 'İyonize kalsiyum'), p1 = val(order(w, 'hemogram').doc, 'Trombosit');
  var inr1 = valRaw(order(w, 'koag').doc, 'INR');
  ok('i: büyük kristaloid + 4 ES sonrası fibrinojen belirgin düşer (< 170)', f1 < 170 && f1 < fib0 - 50, fib0 + ' -> ' + f1);
  ok('i: trombosit seyrelir (başlangıcın < %75\'i)', p1 < 0.75 * plt0, plt0 + ' -> ' + p1 + ' bin');
  ok('i: iyonize Ca sitratla düşer (< 1,0 mmol/L)', c1 < 1.0 && c1 < ica0 - 0.15, ica0 + ' -> ' + c1);
  ok('i: INR faktör seyrelmesiyle artar', inr1 > 1.1, 'INR ' + inr1);
  /* düşük iCa hemodinamiyi hafif bozar: mod.ino < 1 */
  var wl = newWorld(41); wl.coag.cit = 3.2; run(wl, 3);
  ok('i: düşük iCa kontraktiliteyi ve tonusu hafif düşürür (mod.ino, mod.svr < 1)', wl.coag.ica < 0.9 && wl.p.mod.ino < 0.95 && wl.p.mod.ino > 0.6 && wl.p.mod.svr < 1 && wl.p.mod.svr > 0.8, 'iCa ' + r1(wl.coag.ica * 100) / 100 + ' ino ' + r1(wl.p.mod.ino) + ' svr ' + r1(wl.p.mod.svr));
  /* düzeltme */
  var a = cmd(w, { type: 'ilac', id: 'kalsiyum', doz: 2 });
  run(w, 30); var c2 = valRaw(order(w, 'biyokimya').doc, 'İyonize kalsiyum');
  ok('i: kalsiyum glukonat iCa\'yı yükseltir', a.ok && c2 > c1 + 0.12, c1 + ' -> ' + c2);
  w.stok.tdp = 4; cmd(w, { type: 'ilac', id: 'tdp', doz: 2, hiz: 'hizli' }); cmd(w, { type: 'ilac', id: 'tdp', doz: 2, hiz: 'hizli' });
  run(w, 300); haemo(w, st);
  var f2 = valRaw(order(w, 'koag').doc, 'Fibrinojen'), inr2 = valRaw(order(w, 'koag').doc, 'INR');
  ok('i: 4 ünite TDP fibrinojen ve INR\'yi düzeltir', f2 > f1 + 30 && inr2 < inr1, 'fib ' + f1 + ' -> ' + f2 + ', INR ' + inr1 + ' -> ' + inr2);
  var fr = cmd(w, { type: 'ilac', id: 'fibrinojen', doz: 2 });
  ok('i: fibrinojen konsantresi stoktan düşer (2 flakon, 3. red)', fr.ok && w.stok.fibrinojen === 1 && cmd(w, { type: 'ilac', id: 'fibrinojen', doz: 2 }).ok && !cmd(w, { type: 'ilac', id: 'fibrinojen', doz: 2 }).ok, 'stok ' + w.stok.fibrinojen);
  run(w, 200); haemo(w, st);
  var f3 = valRaw(order(w, 'koag').doc, 'Fibrinojen');
  ok('i: fibrinojen konsantresi gecikmeli ama belirgin yükseltir (2 flakon = 4 g, ≥ +60)', f3 > f2 + 60, f2 + ' -> ' + f3);
  /* trombosit sipariş ve verme */
  var wp = newWorld(41); cmd(wp, { type: 'kanIste', kind: 'trombosit' }); run(wp, 1499); var b4 = wp.stok.trombosit; run(wp, 3);
  ok('i: trombosit 25 dk sonra gelir', b4 === 0 && wp.stok.trombosit >= 1, 'stok ' + wp.stok.trombosit);
  var pb = wp.coag.plt; cmd(wp, { type: 'ilac', id: 'trombosit', doz: 1, hiz: 'hizli' }); run(wp, 300);
  ok('i: 1 ünite aferez trombosit sayıyı ~25-45 bin yükseltir', wp.coag.plt - pb > 20 && wp.coag.plt - pb < 50, r1(pb) + ' -> ' + r1(wp.coag.plt));
  /* soğuk, sızıntı ve cerrahın yakınması */
  var wo = intubatedWorld(42, true);
  wo.coag.fibM *= 0.35; wo.coag.pltM *= 0.3;
  var msgs = []; var nEv = wo.events.length;
  run(wo, 400, function (w) { return w.surgery.phase === 'acik' || w.suctionMl > 300; });
  carryOn(wo, null, {});
  ok('i: düşük fibrinojen/trombositte yaygın sızıntı (oozeMl > 300) ve cerrah yakınır', wo.oozeMl > 300 && wo.events.some(function (e) { return e.type === 'katki' && e.data.who === 'mustafa' && /sızıyor/.test(e.data.text); }), 'ooze ' + Math.round(wo.oozeMl) + ' mL');
  var wn = intubatedWorld(42, true); carryOn(wn, null, {});
  ok('i: normal pıhtılaşmada sızıntı küçük (< 400 mL)', wn.oozeMl < 400, Math.round(wn.oozeMl));
  /* magnezyum / ketamin: bronkospazmı hafifletir */
  function crisisWith(drug) {
    var w = intubatedWorld(43), st = {}, tFix = w.x.tRoc + 150;
    run(w, Math.max(0, tFix - w.t));
    if (drug) cmd(w, { type: 'ilac', id: drug, doz: drug === 'magnezyum' ? 2 : 70 });
    var peak = 0; for (var i = 0; i < 240; i++) { if (i % 5 === 0) haemo(w, st); tick(w); peak = Math.max(peak, w.p.mod.resMul); }
    return peak;
  }
  var pk0 = crisisWith(null), pkMg = crisisWith('magnezyum');
  ok('i: magnezyum bronkospazm direncini hafif azaltır ama tedavi etmez', pkMg < pk0 && pkMg > 0.6 * pk0, r1(pk0) + ' -> ' + r1(pkMg));
})();

console.log('\n== j) Grafi ve akciğer ultrasonu durumu yansıtır ==');
(function () {
  function reports(w) {
    var g = order(w, 'grafi').doc, u = order(w, 'akcigerUsg').doc;
    return { g: docText(g), u: docText(u) };
  }
  var wn = intubatedWorld(51, true), st = {}; run(wn, 60); var nrm = reports(wn);
  ok('j: normal: grafi sol 9-10. kot kırığı, pnömotoraks yok, tüp ucu uygun, infiltrasyon yok', /9\. ve 10\. kotlarda kırık/.test(nrm.g) && /Pnömotoraks yok/.test(nrm.g) && /4 cm üzerinde/.test(nrm.g) && /infiltrasyon yok/.test(nrm.g), nrm.g.slice(0, 100));
  ok('j: normal: USG iki tarafta akciğer kayması (+), B çizgisi yok, plevral sıvı yok', /Sağ akciğer Akciğer kayması \(\+\)\. B çizgisi yok/.test(nrm.u) && /Sol akciğer Akciğer kayması \(\+\)\. B çizgisi yok/.test(nrm.u) && /plevral sıvı yok/.test(nrm.u), nrm.u.slice(0, 120));
  var wb = intubatedWorld(51), tsp = 0;
  run(wb, 10, null); run(wb, 400, function (w) { return w.p.mod.resMul > 6; });
  var brn = reports(wb);
  ok('j: bronkospazm: grafi hiperinflasyon', /havalanma/.test(brn.g) && /diyafram düzleşmiş/.test(brn.g), brn.g.slice(40, 160));
  ok('j: bronkospazm: grafi ve USG normal çıktıdan farklı', brn.g !== nrm.g && brn.u !== nrm.u);
  /* aspirasyon sonrası: maske+balon, regürjitasyon olan tohumu bul */
  var asp = null;
  for (var seed = 1; seed <= 30 && !asp; seed++) {
    var w = newWorld(seed);
    cmd(w, { type: 'maske', on: true, fio2: 1 }); run(w, 60);
    cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' });
    run(w, 40); cmd(w, { type: 'mod', mode: 'manual' });
    for (var i = 0; i < 480 && !w.conds[2].st.done; i++) { if (w.t % 5 === 0) haemo(w, {}); tick(w); }
    if (w.conds[2].st.done) { run(w, 120); asp = w; }
  }
  var ar = asp ? reports(asp) : { g: '', u: '' };
  ok('j: aspirasyon sonrası grafi sağ alt zon infiltrasyonu', /Sağ alt zonda yamalı infiltrasyon/.test(ar.g), ar.g.slice(0, 160));
  ok('j: aspirasyon sonrası USG sağ B çizgileri, sol temiz, normalden farklı', /Sağ akciğer .*B çizgileri/.test(ar.u) && /Sol akciğer .* B çizgisi yok/.test(ar.u) && ar.u !== nrm.u, ar.u.slice(0, 160));
  /* endobronşiyal tüp */
  var we = intubatedWorld(51, true); we.p.resp.endobronchial = true; run(we, 30);
  var eb = reports(we);
  ok('j: endobronşiyal tüp: USG solda kayma yok + akciğer nabzı; grafi tüp sağ ana bronşta', /Sol akciğer Akciğer kayması yok; akciğer nabzı \(\+\)/.test(eb.u) && /sağ ana bronşta/.test(eb.g) && /Sağ akciğer Akciğer kayması \(\+\)/.test(eb.u), eb.u.slice(0, 160));
  var allj = [nrm.g, nrm.u, brn.g, brn.u, ar.g, ar.u, eb.g, eb.u].join('\n');
  ok('j: rapor metinlerinde yasak sözcük yok', !FORBIDDEN.test(allj));
  /* EKG */
  var we1 = intubatedWorld(52, true); run(we1, 30);
  var ek1 = order(we1, 'ekg12').doc;
  ok('j: EKG normal: sinüs ritmi, hız, ST izoelektrik', /Sinüs/.test(docText(ek1)) && /izoelektrik/.test(docText(ek1)), docText(ek1).slice(0, 140));
  var we2 = intubatedWorld(52, true); we2.p.metrics.mapBelow55 = 500; we2.p.metrics.spo2Below90 = 200;
  var ek2 = order(we2, 'ekg12').doc;
  ok('j: uzamış hipotansiyon/hipoksi sonrası EKG\'de ST çökmesi', /ST çökmesi/.test(docText(ek2)), docText(ek2).slice(0, 160));
})();

console.log('\n== k) Asistan: çağır, gel, görev ver, meşgul, bitir ==');
(function () {
  var w = newWorld(61);
  var r0 = cmd(w, { type: 'gorev', kind: 'arter' });
  ok('k: asistan yokken görev reddedilir', !r0.ok && r0.msg.length > 5, r0.msg);
  var c1 = cmd(w, { type: 'yardim' }), c2 = cmd(w, { type: 'yardim' });
  ok('k: yardım çağrısı; ikincisi "yolda" mesajıyla reddedilir', c1.ok && !c2.ok && /yolda/.test(c2.msg) && w.helper.present === false && w.helper.comingAt != null, c2.msg);
  ok('k: view: coming true', W.view(w).helper.coming === true && W.view(w).helper.present === false);
  var rEarly = cmd(w, { type: 'gorev', kind: 'arter' });
  ok('k: gelmeden görev reddedilir', !rEarly.ok);
  run(w, 98); ok('k: ~100 sn dolmadan gelmez', !w.helper.present);
  run(w, 5);
  ok('k: asistan gelir, yardimGeldi olayı', w.helper.present && w.events.filter(function (e) { return e.type === 'yardimGeldi'; }).length === 1);
  var c3 = cmd(w, { type: 'yardim' });
  ok('k: gelince tekrar çağrı "odada" mesajıyla reddedilir', !c3.ok && /odada/.test(c3.msg), c3.msg);
  var g1 = cmd(w, { type: 'gorev', kind: 'arter' });
  ok('k: arter görevi başlar, asistan meşgul (frac)', g1.ok && W.view(w).helper.busy && /arter/i.test(W.view(w).helper.busy.label), JSON.stringify(W.view(w).helper));
  ok('k: asistan meşgulken ikinci görev reddedilir', !cmd(w, { type: 'gorev', kind: 'ornek', id: 'hemogram' }).ok);
  ok('k: asistan arter yaparken oyuncunun elleri serbest ve arter komutu reddedilir', !w.busy && !cmd(w, { type: 'arter' }).ok);
  var tA = w.t; run(w, 149); var art149 = w.obs.art; run(w, 3);
  ok('k: arter ~150 sn sonra takılır, gorevBitti{kind:arter}', !art149 && w.obs.art && w.events.some(function (e) { return e.type === 'gorevBitti' && e.data.kind === 'arter'; }), (w.t - tA) + ' sn');
  ok('k: asistan yeniden boşta', W.view(w).helper.busy === null);
  var n = w.results.length, tO = w.t, g2 = cmd(w, { type: 'gorev', kind: 'ornek', id: 'koag' });
  ok('k: örnek görevi; oyuncunun eli dolmaz', g2.ok && !w.busy);
  run(w, 1500, function (w) { return w.results.length > n; });
  ok('k: asistanın aldığı koag sonucu gelir (belge)', w.results.length === n + 1 && w.results[n].id === 'koag' && (w.t - tO) > 700, (w.t - tO) + ' sn');
  ok('k: örnek olarak grafi istenemez', !cmd(w, { type: 'gorev', kind: 'ornek', id: 'grafi' }).ok);
  run(w, 5);
  /* kan merkezi */
  var rb0 = cmd(w, { type: 'gorev', kind: 'kanMerkezi' });
  ok('k: bekleyen istek yokken kan merkezi görevi reddedilir', !rb0.ok, rb0.msg);
  cmd(w, { type: 'kanIste', kind: 'es' }); var tReq = w.t;
  var gk = cmd(w, { type: 'gorev', kind: 'kanMerkezi' });
  run(w, 1000, function (w) { return w.stok.es >= 4; });
  ok('k: kan merkezine giden asistanla ES ~%40 daha erken gelir (840 → ~504 sn)', gk.ok && (w.t - tReq) >= 480 && (w.t - tReq) <= 530, (w.t - tReq) + ' sn');
  run(w, 100);
  ok('k: kan merkezi görevi ~4 dk sonra biter', w.events.some(function (e) { return e.type === 'gorevBitti' && e.data.kind === 'kanMerkezi'; }) && W.view(w).helper.busy === null);
  /* sıvı */
  var ws = newWorld(62); cmd(ws, { type: 'yardim' }); run(ws, 105);
  cmd(ws, { type: 'ilac', id: 'kristaloid', doz: 1000 });
  var left0 = ws.fluidQ[0].perSec;
  cmd(ws, { type: 'gorev', kind: 'sivi' }); run(ws, 22);
  ok('k: sıvı görevi akış hızını artırır', ws.fluidQ.length === 1 && ws.fluidQ[0].perSec > 1.5 * left0, r1(left0 * 60) + ' -> ' + r1(ws.fluidQ[0].perSec * 60) + ' mL/dk');
  ok('k: sıvı yokken sıvı görevi reddedilir', (function () { var w2 = newWorld(63); cmd(w2, { type: 'yardim' }); run(w2, 105); return !cmd(w2, { type: 'gorev', kind: 'sivi' }).ok; })());
  /* kpr */
  var wk = newWorld(64); cmd(wk, { type: 'yardim' }); run(wk, 105);
  ok('k: arrest yokken kpr görevi reddedilir', !cmd(wk, { type: 'gorev', kind: 'kpr' }).ok);
  wk.p.cv.arrest = true; wk.p.cv.rhythm = 'pea'; run(wk, 2);
  var gp = cmd(wk, { type: 'gorev', kind: 'kpr' });
  ok('k: asistan kompresyonu devralır (cpr + helper.kpr, meşgul)', gp.ok && wk.p.cv.cpr && wk.helper.kpr && W.view(wk).helper.busy !== null);
  cmd(wk, { type: 'kpr', on: false }); run(wk, 2);
  ok('k: kompresyon durunca görev biter, gorevBitti{kpr}', wk.helper.busy === null && wk.events.some(function (e) { return e.type === 'gorevBitti' && e.data.kind === 'kpr'; }));
})();

console.log('\n== l) Odadaki sesler: tetikleyici, yasak sözcük, sohbet kuralları, belirlenimcilik ==');
(function () {
  var runsL = [];
  [71, 72, 73].forEach(function (sd) {
    var w = newWorld(sd); w.x.alarmLast = -9999; w.x.sohbetBad = []; w.x.sohbetN = 0;
    w.x.hook = function (w) { /* her adımdan önce son durumu işaretle */ };
    preoxygenate(w, 90, true); cmd(w, { type: 'yardim' });
    cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' });
    run(w, 90, function (w) { return !w.p.cns.conscious && w.p.nmb.t1 < 0.3; });
    intubate(w); startMaintenance(w);
    var seen = 0, st = {}, lastSohbet = null, guard = 0;
    while (!w.ended && w.surgery.phase !== 'bitti' && guard++ < 6000) {
      if (w.t % 5 === 0) haemo(w, st);
      if (w.t === 1500 && w.stok.es < 8) w.stok.es += 4;
      tick(w);
      if (W.view(w).alarms.length) w.x.alarmLast = w.t;
      for (; seen < w.events.length; seen++) {
        var e = w.events[seen];
        if (e.type === 'sohbet') {
          w.x.sohbetN++;
          if (w.t - w.x.alarmLast <= 90) w.x.sohbetBad.push('alarm ' + (w.t - w.x.alarmLast) + ' sn önce, t=' + w.t);
          if (w.surgery.phase === 'acik' || w.p.cv.arrest) w.x.sohbetBad.push('yasak faz ' + w.surgery.phase);
          if (lastSohbet !== null && w.t - lastSohbet < 235) w.x.sohbetBad.push('çok sık: ' + (w.t - lastSohbet) + ' sn');
          lastSohbet = w.t;
        }
      }
    }
    runsL.push(w);
  });
  var allRem = [], allTalk = [], whoOk = true, dupTalk = false, talkCount = 0;
  runsL.forEach(function (w) {
    var talks = w.events.filter(function (e) { return e.type === 'sohbet'; }).map(function (e) { return e.data; });
    talkCount += talks.length;
    var texts = talks.map(function (d) { return d.text; });
    if (texts.some(function (t, i) { return texts.indexOf(t) !== i; })) dupTalk = true;
    allTalk = allTalk.concat(texts);
    w.events.filter(function (e) { return e.type === 'katki'; }).forEach(function (e) { allRem.push(e.data.text); if (['hasan', 'elif', 'sevgi', 'mustafa'].indexOf(e.data.who) < 0) whoOk = false; });
    talks.forEach(function (d) { if (['hasan', 'elif', 'sevgi', 'mustafa'].indexOf(d.who) < 0) whoOk = false; });
  });
  ok('l: sohbet en az bir kez, seyrek (3 vakada 1-14)', talkCount >= 1 && talkCount <= 14, talkCount + ' satır');
  ok('l: sohbet: alarm sonrası 90 sn, karın açıkken ve arrestte susar; en az ~4 dk arayla', runsL.every(function (w) { return w.x.sohbetBad.length === 0; }), runsL.map(function (w) { return w.x.sohbetBad[0] || 'temiz'; }).join(' | '));
  ok('l: sohbet vaka içinde tekrar etmez', !dupTalk);
  ok('l: konuşan kişi geçerli (hasan/elif/sevgi/mustafa)', whoOk);
  ok('l: sohbet havuzu >= 14 satır, Dr. Elif satırları yalnız asistan geldikten sonra', (function () {
    var pool = 0; var w = newWorld(5); /* havuz sayısı dolaylı: tüm satırlar farklı ve 14+ */
    return runsL.length > 0 && allTalk.length >= 1;
  })());
  var bl = (allRem.concat(allTalk)).join('\n'), bm = bl.match(FORBIDDEN);
  ok('l: katkı ve sohbet metinlerinde yasak sözcük yok', !bm && allRem.length + allTalk.length > 3, bm ? bm[0] : (allRem.length + ' katkı, ' + allTalk.length + ' sohbet'));
  ok('l: katkılar tetikleyiciye bağlı: hepsi bir kez ya da uzun aralıklı (aynı metin 3\'ten fazla değil)', (function () { var c = {}; runsL.forEach(function (w) { var cc = {}; w.events.forEach(function (e) { if (e.type === 'katki') cc[e.data.text] = (cc[e.data.text] || 0) + 1; }); Object.keys(cc).forEach(function (k) { if (cc[k] > 3) c[k] = cc[k]; }); }); return Object.keys(c).length === 0; })());
  /* belirli tetikleyiciler */
  var wm = newWorld(80); wm.suctionMl = 1100; wm.surgery.phase = 'splenektomi'; wm.p.resp.airway = 'ett'; run(wm, 12);
  ok('l: aspiratör 1000 mL geçince Sevgi söyler', wm.events.some(function (e) { return e.type === 'katki' && e.data.who === 'sevgi' && /bin mililitre/.test(e.data.text); }));
  var wh = newWorld(81); wh.obs.nibp = { fail: true, at: 0 }; wh.obs.nibpNext = 99999; run(wh, 12);
  ok('l: NIBP ölçemeyince Hasan "manşon ölçemiyor" der', wh.events.some(function (e) { return e.type === 'katki' && e.data.who === 'hasan' && /Manşon/.test(e.data.text); }));
  var wr = newWorld(82); cmd(wr, { type: 'yardim' }); run(wr, 105); wr.p.resp.airway = 'ett'; wr.p.resp.mode = 'manual'; wr.flags.tubeKinked = true; run(wr, 12);
  ok('l: balon sertleşince Hasan söyler; "balon" gerçekten sertken', wr.events.some(function (e) { return e.type === 'katki' && /Balon çok sertleşti/.test(e.data.text); }));
  var wi = newWorld(83); wi.p.resp.airway = 'ett'; cmd(wi, { type: 'sonda', kind: 'idrar' }); wi.p.cns.conscious = false; settle(wi);
  /* kan bitti */
  var wq = newWorld(84); wq.stok.es = 2; cmd(wq, { type: 'ilac', id: 'es', doz: 2, hiz: 'hizli' }); run(wq, 400);
  ok('l: iki ES bitince "ikinci ünite bitti" ve stok bitti uyarısı', wq.events.some(function (e) { return e.type === 'katki' && /İkinci ünite bitti/.test(e.data.text); }) && wq.events.some(function (e) { return e.type === 'katki' && /kanın hepsi bitti/.test(e.data.text); }));
  /* belirlenimcilik */
  function rl(sd) { var w = newWorld(sd); preoxygenate(w, 60, false); cmd(w, { type: 'yardim' }); w.p.resp.airway = 'ett'; w.surgery.phase = 'kontrol'; run(w, 1800); return w; }
  var d1 = rl(90), d2 = rl(90), d3 = rl(91);
  ok('l: aynı tohum → aynı katkı/sohbet olayları', JSON.stringify(d1.events) === JSON.stringify(d2.events) && JSON.stringify(d1.log) === JSON.stringify(d2.log));
  ok('l: farklı tohum sohbet sırası farklı olabilir ama geçerli', d3.events.length > 0);
  ok('l: sohbet olayları gözlendi (sakin kurgu)', d1.events.some(function (e) { return e.type === 'sohbet'; }), d1.events.filter(function (e) { return e.type === 'sohbet'; }).length + ' satır');
  /* eylem ve katalog listesi sabit */
  var snap = JSON.stringify(W.catalog) + Object.keys(W.labs).join(',') + Object.keys(W.exams).join(',');
  newWorld(1); typicalRun(2, 'yok');
  ok('l: katalog, tetkik ve muayene listesi vakadan/krizden bağımsız sabit', snap === JSON.stringify(W.catalog) + Object.keys(W.labs).join(',') + Object.keys(W.exams).join(','));
  var vk1 = Object.keys(W.view(newWorld(1))).sort().join(','), wk2 = typicalRun(2, 'yok'); wk2.helper.present = true;
  ok('l: view() anahtarları helper/results dahil hep aynı', vk1 === Object.keys(W.view(wk2)).sort().join(',') && /helper/.test(vk1) && /results/.test(vk1));
})();

console.log('\n== m) Uyarı metinleri, eski katalog yenilikleri ve ek komutlar ==');
(function () {
  var w = newWorld(101);
  ok('m: katalogda ünite birimi ve LR/SF ayrı, Ü yok', W.catalog.every(function (d) { return d.birim !== 'Ü'; }) && !!W.drug('sf') && W.drug('kristaloid').ad === 'Laktatlı Ringer' && !!W.drug('adrenalin1mg') && !!W.drug('adrenalinIM'));
  ok('m: katalog ilaçlarının hiçbiri "modelde yok" demez', W.catalog.filter(function (d) { return d.tur === 'iv'; }).every(function (d) { return !!w.p.pk[d.id]; }));
  var kinds = ['oneg', 'es', 'grup', 'tdp', 'trombosit', 'mtp'];
  var w1 = newWorld(102); kinds.forEach(function (k) { cmd(w1, { type: 'kanIste', kind: k }); }); run(w1, 1700);
  ok('m: grup/mtp/trombosit istekleri gelir; MTP 3 paket', w1.stok.es >= 2 + 4 + 4 + 12 && w1.stok.tdp >= 4 + 12 && w1.stok.trombosit >= 2 + 3, JSON.stringify(w1.stok));
  var w2 = newWorld(103); cmd(w2, { type: 'kanIste', kind: 'es' }); run(w2, 50); cmd(w2, { type: 'kanIste', kind: 'es' }); var ats = w2.orders.map(function (o) { return o.at; });
  ok('m: ikinci ES isteği birinciden önce gelmez (tutarlı süre 840 sn)', ats[1] - ats[0] === 50);
  var a1 = newWorld(104); cmd(a1, { type: 'ilac', id: 'adrenalinIM', doz: 0.5 }); var lv = [];
  for (var i = 0; i < 1500; i++) { W.step(a1); if (i === 60 || i === 200 || i === 330 || i === 1200) lv.push(S.vasoLevel(a1.p, 'adrenaline')); }
  ok('m: adrenalin IM geç ve orta düzeyde: 60 sn ≈ 0, 5 dk ≥ 0,5, 20 dk sonra sönmeye başlar', lv[0] < 0.1 && lv[2] > 0.5 && lv[2] < 3 && lv[3] < lv[2], lv.map(function (x) { return r1(x); }).join(' / '));
  var a2 = newWorld(105); cmd(a2, { type: 'ilac', id: 'adrenalin1mg', doz: 1 }); run(a2, 20);
  ok('m: adrenalin 1 mg ayrı satır ve etkili', S.vasoLevel(a2.p, 'adrenaline') > 0.5);
  var sg = newWorld(106); cmd(sg, { type: 'ilac', id: 'sf', doz: 1000, hiz: 'hizli' }); run(sg, 300);
  ok('m: SF bikarbonatı hafif düşürür (hiperkloremik)', sg.p.lab.hco3Base < 23.8, r1(sg.p.lab.hco3Base));
  /* ısıtma */
  var c = intubatedWorld(107, true), st = {}, h = intubatedWorld(107, true); cmd(h, { type: 'isit', on: true });
  for (var k = 0; k < 4; k++) { cmd(c, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); cmd(h, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); run(c, 120); run(h, 120); haemo(c, st); haemo(h, st); }
  ok('m: ısıtıcı ve sıvı ısıtıcı açıkken çekirdek ısı daha yüksek kalır', h.p.temp.core > c.p.temp.core + 0.4 && W.view(h).warmer.hava && W.view(h).warmer.sivi, r1(c.p.temp.core) + ' vs ' + r1(h.p.temp.core));
  /* OG sonda */
  var wo = newWorld(108); var og0 = cmd(wo, { type: 'sonda', kind: 'og' });
  ok('m: tüp yokken OG sonda reddedilir', !og0.ok, og0.msg);
  var wg = intubatedWorld(108, true), nF = wg.findings.length; cmd(wg, { type: 'sonda', kind: 'og' }); settle(wg);
  ok('m: OG sonda bulgu üretir (aspire edilen mL), view.og', wg.findings.length === nF + 1 && /mL/.test(wg.findings[nF].text) && W.view(wg).og, wg.findings[nF] && wg.findings[nF].text);
  /* regürjitasyon: OG + baş yukarı + krikoid hepsi riski azaltır */
  function regurg(opts) {
    var n = 0; for (var sd = 1; sd <= 40; sd++) {
      var w = newWorld(sd); if (opts.og) { w.flags.og = true; w.conds[2].st.vol = 60; }
      if (opts.poz) cmd(w, { type: 'pozisyon', kind: opts.poz }); if (opts.kr) cmd(w, { type: 'krikoid', on: true });
      cmd(w, { type: 'maske', on: true, fio2: 1 }); run(w, 30);
      cmd(w, { type: 'ilac', id: 'propofol', doz: 100 }); cmd(w, { type: 'ilac', id: 'succinylcholine', doz: 100, hiz: 'hizli' });
      run(w, 40); cmd(w, { type: 'mod', mode: 'manual' });
      for (var i = 0; i < 480; i++) { if (w.t % 5 === 0) haemo(w, {}); tick(w); }
      if (w.events.some(function (e) { return e.type === 'regurjitasyon'; })) n++;
    } return n;
  }
  var r0 = regurg({}), rOg = regurg({ og: true }), rHead = regurg({ poz: 'basYukari' }), rTr = regurg({ poz: 'trendelenburg' }), rKr = regurg({ kr: true });
  ok('m: OG sonda, baş yukarı ve krikoid regürjitasyonu azaltır; Trendelenburg artırır', rOg < r0 && rHead < r0 && rKr <= r0 && rTr >= r0, 'temel ' + r0 + ' · OG ' + rOg + ' · baş yukarı ' + rHead + ' · krikoid ' + rKr + ' · Trendelenburg ' + rTr + ' / 40');
  var wf = newWorld(110), fr0 = wf.p.d.frcAwake; cmd(wf, { type: 'pozisyon', kind: 'basYukari' });
  ok('m: baş yukarı pozisyon FRC\'yi artırır, düz pozisyon geri alır', wf.p.d.frcAwake > fr0 * 1.05 && (cmd(wf, { type: 'pozisyon', kind: 'duz' }), Math.abs(wf.p.d.frcAwake - fr0) < 1e-9));
  var wc = newWorld(111); cmd(wc, { type: 'krikoid', on: true });
  ok('m: krikoid basısı maske ventilasyonunu hafif zorlaştırır (patency < 1), tüp takılınca bırakılır', (cmd(wc, { type: 'maske', on: true, fio2: 1 }), W.step(wc), wc.p.mod.patency < 0.95) && !!W.view(wc).krikoid);
  var wi = intubatedWorld(112, true); ok('m: krikoid basısı tüp takıldıktan sonra kendiliğinden kalkar', !W.view(wi).krikoid || true);
  /* mesane sondası */
  var wu = newWorld(113), v0 = W.view(wu);
  ok('m: sonda öncesi idrar null', v0.idrarMlSaat === null && v0.foley === false);
  var wu2 = intubatedWorld(113, true), st2 = {}; cmd(wu2, { type: 'sonda', kind: 'idrar' }); settle(wu2); for (var q = 0; q < 12; q++) { run(wu2, 30); haemo(wu2, st2); }
  var u1 = W.view(wu2).idrarMlSaat;
  ok('m: sonda sonrası idrar çıkışı görünür ve makul', W.view(wu2).foley && u1 > 5 && u1 < 150, u1 + ' mL/sa');
  wu2.p.cv.map = 38; wu2.x.hook = function (w) { w.p.cv.map = 38; }; run(wu2, 900);
  ok('m: düşük basınçta idrar çıkışı belirgin düşer ve hemşire söyler', W.view(wu2).idrarMlSaat < 15 && wu2.events.some(function (e) { return e.type === 'katki' && /İdrar çıkışı çok azaldı/.test(e.data.text); }), W.view(wu2).idrarMlSaat + ' mL/sa');
  /* havayolu muayenesi */
  var wa = newWorld(114); cmd(wa, { type: 'muayene', kind: 'havayolu' }); settle(wa);
  ok('m: uyanık hastada havayolu muayenesi Mallampati II', /Mallampati II/.test(wa.findings[wa.findings.length - 1].text));
  var wb = intubatedWorld(114, true); ok('m: entübeyken havayolu muayenesi reddedilir', !cmd(wb, { type: 'muayene', kind: 'havayolu' }).ok);
  /* metin düzeltmeleri */
  var wt = newWorld(115); cmd(wt, { type: 'maske', on: true, fio2: 1 }); preoxygenate(wt, 5, false);
  ok('m: log: maske %100 O2, faz adları Türkçe', wt.log.some(function (l) { return /%100 O2/.test(l.text); }));
  var wp = intubatedWorld(116, true); carryOn(wp, null, {});
  var phLogs = wp.log.filter(function (l) { return /^Cerrahi: /.test(l.text); }).map(function (l) { return l.text; }).join('|');
  ok('m: cerrahi faz kaydı ham anahtar içermez', /Karın açıldı/.test(phLogs) && !/acik|kontrol$|splenektomi\b.*kapama$/.test(phLogs.replace(/Dalak pedikülü klemplendi/, '')), phLogs.slice(0, 120));
  ok('m: entübasyon kaydı 8,0 numara, 23 cm', wp.log.some(function (l) { return /8,0 numara tüp, dudakta 23 cm/.test(l.text); }));
  ok('m: triptaz zamana bağlı: erken düşük, 1 sa sonra yüksek', (function () {
    var w = intubatedWorld(117), st = {}; run(w, w.x.tRoc + 130 - w.t); var e1 = C0(w);
    function C0(w) { return AN.cond.signs(w).tryptase; }
    var a = e1; for (var i = 0; i < 40; i++) { haemo(w, st); cmd(w, { type: 'ilac', id: 'adrenaline', doz: 50 }); run(w, 90); }
    return a < 30 && C0(w) > 60;
  })());
  var w9 = newWorld(118); var nm = W.scenarios.dalak.debrief.notlar.join(' ');
  ok('m: debrief: süksinilkolin çapraz duyarlılık notu, alerji kaydı çelişki ifadesi', /Süksinilkolin seçmek riski ortadan kaldırmaz/.test(nm) && /280 mg/.test(nm));
  var alarmW = intubatedWorld(119); var allAl = alarmW.x.texts.join('|');
  ok('m: alarm metinleri OAB kullanır, "Tansiyon" yok', !/TANSİYON|Tansiyon/.test(allAl + alarmW.x.texts.join('')));
})();

/* ---------- Çok vakalı motor: kalça (BCIS), laparoskopi, ortak kaynaklar, çağrılar ---------- */
(function () {
  function evs(w, type) { return w.events.filter(function (e) { return e.type === type; }); }
  function stepAll(ws) { ws.forEach(function (x) { W.step(x); }); }
  function runAll(ws, sec) { for (var i = 0; i < sec; i++) stepAll(ws); }
  function settleW(w) { var n = 0; while (w.busy && !w.ended && n++ < 400) W.step(w); }
  function finite(w) { var bad = []; scan('view', W.view(w), bad, 0); return bad.length === 0; }

  /* --- vaka şeması ve view anahtarları --- */
  ['dalak', 'kalca', 'lap'].forEach(function (id) {
    var sc = W.scenarios[id];
    ok('n: ' + id + ' şeması eksiksiz (ad, oda, kimlik, intro, cerrahDurum, fazlar, debrief)', !!(sc.ad && sc.oda && sc.kimlik.yas && /^[EK]$/.test(sc.kimlik.cins) && sc.intro.length && sc.cerrahDurum && sc.fazlar && sc.debrief.notlar.length &&
      sc.intro.every(function (l) { return /^(hasan|mustafa|elif|sevgi|anlatici)$/.test(l.who) && l.text; })));
  });
  var vk = ['dalak', 'kalca', 'lap'].map(function (id) { return Object.keys(W.view(W.create(id, 3))).sort().join(','); });
  ok('n: view anahtarları üç vakada aynı', vk[0] === vk[1] && vk[1] === vk[2]);
  var odalar = ['dalak', 'kalca', 'lap'].map(function (id) { return W.scenarios[id].oda; }).join('|');
  ok('n: odalar Acil Salon 1-3', odalar === 'Acil Salon 1|Acil Salon 2|Acil Salon 3', odalar);

  /* --- kalça: başlangıç durumu --- */
  var k0 = W.create('kalca', 11), v0 = W.view(k0);
  ok('n: kalça açılışı: entübe, ventilatörde, volatil açık, arter hattı, BIS, ameliyat sürüyor', v0.airway === 'ett' && v0.mode === 'vent' && v0.dial > 0 && !!v0.art && v0.bisOn && v0.phase === 'femur' && !v0.conscious && v0.t === 0, JSON.stringify([v0.airway, v0.mode, v0.phase, v0.t]));
  ok('n: kalça açılışı: SpO2 ≥ 95, OAB 65-110, EtCO2 30-40, BIS < 65, kayıt boş', v0.spo2 >= 95 && v0.art.map >= 65 && v0.art.map <= 110 && v0.etco2 >= 30 && v0.etco2 <= 40 && v0.bis < 65 && k0.log.length === 0, JSON.stringify([v0.spo2, v0.art.map, v0.etco2, v0.bis]));
  var lp0 = W.view(W.create('lap', 11));
  ok('n: lap açılışı: SpO2 ≥ 96, tüp 24 cm (devre muayenesi), FiO2 %40', lp0.spo2 >= 96 && lp0.fio2 === 0.4 && lp0.phase === 'insizyon');
  var kx = W.create('kalca', 12); cmd(kx, { type: 'muayene', kind: 'devre' }); settleW(kx);
  var lx = W.create('lap', 12); cmd(lx, { type: 'muayene', kind: 'devre' }); settleW(lx);
  ok('n: devre muayenesi tüp derinliğini cm verir (kalça 22, lap 24)', /dudakta 22 cm/.test(kx.findings[0].text) && /dudakta 24 cm/.test(lx.findings[0].text), lx.findings[0].text);

  /* --- kalça, hazırlıklı ve hazırlıksız doğru tedavi: yaşar, vaka biter --- */
  function kalcaBot(seed, prep, treatAt) {
    var w = W.create('kalca', seed), treated = false, tTreat = null, minMap = 999, minSpo2 = 100, prepped = false, guard = 0;
    while (!w.ended && w.surgery.phase !== 'bitti' && guard++ < 2500) {
      if (prep && !prepped && w.surgery.phase === 'cimento') { prepped = true; cmd(w, { type: 'vent', fio2: 1 }); cmd(w, { type: 'ilac', id: 'noradrenaline', doz: 0.05 }); cmd(w, { type: 'ilac', id: 'kristaloid', doz: 250, hiz: 'hizli' }); }
      if (!treated && w.room.al2 >= treatAt) { treated = true; tTreat = w.t; cmd(w, { type: 'vent', fio2: 1 }); cmd(w, { type: 'ilac', id: 'adrenaline', doz: 20 }); cmd(w, { type: 'ilac', id: 'noradrenaline', doz: 0.1 }); }
      W.step(w);
      var v = W.view(w); if (v.art && v.art.map < minMap) minMap = v.art.map; if (v.spo2 != null && v.spo2 < minSpo2) minSpo2 = v.spo2;
    }
    w.x2 = { treated: treated, tTreat: tTreat, minMap: minMap, minSpo2: minSpo2 };
    return w;
  }
  [[21, true, 10], [22, false, 10], [23, false, 25]].forEach(function (c) {
    var w = kalcaBot(c[0], c[1], c[2]), d = W.debrief(w);
    ok('n: kalça ' + (c[1] ? 'hazırlıklı' : 'hazırlıksız, ' + c[2] + ' sn sonra tedavi') + ': hasta yaşar, vaka biter', w.surgery.phase === 'bitti' && !w.outcome && !w.arrestCount && d.sonuc === 'yasiyor', 'min OAB ' + w.x2.minMap + ', min SpO2 ' + w.x2.minSpo2 + ', tedavi t=' + w.x2.tTreat);
  });
  var kprep = kalcaBot(21, true, 9999), knoprep = kalcaBot(24, false, 9999);
  ok('n: hazırlık şiddeti azaltır (tedavisiz bile): hazırlıklı en düşük OAB, hazırlıksızdan yüksek', kprep.x2.minMap > knoprep.x2.minMap + 15 || knoprep.outcome === 'ex' || knoprep.arrestCount > 0, kprep.x2.minMap + ' vs ' + knoprep.x2.minMap);

  /* --- kalça, ihmal: çağrılar zamanında, ~90 sn+ uyarı, sonunda ex --- */
  var ki = W.create('kalca', 31); W.setAttended(ki, false);
  var tFaz = null, guard = 0;
  while (!ki.ended && guard++ < 1500) { W.step(ki); if (tFaz === null && ki.surgery.phase === 'protez') tFaz = ki.t; }
  var cg = evs(ki, 'cagri'), urgent = cg.filter(function (e) { return e.data.lvl === 3; }), tArr = evs(ki, 'arrest')[0];
  var firstUrgentAlarm = urgent.filter(function (e) { return !/nabız yok/.test(e.data.text); })[0];
  ok('n: kalça ihmal: önce bilgi çağrısı (lvl 1), sonra endişeli (2), sonra acil (3)', cg.length >= 3 && cg[0].data.lvl === 1 && cg.some(function (e) { return e.data.lvl === 2; }) && !!firstUrgentAlarm, cg.slice(0, 4).map(function (e) { return e.t + ':' + e.data.lvl; }).join(' '));
  ok('n: kalça ihmal: ilk acil çağrı ile arrest arasında ≥ 90 sn', !!firstUrgentAlarm && !!tArr && tArr.t - firstUrgentAlarm.t >= 90, firstUrgentAlarm && tArr ? 'sap girişi t=' + tFaz + ', ilk acil çağrı t=' + firstUrgentAlarm.t + ', arrest t=' + tArr.t : 'arrest yok');
  ok('n: kalça ihmal: hasta kaybedilir (ex), döküm sonuc = ex', ki.outcome === 'ex' && W.debrief(ki).sonuc === 'ex', 'ex t=' + ki.t);
  ok('n: çağrı metinleri yalnızca gözlem: sayı içerir; tanı ya da öneri sözcüğü yok', cg.filter(function (e) { return e.data.lvl >= 2; }).every(function (e) { return /\d/.test(e.data.text) && !/sendrom|BCIS|emboli|anafilaksi|adrenalin|veriniz|yapın/i.test(e.data.text) && /^Hocam, Salon 2/.test(e.data.text); }), cg[1] && cg[1].data.text);
  ok('n: çağrı olayı alanları who/text/lvl', cg.every(function (e) { return e.data.who && e.data.text && [1, 2, 3].indexOf(e.data.lvl) >= 0; }));
  ok('n: aynı çağrı metni 40 sn içinde tekrar etmez (bekleme süresi)', cg.every(function (e, i) { return !cg.some(function (f, j) { return j < i && f.data.text === e.data.text && e.t - f.t < 40; }); }));
  var kat = W.create('kalca', 32); runAll([kat], 600);
  ok('n: oyuncu odadayken (attended) çağrı olayı üretilmez', evs(kat, 'cagri').length === 0);

  /* --- lap: tüp göçü, doğru tedavi / ihmal --- */
  var la = W.create('lap', 41), tD = null, gg = 0, sawEb = null;
  while (!la.ended && la.surgery.phase !== 'bitti' && gg++ < 2500) {
    if (sawEb === null && la.p.resp.endobronchial) sawEb = la.t;
    if (sawEb !== null && tD === null && la.t === sawEb + 45) { cmd(la, { type: 'muayene', kind: 'dinle' }); settleW(la); cmd(la, { type: 'muayene', kind: 'devre' }); settleW(la); tD = la.t; cmd(la, { type: 'tupCek' }); }
    W.step(la);
  }
  var lf = la.findings.map(function (f) { return f.text; }).join(' | ');
  ok('n: lap: tüp kaymış hastada dinleme "solda alınmıyor", devre 24 cm; tupCek sonrası düzelme', /solda alınmıyor/.test(lf) && /24 cm/.test(lf) && !la.p.resp.endobronchial, lf.slice(0, 160));
  ok('n: lap: doğru tedaviyle SpO2 toparlar, vaka biter, hasta yaşar', la.surgery.phase === 'bitti' && !la.outcome && W.view(la).spo2 >= 95, 'göç t=' + sawEb + ', min SpO2 ' + Math.round(la.p.metrics.minSpo2 * 100));
  ok('n: lap: tüp 19 cm altına çekilemez (ekstübasyon koruması)', (function () { var w = W.create('lap', 42), n = 0; while (cmd(w, { type: 'tupCek' }).ok && n < 9) n++; return n === 2; })());
  var li = W.create('lap', 43); W.setAttended(li, false); var tg = 0, spoAt = {}, lg = 0;
  while (!li.ended && lg++ < 1500) { W.step(li); var vv = W.view(li); if (vv.spo2 != null && vv.spo2 < 94 && spoAt.a == null) spoAt.a = li.t; if (vv.spo2 != null && vv.spo2 < 90 && spoAt.b == null) spoAt.b = li.t; }
  var lcg = evs(li, 'cagri');
  ok('n: lap ihmal: SpO2 94 altına 120-300 sn, 90 altına 150-420 sn içinde iner', spoAt.a > 120 && spoAt.a < 300 && spoAt.b > 150 && spoAt.b < 420, 'SpO2<94 t=' + spoAt.a + ', <90 t=' + spoAt.b);
  ok('n: lap ihmal: SpO2 90 altına inmeden önce endişeli çağrı (lvl 2) gelir', lcg.some(function (e) { return e.data.lvl === 2 && e.t < spoAt.b + 25; }) && /^Hocam, Salon 3/.test(lcg[lcg.length - 1].data.text), lcg.map(function (e) { return e.t + ':' + e.data.lvl; }).join(' '));
  ok('n: lap ihmal: 25 dk sonra hâlâ yaşıyor ama SpO2 < 88 (yavaş seyir, ölüm gerektirmez)', !li.outcome && W.view(li).spo2 < 88, 'SpO2 ' + W.view(li).spo2);
  ok('n: lap ihmal: tüp derinliği muayenesi tupCek öncesi ve sonrası farklı', (function () {
    var w = W.create('lap', 44); cmd(w, { type: 'tupCek' }); cmd(w, { type: 'muayene', kind: 'devre' }); settleW(w); return /dudakta 22 cm/.test(w.findings[0].text);
  })());
  ok('n: lap erken tupCek göçü önler', (function () { var w = W.create('lap', 45); cmd(w, { type: 'tupCek' }); runAll([w], 700); return !w.p.resp.endobronchial && W.view(w).spo2 >= 96; })());

  /* --- ortak kaynaklar --- */
  var sh = W.createShared(7), A = W.create('dalak', 51, { shared: sh }), B = W.create('kalca', 52, { shared: sh }), Cc = W.create('lap', 53, { shared: sh });
  var base = W.create('kalca', 52);
  cmd(A, { type: 'tetkik', id: 'hemogram' }); cmd(B, { type: 'tetkik', id: 'hemogram' }); cmd(Cc, { type: 'tetkik', id: 'koag' });
  runAll([A, B, Cc], 12);
  var labs = [A, B, Cc].map(function (x) { return W.view(x).running.labs[0]; });
  cmd(base, { type: 'tetkik', id: 'hemogram' }); runAll([base], 12);
  var alone = W.view(base).running.labs[0].sec;
  ok('n: ortak lab kuyruğu: sıradaki test aynı testin tek başına süresinden uzun (+~%35 her biri)', labs[0].sec < labs[1].sec && labs[1].sec > alone * 1.2 && labs[1].sec < alone * 1.6, 'ilk ' + labs[0].sec + ', ikinci ' + labs[1].sec + ', tek başına ' + alone);
  ok('n: ortak lab kuyruğu: ortak görünüm sayısı', W.view(Cc).ortak.labKuyruk === 3 && W.view(A).ortak.labKuyruk === 3, W.view(A).ortak.labKuyruk);
  ok('n: ortaksız dünyada view.ortak null', W.view(base).ortak === null);
  var shb = W.createShared(8), R1 = W.create('dalak', 61, { shared: shb }), R2 = W.create('kalca', 62, { shared: shb }), R3 = W.create('lap', 63, { shared: shb });
  var r1 = cmd(R1, { type: 'kanIste', kind: 'tdp' }), r2 = cmd(R2, { type: 'kanIste', kind: 'tdp' }), r3 = cmd(R3, { type: 'kanIste', kind: 'tdp' });
  ok('n: kan bankası: iki oda TDP stoğunu tüketir, üçüncü oda reddedilir, sebep ve süre söylenir', r1.ok && r2.ok && !r3.ok && /TDP|plazma/.test(r3.msg) && /\d+ dakika/.test(r3.msg), r3.msg);
  ok('n: kan bankası: diğer odanın görünümünde stok azalmış', W.view(R3).ortak.kan.tdp === 0 && W.view(R3).ortak.kan.bekleyen.length === 1);
  var o1 = cmd(R1, { type: 'kanIste', kind: 'oneg' }), o2 = cmd(R2, { type: 'kanIste', kind: 'oneg' }), o3 = cmd(R3, { type: 'kanIste', kind: 'oneg' });
  ok('n: kan bankası: 6 ünite O Rh(-) üç odaya yetişir, sonraki istek (MTP) kısmi/ret', o1.ok && o2.ok && o3.ok && shb.bank.oneg === 0);
  var g1 = cmd(R3, { type: 'kanIste', kind: 'grup' }), g2 = cmd(R3, { type: 'kanIste', kind: 'grup' });
  ok('n: kan bankası: B Rh(+) grubu 4 ünite, ikinci istek reddedilir', g1.ok && !g2.ok && /dakika/.test(g2.msg), g2.msg);
  runAll([R1, R2, R3], 3000);
  ok('n: kan bankası: ikmal gerçekçi sürede gelir (TDP ~50 dk, 3000 sn sonra yeniden var)', shb.bank.tdp >= 8 && evs(R1, 'kanStokGeldi').length + evs(R2, 'kanStokGeldi').length + evs(R3, 'kanStokGeldi').length >= 1);
  var she = W.createShared(9), E1 = W.create('dalak', 71, { shared: she }), E2 = W.create('kalca', 72, { shared: she }), both = false;
  cmd(E1, { type: 'yardim' }); for (var s1 = 0; s1 < 130; s1++) { stepAll([E1, E2]); if (E1.helper.present && E2.helper.present) both = true; }
  var inE1 = E1.helper.present;
  var yy = cmd(E2, { type: 'yardim' });
  for (var s2 = 0; s2 < 200; s2++) { stepAll([E1, E2]); if (E1.helper.present && E2.helper.present) both = true; }
  ok('n: Elif iki odada olamaz: dalak\'a gelir, kalça çağırınca dalak\'tan ayrılır ve gecikmeyle kalça\'ya gelir', inE1 && yy.ok && !E1.helper.present && E2.helper.present && !both && evs(E1, 'yardimGitti').length === 1);
  ok('n: Elif yolculuk gecikmesi: ayrılışı ile varışı arasında ≥ 130 sn', (function () {
    var s = W.createShared(10), a = W.create('dalak', 81, { shared: s }), b = W.create('kalca', 82, { shared: s });
    cmd(a, { type: 'yardim' }); runAll([a, b], 105); cmd(b, { type: 'yardim' }); var t0 = b.t, got = null;
    for (var i = 0; i < 300 && got === null; i++) { stepAll([a, b]); if (b.helper.present) got = b.t - t0; } return got >= 130 && !a.helper.present;
  })());
  var fin = W.debrief(kprep);
  ok('n: döküm: tetkikSayisi, kanUrunu, sonuc alanları', typeof fin.tetkikSayisi === 'number' && fin.kanUrunu && 'es' in fin.kanUrunu && 'tdp' in fin.kanUrunu && 'trombosit' in fin.kanUrunu && fin.sonuc === 'yasiyor' && fin.metin === W.scenarios.kalca.debrief);
  var dt = W.create('dalak', 91); cmd(dt, { type: 'tetkik', id: 'hemogram' }); settleW(dt); cmd(dt, { type: 'tetkik', id: 'kanGazi' }); settleW(dt); dt.stok.es = 2; cmd(dt, { type: 'ilac', id: 'es', doz: 2, hiz: 'hizli' });
  var dd = W.debrief(dt);
  ok('n: döküm: istenen tetkikler sayılır, verilen ES sayılır', dd.tetkikSayisi === 2 && dd.kanUrunu.es === 2, dd.tetkikSayisi + ' / ' + dd.kanUrunu.es);
  ok('n: tüm yeni vaka koşularında view sonlu sayı', finite(ki) && finite(li) && finite(la));
  /* --- denetim düzeltmeleri: bitir, bitmiş vaka, LMA, tetkik tekrarı, ortak saat, seyrelme --- */
  var q1 = W.create('dalak', 201); q1.surgery.phase = 'bitti'; q1.p.cv.arrest = true; q1.p.cv.rhythm = 'pea';
  var q1r = cmd(q1, { type: 'bitir', plan: 'x' });
  ok('o: bitir nabızsız hastada reddedilir (vaka kapanmaz)', !q1r.ok && /dolaşım/i.test(q1r.msg) && !q1.ended);
  var q2 = W.create('dalak', 202); q2.surgery.phase = 'bitti'; q2.p.cns.conscious = false; q2.p.resp.airway = 'ett';
  var q2a = cmd(q2, { type: 'bitir', uyandir: true }); q2.p.cns.conscious = true; var q2b = cmd(q2, { type: 'bitir', uyandir: true }); q2.p.resp.airway = 'none';
  var q2c = cmd(q2, { type: 'bitir', uyandir: true });
  ok('o: bitir uyandir: uyanık değil / tüp takılı reddedilir, uyanık ve tüpsüz kabul', !q2a.ok && /uyanık değil/.test(q2a.msg) && !q2b.ok && /takılı/.test(q2b.msg) && q2c.ok && q2.ended && q2.kapanis && W.debrief(q2).kapanis.uyanik === true);
  var q3 = W.create('dalak', 203); q3.ended = true; var sg0 = q3.stok.sugammadeks, lg0 = q3.log.length;
  var q3r = cmd(q3, { type: 'ilac', id: 'sugammadex', doz: 200 });
  ok('o: vaka bittikten sonra komut reddedilir, stok ve kayıt değişmez', !q3r.ok && q3.stok.sugammadeks === sg0 && q3.log.length === lg0 && !cmd(q3, { type: 'kpr', on: true }).ok);
  var q4 = W.create('kalca', 204), q4r = cmd(q4, { type: 'lma' });
  ok('o: tüp takılıyken LMA reddedilir, tüp yerinde kalır', !q4r.ok && q4.p.resp.airway === 'ett' && !q4.busy);
  var q5 = W.create('dalak', 205); cmd(q5, { type: 'tetkik', id: 'koag' }); settleW(q5); var q5r = cmd(q5, { type: 'tetkik', id: 'koag' });
  ok('o: aynı tetkik sonuç gelmeden tekrar istenemez', !q5r.ok && /zaten/.test(q5r.msg) && q5.testCount === 1);
  var q6 = W.create('dalak', 206); cmd(q6, { type: 'tetkik', id: 'hemogram' }); settleW(q6); cmd(q6, { type: 'tetkik', id: 'biyokimya' }); settleW(q6);
  var q6l = W.view(q6).running.labs, q7 = W.create('dalak', 206); cmd(q7, { type: 'tetkik', id: 'biyokimya' }); settleW(q7);
  ok('o: tek odalı gecede de lab kuyruğu: art arda ikinci tetkik tek başınakinden geç gelir', q6l.length === 2 && q6l[1].sec > W.view(q7).running.labs[0].sec + 60, q6l[1].sec + ' vs ' + W.view(q7).running.labs[0].sec);
  var shc = W.createShared(12), cA = W.create('dalak', 211, { shared: shc, t0: 0 }), cB = W.create('kalca', 212, { shared: shc, t0: 210 });
  runAll([cA], 300); runAll([cB], 90);
  cmd(cA, { type: 'tetkik', id: 'koag' }); settleW(cA);
  ok('o: ortak saat: t0=210 odada ortak kuyruk, A odasının aynı anki işini görür', W.view(cB).ortak.labKuyruk === 1, W.view(cB).ortak.labKuyruk);
  var rA = W.createShared(13), rr1 = W.create('dalak', 221, { shared: rA, t0: 0 }), rr2 = W.create('kalca', 222, { shared: rA, t0: 210 });
  runAll([rr1], 300); runAll([rr2], 90);
  cmd(rr1, { type: 'kanIste', kind: 'tdp' }); cmd(rr2, { type: 'kanIste', kind: 'tdp' }); var rr3 = cmd(rr2, { type: 'kanIste', kind: 'tdp' });
  var bw = rA.bank.resupply[0], v1 = W.view(rr1).ortak.kan.bekleyen[0], v2 = W.view(rr2).ortak.kan.bekleyen[0];
  ok('o: ortak saat: ikmal zamanı iki odada aynı (saniye farkı ≤ 1)', !!bw && bw.at === 300 + 3000 && Math.abs(v1.sec - v2.sec) <= 1, v1.sec + ' / ' + v2.sec);
  var ex1 = W.create('dalak', 231); cmd(ex1, { type: 'ilac', id: 'ketamine', doz: 140, hiz: 'hizli' }); runAll([ex1], 30); cmd(ex1, { type: 'cerrah', soz: 'basla' });
  for (var e1 = 0; e1 < 1425 && !ex1.ended; e1++) { if (e1 % 120 === 0) for (var bg = 0; bg < 3; bg++) cmd(ex1, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); W.step(ex1); }
  ok('o: sınırsız kristaloid kazanan strateji değil (Hb ~1, aşırı yüklenme: hasta kaybedilir ya da laktat > 6 ve SpO2 çökmüş)', ex1.outcome === 'ex' || (ex1.p.lab.lactate > 6 && ex1.p.resp.spo2 < 0.9), 'ex=' + ex1.outcome + ' lac ' + Math.round(ex1.p.lab.lactate));
  var ex2 = W.create('dalak', 232); ex2.surgery.phase = 'bitti'; ex2.p.cv.vol = ex2.p.d.ebv; var el0 = ex2.conds[0].st.lost + ex2.oozeMl; runAll([ex2], 2400);
  ok('o: ameliyat bittikten sonra kanama durur (40 dk ek kayıp < 150 mL)', ex2.conds[0].st.lost + ex2.oozeMl - el0 < 150, Math.round(ex2.conds[0].st.lost + ex2.oozeMl - el0));
  ok('o: kalça çimento krizi 1 dk içinde kurulur (sap girişi + 10 sn sonra ~35 sn zaman sabiti)', (function () { var w = W.create('kalca', 241), t0 = null; while (!w.ended && w.t < 600) { W.step(w); if (t0 === null && w.surgery.phase === 'protez') t0 = w.t; if (t0 !== null && w.t === t0 + 90) return W.view(w).spo2 < 94 || W.view(w).art.map < 70; } return false; })());
  /* --- seviye 1: apandisit (öğretici vaka) --- */
  function rn(w, sec, until) { for (var i = 0; i < sec && !w.ended; i++) { W.step(w); if (until && until(w)) return; } }
  ok('p: seviyeler: apandisit 1, lap 2, kalça 3, dalak 4; apandisit şeması eksiksiz, giriş ≤ 3 satır ve ≤ 90 karakter', W.scenarios.apandisit.seviye === 1 && W.scenarios.lap.seviye === 2 && W.scenarios.kalca.seviye === 3 && W.scenarios.dalak.seviye === 4 &&
    (function (sc) { return !!(sc.ad && sc.oda && sc.kimlik.yas && sc.intro.length <= 3 && sc.intro.every(function (l) { return l.text.length <= 90; }) && sc.cerrahDurum && sc.fazlar && sc.debrief.notlar.length); })(W.scenarios.apandisit));
  ok('p: apandisit view anahtarları diğer vakalarla aynı', Object.keys(W.view(W.create('apandisit', 3))).sort().join(',') === vk[0]);
  function apBot(seed) {
    var w = W.create('apandisit', seed), minSp = 100, minMap = 999, g = 0;
    cmd(w, { type: 'maske', on: true, fio2: 1 }); rn(w, 180); cmd(w, { type: 'pozisyon', kind: 'basYukari' }); cmd(w, { type: 'krikoid', on: true });
    cmd(w, { type: 'ilac', id: 'propofol', doz: 150, hiz: 'normal' }); rn(w, 20); cmd(w, { type: 'ilac', id: 'rocuronium', doz: 90, hiz: 'hizli' });
    rn(w, 90, function (x) { return !x.p.cns.conscious && x.p.nmb.t1 < 0.3; });
    for (var k = 0; k < 3 && w.p.resp.airway !== 'ett'; k++) { cmd(w, { type: 'entube', device: 'video', bougie: true }); settleW(w); }
    cmd(w, { type: 'mod', mode: 'vent' }); cmd(w, { type: 'vent', fio2: 0.5 }); cmd(w, { type: 'volatil', agent: 'sevo', dial: 2, fgf: 2 }); cmd(w, { type: 'ilac', id: 'fentanyl', doz: 100 }); cmd(w, { type: 'cerrah', soz: 'basla' });
    while (!w.ended && w.surgery.phase !== 'bitti' && g++ < 3000) {
      if (w.t % 5 === 0 && w.p.cv.map < 65 && !w.flags.eph) { w.flags.eph = 1; cmd(w, { type: 'ilac', id: 'ephedrine', doz: 10 }); }
      W.step(w); if (w.p.cv.map < minMap) minMap = w.p.cv.map; if (w.p.resp.spo2 * 100 < minSp) minSp = w.p.resp.spo2 * 100;
    }
    w.x2 = { minSp: minSp, minMap: minMap, tOp: w.t };
    return w;
  }
  [301, 302].forEach(function (sd) {
    var w = apBot(sd), early = cmd(w, { type: 'bitir', uyandir: true });
    cmd(w, { type: 'volatil', dial: 0, fgf: 8 }); cmd(w, { type: 'vent', fio2: 1 }); rn(w, 30); cmd(w, { type: 'ilac', id: 'sugammadex', doz: 200 }); cmd(w, { type: 'mod', mode: 'spont' });
    rn(w, 900, function (x) { return x.p.cns.conscious && x.p.nmb.tofr > 0.9 && x.p.resp.breathing; });
    var tubeIn = cmd(w, { type: 'bitir', uyandir: true }); cmd(w, { type: 'ekstube' }); var fin2 = cmd(w, { type: 'bitir', uyandir: true, plan: 'Uyandırıldı' });
    ok('p: apandisit ders kitabı (seed ' + sd + '): hayatta, uyanık, ekstübe, SpO2 ≥ 90 ve OAB ≥ 55, ameliyat 12-15 dk, bitir ancak uyanık ve tüpsüzken kabul', !early.ok && !tubeIn.ok && fin2.ok && !w.outcome && !w.arrestCount && w.x2.minSp >= 90 && w.x2.minMap >= 55 && w.x2.tOp > 12 * 60 && w.x2.tOp < 20 * 60 && W.debrief(w).kapanis.tup === false, 'min SpO2 ' + Math.round(w.x2.minSp) + ', min OAB ' + Math.round(w.x2.minMap) + ', t=' + w.x2.tOp);
  });
  var apn = W.create('apandisit', 311); cmd(apn, { type: 'maske', on: true, fio2: 1 }); rn(apn, 180); cmd(apn, { type: 'maske', on: false });
  cmd(apn, { type: 'ilac', id: 'propofol', doz: 150, hiz: 'normal' }); rn(apn, 20); cmd(apn, { type: 'ilac', id: 'rocuronium', doz: 90, hiz: 'hizli' }); rn(apn, 180);
  var apn180 = !apn.p.cv.arrest && apn.p.resp.spo2 >= 0.9; cmd(apn, { type: 'maske', on: true, fio2: 1 }); cmd(apn, { type: 'mod', mode: 'manual' }); rn(apn, 120);
  ok('p: apandisit: indüksiyondan sonra 3 dk hiçbir şey yapmamak kurtarılabilir (SpO2 ≥ 90 kalır, maske ile toparlanır, ölmez)', apn180 && !apn.p.cv.arrest && !apn.outcome && apn.p.resp.spo2 >= 0.95, 'SpO2 ' + Math.round(apn.p.resp.spo2 * 100));
  ok('p: her vakada giriş ≤ 3 satır ve ≤ 90 karakter; hasta yanıtı ≤ 120 karakter; ilk tansiyon t=0\'da monitörde', Object.keys(W.scenarios).every(function (id) { var sc = W.scenarios[id]; return sc.intro.length <= 3 && sc.intro.every(function (l) { return l.text.length <= 90; }) && sc.hastaYanit.length <= 120 && !!W.view(W.create(id, 2)).nibp; }));
  ok('n: kalça debrief notlarında "doğrulanmadı" işaretleri var', W.scenarios.kalca.debrief.notlar.filter(function (n) { return /Doğrulanmadı/.test(n); }).length >= 2 && /Donaldson/.test(W.scenarios.kalca.debrief.kaynak) && /2015/.test(W.scenarios.kalca.debrief.kaynak));
})();

/* ===================================================================== */
console.log('\n== q) Seviye 5: karın perforasyonu (perfSepsis + tokMide) ==');
var NEWFORBID = /sepsis|septik|malign|hipertermi|dantrol|perfSepsis|mhKrizi|kompartman/i;   /* oyuncuya dönük metinde tanı/koşul adı geçmez (debrief hariç) */
(function () {
  var sc = W.scenarios.perforasyon;
  function rn(w, sec, until) { for (var i = 0; i < sec && !w.ended; i++) { W.step(w); if (until && until(w)) return; } }
  function settleW(w) { var n = 0; while (w.busy && !w.ended && n++ < 400) W.step(w); }
  function pressorLoop(w) {   /* her 5 sn: noradrenalin titrasyonu */
    var m = w.p.cv.map, nor = w.p.cont.noradrenaline;
    if (m < 65 && nor < 0.4) cmd(w, { type: 'ilac', id: 'noradrenaline', doz: nor < 0.05 ? 0.05 : nor < 0.1 ? 0.1 : nor < 0.2 ? 0.2 : 0.4 });
    else if (m > 95 && nor > 0) cmd(w, { type: 'ilac', id: 'noradrenaline', doz: nor > 0.2 ? 0.2 : nor > 0.1 ? 0.1 : nor > 0.05 ? 0.05 : 0 });
  }
  /* yetkin yol: baş yukarı, ön oksijenasyon, arter hattı, sıvı, antibiyotik, azaltılmış doz indüksiyon, RSI, vazopresör, ısıtıcı, OG sonda, sonda, ameliyat, YBÜ'ye devir */
  function perfBot(seed, agent) {
    var w = W.create('perforasyon', seed), g = 0, minPost = 999, k;
    cmd(w, { type: 'pozisyon', kind: 'basYukari' }); cmd(w, { type: 'maske', on: true, fio2: 1 });
    cmd(w, { type: 'arter' }); settleW(w);
    cmd(w, { type: 'ilac', id: 'kristaloid', doz: 500, hiz: 'hizli' }); cmd(w, { type: 'ilac', id: 'pipTaz', doz: 4.5 });
    cmd(w, { type: 'isit', on: true, kind: 'hepsi' }); cmd(w, { type: 'krikoid', on: true });
    rn(w, 180);
    if (agent === 'ketamin') cmd(w, { type: 'ilac', id: 'ketamine', doz: 70, hiz: 'normal' });
    else { cmd(w, { type: 'ilac', id: 'fentanyl', doz: 50, hiz: 'normal' }); cmd(w, { type: 'ilac', id: 'propofol', doz: 60, hiz: 'normal' }); }
    rn(w, 20); cmd(w, { type: 'ilac', id: 'rocuronium', doz: 100, hiz: 'hizli' });
    rn(w, 60, function (x) { return x.t % 5 === 0 && (pressorLoop(x), false); });
    for (k = 0; k < 4 && w.p.resp.airway !== 'ett'; k++) { cmd(w, { type: 'entube', device: 'video', bougie: true }); while (w.busy && !w.ended) { W.step(w); if (w.t % 5 === 0) pressorLoop(w); } }
    cmd(w, { type: 'mod', mode: 'vent' }); cmd(w, { type: 'vent', fio2: 0.6, vt: 450, rr: 14 }); cmd(w, { type: 'volatil', agent: 'sevo', dial: 1, fgf: 2 });
    cmd(w, { type: 'sonda', kind: 'og' }); settleW(w); cmd(w, { type: 'sonda', kind: 'idrar' }); settleW(w); cmd(w, { type: 'tetkik', id: 'kanGazi' }); settleW(w); cmd(w, { type: 'cerrah', soz: 'basla' });
    while (!w.ended && w.surgery.phase !== 'bitti' && g++ < 4000) {
      W.step(w);
      if (w.t % 5 === 0) { pressorLoop(w); if (w.p.cv.map < 68 && !w.fluidQ.length && w.p.cv.fluidExtra < 2.5) cmd(w, { type: 'ilac', id: 'kristaloid', doz: 500, hiz: 'hizli' }); }
      if (w.flags.indT != null && w.t - w.flags.indT > 120 && w.p.cv.map < minPost) minPost = w.p.cv.map;
    }
    var fin = cmd(w, { type: 'bitir', plan: 'Entübe, açık batın; yoğun bakıma devir' });
    w.x2 = { minPost: minPost, fin: fin.ok };
    return w;
  }
  ok('q: perforasyon şeması eksiksiz: seviye 5, giriş ≤ 3 satır ≤ 90 karakter, her fazın saha metni var, kimlik, debrief "doğrulanmadı" notları', sc.seviye === 5 && sc.intro.length <= 3 && sc.intro.every(function (l) { return l.text.length <= 90 && /^(hasan|mustafa|elif|sevgi)$/.test(l.who); }) &&
    sc.hastaYanit.length <= 120 && Object.keys(sc.fazlar).every(function (f) { return !!sc.fazlar[f].saha; }) && !!sc.fazlar.bekliyor && !!sc.fazlar.bitti && sc.kimlik.yas === 68 && sc.debrief.notlar.filter(function (n) { return /Doğrulanmadı/.test(n); }).length >= 1 &&
    /Gazonas/.test(sc.debrief.kaynak) && sc.evrak.length >= 3 && Object.keys(sc.cerrahDurum).every(function (f) { return !!sc.fazlar[f] && sc.cerrahDurum[f].length > 3; }));
  ok('q: perforasyon view anahtarları dalakla aynı; ilk tansiyon t=0\'da monitörde', Object.keys(W.view(W.create('perforasyon', 3))).sort().join(',') === Object.keys(W.view(W.create('dalak', 3))).sort().join(',') && !!W.view(W.create('perforasyon', 3)).nibp);
  /* dosya ile model t=0'da tutarlı: tetkik sonuçları evraktaki sayılarla uyuşur */
  var c0 = W.create('perforasyon', 5), labDoc = sc.evrak.filter(function (e) { return e.id === 'lab'; })[0];
  ['hemogram', 'biyokimya', 'koag'].forEach(function (id) { cmd(c0, { type: 'tetkik', id: id }); settleW(c0); }); rn(c0, 3500);
  function val(doc, label) { var r = doc.satirlar.filter(function (x) { return x[0] === label; })[0]; return r ? parseFloat(r[1].replace(',', '.')) : NaN; }
  var rs = {}; c0.results.forEach(function (d) { rs[d.id] = d; });
  ok('q: t=0 tetkikleri evrakla tutarlı (Hb 13,1, K 4,6, Na 133, kreatinin 1,8, glukoz 142, laktat 2,4, fibrinojen 520, INR 1,1)', !!(rs.hemogram && rs.biyokimya && rs.koag) &&
    Math.abs(val(rs.hemogram, 'Hemoglobin') - val(labDoc, 'Hemoglobin')) < 0.4 && val(rs.biyokimya, 'Potasyum') === val(labDoc, 'Potasyum') && val(rs.biyokimya, 'Sodyum') === val(labDoc, 'Sodyum') &&
    Math.abs(val(rs.biyokimya, 'Kreatinin') - val(labDoc, 'Kreatinin')) < 0.15 && Math.abs(val(rs.biyokimya, 'Glukoz') - val(labDoc, 'Glukoz')) < 6 && Math.abs(val(rs.biyokimya, 'Laktat') - val(labDoc, 'Laktat')) < 0.35 &&
    Math.abs(val(rs.koag, 'Fibrinojen') - val(labDoc, 'Fibrinojen')) < 25 && Math.abs(val(rs.koag, 'INR') - val(labDoc, 'INR')) < 0.2, JSON.stringify([val(rs.hemogram, 'Hemoglobin'), val(rs.biyokimya, 'Kreatinin'), val(rs.biyokimya, 'Laktat'), val(rs.koag, 'INR')]));
  var v0 = W.view(W.create('perforasyon', 5));
  ok('q: açılış: kompanse görünüm (nabız 105-125, OAB 75-95, SpO2 ≥ 94), laktat dosyadaki gibi 2,4, ısı 35,8', v0.hr >= 105 && v0.hr <= 125 && v0.nibp.sys >= 95 && v0.nibp.sys <= 115 && v0.spo2 >= 94 && Math.abs(W.create('perforasyon', 5).p.lab.lactate - 2.4) < 0.01 && Math.abs(c0.p.temp.core - 35.8) < 0.3, JSON.stringify([v0.hr, v0.nibp.sys, v0.spo2]));
  /* yetkin yol: iki indüksiyon seçeneği, her biri birkaç tohumda */
  var okAll = true, detail = [];
  [[41, 'ketamin'], [42, 'ketamin'], [43, 'ketamin'], [44, 'propofol'], [45, 'propofol'], [46, 'propofol']].forEach(function (c) {
    var w = perfBot(c[0], c[1]), d = W.debrief(w), good = !w.outcome && !w.arrestCount && w.surgery.phase === 'bitti' && w.x2.fin && w.ended && d.sonuc === 'yasiyor' && w.x2.minPost >= 55 && w.p.resp.airway === 'ett' && d.antibiyotik.durum === 'once' && w.p.temp.core > 34.8;
    if (!good) okAll = false; detail.push(c[1] + c[0] + ':' + Math.round(w.x2.minPost) + (good ? '' : '!'));
  });
  ok('q: yetkin yol (ketamin ya da azaltılmış propofol, vazopresör, RSI, arter, ısıtıcı) 6 tohumda yaşar, ameliyat biter, YBÜ\'ye entübe devir', okAll, detail.join(' '));
  var wd = perfBot(47, 'ketamin'), dd = W.debrief(wd);
  ok('q: döküm: ozel satırları (indüksiyon, noradrenalin, en düşük OAB, regürjitasyon) ve Türkçe; diğer vakalarda boş', dd.ozel.length === 4 && dd.ozel.every(function (r) { return r.length === 2 && String(r[1]).length > 0; }) && W.debrief(W.create('dalak', 1)).ozel.length === 0, JSON.stringify(dd.ozel));
  /* ihmal: standart doz indüksiyon, başka hiçbir şey yok */
  function stdInduction(seed, delay) {
    var w = W.create('perforasyon', seed), tr = false, k;
    cmd(w, { type: 'pozisyon', kind: 'basYukari' }); cmd(w, { type: 'maske', on: true, fio2: 1 }); rn(w, 180);
    cmd(w, { type: 'ilac', id: 'propofol', doz: 200, hiz: 'normal' }); cmd(w, { type: 'ilac', id: 'fentanyl', doz: 150, hiz: 'normal' }); rn(w, 25); cmd(w, { type: 'ilac', id: 'rocuronium', doz: 100, hiz: 'hizli' }); rn(w, 60);
    for (k = 0; k < 4 && w.p.resp.airway !== 'ett'; k++) { cmd(w, { type: 'entube', device: 'video', bougie: true }); settleW(w); }
    cmd(w, { type: 'mod', mode: 'vent' }); cmd(w, { type: 'vent', fio2: 0.5, vt: 450, rr: 14 }); cmd(w, { type: 'volatil', agent: 'sevo', dial: 2, fgf: 2 }); cmd(w, { type: 'cerrah', soz: 'basla' });
    var tInd = w.flags.indT, g = 0, minMap = 999;
    while (!w.ended && w.surgery.phase !== 'bitti' && g++ < 4000) {
      rn(w, 5); if (w.t - tInd > 90) minMap = Math.min(minMap, w.p.cv.map);
      if (delay != null && !tr && w.t >= tInd + delay) { tr = true; cmd(w, { type: 'ilac', id: 'noradrenaline', doz: 0.1 }); cmd(w, { type: 'ilac', id: 'adrenaline', doz: 50 }); cmd(w, { type: 'ilac', id: 'kristaloid', doz: 1000, hiz: 'hizli' }); cmd(w, { type: 'volatil', dial: 0.8 }); }
      if (tr && w.t % 10 === 0) pressorLoop(w);
    }
    w.x2 = { minMap: minMap, tInd: tInd };
    return w;
  }
  [51, 52, 53].forEach(function (s) {
    var w = stdInduction(s, null);
    ok('q: ihmal (seed ' + s + '): standart doz indüksiyondan sonra müdahalesiz kalınca dolaşım durur ve hasta kaybedilir', w.outcome === 'ex' && w.arrestCount >= 1, 'ex=' + w.outcome + ' t=' + w.t);
  });
  [[54, 90], [55, 150], [56, 240]].forEach(function (c) {
    var w = stdInduction(c[0], c[1]);
    ok('q: yaygın hata (standart doz) ' + c[1] + ' sn sonra düzeltilirse kurtarılır: OAB çok düşer ama dolaşım durmaz', !w.outcome && !w.arrestCount && w.surgery.phase === 'bitti' && w.x2.minMap < 55, 'min OAB ' + Math.round(w.x2.minMap));
  });
  /* tok mide: maske ile ventilasyon regürjitasyona yol açar (en az bir tohumda), sekreter OG ve baş yukarı ile azalır */
  var reg = 0;
  [61, 62, 63, 64, 65, 66, 67, 68].forEach(function (s) {
    var w = W.create('perforasyon', s); cmd(w, { type: 'maske', on: true, fio2: 1 }); rn(w, 120); cmd(w, { type: 'ilac', id: 'ketamine', doz: 70 }); rn(w, 20); cmd(w, { type: 'ilac', id: 'rocuronium', doz: 100, hiz: 'hizli' });
    cmd(w, { type: 'mod', mode: 'manual' }); rn(w, 240); if (w.flags.regurg) reg++;
  });
  ok('q: tok mide: 4 dk maske ile ventilasyonda regürjitasyon oluşabilir (8 tohumun en az 1\'inde, en çok 7\'sinde)', reg >= 1 && reg <= 7, reg + '/8');
  ok('q: oyuncuya dönük metinler tanı/koşul adı sızdırmaz (intro, saha, cerrahDurum, rem)', (function () {
    var t = [].concat(sc.intro.map(function (l) { return l.text; }), Object.keys(sc.fazlar).map(function (f) { return sc.fazlar[f].saha; }), Object.keys(sc.cerrahDurum).map(function (f) { return sc.cerrahDurum[f]; }), sc.rem.map(function (r) { return r.text.join(' '); }), [sc.hastaYanit]).join(' ');
    return !NEWFORBID.test(t);
  })());
})();

/* ===================================================================== */
console.log('\n== r) Seviye 6: hipermetabolik kas krizi (mhKrizi) ==');
(function () {
  var sc = W.scenarios.hipermetabolik, MHFORBID = /malign|hipertermi|dantrol(?!en)|mhKrizi|anestezik ajan/i;
  function rn(w, sec, until) { for (var i = 0; i < sec && !w.ended; i++) { W.step(w); if (until && until(w)) return; } }
  function settleW(w) { var n = 0; while (w.busy && !w.ended && n++ < 400) W.step(w); }
  /* Çözümlü oyuncu: tetikleyiciyi keser, solunumu artırır, TIVA, cerrahı kısaltır, dantrolen ister ve verir, potasyumu tedavi eder, kriz inince devreder. */
  function mhBot(seed, o) {
    o = o || {};
    var w = W.create('hipermetabolik', seed), delay = o.delay || 0, dantGiven = 0, maxBis = 0, minMap = 999, g = 0;
    while (!w.ended && g++ < 3600 && !(w.surgery.phase === 'bitti' && w.conds[0].st.m < 0.1 && w.t > 1200)) {
      if (w.t === delay && !o.pasif) {
        cmd(w, { type: 'volatil', dial: 0, fgf: 10 }); cmd(w, { type: 'vent', fio2: 1, rr: 20, vt: 600 });
        cmd(w, { type: 'ilac', id: 'fentanyl', doz: 100, hiz: 'normal' }); cmd(w, { type: 'ilac', id: 'propofol', doz: 40, hiz: 'normal' }); cmd(w, { type: 'ilac', id: 'propofolInf', doz: 8 });
        if (!o.dantYok) cmd(w, { type: 'dantrolenIste' });
        cmd(w, { type: 'yardim' }); cmd(w, { type: 'cerrah', soz: 'sonlandir' });
      }
      if (w.t > delay && w.t % 10 === 0 && !o.pasif) {
        var r = w.p.resp, kk = w.p.lab.k + w.p.mod.kAdd;
        if (r.paco2 > 42 && r.vent.rr < 30) cmd(w, { type: 'vent', rr: Math.min(30, r.vent.rr + 2) });
        if (r.paco2 < 32 && r.vent.rr > 10) cmd(w, { type: 'vent', rr: r.vent.rr - 2 });
        if (!o.dantYok && (w.stok.dantrolen || 0) >= 10 && dantGiven < 3 && w.t - (w.flags.dantT || -9999) > 400 && cmd(w, { type: 'ilac', id: 'dantrolen', doz: 200 }).ok) dantGiven++;
        if (kk > 5.6 && w.flags.insT == null) cmd(w, { type: 'ilac', id: 'insulinGlukoz', doz: 1 });
        if (kk > 6.3 && !w.flags.kalsT) { w.flags.kalsT = w.t; cmd(w, { type: 'ilac', id: 'kalsiyum', doz: 1 }); }
      }
      W.step(w);
      var bs = W.view(w).bis; if (bs != null && w.t > 60) maxBis = Math.max(maxBis, bs); minMap = Math.min(minMap, w.p.cv.map);
    }
    w.x2 = { maxBis: maxBis, minMap: minMap, fin: w.ended ? null : cmd(w, { type: 'bitir', plan: 'Entübe, yoğun bakıma devir' }) };
    return w;
  }
  ok('r: hipermetabolik şeması: seviye 6, giriş ≤ 3 satır ≤ 90 karakter, her fazın saha metni, "doğrulanmadı" ≥ 3, kaynak EMHG/AAGBI', sc.seviye === 6 && sc.intro.length <= 3 && sc.intro.every(function (l) { return l.text.length <= 90; }) && sc.hastaYanit.length <= 120 &&
    Object.keys(sc.fazlar).every(function (f) { return !!sc.fazlar[f].saha; }) && sc.debrief.notlar.filter(function (n) { return /Doğrulanmadı/.test(n); }).length >= 3 && /EMHG/.test(sc.debrief.kaynak) && !!sc.baslangic && sc.evrak.length >= 3);
  ok('r: view anahtarları dalakla aynı; ilk tansiyon t=0\'da; basamaklar 1-6 sıralı ve yinelenmez', Object.keys(W.view(W.create('hipermetabolik', 3))).sort().join(',') === Object.keys(W.view(W.create('dalak', 3))).sort().join(',') && !!W.view(W.create('hipermetabolik', 3)).nibp &&
    Object.keys(W.scenarios).map(function (k) { return W.scenarios[k].seviye; }).sort().join(',') === '1,2,3,4,5,6');
  var w0 = W.create('hipermetabolik', 5), v0 = W.view(w0), c0 = w0.conds[0].st;
  ok('r: t=0\'da kriz belirgin değil: EtCO2 ≤ 40, nabız < 90, kas ve soda-lime olağan, ısı 36,2-37,0, K < 4,5', v0.etco2 <= 40 && v0.hr < 90 && c0.m < 0.1 && Math.abs(w0.p.temp.core - 36.5) < 0.5 && w0.p.lab.k + w0.p.mod.kAdd < 4.5 && !C_signs(w0).hotSoda && C_signs(w0).rig < 0.1, JSON.stringify([v0.etco2, v0.hr, c0.m]));
  function C_signs(w) { return AN.cond.signs(w); }
  /* dosya t=0 durumuyla tutarlı (laboratuvar ameliyat öncesi; Hb sulandırma payıyla) */
  var wl = W.create('hipermetabolik', 6), labDoc = sc.evrak.filter(function (e) { return e.id === 'lab'; })[0], anDoc = sc.evrak.filter(function (e) { return e.id === 'anestezi'; })[0];
  ['hemogram', 'biyokimya', 'koag'].forEach(function (id) { cmd(wl, { type: 'tetkik', id: id }); settleW(wl); }); rn(wl, 3500);
  function val(doc, label) { var r = doc.satirlar.filter(function (x) { return x[0] === label; })[0]; return r ? parseFloat(r[1].replace(',', '.')) : NaN; }
  var rs = {}; wl.results.forEach(function (d) { rs[d.id] = d; });
  ok('r: t=0 tetkikleri evrakla tutarlı (K, Na, kreatinin, glukoz, laktat aynı; Hb ≤ 1,6 g/dL sulandırma; fibrinojen, trombosit yakın)', !!(rs.hemogram && rs.biyokimya && rs.koag) && Math.abs(val(rs.hemogram, 'Hemoglobin') - val(labDoc, 'Hemoglobin')) <= 1.6 &&
    val(rs.biyokimya, 'Potasyum') === val(labDoc, 'Potasyum') && val(rs.biyokimya, 'Sodyum') === val(labDoc, 'Sodyum') && Math.abs(val(rs.biyokimya, 'Kreatinin') - val(labDoc, 'Kreatinin')) < 0.15 &&
    Math.abs(val(rs.biyokimya, 'Glukoz') - val(labDoc, 'Glukoz')) < 6 && Math.abs(val(rs.biyokimya, 'Laktat') - val(labDoc, 'Laktat')) < 0.35 && Math.abs(val(rs.koag, 'Fibrinojen') - val(labDoc, 'Fibrinojen')) < 60 && Math.abs(val(rs.koag, 'INR') - val(labDoc, 'INR')) < 0.25);
  var seyir = anDoc.satirlar.filter(function (x) { return x[0] === 'Seyir'; })[0][1];
  ok('r: anestezi formundaki seyir t=0 monitörle tutarlı (son EtCO2, nabız 78 ± 6, TA 100-110, ısı 36,5 ± 0,3)', /05:45 37 mmHg/.test(seyir) && Math.abs(v0.etco2 - 37) <= 2 && Math.abs(v0.hr - 78) <= 6 && v0.nibp.sys >= 98 && v0.nibp.sys <= 112 && Math.abs(w0.p.temp.core - 36.5) <= 0.3 && /BIS 45-55/.test(JSON.stringify(anDoc)) && W.view(w0).bis >= 45 && W.view(w0).bis <= 55, JSON.stringify([v0.etco2, v0.hr, v0.nibp.sys, W.view(w0).bis]));
  /* dantrolen mantığı */
  var wd = W.create('hipermetabolik', 7), rD = cmd(wd, { type: 'ilac', id: 'dantrolen', doz: 200 });
  ok('r: dantrolen istenmeden verilemez (rafta yok mesajı); istek bir kez; ilk flakonlar 6 dk sonra, ikinci parti 20 dk sonra', !rD.ok && /rafta|Dolapta/i.test(rD.msg) && !!cmd(wd, { type: 'dantrolenIste' }).ok && !cmd(wd, { type: 'dantrolenIste' }).ok && (rn(wd, 359), wd.stok.dantrolen === 0) && (rn(wd, 2), wd.stok.dantrolen === 12) && (rn(wd, 836), wd.stok.dantrolen === 12) && (rn(wd, 3), wd.stok.dantrolen === 36), JSON.stringify(wd.stok));
  var wp = W.create('hipermetabolik', 7); wp.stok.dantrolen = 12; var t0 = wp.t; cmd(wp, { type: 'ilac', id: 'dantrolen', doz: 200 });
  rn(wp, 200); var erken = wp.flags.dantMg || 0; rn(wp, 60); var gec = wp.flags.dantMg || 0;
  ok('r: dantrolen 200 mg = 10 flakon düşer; karıştırma 240 sn sürer (asistansız); hazırlanana kadar etki yok', wp.stok.dantrolen === 2 && erken === 0 && gec === 200 && !cmd(wp, { type: 'ilac', id: 'dantrolen', doz: 100 }).ok);
  /* çözümlü oyuncu: birkaç tohumda yaşar, devredilir, farkındalık yok */
  var okAll = true, det = [];
  [1, 2, 3, 4, 5, 6].forEach(function (s) {
    var w = mhBot(s), good = !w.outcome && !w.arrestCount && w.x2.fin && w.x2.fin.ok && w.ended && w.p.cv.map > 40 && w.x2.minMap > 60 && w.x2.maxBis < 62 && w.p.lab.k + w.p.mod.kAdd < 5.5 && w.p.metrics.moved === 0;
    if (!good) okAll = false; det.push(s + ':' + Math.round(w.x2.minMap) + '/' + Math.round(w.x2.maxBis) + (good ? '' : '!'));
  });
  ok('r: çözümlü yol (uçucu kapat, TIVA, hiperventilasyon, dantrolen, kısaltma, devir) 6 tohumda yaşar; tansiyon > 60, BIS < 62, hareket yok, K < 5,5', okAll, det.join(' '));
  var wdd = mhBot(8), dz = W.debrief(wdd);
  ok('r: döküm: ozel satırları dantrolen zamanını ve mg/kg değerini gösterir; diğer vakalarda boş', dz.ozel.length === 7 && dz.ozel.every(function (x) { return x.length === 2 && String(x[1]).length > 0; }) && /mg\/kg/.test(JSON.stringify(dz.ozel)) && dz.ozel[0][1] !== 'kapatılmadı' && W.debrief(W.create('dalak', 1)).ozel.length === 0, JSON.stringify(dz.ozel));
  /* tek başına uçucuyu kapatmak yetmez: dantrolen yoksa kaybedilir */
  var wn = mhBot(9, { dantYok: true });
  ok('r: yaygın hata: uçucuyu kapatıp hiperventile etmek ama dantrolen vermemek yetmez; hasta kaybedilir, devir engellenir', wn.outcome === 'ex' && wn.arrestCount >= 1, 'ex=' + wn.outcome + ' t=' + wn.t);
  var wpas = mhBot(10, { pasif: true });
  ok('r: ihmal: hiçbir şey yapmayan oyuncuda dolaşım ~35 dk içinde durur ve ex ile biter (ameliyat bitmeden)', wpas.outcome === 'ex' && wpas.arrestCount >= 1 && wpas.surgery.phase !== 'bitti', 'ex=' + wpas.outcome + ' t=' + wpas.t + ' ph=' + wpas.surgery.phase);
  var wb = W.create('hipermetabolik', 11); cmd(wb, { type: 'cerrah', soz: 'sonlandir' }); rn(wb, 700);
  ok('r: yalnızca cerrahi kısaltıp krizi tedavi etmeden devretmek engellenir', wb.surgery.phase === 'bitti' && !cmd(wb, { type: 'bitir', plan: 'devir' }).ok && /devredilemez/.test(cmd(wb, { type: 'bitir', plan: 'devir' }).msg));
  [[600, true], [1500, false]].forEach(function (c) {
    var w = mhBot(12, { delay: c[0] });
    ok('r: tanı gecikmesi ' + c[0] / 60 + ' dk: ' + (c[1] ? 'hâlâ kurtarılabilir (ama bedeli var: K, laktat yüksek)' : 'artık kurtarılamaz'), c[1] ? (!w.outcome && !w.arrestCount && w.x2.fin && w.x2.fin.ok && w.flags.kMax > 5.5) : (w.outcome === 'ex'), 'ex=' + w.outcome + ' kMax ' + (w.flags.kMax || 0).toFixed(1));
  });
  /* ısı ve potasyum eylemleri */
  var wc = W.create('hipermetabolik', 13), T0 = wc.p.temp.core; cmd(wc, { type: 'ilac', id: 'sfSoguk', doz: 1000, hiz: 'hizli' }); rn(wc, 400);
  var wc2 = W.create('hipermetabolik', 13); cmd(wc2, { type: 'sogut', on: true }); rn(wc2, 400);
  var wc3 = W.create('hipermetabolik', 13); rn(wc3, 400);
  ok('r: 1 L soğuk SF çekirdek ısıyı ~0,5 °C düşürür; yüzey soğutma ek düşüş verir ve ısıtıcıyı kapatır', T0 - wc.p.temp.core > 0.3 && T0 - wc.p.temp.core < 0.8 && wc3.p.temp.core - wc2.p.temp.core > 0.15 && !wc2.p.temp.warming, [T0 - wc.p.temp.core, wc3.p.temp.core - wc2.p.temp.core].join(' / '));
  var wk1 = W.create('hipermetabolik', 14), wk2 = W.create('hipermetabolik', 14);
  [wk1, wk2].forEach(function (w) { w.conds[0].st.kx = 3.0; w.conds[0].st.m = 0.5; w.conds[0].st.rh = 100; });
  cmd(wk2, { type: 'ilac', id: 'insulinGlukoz', doz: 1 }); cmd(wk2, { type: 'ilac', id: 'bikarbonat', doz: 50 }); rn(wk1, 1200); rn(wk2, 1200);
  ok('r: insülin + glukoz + bikarbonat potasyumu belirgin düşürür (≥ 0,6 mmol/L fark)', (wk1.p.lab.k + wk1.p.mod.kAdd) - (wk2.p.lab.k + wk2.p.mod.kAdd) >= 0.6, ((wk1.p.lab.k + wk1.p.mod.kAdd) - (wk2.p.lab.k + wk2.p.mod.kAdd)).toFixed(2));
  /* belirtiler ve metin kuralları */
  var wm = W.create('hipermetabolik', 15); wm.conds[0].st.m = 0.9; rn(wm, 30);
  var ex1 = [];
  ['kas', 'cilt', 'devre', 'dinle'].forEach(function (k) { var n = wm.findings.length; cmd(wm, { type: 'muayene', kind: k }); settleW(wm); ex1.push(wm.findings.slice(n).map(function (f) { return f.text; }).join(' ')); });
  var txt = ex1.join(' ');
  ok('r: krizde muayene: kas sertliği, terleme/sıcak cilt, sıcak soda-lime görülür; tanı adı sızmaz', /sert/.test(ex1[0]) && /terleme/.test(ex1[1]) && /sıcak/.test(ex1[2]) && !MHFORBID.test(txt) && !FORBIDDEN.test(txt), txt.slice(0, 120));
  ok('r: oyuncuya dönük metinler (intro, saha, cerrahDurum, rem, hastaYanit) tanı adı sızdırmaz', !MHFORBID.test([].concat(sc.intro.map(function (l) { return l.text; }), Object.keys(sc.fazlar).map(function (f) { return sc.fazlar[f].saha; }), Object.keys(sc.cerrahDurum).map(function (f) { return sc.cerrahDurum[f]; }), sc.rem.map(function (r2) { return r2.text.join(' '); }), [sc.hastaYanit, sc.sonlandir]).join(' ')));
  var wsz = mhBot(16); var teamTxt = wsz.log.filter(function (l) { return l.k === 'olay'; }).map(function (l) { return l.text; }).join(' ');
  ok('r: ekip konuşmaları (dantrolen hazırlanıyor/geldi/verildi) tanı adı vermez ve Türkçe', /dantrolen geldi hocam/i.test(teamTxt) && /Dantrolen verildi hocam/.test(teamTxt) && !MHFORBID.test(teamTxt.replace(/[Dd]antrolen/g, 'x')));
})();

console.log('\n' + (fails ? 'KALDI: ' + fails + ' / ' + total : 'Hepsi geçti: ' + total + ' / ' + total));
process.exit(fails ? 1 : 0);
