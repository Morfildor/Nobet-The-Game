/* Shared helpers. Classic script: attaches to the global AN namespace so the game opens from file:// and loads in Node for tests. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};

  var U = AN.util = {};

  U.clamp = function (x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  /* First-order approach of x toward target with time constant tau (same unit as dt). */
  U.approach = function (x, target, dt, tau) {
    if (tau <= 0) return target;
    return target + (x - target) * Math.exp(-dt / tau);
  };
  U.hill = function (c, c50, gamma) {
    if (c <= 0) return 0;
    var r = Math.pow(c / c50, gamma);
    return r / (1 + r);
  };
  U.round = function (x, dp) { var p = Math.pow(10, dp || 0); return Math.round(x * p) / p; };

  /* Seeded RNG (mulberry32). All randomness in the simulation goes through one of these so runs are reproducible. */
  U.Rng = function (seed) { this.s = (seed >>> 0) || 1; };
  U.Rng.prototype.next = function () {
    var t = (this.s += 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  U.Rng.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  U.Rng.prototype.int = function (a, b) { return Math.floor(this.range(a, b + 1)); };
  U.Rng.prototype.chance = function (p) { return this.next() < p; };
  U.Rng.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };
  U.Rng.prototype.normal = function (mean, sd) {
    var u = Math.max(1e-12, this.next()), v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  /* Log-normal with given median and coefficient of variation (approx). */
  U.Rng.prototype.lognormal = function (median, cv) {
    var sigma = Math.sqrt(Math.log(1 + cv * cv));
    return median * Math.exp(this.normal(0, sigma));
  };
  U.Rng.prototype.weighted = function (items, weightFn) {
    var total = 0, i, w = [];
    for (i = 0; i < items.length; i++) { w[i] = Math.max(0, weightFn(items[i])); total += w[i]; }
    var r = this.next() * total;
    for (i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  };
  /* Probability of an event within dt minutes given a per-minute hazard. */
  U.hazard = function (perMin, dtMin) { return 1 - Math.exp(-perMin * dtMin); };

  U.fmtClock = function (minutesFromMidnight) {
    var m = Math.floor(minutesFromMidnight);
    var h = Math.floor(m / 60) % 24, mm = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
