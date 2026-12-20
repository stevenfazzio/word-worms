// The same arithmetic in every browser. Browsers may differ in the last digit of Math.sin
// and its like, and half a minute of tank life turns a last digit into another story. Plain
// arithmetic and square roots are exact everywhere, so the intro runs its simulation
// (experiments/old_tank/tank_sim.js) with these in place of Math's own. They are good to
// about 12 digits.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SteadyMath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI, LN2 = Math.LN2, S = {};
  for (const k of Object.getOwnPropertyNames(Math)) S[k] = Math[k];
  S.sin = (x) => {
    x -= TAU * Math.round(x / TAU);
    if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
    const q = x * x;
    let s = 0;
    for (let k = 19; k > 1; k -= 2) s = (-q * (1 + s)) / (k * (k - 1));
    return x * (1 + s);
  };
  S.cos = (x) => S.sin(x + PI / 2);
  S.exp = (x) => {
    if (x < -700) return 0;
    if (x > 700) return Infinity;
    let k = Math.round(x / LN2), s = 1;
    const r = x - k * LN2;
    for (let i = 14; i > 0; i--) s = 1 + (s * r) / i;
    for (; k > 0; k--) s *= 2;
    for (; k < 0; k++) s /= 2;
    return s;
  };
  S.log = (x) => {
    if (!(x > 0)) return x === 0 ? -Infinity : NaN;
    let k = 0;
    while (x > 1.5) { x /= 2; k++; }
    while (x < 0.75) { x *= 2; k--; }
    const t = (x - 1) / (x + 1), q = t * t;
    let s = 0;
    for (let i = 21; i > 0; i -= 2) s = 1 / i + q * s;
    return 2 * t * s + k * LN2;
  };
  S.atan = (x) => {
    if (x < 0) return -S.atan(-x);
    if (x > 1) return PI / 2 - S.atan(1 / x);
    x /= 1 + Math.sqrt(1 + x * x);         // halve the angle, twice
    x /= 1 + Math.sqrt(1 + x * x);
    const q = x * x;
    let s = 0;
    for (let i = 19; i > 0; i -= 2) s = 1 / i - q * s;
    return 4 * x * s;
  };
  S.atan2 = (y, x) => (x > 0 ? S.atan(y / x) : x < 0 ? S.atan(y / x) + (y < 0 ? -PI : PI) : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0);
  S.hypot = (x, y) => Math.sqrt(x * x + y * y);
  return S;
});
