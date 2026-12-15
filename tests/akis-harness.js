'use strict';
/* Yönlendirme sınaması için koşum: ui.js içindeki aşama/satır/tezgâh işlevlerini (stageOf, hintOf, dockItems, kotuDock)
   tarayıcı olmadan, gerçek motorla çalıştırır. Parçalar satır numarasıyla değil, çapa satırlarıyla kesilir. */
var fs = require('fs'), path = require('path');
var D = path.join(__dirname, '..', 'js') + path.sep;
['util', 'pk', 'waves', 'data', 'patient', 'conditions', 'world'].forEach(function (f) { require(D + f + '.js'); });
var AN = globalThis.AN, W = AN.world;
var src = fs.readFileSync(D + 'app' + path.sep + 'ui.js', 'utf8').split(/\r?\n/);
function at(re, from) { for (var i = from || 0; i < src.length; i++) if (re.test(src[i])) return i; throw new Error('çapa yok: ' + re); }
function blok(startRe, endRe) { var a = at(startRe), b = at(endRe, a + 1); return src.slice(a, b + 1).join('\n'); }
var body = [
  blok(/^const LADDER_ALL = /, /^}$/),
  src[at(/^const LABL = /)],
  blok(/^  const w = \(\) => app\.world;/, /^  const K = key =>/),
  blok(/^  \/\* -+ Aşama = iş akışındaki yer/, /^  function hintOf\(v\) \{/).split('\n').slice(0, -1).join('\n'),
  blok(/^  function hintOf\(v\) \{/, /^  }$/),
  blok(/^  function dockItems\(v\) \{/, /^  }$/),
  blok(/^  function dantEk\(it, v\) \{/, /^  }$/),
  blok(/^  function kotuDock\(/, /^  }$/)
].join('\n').replace('export function', 'function');
var pre = 'const U = AN.util; let hl = new Set(), dockSig = ""; const openAt=()=>{}, openDesk=()=>{}, openMonitor=()=>{}, cmd=()=>{}, bark=()=>{}; const docs=()=>W.scenarios[w().scenario].evrak.concat((w().results||[]));\n';
var post = '\nreturn { hintOf, dockItems, R, stageOf, kotuMu, uiAlarm, regurMu };';
var fn = new Function('AN', 'W', 'app', pre + body + post);
exports.W = W;
exports.make = function (sid, seed) {
  var app = { speed: 1, setSpeed: function () {}, world: W.create(sid, seed || 1) };
  var api = fn(AN, W, app);
  api.app = app; api.w = app.world;
  api.sync = function () {   /* ui.js frame() içindeki saniyelik güncellemelerin eşdeğeri */
    var v = W.view(app.world), S = api.R(), sec = v.airway === 'ett' || v.airway === 'lma';
    if (sec) { if (S.tupT == null) S.tupT = v.t; } else S.tupT = null;
    if (v.cpr) { if (S.cprT0 == null) S.cprT0 = v.t; } else S.cprT0 = null;
    if (!v.arrest && S.adrT != null && v.t - S.adrT > 600) S.adrT = null;
    var mp = v.art ? v.art.map : (v.nibp ? v.nibp.map : null);
    if ((v.inf.nor > 0 || v.inf.adr > 0) && !v.arrest && mp != null && mp > 120) { if (S.hiFrom == null) S.hiFrom = v.t; if (v.t - S.hiFrom >= 15) S.hiT = v.t; } else S.hiFrom = null;
    if (!v.conscious) S.uyudu = true;
    return v;
  };
  api.act = function (c) {   /* ui cmd() + acted() eşdeğeri */
    var r = W.dispatch(app.world, c), S = api.R();
    if (r.ok) {
      if (c.type === 'ilac') { S.given[c.id] = true; if (c.id === 'es' || c.id === 'tdp' || c.id === 'trombosit') S.kanT = app.world.t; if (c.id === 'adrenalin1mg') S.adrT = app.world.t; if (c.id === 'rocuronium' || c.id === 'succinylcholine') S.relT = app.world.t; if (c.id === 'dantrolen') S.dantT = app.world.t; var kd = W.catalog.find(function (x) { return x.id === c.id; }); if (kd && (kd.grup === 'Dolaşım' || kd.grup === 'Sıvı ve kan')) S.vazoT = app.world.t; }
      if (c.type === 'vent' && (c.rr != null || c.vt != null) && S.kotuCo2) { if (S.solT == null) { S.solT = app.world.t; S.solCo2 = W.view(app.world).etco2; } S.solSon = app.world.t; }
      if (['ilac', 'vent', 'mod', 'tupCek', 'maske', 'volatil', 'entube', 'lma', 'sogut'].indexOf(c.type) >= 0) S.sonIsT = app.world.t;
      if (c.type === 'ilac' && (c.id === 'propofol' || c.id === 'ketamine')) S.indT = app.world.t;
      if (c.type === 'kanIste') S.kanIstendi = true;
      if (c.type === 'muayene') { if (c.kind !== 'tof' && !(c.kind === 'saha' && S.kotuSol)) S.muaT = app.world.t; if (S.solT != null && app.world.t - S.solT > 90) S.co2Bak = true; S.seen.muayene = true; if (c.kind === 'dinle') S.seen.dinle2 = true; if (c.kind === 'tof' && app.world.surgery.phase === 'bitti') S.seen.tofBitis = true; }
      if (c.type === 'entube' || c.type === 'lma') S.seen.dinle2 = false;
    } else if (c.type === 'bitir') S.bitirRed = app.world.t; else if (c.type === 'kanIste') S.kanRed = app.world.t;
    return r;
  };
  api.dosya = function () { api.R().seen.dosya = true; };
  api.step = function (n) { for (var i = 0; i < (n || 1); i++) { W.step(app.world); api.sync(); } };
  api.settle = function () { var n = 0; while (app.world.busy && n++ < 300) api.step(1); };
  api.look = function () {
    var v = api.sync(), items = api.dockItems(v);
    var hn = api.hintOf(v); if (hn && hn.length > (module.exports.enUzun || {len: 0}).len) module.exports.enUzun = { len: hn.length, hint: hn };
    return { v: v, stg: api.stageOf(v), hint: hn, items: items, labels: items.map(function (x) { return x.label; }), pri: items.filter(function (x) { return x.pri; }).map(function (x) { return x.label; }) };
  };
  api.show = function (tag) {
    var k = api.look(), v = k.v;
    console.log('[' + tag + '] t=' + v.t + ' stg=' + k.stg + ' ph=' + v.phase + ' spo2=' + v.spo2 + ' map=' + (v.art ? v.art.map : v.nibp && v.nibp.map) + ' hr=' + v.hr + ' co2=' + v.etco2 + ' al=' + v.alarms.map(function (a) { return a.id + a.lvl; }).join(',') + (v.arrest ? ' ARREST' : '') + '\n   SATIR: ' + k.hint + '\n   TEZGÂH: ' + k.items.map(function (x) { return (x.pri ? '*' : '') + x.label + (x.on ? '(açık)' : '') + (x.go ? '(go)' : ''); }).join(' | '));
  };
  return api;
};
