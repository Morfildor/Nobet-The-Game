/* Pharmacokinetics: generic three-compartment mammillary model with an effect site, plus target-controlled infusion.
   No clinical constants live here; drug parameter sets come from AN.data.pk (data.js), each with its citation. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var PK = AN.pk = {};

  /* params: { V1 (L), k10, k12, k21, k13, k31, ke0 } with rate constants per minute.
     Build from volumes and clearances when a model is published that way. */
  PK.fromClearances = function (V1, V2, V3, Cl1, Cl2, Cl3, ke0) {
    return {
      V1: V1, V2: V2, V3: V3,
      k10: Cl1 / V1,
      k12: Cl2 / V1, k21: V2 > 0 ? Cl2 / V2 : 0,
      k13: Cl3 / V1, k31: V3 > 0 ? Cl3 / V3 : 0,
      ke0: ke0
    };
  };

  PK.newState = function () { return { a1: 0, a2: 0, a3: 0, ce: 0 }; };
  PK.copyState = function (s) { return { a1: s.a1, a2: s.a2, a3: s.a3, ce: s.ce }; };
  PK.cp = function (s, p) { return s.a1 / p.V1; };

  /* Advance by dtMin minutes with a constant infusion (amount per minute) into the central compartment.
     Sub-stepped explicit Euler; the sub-step keeps k*dt small for the fastest models in use (remifentanil). */
  var MAX_SUB = 1 / 120; /* 0.5 s */
  PK.step = function (s, p, rate, dtMin) {
    var n = Math.max(1, Math.ceil(dtMin / MAX_SUB)), h = dtMin / n, i;
    for (i = 0; i < n; i++) {
      var c1 = s.a1 / p.V1;
      var d1 = rate - (p.k10 + p.k12 + p.k13) * s.a1 + p.k21 * s.a2 + p.k31 * s.a3;
      var d2 = p.k12 * s.a1 - p.k21 * s.a2;
      var d3 = p.k13 * s.a1 - p.k31 * s.a3;
      var de = p.ke0 * (c1 - s.ce);
      s.a1 += d1 * h; s.a2 += d2 * h; s.a3 += d3 * h; s.ce += de * h;
      if (s.a1 < 0) s.a1 = 0;
    }
    return s;
  };

  PK.bolus = function (s, amount) { s.a1 += amount; return s; };

  /* Peak effect-site concentration reached if the infusion stops now (looks ahead up to horizonMin). */
  PK.peakCeAhead = function (s, p, horizonMin) {
    var t = PK.copyState(s), peak = t.ce, elapsed = 0, h = 1 / 30;
    while (elapsed < horizonMin) {
      PK.step(t, p, 0, h); elapsed += h;
      if (t.ce > peak) peak = t.ce;
      else if (t.a1 / p.V1 < t.ce) break; /* plasma is below effect site: Ce can only fall from here */
    }
    return peak;
  };

  /* Target-controlled infusion. Returns the infusion rate (amount/min) to run for the next intervalMin.
     mode 'plasma': hold plasma concentration at target.
     mode 'effect': overshoot plasma so the effect site reaches target as fast as possible without exceeding it,
     the approach used by commercial effect-site TCI pumps (Shafer and Gregg 1992). */
  PK.tciRate = function (s, p, target, mode, intervalMin, maxRate) {
    if (target <= 0) return 0;
    var hold = (target * p.V1 - s.a1) / intervalMin + (p.k10 + p.k12 + p.k13) * s.a1 - p.k21 * s.a2 - p.k31 * s.a3;
    if (mode !== 'effect') return Math.max(0, Math.min(maxRate, hold));

    if (s.ce >= target) {
      /* At or above target: never give more than what holds plasma at target; give nothing while plasma is above it. */
      return s.a1 / p.V1 > target ? 0 : Math.max(0, Math.min(maxRate, hold));
    }
    /* Below target: find the rate for this interval whose resulting peak Ce equals the target. */
    var peakAt = function (rate) {
      var t = PK.copyState(s);
      PK.step(t, p, rate, intervalMin);
      return Math.max(t.ce, PK.peakCeAhead(t, p, 20));
    };
    if (peakAt(0) >= target) return 0;
    if (peakAt(maxRate) <= target) return maxRate;
    var lo = 0, hi = maxRate, i;
    for (i = 0; i < 18; i++) {
      var mid = (lo + hi) / 2;
      if (peakAt(mid) > target) hi = mid; else lo = mid;
    }
    return lo;
  };

  /* Time (min) for the chosen concentration to fall by the given fraction after stopping, e.g. context-sensitive half-time. */
  PK.decrementTime = function (s, p, fraction, useEffectSite, maxMin) {
    var t = PK.copyState(s), start = useEffectSite ? t.ce : t.a1 / p.V1, elapsed = 0, h = 1 / 30;
    if (start <= 0) return 0;
    var goal = start * (1 - fraction);
    while (elapsed < (maxMin || 600)) {
      PK.step(t, p, 0, h); elapsed += h;
      if ((useEffectSite ? t.ce : t.a1 / p.V1) <= goal) return elapsed;
    }
    return Infinity;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
