/* Waveform shape generators for the patient monitor and ventilator. Pure functions: sample value from timing and a few shape parameters.
   Shapes are morphological models (sums of Gaussians etc.), not physiological simulations; the numbers that drive them come from the engine. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var W = AN.waves = {};

  function g(t, mu, sigma, amp) { var z = (t - mu) / sigma; return amp * Math.exp(-0.5 * z * z); }

  /* ECG lead II, value in mV. t = seconds since the start of this beat, rr = this beat's R-R interval in seconds.
     Intervals are in real time (PR and QRS do not scale with rate); QT shortens with rate (Bazett-like).
     o: { rhythm: 'sinus'|'af'|'vt'|'vf'|'asystole'|'junctional', st: mV offset of ST segment, tPeak: multiplier of T amplitude,
          wide: QRS widening factor, seed: per-beat pseudo-random 0..1 } */
  W.ecg = function (t, rr, o) {
    o = o || {};
    var rhythm = o.rhythm || 'sinus';
    if (rhythm === 'asystole') return 0.015 * Math.sin(t * 1.3 + (o.seed || 0) * 6);
    if (rhythm === 'vf') {
      var a = o.absT || t;
      return 0.35 * Math.sin(a * 31.4 + 1.1 * Math.sin(a * 7.3)) * (0.6 + 0.4 * Math.sin(a * 3.1)) + 0.12 * Math.sin(a * 53.0);
    }
    if (rhythm === 'vt') {
      var x = t / rr;
      return 0.9 * Math.sin(2 * Math.PI * x) + 0.25 * Math.sin(4 * Math.PI * x + 0.6);
    }
    var wide = o.wide || 1;
    var rT = 0.20;                       /* R peak */
    var qt = Math.min(0.46, 0.39 * Math.sqrt(Math.max(0.3, rr)));
    var v = 0;
    if (rhythm === 'sinus') v += g(t, rT - 0.14, 0.022, 0.13);                 /* P wave, PR ~160 ms */
    if (rhythm === 'af') v += 0.03 * Math.sin((o.absT || t) * 44) + 0.02 * Math.sin((o.absT || t) * 71 + 1);
    v += g(t, rT - 0.026 * wide, 0.008 * wide, -0.09);                          /* Q */
    v += g(t, rT, 0.0105 * wide, 1.05);                                         /* R */
    v += g(t, rT + 0.028 * wide, 0.010 * wide, -0.22);                          /* S */
    var tT = rT - 0.04 + qt * 0.78;
    var tAmp = 0.30 * (o.tPeak || 1);
    var tSig = (o.tPeak && o.tPeak > 1.5) ? 0.032 : 0.048;                      /* peaked, narrow T in hyperkalaemia */
    v += g(t, tT, tSig, tAmp);
    if (o.st) {                                                                 /* ST shift between J point and T */
      var j = rT + 0.05 * wide;
      if (t > j && t < tT) v += o.st * Math.min(1, (t - j) / 0.03);
      else if (t >= tT) v += o.st * Math.exp(-(t - tT) / 0.05);
    }
    return v;
  };

  /* Pulse waveform, 0..1. t = seconds since the beat's R wave, rr in seconds.
     delay: pulse transit time to the sensor (finger ~0.25 s, radial artery ~0.12 s). notch: depth of dicrotic notch 0..1 (falls with vasodilation). */
  W.pulse = function (t, rr, delay, notch, sharp) {
    var x = (t - delay) / rr;
    if (x < 0) x += 1;
    var s = sharp ? 0.055 : 0.085;
    var up = g(x, 0.16, s, 1);
    var dic = g(x, 0.16 + 0.30, 0.11, 0.42 + 0.25 * (notch == null ? 0.5 : notch));
    var run = g(x, 0.16 + 0.55, 0.18, 0.15);
    var v = up + dic + run;
    var dip = g(x, 0.16 + 0.17, 0.035, 0.16 * (notch == null ? 0.5 : notch));
    return Math.max(0, Math.min(1.05, v - dip));
  };

  /* Capnogram, returns partial pressure in the same unit as et. tb = seconds since start of inspiration, period = breath period (s),
     ti = inspiratory time (s). o: { et, base (rebreathing baseline), obstruct 0..1 (shark fin), cleft 0..1 (curare cleft depth),
     cardio 0..1 (cardiogenic oscillations), hrHz } */
  W.capno = function (tb, period, ti, o) {
    var et = o.et || 0, base = o.base || 0;
    if (et <= 0.01) return base;
    var te = period - ti;
    if (tb < ti) {
      /* Phase 0: inspiratory downstroke, fresh gas reaches the sampling port within ~0.15 s */
      var down = Math.exp(-tb / 0.07);
      return base + (et - base) * down;
    }
    var x = (tb - ti) / te;              /* 0..1 through expiration */
    var ob = o.obstruct || 0;
    /* Phase I dead space, phase II upstroke, phase III alveolar plateau with slight upslope */
    var deadEnd = 0.05, upLen = 0.10 + 0.55 * ob;
    var v;
    if (x < deadEnd) v = 0;
    else if (x < deadEnd + upLen) {
      var u = (x - deadEnd) / upLen;
      v = (ob > 0.3 ? 1 - Math.pow(1 - u, 1.6) : u * u * (3 - 2 * u)) * (0.90 - 0.25 * ob);
    } else {
      var p = (x - deadEnd - upLen) / Math.max(0.001, 1 - deadEnd - upLen);
      v = (0.90 - 0.25 * ob) + (0.10 + 0.25 * ob) * p;
    }
    if (o.cleft && x > 0.55 && x < 0.80) v -= o.cleft * 0.35 * Math.sin(Math.PI * (x - 0.55) / 0.25);
    if (o.cardio && x > 0.6) v -= o.cardio * 0.06 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (o.hrHz || 1.2) * tb));
    return base + (et - base) * Math.max(0, v);
  };

  /* Ventilator curves for volume-controlled ventilation with constant inspiratory flow and an end-inspiratory pause.
     Returns { paw (cmH2O), flow (L/min), vol (mL) }. tb = seconds since start of inspiration.
     v: { vt (mL), period, ti, pauseFrac (of ti), peep, compliance (mL/cmH2O), resistance (cmH2O/L/s) } */
  W.vent = function (tb, v) {
    var pause = v.ti * (v.pauseFrac == null ? 0.15 : v.pauseFrac);
    var tFlow = v.ti - pause;
    var flowLs = (v.vt / 1000) / tFlow;                 /* L/s */
    var pplat = v.peep + v.vt / v.compliance;
    var tau = v.resistance * (v.compliance / 1000);     /* s */
    if (tb < tFlow) {
      var vol = v.vt * tb / tFlow;
      return { paw: v.peep + vol / v.compliance + v.resistance * flowLs, flow: flowLs * 60, vol: vol };
    }
    if (tb < v.ti) return { paw: pplat, flow: 0, vol: v.vt };
    var te = tb - v.ti, e = Math.exp(-te / Math.max(0.05, tau));
    return { paw: v.peep + (pplat - v.peep) * e * 0.15, flow: -(v.vt / 1000) / Math.max(0.05, tau) * e * 60, vol: v.vt * e };
  };

  /* Spontaneous breath: quiet sinusoidal flow, small negative pressure swing. */
  W.spont = function (tb, period, vt, peep) {
    var ti = period * 0.4, x;
    if (tb < ti) { x = tb / ti; return { paw: peep - 1.5 * Math.sin(Math.PI * x), flow: (vt / 1000) / ti * 60 * 1.57 * Math.sin(Math.PI * x), vol: vt * (1 - Math.cos(Math.PI * x)) / 2 }; }
    x = (tb - ti) / (period - ti);
    var e = Math.exp(-x * 4);
    return { paw: peep + 1.0 * e * (x < 0.1 ? x / 0.1 : 1), flow: -(vt / 1000) / (period - ti) * 60 * 4 * e, vol: vt * e };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
