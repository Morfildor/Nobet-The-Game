/* Hasta monitörü: sweep (silme çubuklu) dalga biçimleri, sayısal değerler, alarm şeridi ve trend grafiği.
   Tek bir canvas çizer; aynı canvas hem sahnedeki 3B monitörde doku, hem tam ekran panelde kullanılır.
   Girdi: AN.world.view(w) nesnesi. AN.waves dalga üreticileri window.AN üzerinden okunur. */

const FONT_NUM = '"Bahnschrift SemiCondensed","Bahnschrift","DIN Alternate","Roboto Condensed","sans-serif-condensed","Arial Narrow","Segoe UI",system-ui,sans-serif';
const FONT_UI = '"Segoe UI",Roboto,"Helvetica Neue",Arial,system-ui,sans-serif';

const COL = {
  bg: '#03060a', row: '#050a0f', rowEdge: '#12212b', bar: '#070d13',
  grid: 'rgba(120,170,200,0.075)', gridMaj: 'rgba(120,170,200,0.15)',
  text: '#e2edf4', dim: '#7391a2', dimmer: '#3b505c',
  ecg: '#3cf27c', pleth: '#34e0ff', art: '#ff4b4b', co2: '#ffe24a',
  bis: '#ff80dc', temp: '#ffffff', o2: '#d6e6f0',
  agent: { sevo: '#ffd23f', des: '#4da6ff', iso: '#c28bff' },
  a3: '#ff2a36', a2: '#ffd51c', a1: '#34d4ff', ink: '#05090d'
};

const N = 900;             /* sütun sayısı (tuval pikseli) */
const X0 = 16;             /* dalga alanının sol kenarı */
const COLS_PER_SEC = 150;  /* EKG, pleth, art: 150 px/sn (~25 mm/s hissi, ekran başına 6 sn) */
const CO2_PER_SEC = 50;    /* kapnogram: 50 px/sn, ekran başına 18 sn */
const SUB = 3;             /* sütun başına alt örnek (R tepesini kaçırmamak için) */
const DT = 1 / (COLS_PER_SEC * SUB);
const GAP = 26;            /* silme çubuğu genişliği */
const ROW_Y = [46, 178, 310, 442];
const ROW_H = 130;
const PANEL_X = 940, PANEL_R = 1266;
const STRIP_Y = 578, STRIP_H = 134;
const MAX_STEPS = 6000;

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const f1 = x => x.toFixed(1).replace('.', ',');
const f0 = x => String(Math.round(x));
const isNum = x => typeof x === 'number' && isFinite(x);

function fmtAgo(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return sec + ' sn önce';
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ' dk' + (s ? ' ' + s + ' sn' : '') + ' önce';
}

