/* Monitör sesleri: nabız oksimetresi bipi, IEC 60601-1-8 tarzı alarmlar, oda havası, ventilatör soluğu, arayüz sesleri.
   Ses dosyası yok; hepsi WebAudio ile üretilir. unlock() kullanıcı hareketinden çağrılmalıdır, öncesinde her şey etkisizdir.
   Ritim her zaman AudioContext.currentTime ile planlanır (setTimeout zinciri yok). */

export function createAudio() {
  let ac = null, master = null, monBus = null, alarmBus = null, fxBus = null, ambBus = null, noiseBuf = null;
  let muted = false, hooked = false;
  let bedGain = null, ventGain = null, ventFilter = null, bedOn = 0, ventUpd = 0;
  let live = 0;                       /* canlı ses düğümü kaynakları (sızıntı denetimi) */
  const MAXV = 90;
  const counts = { beeps: 0, alarms: 0, fx: 0, arrestOn: 0 };
  const MASTER = 0.9;
  /* p65: arka plan müziği. Ses dosyası yok: yavaş pad akorları, seyrek piyano benzeri notalar, hafif yankı. Çok kısık çalar;
     kırmızı alarmda daha da kısılır, kalp durmasında susar. Aynı çizici canlıda ve örnek kayıtta (ornek) kullanılır. */
  const MUZIK = 0.12, AKOR_SN = 9;
  const AKOR = [[57, 60, 64, 71], [53, 57, 60, 64], [48, 55, 59, 64], [55, 59, 62, 69]];   /* La minör(9) · Fa maj7 · Do maj7 · Sol(9), MIDI */
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  let mzGain = null, mzIn = null, mzSt = null, mzHedef = MUZIK, mzSayac = 0;
  const mzDurum = t => ({ akorT: t, akorI: 0, notaT: t + 2.5, t0: t, tohum: 20261215 });
  const mzRnd = st => { st.tohum = (st.tohum * 1664525 + 1013904223) >>> 0; return st.tohum / 4294967296; };
  function muzikYol(ctx, hedef) {   /* giriş düğümü: kuru yol + yumuşak yankı */
    const giris = ctx.createGain(); giris.gain.value = 0.34;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.3;
    const dl = ctx.createDelay(1.0); dl.delayTime.value = 0.43;
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const ys = ctx.createGain(); ys.gain.value = 0.5;
    giris.connect(lp); lp.connect(hedef); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(ys); ys.connect(hedef);
    return giris;
  }
  function mzSes(ctx, out, tip, f, t, zarf, bit) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tip; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); zarf(g.gain); o.connect(g); g.connect(out); o.start(t); o.stop(bit + 0.05); mzSayac++;
  }
  function muzikCiz(ctx, out, t1, st) {   /* st'den t1'e kadar olan akorları ve notaları zamanlar */
    while (st.akorT < t1) {
      const a = AKOR[st.akorI % AKOR.length], t = st.akorT, bit = t + AKOR_SN + 4.5;
      const pad = v => p => { p.linearRampToValueAtTime(v, t + 3.6); p.setValueAtTime(v, t + AKOR_SN); p.linearRampToValueAtTime(0.0001, bit); };
      a.forEach((m, i) => { mzSes(ctx, out, 'sine', hz(m), t, pad(0.2), bit); mzSes(ctx, out, 'triangle', hz(m) * 1.004, t, pad(0.07), bit); if (i === 0) mzSes(ctx, out, 'sine', hz(m - 12), t, pad(0.16), bit); });
      st.akorT += AKOR_SN; st.akorI++;
    }
    while (st.notaT < t1) {
      const t = st.notaT, a = AKOR[Math.max(0, Math.floor((t - st.t0) / AKOR_SN)) % AKOR.length];
      const m = a[Math.floor(mzRnd(st) * a.length)] + (mzRnd(st) < 0.35 ? 24 : 12), v = 0.3 + mzRnd(st) * 0.3, bit = t + 3.6;
      const vur = k => p => { p.linearRampToValueAtTime(v * k, t + 0.014); p.exponentialRampToValueAtTime(0.0001, bit); };
      mzSes(ctx, out, 'sine', hz(m), t, vur(1), bit); mzSes(ctx, out, 'sine', hz(m) * 2, t, vur(0.22), bit); mzSes(ctx, out, 'triangle', hz(m) * 3.01, t, vur(0.05), bit);
      if (mzRnd(st) < 0.3) { const m2 = a[Math.floor(mzRnd(st) * a.length)] + 12, t2 = t + 0.55, b2 = t2 + 3.2; mzSes(ctx, out, 'sine', hz(m2), t2, p => { p.linearRampToValueAtTime(v * 0.7, t2 + 0.014); p.exponentialRampToValueAtTime(0.0001, b2); }, b2); }
      st.notaT += 2.4 + mzRnd(st) * 4.2;
    }
  }
  function muzikPlan() {
    try {
      if (!ac || !mzIn || muted || ac.state !== 'running' || (typeof document !== 'undefined' && document.hidden)) return;
      const now = ac.currentTime;
      if (!mzSt || mzSt.akorT < now - 1) mzSt = mzDurum(now + 0.15);   /* ilk kez ya da uzun aradan sonra: baştan */
      muzikCiz(ac, mzIn, now + 2.5, mzSt);
    } catch (e) { /* müzik oyunu asla bozmaz */ }
  }
  function muzikKur() {
    if (mzGain || !ac || !master) return;
    mzGain = ac.createGain(); mzGain.gain.value = 0; mzGain.connect(master);
    mzGain.gain.setTargetAtTime(MUZIK, ac.currentTime + 0.3, 2.0);
    mzIn = muzikYol(ac, mzGain);
    if (typeof setInterval !== 'undefined') setInterval(muzikPlan, 700);
  }
  function muzikSeviye(view) {
    if (!mzGain || !ac) return;
    const lv = view ? (view.alarms || []).reduce((m, a) => Math.max(m, a.lvl), 0) : 0;
    const h = view && view.arrest ? 0 : (lv >= 2 ? MUZIK * 0.35 : MUZIK);
    if (h !== mzHedef) { mzHedef = h; mzGain.gain.setTargetAtTime(h, ac.currentTime, 0.9); }
  }
  function ornek(sn) {   /* aynı müziğin sn saniyelik kaydı (dinletmek için); Promise<AudioBuffer> */
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new OC(1, Math.round(22050 * sn), 22050);
    const g = oc.createGain(); g.gain.value = 1; g.connect(oc.destination);
    muzikCiz(oc, muzikYol(oc, g), sn, mzDurum(0.2));
    return oc.startRendering();
  }

  /* bip durumu */
  let nextBeat = 0;
  /* alarm durumu */
  let alarmKey = '', alarmLvl = 0, alarmNextAt = 0, alarmMuteUntil = 0, alarmMuteLvl = 0, alarmDucked = false;
  let arrest = null;                  /* sürekli nabız-yok tonu: { oscs, g } */
  /* ventilatör */
  let ventPhase = 0;
  /* cerrahi arka plan */
  let surgOn = false, surgNext = 0, lastSuct = null, suctNext = 0;
  const lastFx = {};

  /* ---------- kurulum ---------- */
  function unlock() {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        const c1 = ac.createDynamicsCompressor();
        c1.threshold.value = -16; c1.knee.value = 12; c1.ratio.value = 4; c1.attack.value = 0.005; c1.release.value = 0.2;
        const c2 = ac.createDynamicsCompressor();            /* tepe sınırlayıcı */
        c2.threshold.value = -3; c2.knee.value = 0; c2.ratio.value = 20; c2.attack.value = 0.001; c2.release.value = 0.08;
        master = ac.createGain();
        master.gain.value = 0;
        master.gain.setTargetAtTime(muted ? 0 : MASTER, ac.currentTime, 0.04);
        master.connect(c1); c1.connect(c2); c2.connect(ac.destination);
        monBus = ac.createGain(); monBus.gain.value = 1;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4500; lp.Q.value = 0.5;
        monBus.connect(lp); lp.connect(master);
        alarmBus = ac.createGain(); alarmBus.gain.value = 1; alarmBus.connect(monBus);
        fxBus = ac.createGain(); fxBus.gain.value = 0.9; fxBus.connect(master);
        ambBus = ac.createGain(); ambBus.gain.value = 1; ambBus.connect(master);
        buildNoise();
        muzikKur();
        if (!hooked && typeof document !== 'undefined' && document.addEventListener) {
          hooked = true;
          document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
        }
      }
      wake();
    } catch (e) { ac = null; }
  }
  function wake() {
    try { if (ac && ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* yok */ }
  }

  function setMuted(m) {
    muted = !!m;
    if (master && ac) {
      const t = ac.currentTime;
      try { master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); } catch (e) { /* yok */ }
      master.gain.setTargetAtTime(muted ? 0 : MASTER, t, 0.012);
    }
  }

  function buildNoise() {
    const len = Math.floor(ac.sampleRate * 2);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    /* oda havası: alçak geçirgen gürültü, çok kısık */
    const s1 = loopSrc(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 60;
    bedGain = ac.createGain(); bedGain.gain.value = 0;
    s1.connect(lp); lp.connect(hp); hp.connect(bedGain); bedGain.connect(ambBus);
    /* ventilatör soluğu */
    const s2 = loopSrc();
    ventFilter = ac.createBiquadFilter(); ventFilter.type = 'bandpass'; ventFilter.frequency.value = 650; ventFilter.Q.value = 0.5;
    ventGain = ac.createGain(); ventGain.gain.value = 0;
    s2.connect(ventFilter); ventFilter.connect(ventGain); ventGain.connect(ambBus);
  }
  function loopSrc() {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random() * 1.5); return s;
  }

  /* ---------- ses üretici yardımcıları ---------- */
  /* Tek ton; hold>0 ise düz tutulur sonra son 'hold' saniyede söner. f1 verilirse frekans kayar. */
  function osc(type, f0, f1, t, dur, vol, bus, hold, attack) {
    if (!ac || live > MAXV) return;
    const a = attack || 0.006;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + Math.max(a + 0.001, dur - hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    live++;
    o.onended = () => { live--; try { o.disconnect(); g.disconnect(); } catch (e) { /* yok */ } };
    o.start(t); o.stop(t + dur + 0.03);
  }
  /* Filtreli gürültü patlaması */
  function noise(t, dur, vol, ftype, f0, f1, q, bus, attack, hold) {
    if (!ac || !noiseBuf || live > MAXV) return;
    const a = attack || 0.008;
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    fl.type = ftype; fl.Q.value = q || 0.7; fl.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + Math.max(a + 0.001, dur - hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus);
    live++;
    s.onended = () => { live--; try { s.disconnect(); fl.disconnect(); g.disconnect(); } catch (e) { /* yok */ } };
    s.start(t, Math.random() * Math.max(0, noiseBuf.duration - dur - 0.15), dur + 0.03);
  }

  /* ---------- nabız bipi ---------- */
  /* SpO2 düştükçe ton düşer: %100 ~ 988 Hz; her %1 için yaklaşık 0,8 yarım ton (%90 ~ 620 Hz, %80 ~ 390 Hz). */
  function beepFreq(spo2) {
    const s = Math.max(70, Math.min(100, spo2 == null ? 98 : spo2));
    return 988 * Math.pow(2, -(100 - s) * 0.8 / 12);
  }
  function beepAt(t, spo2) {
    if (!ac || muted) return;
    counts.beeps++;
    const f = beepFreq(spo2);
    osc('sine', f, 0, t, 0.12, 0.085, monBus, 0.04, 0.005);
    osc('triangle', f * 2, 0, t, 0.09, 0.016, monBus, 0, 0.005);
  }
  function beep(spo2) { if (ac) beepAt(ac.currentTime + 0.005, spo2); }

  /* ---------- alarmlar ---------- */
  function aTone(f, t, dur, vol) {
    osc('triangle', f, 0, t, dur, vol, alarmBus, 0.03, 0.008);
    osc('sine', f * 2, 0, t, dur, vol * 0.22, alarmBus, 0, 0.008);
  }
  function unduck() {
    if (alarmDucked && alarmBus) { alarmBus.gain.cancelScheduledValues(ac.currentTime); alarmBus.gain.setTargetAtTime(1, ac.currentTime, 0.01); alarmDucked = false; }
  }
  /* IEC 60601-1-8 esinli ritimler: orta = üç darbe, yüksek = beşli iki öbek (on darbe) */
  function playAlarm(lvl) {
    if (!ac || muted) return;
    unduck();
    const t = ac.currentTime + 0.03;
    counts.alarms++;
    if (lvl >= 3) {
      const fs = [1175, 1175, 1175, 880, 880];
      for (let b = 0; b < 2; b++) for (let i = 0; i < 5; i++) aTone(fs[i], t + b * 1.0 + i * 0.14, 0.1, 0.14);
    } else if (lvl === 2) {
      for (let i = 0; i < 3; i++) aTone(659, t + i * 0.24, 0.16, 0.12);
    } else if (lvl === 1) {
      aTone(587, t, 0.32, 0.07);
    }
  }
  const REPEAT = { 3: 3.6, 2: 6.5, 1: 25 };
  /* Alarm SESİNİ duraklat (görsel alarm sürer); daha yüksek öncelikli yeni alarm duraklatmayı kaldırır. */
  function pauseAlarms(sec) {
    if (!ac) return;
    const now = ac.currentTime;
    alarmMuteUntil = sec ? now + sec : 0; alarmMuteLvl = alarmLvl;
    if (sec) { alarmBus.gain.cancelScheduledValues(now); alarmBus.gain.setTargetAtTime(0, now, 0.015); alarmDucked = true; }   /* sıradaki notaları da keser */
    else unduck();
  }
  function alarmPauseLeft() { return ac ? Math.max(0, alarmMuteUntil - ac.currentTime) : 0; }

  /* Nabız yok: sürekli düz ton; ritim dönünce / duraklatılınca / oyun durunca söner. */
  function arrestTone(want, now) {
    if (want && !arrest && !muted) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.1, now + 0.06);
      g.connect(monBus);
      const oscs = [];
      [['triangle', 784, 1], ['sine', 1568, 0.2]].forEach(([ty, f, k]) => {
        const o = ac.createOscillator(), og = ac.createGain();
        o.type = ty; o.frequency.value = f; og.gain.value = k;
        o.connect(og); og.connect(g); o.start(now); live++;
        oscs.push({ o, og });
      });
      arrest = { oscs, g }; counts.arrestOn++;
    } else if (!want && arrest) {
      const a = arrest; arrest = null;
      a.g.gain.cancelScheduledValues(now); a.g.gain.setValueAtTime(a.g.gain.value, now); a.g.gain.setTargetAtTime(0, now, 0.025);
      a.oscs.forEach(({ o, og }, i) => {
        o.onended = () => { live--; try { o.disconnect(); og.disconnect(); if (i === 0) a.g.disconnect(); } catch (e) { /* yok */ } };
        o.stop(now + 0.25);
      });
    }
  }

  /* ---------- ana döngü ---------- */
  function tick(view, dtRealSec, speed) {
    if (!ac || !view || ac.state !== 'running') return;
    try { muzikSeviye(view); muzikPlan(); step(view, dtRealSec, speed); } catch (e) { /* ses oyunu asla bozmaz */ }
  }

  function setBed(v, now) { if (v !== bedOn) { bedOn = v; bedGain.gain.setTargetAtTime(v, now, 0.5); } }

  function step(view, dtRealSec, speed) {
    const dt = Math.min(0.25, Math.max(0, dtRealSec || 0));
    const sp = Math.max(1, speed || 1);
    const now = ac.currentTime;
    /* Oyun duruyorsa (duraklatma, metin kutusu, başlık) monitör de susar. */
    if (!speed) {
      nextBeat = 0; arrestTone(false, now); surgOn = false;
      if (bedGain) { setBed(0, now); ventGain.gain.setTargetAtTime(0, now, 0.04); }
      return;
    }
    if (bedGain) setBed(0.03, now);

    /* --- nabız bipi: kalp hızında bir bip; hızlı oyunda seyrek ve düzenli --- */
    const hr = Math.min(220, view.hr || 0);
    const beepOk = hr >= 20 && view.spo2 != null && !view.arrest;
    if (beepOk) {
      let iv = 60 / hr / sp;
      if (sp > 1) iv *= Math.max(1, Math.ceil(0.6 / iv - 1e-9));   /* en sık ~100 bip/dk */
      if (nextBeat < now - 0.05 || nextBeat > now + iv + 0.5) nextBeat = now + 0.01;
      while (nextBeat < now + 0.12) { beepAt(Math.max(nextBeat, now + 0.002), view.spo2); nextBeat += iv; }
    } else nextBeat = 0;

    /* --- alarm --- */
    const al = view.alarms || [];
    const lvl = al.reduce((m, a) => Math.max(m, a.lvl), 0);
    const key = al.map(a => a.id + ':' + a.lvl).sort().join('|');
    const wantArrest = !!view.arrest || al.some(a => a.id === 'arrest');
    if (lvl === 0 && !wantArrest) { alarmKey = ''; alarmLvl = 0; unduck(); arrestTone(false, now); }
    else {
      const escalated = lvl > alarmLvl || (key !== alarmKey && al.some(a => a.lvl === lvl && alarmKey.indexOf(a.id + ':' + a.lvl) < 0));
      if (lvl > alarmMuteLvl) { if (alarmMuteUntil) unduck(); alarmMuteUntil = 0; }
      const paused = now < alarmMuteUntil;
      arrestTone(wantArrest && !paused, now);
      if (paused) { alarmNextAt = alarmMuteUntil; }
      else if (!wantArrest && lvl > 0 && (escalated || now >= alarmNextAt)) {
        playAlarm(lvl);
        alarmNextAt = now + REPEAT[lvl];
      }
      alarmKey = key; alarmLvl = lvl;
    }

    /* --- ventilatör soluğu --- */
    if (ventGain) {
      let target = 0;
      const mc = view.mech;
      let period = mc && mc.period > 0.5 ? mc.period : (view.vent && view.vent.rr > 0 ? 60 / view.vent.rr : 0);
      const ti = mc && mc.ti > 0 ? mc.ti : period / 3;
      let f = 520;
      if (view.mode === 'vent' && period > 0.5 && sp <= 2) {
        ventPhase = (ventPhase + dt * sp / period) % 1;
        const tiF = Math.min(0.6, ti / period);
        if (ventPhase < tiF) { const x = ventPhase / tiF; target = 0.02 * Math.sin(Math.PI * Math.min(1, x * 0.9 + 0.05)); f = 500 + 500 * x; }
        else { const x = (ventPhase - tiF) / (1 - tiF); target = 0.011 * Math.exp(-x * 4); }
      }
      if (now - ventUpd > 0.04) { ventUpd = now; ventGain.gain.setTargetAtTime(target, now, 0.04); ventFilter.frequency.setTargetAtTime(f, now, 0.05); }
    }

    /* --- cerrahi arka plan: yalnız gerçek ameliyat evresinde, seyrek ve kısık --- */
    const ph = view.phase;
    const active = !!ph && ph !== 'bekliyor' && ph !== 'bitti' && !view.arrest && !view.ended;
    if (active && !surgOn) surgNext = now + 3 + Math.random() * 6;
    surgOn = active;
    if (active && sp <= 2 && !muted) {
      if (now >= surgNext) {
        surgNext = now + 8 + Math.random() * 20;
        if (Math.random() < 0.55 && ph !== 'kapama') cautery(now + 0.02);
        else clink(now + 0.02);
      }
      const sm = view.suctionMl;
      if (sm != null) {
        if (lastSuct == null || sm < lastSuct) lastSuct = sm;
        else if (sm - lastSuct >= 20 && now >= suctNext) { lastSuct = sm; suctNext = now + 2.5; suction(now + 0.02); }
      }
    } else lastSuct = view.suctionMl != null ? view.suctionMl : null;
  }

  function cautery(t) {
    const n = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.55, d = 0.22 + Math.random() * 0.25;
      noise(s, d, 0.014, 'bandpass', 2200, 1700, 2.5, ambBus, 0.01, 0.1);
      osc('sawtooth', 118, 0, s, d, 0.006, ambBus, 0.1, 0.01);
    }
  }
  function clink(t) {
    const f = 2300 + Math.random() * 500;
    osc('sine', f, 0, t, 0.13, 0.014, ambBus, 0, 0.002);
    osc('sine', f * 1.51, 0, t, 0.09, 0.008, ambBus, 0, 0.002);
    if (Math.random() < 0.5) osc('sine', f * 0.8, 0, t + 0.11, 0.1, 0.01, ambBus, 0, 0.002);
  }
  function suction(t) {
    noise(t, 0.9 + Math.random() * 0.4, 0.028, 'bandpass', 380, 650, 1.2, ambBus, 0.08, 0.3);
  }

  /* ---------- arayüz sesleri: kısa, kısık, monitör tonlarının altında ---------- */
  const FX = {
    tap(t, j) { osc('sine', 700 * j, 520 * j, t, 0.04, 0.05, fxBus, 0, 0.004); },
    ok(t, j) { osc('triangle', 520 * j, 0, t, 0.07, 0.06, fxBus, 0, 0.005); osc('triangle', 780 * j, 0, t + 0.06, 0.1, 0.055, fxBus, 0, 0.005); },
    fail(t, j) { osc('triangle', 220 * j, 196 * j, t, 0.1, 0.07, fxBus, 0, 0.006); osc('triangle', 165 * j, 150 * j, t + 0.09, 0.14, 0.07, fxBus, 0.04, 0.006); },
    clear(t, j) { noise(t, 0.55, 0.03, 'lowpass', 900, 300, 0.7, fxBus, 0.12); osc('sine', 494 * j, 0, t, 0.7, 0.035, fxBus, 0.45, 0.04); },   /* alarm sustu: soluk verme + tek yumuşak ton */
    warn(t, j) { osc('triangle', 740 * j, 0, t, 0.09, 0.06, fxBus, 0.03, 0.005); osc('triangle', 740 * j, 0, t + 0.14, 0.09, 0.06, fxBus, 0.03, 0.005); },
    paper(t, j) { noise(t, 0.08, 0.05, 'bandpass', 3200 * j, 1800, 0.9, fxBus, 0.006); noise(t + 0.06, 0.06, 0.04, 'bandpass', 2500 * j, 1500, 0.9, fxBus, 0.006); },
    pump(t, j) { osc('sine', 880 * j, 0, t, 0.05, 0.06, fxBus, 0, 0.005); osc('sine', 880 * j, 0, t + 0.11, 0.05, 0.06, fxBus, 0, 0.005); },
    dial(t, j) { noise(t, 0.02, 0.05, 'highpass', 2200, 0, 0.7, fxBus, 0.002); osc('sine', 320 * j, 0, t, 0.03, 0.06, fxBus, 0, 0.003); },
    drug(t, j) {                       /* şırınga: tık + yumuşak itiş */
      noise(t, 0.02, 0.07, 'bandpass', 4200 * j, 0, 3, fxBus, 0.002);
      osc('sine', 1800 * j, 1200 * j, t, 0.02, 0.03, fxBus, 0, 0.002);
      noise(t + 0.045, 0.16, 0.04, 'lowpass', 1000, 500, 0.7, fxBus, 0.03);
    },
    fluid(t, j) {                      /* seri asıldı: tok bir tık + damla */
      osc('sine', 190 * j, 120 * j, t, 0.1, 0.08, fxBus, 0, 0.004);
      noise(t, 0.08, 0.035, 'lowpass', 900, 0, 0.7, fxBus, 0.004);
      osc('sine', 1400 * j, 1000 * j, t + 0.17, 0.07, 0.035, fxBus, 0, 0.003);
    },
    success(t, j) {                    /* sıcak, kısa çözülme: sol-do-mi majör */
      [[392, 0], [523, 0.13], [659, 0.26]].forEach(([f, at], i) => {
        osc('sine', f * j, 0, t + at, 1.1 - at, 0.06 - i * 0.008, fxBus, 0.7, 0.02);
        osc('triangle', f * j * 2, 0, t + at, 0.6, 0.012, fxBus, 0, 0.02);
      });
    },
    lost(t, j) {                       /* tek, alçak, saygılı ton */
      osc('sine', 147 * j, 0, t, 1.7, 0.1, fxBus, 1.2, 0.08);
      osc('sine', 220 * j, 0, t, 1.2, 0.025, fxBus, 0.8, 0.08);
    },
    ring(t, j) {                       /* telefon: yumuşak çift cıvıltı */
      for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) osc('sine', (i % 2 ? 1046 : 1318) * j, 0, t + k * 0.5 + i * 0.07, 0.06, 0.05, fxBus, 0, 0.005);
    },
    rosc(t, j) {                       /* nabız döndü: iki yumuşak yükselen ton + kısık monitör bipi; rahatlama, zafer değil */
      osc('sine', 392 * j, 0, t, 0.18, 0.045, fxBus, 0.08, 0.03);
      osc('sine', 587 * j, 0, t + 0.17, 0.18, 0.045, fxBus, 0.08, 0.03);
      osc('sine', 880 * j, 0, t + 0.45, 0.1, 0.028, fxBus, 0.03, 0.006);
    },
    stamp(t, j) {                      /* mühür: kuru, alçak tok vuruş + küçük tık */
      noise(t, 0.07, 0.12, 'lowpass', 300, 0, 0.7, fxBus, 0.003);
      osc('sine', 110 * j, 70 * j, t, 0.09, 0.07, fxBus, 0, 0.003);
      noise(t, 0.03, 0.04, 'bandpass', 3200 * j, 1800, 0.9, fxBus, 0.003);
    },
    dawn(t, j) {                       /* gece bitti: yavaş, sıcak, kısık üçlü yükseliş; yorgun ama huzurlu */
      [[262, 0], [349, 0.55], [440, 1.1]].forEach(([f, at], i) => {
        osc('sine', f * j, 0, t + at, 2.2 - at, 0.04 - i * 0.004, fxBus, 1.2, 0.25);
      });
    }
  };
  FX.win = FX.success; FX.lose = FX.lost; FX.denied = FX.fail; FX.error = FX.fail;
  FX.confirm = FX.ok; FX.syringe = FX.drug; FX.bag = FX.fluid;

  function fx(kind) {
    try {
      if (!ac || !master || muted || ac.state !== 'running') return;
      const fn = Object.prototype.hasOwnProperty.call(FX, kind) ? FX[kind] : null;
      if (!fn) return;
      const t = ac.currentTime;
      if (lastFx[kind] != null && t - lastFx[kind] < 0.03) return;   /* aynı anda yığılmayı önle */
      lastFx[kind] = t;
      counts.fx++;
      fn(t + 0.005 + Math.random() * 0.006, 0.97 + Math.random() * 0.06);
    } catch (e) { /* yok */ }
  }

  function stats() { return { live, ...counts, state: ac ? ac.state : 'none', muted, muzik: mzSayac, muzikHedef: mzHedef }; }
  return { unlock, setMuted, tick, fx, pauseAlarms, alarmPauseLeft, beep, playAlarm, stats, ornek };
}