export function createMonitor(opts) {
  opts = opts || {};
  const AN = window.AN, WV = AN.waves;
  const W = opts.width || 1280, H = opts.height || 720;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W; bgCanvas.height = H;

  /* ---------- Dalga tamponları (fiziksel birimlerde) ---------- */
  const buf = { ecg: new Float32Array(N).fill(NaN), pleth: new Float32Array(N).fill(NaN), art: new Float32Array(N).fill(NaN), co2: new Float32Array(N).fill(NaN) };
  let head = 0, headC = 0;

  const S = {
    T: 0, acc: 0, sub: 0,
    beatStart: 0, nextBeat: 0, rr: 0.8, prevRr: 0.8, seed: 0.3, rSeed: 12345,
    lastRT: -9, lastHr: 75,
    breathStart: 0, period: 4, ti: 1.6, etL: 0, etShown: 0, breathNo: 0,
    ecgPk: 0, started: false,
    artHi: 200, co2Hi: 60,
    nib: { sys: null, dia: null, map: null }
  };
  /* Görüntülenen sayılar (monitör gibi ortalanmış) */
  const D = { hr: null, spo2: null, sys: null, dia: null, map: null, temp: null, bis: null };
  let V = null;     /* son görünüm nesnesi */
  let C = null;     /* dalga bağlamı */

  function rnd() { S.rSeed = (S.rSeed * 1664525 + 1013904223) >>> 0; return S.rSeed / 4294967296; }

  function smooth(key, target, dt, tau) {
    if (!isNum(target)) { D[key] = null; return; }
    if (!isNum(D[key]) || dt > 30) { D[key] = target; return; }
    D[key] += (target - D[key]) * (1 - Math.exp(-dt / tau));
  }

  /* ---------- Dalga bağlamı: görünümden türetilen sabitler ---------- */
  function context(v) {
    const c = {};
    const arrest = !!v.arrest;
    c.cpr = !!v.cpr;
    c.arrest = arrest;
    c.rhythm = v.rhythm || 'sinus';
    c.pea = arrest && c.rhythm === 'sinus';
    if (v.hr > 0) S.lastHr = v.hr;
    let hr = v.hr;
    if (!(hr > 0)) hr = c.pea ? clamp(S.lastHr * 0.7, 35, 80) : c.rhythm === 'vt' ? 180 : 60;
    c.hr = clamp(hr, 20, 260);
    c.perf = clamp(v.perf == null ? 1 : v.perf, 0, 1);
    c.splNull = v.spo2 == null;
    c.pAmp = c.splNull ? 0 : clamp(0.18 + 0.82 * Math.pow(c.perf, 0.7), 0, 1);
    c.pulsatile = !arrest || c.cpr;           /* nabız dalgası var mı */
    c.art = v.art || null;
    c.vent = v.mode === 'vent' || v.mode === 'manual';
    /* solunum zamanlaması */
    let period = 0, ti = 0;
    if (v.mode === 'vent' && v.mech && v.mech.period > 0.5) { period = v.mech.period; ti = v.mech.ti; }
    else if (v.rr > 0) { period = 60 / v.rr; ti = period * (v.mode === 'manual' ? 0.33 : 0.4); }
    c.period = period; c.ti = ti;
    c.co2on = !!v.hasCo2 && period > 0 && isNum(v.etco2) && v.etco2 > 0.5;
    c.et = isNum(v.etco2) ? v.etco2 : 0;
    c.obstruct = v.obstruct || 0; c.cleft = v.cleft || 0;
    return c;
  }

  /* ---------- Bir alt adım ---------- */
  function newBeat(c, T) {
    S.prevRr = S.rr;
    S.beatStart = S.nextBeat;
    let rr = 60 / c.hr;
    if (c.rhythm === 'sinus') rr *= 1 + 0.03 * (rnd() - 0.5);
    S.rr = clamp(rr, 0.2, 3);
    S.nextBeat = S.beatStart + S.rr;
    S.seed = rnd();
    S.lastRT = S.beatStart + 0.2;
  }

  function stepOnce() {
    const c = C, v = V, T = (S.T += DT);
    /* kalp atımı */
    if (T >= S.nextBeat) { if (S.nextBeat < T - 1) S.nextBeat = T; newBeat(c, T); }
    else {
      const want = S.beatStart + 60 / c.hr;
      if (S.nextBeat > want + 0.08) { S.nextBeat = Math.max(want, T + 0.02); S.rr = S.nextBeat - S.beatStart; }
    }
    /* solunum */
    if (c.period > 0) {
      let guard = 0;
      while (T - S.breathStart >= S.period && guard++ < 50) { S.breathStart += S.period; startBreath(c); }
      if (guard >= 50) S.breathStart = T;
    }
    const tBeat = T - S.beatStart;
    /* EKG */
    let e;
    const wide = c.pea ? 1.9 : 1;
    if (c.rhythm === 'vf') e = WV.ecg(tBeat, S.rr, { rhythm: 'vf', absT: T });
    else if (c.rhythm === 'asystole') e = WV.ecg(tBeat, S.rr, { rhythm: 'asystole', seed: S.seed });
    else if (c.rhythm === 'vt') e = WV.ecg(tBeat, S.rr, { rhythm: 'vt' });
    else {
      const o = { rhythm: 'sinus', wide, seed: S.seed };
      e = WV.ecg(tBeat, S.rr, o);
      if (tBeat + S.prevRr < 0.7) e += WV.ecg(tBeat + S.prevRr, S.prevRr, o);
    }
    e += (rnd() - 0.5) * 0.012;
    if (c.cpr) {
      const ph = (T * 110 / 60) % 1;
      e += 0.5 * Math.sin(2 * Math.PI * ph) + 0.22 * Math.sin(4 * Math.PI * ph + 1.0);
    }
    if (Math.abs(e) > Math.abs(S.ecgPk)) S.ecgPk = e;
    /* nabız kaynağı */
    let tR, rrP;
    if (c.cpr) { rrP = 60 / 110; tR = ((T * 110 / 60) % 1) * rrP; }
    else { rrP = S.rr; tR = T - S.lastRT; }
    /* solunum evresi (dalgalanma için) */
    const bph = c.period > 0 ? ((T - S.breathStart) / c.period) % 1 : 0;
    const respSwing = c.vent && c.period > 0 ? Math.sin(2 * Math.PI * bph) : 0;
    /* pleth */
    let pl;
    if (c.splNull || !c.pulsatile) pl = 0.03 + (rnd() - 0.5) * 0.03;
    else pl = WV.pulse(tR, rrP, c.cpr ? 0.07 : 0.25, 0.5 - 0.2 * (1 - c.perf), false) * c.pAmp * (1 + 0.04 * respSwing) + 0.025 * respSwing * c.pAmp + (rnd() - 0.5) * 0.008;
    S.pleth = pl;
    /* arter */
    let ar = NaN;
    if (c.art) {
      const sys = c.art.sys, dia = c.art.dia;
      if (!c.pulsatile) ar = c.art.map + (rnd() - 0.5) * 0.4;
      else {
        const pv = WV.pulse(tR, rrP, c.cpr ? 0.03 : 0.12, 0.55, true);
        const swing = 1 + 0.05 * respSwing;
        ar = dia + (sys - dia) * clamp(pv / 1.0, 0, 1.05) * swing + (rnd() - 0.5) * 0.3;
      }
    }
    S.art = ar;
    /* kapnogram */
    S.co2 = capnoValue(c, T);
    S.sub++;
    if (S.sub % SUB === 0) {
      buf.ecg[head] = S.ecgPk; S.ecgPk = 0;
      buf.pleth[head] = S.pleth;
      buf.art[head] = S.art;
      head = (head + 1) % N;
    }
    if (S.sub % (SUB * (COLS_PER_SEC / CO2_PER_SEC)) === 0) {
      buf.co2[headC] = S.co2;
      headC = (headC + 1) % N;
    }
  }

  function startBreath(c) {
    S.period = c.period; S.ti = c.ti;
    S.breathNo++;
    const target = c.co2on ? c.et : 0;
    S.etL = S.etL > 0 && target > 0 ? S.etL + (target - S.etL) * 0.8 : target;
  }

  function capnoValue(c, T) {
    if (!c.co2on || c.period <= 0) { S.etL = 0; return 0; }
    if (S.etL <= 0.01) S.etL = c.et;
    const tb = T - S.breathStart;
    const v = WV.capno(clamp(tb, 0, S.period), S.period, S.ti, { et: S.etL, base: 0, obstruct: c.obstruct, cleft: c.cleft });
    return v + (rnd() - 0.5) * 0.35;
  }

  function advance(dt) {
    S.acc += dt;
    let steps = Math.floor(S.acc / DT);
    S.acc -= steps * DT;
    if (steps > MAX_STEPS) {
      S.T += (steps - MAX_STEPS) * DT; steps = MAX_STEPS;
      if (S.nextBeat < S.T) S.nextBeat = S.T;
      if (S.period > 0) S.breathStart += Math.floor((S.T - S.breathStart) / S.period) * S.period;
    }
    for (let i = 0; i < steps; i++) stepOnce();
  }

  /* ---------- Çizim yardımcıları ---------- */
  function rr_(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function txt(s, x, y, size, color, align, weight, fam, glow) {
    ctx.font = (weight || 600) + ' ' + size + 'px ' + (fam || FONT_NUM);
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
    ctx.fillText(s, x, y);
    if (glow) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
  }
  function label(s, x, y, size, color, align, weight) { txt(s, x, y, size, color, align, weight || 700, FONT_UI); }

  /* Alarm kaynaklı sayı hücresi seviyesi */
  function alarmLevels(v) {
    const L = { hr: 0, spo2: 0, bp: 0, nibp: 0, co2: 0, paw: 0, bis: 0 };
    const map = { hr: 'hr', arrest: 'hr', spo2: 'spo2', map: 'bp', nibp: 'nibp', apne: 'co2', etco2: 'co2', paw: 'paw', bis: 'bis' };
    (v.alarms || []).forEach(a => { const k = map[a.id]; if (k) L[k] = Math.max(L[k], a.lvl); });
    return L;
  }
  const alarmCol = l => l === 3 ? COL.a3 : l === 2 ? COL.a2 : COL.a1;
  function flashOn(l, now) { return l === 3 ? Math.floor(now / 330) % 2 === 0 : l === 2 ? Math.floor(now / 600) % 2 === 0 : false; }
  /* Alarmlı sayı bloğu arkaplanı; true dönerse yazı koyu renk olmalı */
  function alarmBlock(l, now, x, y, w, h) {
    if (!l) return false;
    const col = alarmCol(l);
    if (l === 1) { ctx.strokeStyle = col; ctx.lineWidth = 2; rr_(x, y, w, h, 8); ctx.stroke(); return false; }
    if (flashOn(l, now)) { ctx.fillStyle = col; rr_(x, y, w, h, 8); ctx.fill(); return true; }
    ctx.strokeStyle = col; ctx.globalAlpha = 0.55; ctx.lineWidth = 2; rr_(x, y, w, h, 8); ctx.stroke(); ctx.globalAlpha = 1;
    return false;
  }

  /* ---------- Statik arkaplan ---------- */
  function buildBackground() {
    const g = bgCanvas.getContext('2d');
    g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = COL.bar; g.fillRect(0, 0, W, 44);
    g.fillStyle = COL.rowEdge; g.fillRect(0, 44, W, 1);
    for (let i = 0; i < 4; i++) {
      const y = ROW_Y[i];
      const gr = g.createLinearGradient(0, y, 0, y + ROW_H);
      gr.addColorStop(0, '#060c11'); gr.addColorStop(1, '#04080c');
      g.fillStyle = gr; g.fillRect(8, y, W - 16, ROW_H);
      g.strokeStyle = COL.rowEdge; g.lineWidth = 1; g.strokeRect(8.5, y + 0.5, W - 17, ROW_H - 1);
      /* dikey çizgiler */
      const perSec = i === 3 ? CO2_PER_SEC : COLS_PER_SEC;
      const step = perSec * 0.2;
      for (let k = 0; k * step <= N; k++) {
        g.strokeStyle = (k % 5 === 0) ? COL.gridMaj : COL.grid;
        const x = Math.round(X0 + k * step) + 0.5;
        g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x, y + ROW_H - 2); g.stroke();
      }
      /* panel ayırıcı */
      g.strokeStyle = COL.rowEdge; g.beginPath(); g.moveTo(PANEL_X - 10.5, y + 6); g.lineTo(PANEL_X - 10.5, y + ROW_H - 6); g.stroke();
    }
    /* ECG yatay çizgiler */
    const y0 = ROW_Y[0];
    for (let k = 1; k < 4; k++) {
      g.strokeStyle = COL.grid; g.beginPath(); g.moveTo(X0, y0 + k * 32.5 + 0.5); g.lineTo(X0 + N, y0 + k * 32.5 + 0.5); g.stroke();
    }
    const y1 = ROW_Y[1];
    for (let k = 1; k < 4; k++) {
      g.strokeStyle = COL.grid; g.beginPath(); g.moveTo(X0, y1 + k * 32.5 + 0.5); g.lineTo(X0 + N, y1 + k * 32.5 + 0.5); g.stroke();
    }
  }
  buildBackground();

  /* ---------- İz çizimi ---------- */
  function segPath(arr, a, b, yOf, closeY) {
    const p = new Path2D();
    let pen = false, firstX = 0, lastX = 0;
    for (let i = a; i <= b; i++) {
      const v = arr[i];
      if (!isNum(v)) { if (pen && closeY != null) { p.lineTo(lastX, closeY); p.lineTo(firstX, closeY); p.closePath(); } pen = false; continue; }
      const x = X0 + i + 0.5, y = yOf(v);
      if (!pen) { p.moveTo(x, y); pen = true; firstX = x; } else p.lineTo(x, y);
      lastX = x;
    }
    if (pen && closeY != null) { p.lineTo(lastX, closeY); p.lineTo(firstX, closeY); p.closePath(); }
    return p;
  }
  function drawTrace(arr, hd, yOf, color, o) {
    o = o || {};
    const segs = [];
    const aStart = Math.max(0, hd + GAP - N), aEnd = hd - 1, bStart = hd + GAP;
    if (aEnd >= aStart) segs.push([aStart, aEnd]);
    if (bStart <= N - 1) segs.push([bStart, N - 1]);
    ctx.save();
    ctx.beginPath(); ctx.rect(X0 - 2, o.top, N + 4, o.h); ctx.clip();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    segs.forEach(s => {
      if (o.fill != null) {
        const pf = segPath(arr, s[0], s[1], yOf, o.fill);
        ctx.fillStyle = color; ctx.globalAlpha = 0.16; ctx.fill(pf); ctx.globalAlpha = 1;
      }
      const p = segPath(arr, s[0], s[1], yOf, null);
      ctx.strokeStyle = color; ctx.globalAlpha = 0.14; ctx.lineWidth = 7; ctx.stroke(p);
      ctx.globalAlpha = 0.25; ctx.lineWidth = 4; ctx.stroke(p);
      ctx.globalAlpha = 1; ctx.lineWidth = 2.2; ctx.stroke(p);
    });
    /* öndeki parlak nokta */
    const li = (hd - 1 + N) % N, lv = arr[li];
    if (isNum(lv)) {
      const x = X0 + li + 0.5, y = yOf(lv);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, 9);
      rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.9; ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ---------- Üst çubuk ---------- */
  function drawTop(v, now) {
    label(String(v.oda || 'Acil Salon 1').toLocaleUpperCase('tr'), 18, 29, 19, '#8fb0c2', 'left', 600);
    txt(v.clock || '', W - 18, 33, 30, COL.text, 'right', 600);
    /* alarm şeritleri */
    const al = (v.alarms || []).slice().sort((a, b) => b.lvl - a.lvl);
    let x = 330;
    const xMax = W - 150;
    for (let i = 0; i < al.length; i++) {
      const a = al[i], t = a.text;
      ctx.font = '700 22px ' + FONT_UI;
      const w = ctx.measureText(t).width + 26;
      if (x + w > xMax) break;
      const y = 6, h = 32;
      const col = alarmCol(a.lvl);
      const on = a.lvl === 3 ? flashOn(3, now) : true;
      if (on) { ctx.fillStyle = col; rr_(x, y, w, h, 6); ctx.fill(); }
      else { ctx.strokeStyle = col; ctx.lineWidth = 2; rr_(x + 1, y + 1, w - 2, h - 2, 6); ctx.stroke(); }
      const ink = a.lvl === 3 ? '#ffffff' : COL.ink;
      txt(t, x + w / 2, y + 23, 22, on ? ink : col, 'center', 700, FONT_UI);
      x += w + 10;
    }
  }

  /* ---------- Satırlar ---------- */
  function rowLabel(i, name, color, extra) {
    const y = ROW_Y[i];
    label(name, X0 + 8, y + 22, 17, color, 'left', 700);
    if (extra) label(extra, X0 + 8 + ctx.measureText(name).width + 10, y + 22, 14, COL.dim, 'left', 600);
  }
  function panelLabel(i, name, unit, color) {
    const y = ROW_Y[i];
    label(name, PANEL_X, y + 26, 22, color, 'left', 800);
    ctx.font = '800 22px ' + FONT_UI;
    const w = ctx.measureText(name).width;
    label(unit, PANEL_X + w + 8, y + 26, 15, COL.dim, 'left', 600);
  }

  function drawEcg(v, L, now) {
    const y = ROW_Y[0], base = y + ROW_H * 0.64;
    rowLabel(0, 'II', COL.ecg, '1 mV  ·  25 mm/s');
    if (V && C) {
      const rh = C.rhythm;
      const tag = rh === 'vf' ? 'VF' : rh === 'vt' ? 'VT' : rh === 'asystole' ? 'ASİSTOLİ' : '';
      if (tag) label(tag, X0 + N - 12, y + 24, 20, COL.a3, 'right', 800);
      if (C.cpr) label('MASAJ', X0 + N - 12, y + 48, 17, COL.a2, 'right', 800);
    }
    drawTrace(buf.ecg, head, val => clamp(base - val * 60, y + 5, y + ROW_H - 5), COL.ecg, { top: y + 2, h: ROW_H - 4 });
    panelLabel(0, 'HR', '/dk', COL.ecg);
    /* atım göstergesi */
    const beat = V && S.T - S.lastRT >= 0 && S.T - S.lastRT < 0.16 && C && C.pulsatile !== false && D.hr > 0;
    ctx.fillStyle = beat ? COL.ecg : '#123320';
    ctx.beginPath(); ctx.arc(PANEL_R - 10, ROW_Y[0] + 20, 6, 0, 6.2832); ctx.fill();
    const lv = L.hr;
    const dark = alarmBlock(lv, now, PANEL_X - 2, y + 34, PANEL_R - PANEL_X + 4, ROW_H - 38);
    const s = D.hr == null ? '---' : f0(D.hr);
    txt(s, PANEL_R - 4, y + ROW_H - 12, 104, dark ? COL.ink : COL.ecg, 'right', 600, FONT_NUM, dark ? 0 : 16);
  }

  function drawPleth(v, L, now) {
    const y = ROW_Y[1], yT = y + 14, yB = y + ROW_H - 14;
    rowLabel(1, 'PLETH', COL.pleth);
    drawTrace(buf.pleth, head, val => clamp(yB - val / 1.05 * (yB - yT), y + 4, y + ROW_H - 4), COL.pleth, { top: y + 2, h: ROW_H - 4 });
    panelLabel(1, 'SpO2', '%', COL.pleth);
    const dark = alarmBlock(L.spo2, now, PANEL_X - 2, y + 34, PANEL_R - PANEL_X + 4, ROW_H - 38);
    const s = v.spo2 == null || D.spo2 == null ? '---' : f0(Math.min(100, D.spo2));
    txt(s, PANEL_R - 4, y + ROW_H - 12, 104, dark ? COL.ink : COL.pleth, 'right', 600, FONT_NUM, dark ? 0 : 16);
  }

  function artScale(v) {
    if (!v.art) return;
    const sys = D.sys == null ? v.art.sys : D.sys;
    const need = sys * 1.08;
    const steps = [100, 150, 200, 250, 300];
    let hi = S.artHi;
    if (need > hi) hi = steps.find(s => s >= need) || 300;
    else { const lower = steps.filter(s => s < hi).pop(); if (lower && need < lower * 0.85) hi = lower; }
    S.artHi = hi;
  }

  function drawArt(v, L, now) {
    const y = ROW_Y[2], yT = y + 12, yB = y + ROW_H - 12;
    if (v.art) {
      const hi = S.artHi;
      /* ölçek çizgileri */
      ctx.font = '600 13px ' + FONT_NUM;
      [0, 0.5, 1].forEach(f => {
        const gy = yB - f * (yB - yT);
        if (f > 0) { ctx.strokeStyle = COL.grid; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.moveTo(X0, gy + 0.5); ctx.lineTo(X0 + N, gy + 0.5); ctx.stroke(); ctx.setLineDash([]); }
      });
      rowLabel(2, 'ART', COL.art);
      [0.5, 1].forEach(f => txt(f0(hi * f), X0 + N - 6, yB - f * (yB - yT) + (f === 1 ? 12 : 4), 13, COL.dimmer, 'right', 600));
      drawTrace(buf.art, head, val => clamp(yB - val / hi * (yB - yT), y + 4, y + ROW_H - 4), COL.art, { top: y + 2, h: ROW_H - 4 });
      panelLabel(2, 'ART', 'mmHg', COL.art);
      const dark = alarmBlock(L.bp, now, PANEL_X - 2, y + 30, PANEL_R - PANEL_X + 4, ROW_H - 34);
      const ink = dark ? COL.ink : COL.art;
      const s = D.sys == null ? '---/---' : f0(D.sys) + '/' + f0(D.dia);
      txt(s, PANEL_R - 4, y + 82, 70, ink, 'right', 600, FONT_NUM, dark ? 0 : 14);
      txt('(' + (D.map == null ? '--' : f0(D.map)) + ')', PANEL_R - 4, y + ROW_H - 10, 40, ink, 'right', 600, FONT_NUM, dark ? 0 : 10);
      /* küçük NIBP */
      const nb = v.nibp;
      let ns = 'NIBP ';
      if (v.nibpBusy) ns += 'ölçülüyor…';
      else if (nb && nb.fail) ns += 'ölçülemedi';
      else if (nb) ns += nb.sys + '/' + nb.dia + ' (' + nb.map + ')  ·  ' + fmtAgo(v.t - nb.at);
      else ns += '---';
      label(ns, X0 + 76, y + 22, 14, COL.dim, 'left', 600);
    } else {
      drawNibp(v, L, now);
    }
  }

  function drawNibp(v, L, now) {
    const y = ROW_Y[2];
    const nb = v.nibp;
    rowLabel(2, 'NIBP', COL.art, 'ART hattı yok');
    panelLabel(2, 'NIBP', 'mmHg', COL.art);
    const lv = Math.max(L.bp, L.nibp);
    const dark = alarmBlock(lv, now, PANEL_X - 2, y + 34, PANEL_R - PANEL_X + 4, ROW_H - 38);
    const ink = dark ? COL.ink : COL.art;
    const glow = dark ? 0 : 14;
    const bx = PANEL_R - 4;
    const ok = nb && !nb.fail;
    if (v.nibpBusy) {
      txt('ölçülüyor…', bx, y + 84, 46, dark ? COL.ink : COL.a2, 'right', 600, FONT_UI, 0);
      if (ok) txt('önceki ' + nb.sys + '/' + nb.dia + ' (' + nb.map + ')', bx, y + ROW_H - 12, 22, COL.dim, 'right', 600, FONT_NUM);
    } else if (nb && nb.fail) {
      txt('ölçülemedi', bx, y + 84, 46, dark ? COL.ink : COL.a2, 'right', 600, FONT_UI, 0);
    } else if (ok) {
      txt(nb.sys + '/' + nb.dia, bx, y + 82, 70, ink, 'right', 600, FONT_NUM, glow);
      txt('(' + nb.map + ')', bx, y + ROW_H - 10, 40, ink, 'right', 600, FONT_NUM, glow ? 10 : 0);
    } else {
      txt('---/---', bx, y + 82, 70, COL.dimmer, 'right', 600, FONT_NUM);
    }
    /* sol alan: durum bilgisi ve döngü çubuğu */
    const ix = X0 + 22;
    if (v.nibpBusy) {
      label('Manşon şişiyor, ölçüm sürüyor', ix, y + 62, 26, COL.a2, 'left', 600);
      const ph = (now / 1400) % 1, bw = 520, bh = 12, by = y + 84;
      ctx.fillStyle = '#10202a'; rr_(ix, by, bw, bh, 6); ctx.fill();
      const fw = bw * (0.15 + 0.85 * Math.min(1, ph * 1.1));
      ctx.fillStyle = COL.a2; ctx.globalAlpha = 0.85; rr_(ix, by, fw, bh, 6); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      const ago = nb ? v.t - nb.at : null;
      label(nb ? (nb.fail ? 'Son deneme: ' : 'Son ölçüm: ') + fmtAgo(ago) : 'Henüz ölçüm yok', ix, y + 62, 26, nb && nb.fail ? COL.a2 : COL.text, 'left', 600);
      const iv = v.nibpInterval || 150;
      label('Otomatik, ' + f1(iv / 60) + ' dk aralıkla', ix, y + 94, 18, COL.dim, 'left', 600);
      if (nb) {
        const frac = clamp(ago / iv, 0, 1), bw = 520, bh = 8, by = y + 108;
        ctx.fillStyle = '#10202a'; rr_(ix, by, bw, bh, 4); ctx.fill();
        ctx.fillStyle = COL.art; ctx.globalAlpha = 0.7; rr_(ix, by, Math.max(8, bw * frac), bh, 4); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  function drawCo2(v, L, now) {
    const y = ROW_Y[3], yT = y + 14, yB = y + ROW_H - 14;
    const hi = S.co2Hi;
    const yOf = val => clamp(yB - val / hi * (yB - yT), y + 4, y + ROW_H - 4);
    ctx.font = '600 13px ' + FONT_NUM;
    [20, 40, 60].forEach(m => {
      if (m > hi) return;
      const gy = Math.round(yOf(m)) + 0.5;
      ctx.strokeStyle = m === 40 ? 'rgba(255,226,74,0.38)' : COL.grid; ctx.setLineDash(m === 40 ? [3, 5] : [2, 6]);
      ctx.beginPath(); ctx.moveTo(X0, gy); ctx.lineTo(X0 + N, gy); ctx.stroke(); ctx.setLineDash([]);
      txt(String(m), X0 + N - 6, gy - 3, 13, m === 40 ? 'rgba(255,226,74,0.6)' : COL.dimmer, 'right', 600);
    });
    rowLabel(3, 'CO2', COL.co2, 'mmHg  ·  ' + (N / CO2_PER_SEC) + ' sn');
    if (v.hasCo2) {
      drawTrace(buf.co2, headC, yOf, COL.co2, { top: y + 2, h: ROW_H - 4, fill: yB });
    } else {
      ctx.strokeStyle = COL.co2; ctx.globalAlpha = 0.25; ctx.setLineDash([2, 6]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X0, yB + 0.5); ctx.lineTo(X0 + N, yB + 0.5); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      label('Havayolu aracı yok', X0 + N / 2, y + ROW_H / 2 + 6, 20, COL.dimmer, 'center', 600);
    }
    panelLabel(3, 'EtCO2', 'mmHg', COL.co2);
    const dark = alarmBlock(L.co2, now, PANEL_X - 2, y + 34, 214, ROW_H - 38);
    const ink = dark ? COL.ink : COL.co2;
    const etS = !v.hasCo2 || v.etco2 == null ? '---' : f0(S.etShown);
    txt(etS, PANEL_X + 206, y + ROW_H - 12, 104, ink, 'right', 600, FONT_NUM, dark ? 0 : 16);
    /* RR */
    label('RR', PANEL_X + 232, y + 26, 22, COL.co2, 'left', 800);
    label('/dk', PANEL_X + 232 + 30, y + 26, 15, COL.dim, 'left', 600);
    const rrS = !v.hasCo2 || v.rr == null ? '---' : f0(S.rrShown != null ? S.rrShown : v.rr);
    txt(rrS, PANEL_R - 4, y + ROW_H - 22, 54, COL.co2, 'right', 600, FONT_NUM, 8);
  }

  /* ---------- Alt şerit ---------- */
  function cell(x, w, name, color) {
    ctx.fillStyle = '#060b10'; rr_(x, STRIP_Y, w, STRIP_H, 8); ctx.fill();
    ctx.strokeStyle = COL.rowEdge; ctx.lineWidth = 1; rr_(x + 0.5, STRIP_Y + 0.5, w - 1, STRIP_H - 1, 8); ctx.stroke();
    if (name) label(name, x + 12, STRIP_Y + 24, 18, color, 'left', 800);
  }

  function drawStrip(v, L, now) {
    const gap = 8, total = W - 28;
    const hasBis = v.bis != null || v.bisOn;
    const wTemp = 168, wBis = hasBis ? 150 : 0, wO2 = 196, wAg = 292;
    const used = wTemp + wBis + wO2 + wAg + gap * (hasBis ? 4 : 3);
    const wVent = total - used;
    let x = 14;
    /* TEMP */
    cell(x, wTemp, 'TEMP', COL.temp);
    label('°C', x + wTemp - 12, STRIP_Y + 24, 15, COL.dim, 'right', 600);
    txt(D.temp == null ? '---' : f1(D.temp), x + wTemp - 12, STRIP_Y + STRIP_H - 22, 66, D.temp == null ? COL.dimmer : COL.temp, 'right', 600, FONT_NUM, D.temp == null ? 0 : 8);
    x += wTemp + gap;
    /* BIS */
    if (hasBis) {
      cell(x, wBis, 'BIS', COL.bis);
      const dk = alarmBlock(L.bis, now, x + 6, STRIP_Y + 30, wBis - 12, STRIP_H - 36);
      txt(v.bis == null ? '---' : f0(D.bis == null ? v.bis : D.bis), x + wBis - 14, STRIP_Y + STRIP_H - 22, 72, dk ? COL.ink : (v.bis == null ? COL.dimmer : COL.bis), 'right', 600, FONT_NUM, dk || v.bis == null ? 0 : 8);
      x += wBis + gap;
    }
    /* FiO2 / EtO2 */
    cell(x, wO2, '', COL.o2);
    const fi = isNum(v.fio2) ? Math.round(v.fio2 * 100) : null;
    const et = isNum(v.etO2) && v.hasCo2 ? Math.round(v.etO2 * 100) : null;
    label('FiO2', x + 12, STRIP_Y + 46, 18, COL.o2, 'left', 800);
    label('%', x + 64, STRIP_Y + 46, 14, COL.dim, 'left', 600);
    txt(fi == null ? '---' : String(fi), x + wO2 - 12, STRIP_Y + 54, 50, COL.o2, 'right', 600, FONT_NUM, 6);
    label('EtO2', x + 12, STRIP_Y + 106, 18, COL.o2, 'left', 800);
    label('%', x + 64, STRIP_Y + 106, 14, COL.dim, 'left', 600);
    txt(et == null ? '---' : String(et), x + wO2 - 12, STRIP_Y + 114, 50, et == null ? COL.dimmer : COL.o2, 'right', 600, FONT_NUM, et == null ? 0 : 6);
    x += wO2 + gap;
    /* Ajan */
    const ag = v.agent || 'sevo';
    const agCol = COL.agent[ag] || COL.text;
    const agName = ag === 'sevo' ? 'SEVO' : ag === 'des' ? 'DES' : 'İZO';
    const active = (v.dial > 0) || (v.etAgent > 0.05) || (v.fiAgent > 0.05);
    cell(x, wAg, '', agCol);
    if (active) {
      label(agName, x + 12, STRIP_Y + 28, 22, agCol, 'left', 800);
      label('MAC', x + wAg - 100, STRIP_Y + 28, 16, COL.dim, 'left', 700);
      txt(f1(Math.max(0, v.mac || 0)), x + wAg - 12, STRIP_Y + 30, 30, COL.text, 'right', 600, FONT_NUM);
      label('Et', x + 12, STRIP_Y + 104, 18, COL.dim, 'left', 700);
      txt(f1(Math.max(0, v.etAgent || 0)), x + 104, STRIP_Y + 112, 64, agCol, 'left', 600, FONT_NUM, 8);
      label('Fi', x + wAg - 94, STRIP_Y + 82, 16, COL.dim, 'left', 700);
      txt(f1(Math.max(0, v.fiAgent || 0)), x + wAg - 12, STRIP_Y + 86, 32, COL.text, 'right', 600, FONT_NUM);
      label('%', x + wAg - 94, STRIP_Y + 118, 14, COL.dim, 'left', 600);
      label('Fi / Et', x + 12, STRIP_Y + 58, 14, COL.dim, 'left', 600);
    } else {
      label(agName, x + 12, STRIP_Y + 28, 22, COL.dimmer, 'left', 800);
      txt('---', x + wAg - 14, STRIP_Y + STRIP_H - 22, 52, COL.dimmer, 'right', 600, FONT_NUM);
      label('Volatil ajan kapalı', x + 12, STRIP_Y + 60, 15, COL.dimmer, 'left', 600);
    }
    x += wAg + gap;
    /* Ventilatör / solunum */
    cell(x, wVent, '', COL.text);
    const vent = v.mode === 'vent';
    const modeS = vent ? 'VENTİLATÖR  VCV' : v.mode === 'manual' ? 'MANUEL VENTİLASYON' : (v.airway === 'mask' ? 'MASKE  SPONTAN' : 'SPONTAN');
    label(modeS, x + 12, STRIP_Y + 26, 18, vent ? '#9ad7ff' : COL.dim, 'left', 800);
    const cw = (wVent - 24) / 3;
    const items = vent ? [
      ['VT', 'mL', v.vt, f0, 0], ['Ppeak', 'cmH2O', v.ppeak, f0, L.paw], ['Pplat', 'cmH2O', v.pplat, f0, 0],
      ['PEEP', 'cmH2O', v.vent && v.vent.peep, f0, 0], ['MV', 'L/dk', v.mv, f1, 0], ['RR', '/dk', v.vent && v.vent.rr, f0, 0]
    ] : [
      ['VT', 'mL', v.airway === 'none' ? null : v.vt, f0, 0], ['MV', 'L/dk', v.airway === 'none' ? null : v.mv, f1, 0], ['RR', '/dk', v.hasCo2 ? v.rr : null, f0, 0]
    ];
    items.forEach((it, i) => {
      const col = i % 3, rowI = Math.floor(i / 3);
      const cx = x + 12 + col * cw;
      const cy = STRIP_Y + 38 + rowI * 48;
      label(it[0], cx, cy + 14, 14, COL.dim, 'left', 700);
      label(it[1], cx + 50, cy + 14, 11, COL.dimmer, 'left', 600);
      const val = it[2];
      const lv = it[4] || 0;
      const dk = lv ? alarmBlock(lv, now, cx - 4, cy + 16, cw - 10, 34) : false;
      txt(val == null || !isNum(val) ? '---' : it[3](val), cx + cw - 20, cy + 46, 36, dk ? COL.ink : (val == null || !isNum(val) ? COL.dimmer : COL.text), 'right', 600, FONT_NUM);
    });
  }

  /* ---------- Ana çizim ---------- */
  function draw(v) {
    const now = performance.now();
    ctx.drawImage(bgCanvas, 0, 0);
    const L = alarmLevels(v);
    drawTop(v, now);
    drawEcg(v, L, now);
    drawPleth(v, L, now);
    drawArt(v, L, now);
    drawCo2(v, L, now);
    drawStrip(v, L, now);
  }

  /* ---------- Sayısal değerler ---------- */
  function updateNumerics(v, dt) {
    const snap = !S.started || dt > 30;
    smooth('hr', v.hr, dt, 2.5);
    if (v.hr === 0 || v.hr == null) D.hr = v.hr == null ? null : 0;
    if (snap) D.hr = v.hr;
    smooth('spo2', v.spo2, dt, 3);
    if (v.art) {
      smooth('sys', v.art.sys, dt, 1.4); smooth('dia', v.art.dia, dt, 1.4); smooth('map', v.art.map, dt, 1.4);
      if (snap) { D.sys = v.art.sys; D.dia = v.art.dia; D.map = v.art.map; }
    } else { D.sys = D.dia = D.map = null; }
    smooth('temp', v.temp, dt, 6);
    smooth('bis', v.bis, dt, 3);
    if (!v.hasCo2 || v.etco2 == null) { S.etShown = 0; S.rrShown = null; }
    else { if (S.rrShown == null) S.rrShown = v.rr; else S.rrShown += (v.rr - S.rrShown) * (1 - Math.exp(-dt / 4)); }
  }

  /* EtCO2 sayısı soluk başına güncellenir */
  function updateEtShown(v) {
    if (!v.hasCo2 || v.etco2 == null) { S.etShown = 0; return; }
    if (S.etShownBreath !== S.breathNo || !S.started) { S.etShownBreath = S.breathNo; S.etShown = v.etco2; }
    if (v.etco2 === 0 || !C.co2on) S.etShown = v.etco2;
  }

  function tick(view, dtSimSec) {
    if (!view) return;
    const dt = Math.max(0, dtSimSec || 0);
    V = view;
    C = context(view);
    if (!S.started) {
      S.nextBeat = S.T; S.breathStart = S.T;
      S.period = C.period || 4; S.ti = C.ti || 1.6;
      S.etL = C.co2on ? C.et : 0;
      /* ekranı doldur: bir ekran dolusu dalga */
      advance(N / COLS_PER_SEC + 0.05);
      /* kapnogram tamponu daha yavaş; ek ısınma */
      advance(N / CO2_PER_SEC - N / COLS_PER_SEC);
      S.etShown = C.co2on ? C.et : 0;
    }
    updateNumerics(view, S.started ? dt : 999);
    if (S.started) advance(dt);
    updateEtShown(view);
    S.started = true;
    artScale(view);
    S.co2Hi = (view.etco2 != null && view.etco2 > 57) ? 80 : (S.co2Hi === 80 && view.etco2 > 50) ? 80 : 60;
    draw(view);
  }

  /* ---------- Trend grafiği ---------- */
  function drawTrend(target, trend, events, o) {
    o = o || {};
    /* Tuval ekrandaki kutusuna göre boyutlanır: yazılar esnemez, küçülmez */
    if (target.clientWidth > 40 && target.clientHeight > 40) { const dp = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1), cw = Math.round(target.clientWidth * dp), ch = Math.round(target.clientHeight * dp); if (Math.abs(target.width - cw) > 2 || Math.abs(target.height - ch) > 2) { target.width = cw; target.height = ch; } }
    const g = target.getContext('2d');
    const w = target.width, h = target.height;
    const sc = Math.max(0.6, Math.min(w / 1000, h / 520, 1.6));
    g.save();
    g.fillStyle = '#04080c'; g.fillRect(0, 0, w, h);
    const padL = Math.round(62 * sc), padR = Math.round(18 * sc), padT = Math.round(34 * sc), padB = Math.round(26 * sc);
    const plotW = w - padL - padR;
    if (!trend || trend.length < 2) {
      g.fillStyle = COL.dim; g.font = '600 ' + Math.round(18 * sc) + 'px ' + FONT_UI; g.textAlign = 'center';
      g.fillText('Henüz trend verisi yok', w / 2, h / 2); g.restore(); return;
    }
    const t0 = trend[0][0], t1 = Math.max(trend[trend.length - 1][0], t0 + 60);
    const rowsAll = [
      { name: 'Nabız / OAB', unit: '', lo: 20, hi: 180, ticks: [50, 100, 150], series: [[1, COL.ecg, 'Nabız'], [2, COL.art, 'OAB']], ref: [[65, COL.art]] },
      { name: 'SpO2', unit: '%', lo: 70, hi: 100, ticks: [80, 90, 100], series: [[3, COL.pleth]], ref: [[94, COL.pleth]] },
      { name: 'EtCO2', unit: 'mmHg', lo: 0, hi: 80, ticks: [0, 20, 40, 60], series: [[4, COL.co2]], ref: [[40, COL.co2]] },
      { name: 'BIS', unit: '', lo: 0, hi: 100, ticks: [0, 40, 60, 100], series: [[5, COL.bis]], ref: [[60, COL.bis], [40, COL.bis]] },
      { name: 'Sıcaklık', unit: '°C', lo: 34, hi: 38, ticks: [34, 36, 38], series: [[6, COL.temp]], ref: [] },
      { name: 'TOF oranı', unit: '', lo: 0, hi: 1.2, ticks: [0, 0.4, 0.9], series: [[7, '#b8f0a0']], ref: [[0.9, '#b8f0a0']] }
    ];
    const plotH = h - padT - padB;
    const nRows = Math.max(2, Math.min(rowsAll.length, Math.floor(plotH / (52 * sc))));
    const rows = rowsAll.slice(0, nRows);
    const rowGap = Math.round(6 * sc);
    const rowH = (plotH - rowGap * (nRows - 1)) / nRows;
    const xOf = t => padL + (t - t0) / (t1 - t0) * plotW;
    const kEkr = target.clientWidth > 0 ? target.clientWidth / w : 1;   /* tuvalin ekrandaki ölçeği: yazı tabanı ekran pikseliyle (10/12 px) tutulur */
    const small = Math.max(Math.ceil(10 / kEkr), Math.round(12 * sc)), mid = Math.max(Math.ceil(12 / kEkr), Math.round(14 * sc));

    /* zaman ekseni */
    const spanMin = (t1 - t0) / 60;
    const stepMin = [1, 2, 5, 10, 15, 20, 30, 60].find(s => spanMin / s <= 10) || 60;
    const clock0 = o.clock0;
    g.font = '600 ' + small + 'px ' + FONT_NUM; g.textAlign = 'center';
    for (let m = Math.ceil(t0 / 60 / stepMin) * stepMin; m * 60 <= t1; m += stepMin) {
      const x = xOf(m * 60);
      g.strokeStyle = COL.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(x) + 0.5, padT); g.lineTo(Math.round(x) + 0.5, h - padB); g.stroke();
      g.fillStyle = COL.dim;
      let lab = m + ' dk';
      if (isNum(clock0)) { const mm = (clock0 + m) % 1440; lab = String(Math.floor(mm / 60)).padStart(2, '0') + ':' + String(Math.floor(mm % 60)).padStart(2, '0'); }
      g.fillText(lab, x, h - padB + Math.round(17 * sc));
    }

    rows.forEach((r, i) => {
      const y = padT + i * (rowH + rowGap);
      g.fillStyle = '#060b10'; g.fillRect(padL, y, plotW, rowH);
      g.strokeStyle = COL.rowEdge; g.lineWidth = 1; g.strokeRect(padL + 0.5, y + 0.5, plotW - 1, rowH - 1);
      const yOf = v => y + rowH - (clamp(v, r.lo, r.hi) - r.lo) / (r.hi - r.lo) * rowH;
      /* eksen */
      g.font = '600 ' + small + 'px ' + FONT_NUM; g.textAlign = 'right';
      r.ticks.forEach(tk => {
        const ty = yOf(tk);
        g.strokeStyle = COL.grid; g.beginPath(); g.moveTo(padL, Math.round(ty) + 0.5); g.lineTo(padL + plotW, Math.round(ty) + 0.5); g.stroke();
        g.fillStyle = COL.dimmer; g.fillText(String(tk), padL - 6, Math.min(y + rowH - 2, Math.max(y + small, ty + 4)));
      });
      /* referans */
      r.ref.forEach(rf => {
        g.strokeStyle = rf[1]; g.globalAlpha = 0.4; g.setLineDash([4, 5]);
        const ry = Math.round(yOf(rf[0])) + 0.5; g.beginPath(); g.moveTo(padL, ry); g.lineTo(padL + plotW, ry); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      });
      /* etiket */
      g.textAlign = 'left'; g.font = '800 ' + mid + 'px ' + FONT_UI;
      g.fillStyle = r.series[0][1];
      let lx = padL + 8; const etk = [];   /* etiketler eğrilerden SONRA, koyu haleyle çizilir: çizgi yazının üstünden geçmez */
      r.series.forEach((s, si) => {
        const nm = s[2] || r.name;
        etk.push([nm + (si === r.series.length - 1 && r.unit ? ' ' + r.unit : ''), lx, s[1]]);
        lx += g.measureText(nm + '  ').width + 6;
      });
      /* seriler */
      g.save(); g.beginPath(); g.rect(padL, y, plotW, rowH); g.clip();
      r.series.forEach(s => {
        const k = s[0];
        const p = new Path2D(); let pen = false;
        for (let j = 0; j < trend.length; j++) {
          const vv = trend[j][k];
          if (!isNum(vv)) { pen = false; continue; }
          const x = xOf(trend[j][0]), yy = yOf(vv);
          if (!pen) { p.moveTo(x, yy); pen = true; } else p.lineTo(x, yy);
        }
        g.lineJoin = 'round'; g.strokeStyle = s[1];
        g.globalAlpha = 0.18; g.lineWidth = 5 * sc; g.stroke(p);
        g.globalAlpha = 1; g.lineWidth = Math.max(1.4, 2 * sc); g.stroke(p);
      });
      g.restore();
      g.textAlign = 'left'; g.font = '800 ' + mid + 'px ' + FONT_UI; g.lineJoin = 'round'; g.lineWidth = Math.max(3, mid * 0.32); g.strokeStyle = 'rgba(4, 8, 12, .92)';
      etk.forEach(e => { g.strokeText(e[0], e[1], y + mid + 4); g.fillStyle = e[2]; g.fillText(e[0], e[1], y + mid + 4); });
      /* son değer */
      const last = trend[trend.length - 1];
      g.textAlign = 'right'; g.font = '700 ' + mid + 'px ' + FONT_NUM;
      let rx = padL + plotW - 8;
      for (let si = r.series.length - 1; si >= 0; si--) {
        const vv = last[r.series[si][0]];
        const sS = !isNum(vv) ? '---' : (r.name === 'Sıcaklık' || r.name === 'TOF oranı' ? (r.name === 'Sıcaklık' ? f1(vv) : String(vv).replace('.', ',')) : f0(vv));
        g.strokeText(sS, rx, y + mid + 4); g.fillStyle = r.series[si][1]; g.fillText(sS, rx, y + mid + 4);
        rx -= g.measureText(sS).width + 14;
      }
    });

    /* olaylar: ilaç tikleri */
    const evs = (events || []).filter(e => isNum(e.t) && e.t >= t0 && e.t <= t1);
    g.textAlign = 'left';
    let lastLabelX = [-1e9, -1e9];
    evs.forEach(e => {
      const x = xOf(e.t);
      if (e.k === 'ilac') {
        g.strokeStyle = 'rgba(190,225,255,0.28)'; g.lineWidth = 1; g.setLineDash([2, 4]);
        g.beginPath(); g.moveTo(Math.round(x) + 0.5, padT); g.lineTo(Math.round(x) + 0.5, h - padB); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#bfe3ff';
        g.beginPath(); g.moveTo(x - 4 * sc, padT - 2); g.lineTo(x + 4 * sc, padT - 2); g.lineTo(x, padT - 2 - 7 * sc); g.closePath(); g.fill();
      } else if (e.k === 'olay') {
        g.strokeStyle = 'rgba(255,200,90,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(x) + 0.5, padT); g.lineTo(Math.round(x) + 0.5, h - padB); g.stroke();
      }
    });
    g.font = '600 ' + small + 'px ' + FONT_UI;
    evs.filter(e => e.k === 'ilac').forEach(e => {
      const x = xOf(e.t);
      const tx = String(e.text || '');
      const tw = g.measureText(tx).width;
      if (x > lastLabelX[0] + 6 && x + tw < w - 4) {
        g.fillStyle = '#9ccfee'; g.fillText(tx, x + 5, padT - 5);
        lastLabelX[0] = x + tw + 10;
      }
    });
    g.restore();
  }

  return { canvas, tick, drawTrend, width: W, height: H };
}
