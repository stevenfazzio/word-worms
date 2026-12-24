// Taste aversion that reaches the nose, and worms that cannot smell themselves: tried over
// tank_sim.js in memory. Only for the nose of kinds (`kinds` > 0).
//
//   OFF=0.25   a worm that spits something out smells the kind of its first word at a quarter,
//              rising evenly back to all of it over `aversion` seconds, or until it swallows
//   SELF=0     a worm does not smell what it has itself leaked. SELF=watch only works it out
//
// Laid over another script:   OFF=0.25 node -r ./experiments/smell/aversion.js experiments/steering/trial.js ...
// By itself, it watches a tank from minute 5, for whether worms linger by what they spat out:
//
//   OFF=0.25 node experiments/smell/aversion.js <name> <seed> [minutes] ['{"param": value}']
//   node experiments/smell/aversion.js table
const { Tank } = require('../../tank_sim.js'), P = Tank.prototype;
const OFF = process.env.OFF === undefined ? 1 : +process.env.OFF, SELF = process.env.SELF || '';
const ONE = new Float32Array([1]), { stepWorm, stepField, smellAt, resolve } = P;
let W = null, onSpit = null;

P.stepWorm = function (ch, dt) { W = ch; stepWorm.call(this, ch, dt); W = null; };
P.resolve = function (H, F, v) {
  const spits = this.count.spit, kind = this.kindOf && this.kindOf[this.type[F.words[0]]];
  resolve.call(this, H, F, v);
  if (this.count.spit === spits) { H.off = null; return; }     // swallowed: its new ending wants other things
  if (this.kindOf) (H.off ||= new Map()).set(kind, this.t);
  if (onSpit) onSpit(H, F, kind);
};
const kept = (sim, t0) => OFF + (1 - OFF) * Math.min(1, (sim.t - t0) / sim.p.aversion);

// A worm's own scent, spread and faded by the same rule as the water's (stepField), in a window of
// its own that moves with it: REACH cells each way, past which it counts as none.
const REACH = +process.env.REACH || 24, N = 2 * REACH + 3;   // with a rim that stays empty
if (SELF) P.stepField = function (dt) {
  const { gw, gh, p } = this, fa = this.fa[0], fk = this.fk[0], cl = (v, n) => Math.min(n - 1, Math.max(0, (v / p.cell) | 0));
  for (const ch of this.chains.values()) {
    if (!ch.alive) { ch.own = null; continue; }
    const k = this.kindOf[this.type[ch.words[0]]], gx = cl(ch.hx, gw), gy = cl(ch.hy, gh), ox = gx - REACH - 1, oy = gy - REACH - 1;
    if (!ch.own || ch.ownKind !== k) { ch.own = new Float32Array(N * N); ch.own2 = new Float32Array(N * N); ch.ownKind = k; ch.ox = ox; ch.oy = oy; }
    if (ox !== ch.ox || oy !== ch.oy) {
      const F = ch.own, G = ch.own2.fill(0), sx = ox - ch.ox, sy = oy - ch.oy;
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const X = x + sx, Y = y + sy; if (X > 0 && X < N - 1 && Y > 0 && Y < N - 1) G[y * N + x] = F[Y * N + X]; }
      ch.own = G; ch.own2 = F.fill(0); ch.ox = ox; ch.oy = oy;
    }
    const F = ch.own, G = ch.own2;
    F[(gy - oy) * N + gx - ox] += p.scent * ch.words.length * dt;
    const x0 = Math.max(1, -ox), x1 = Math.min(N - 2, gw - 1 - ox), y0 = Math.max(1, -oy), y1 = Math.min(N - 2, gh - 1 - oy);
    for (let y = y0; y <= y1; y++) {
      const up = y + oy > 0 ? -N : 0, dn = y + oy < gh - 1 ? N : 0;
      for (let x = x0, o = y * N + x0; x <= x1; x++, o++) {
        const v = F[o];
        G[o] = (v + fa * (F[x + ox > 0 ? o - 1 : o] + F[x + ox < gw - 1 ? o + 1 : o] + F[o + up] + F[o + dn] - 4 * v)) * fk;
      }
    }
    ch.own = G; ch.own2 = F;
  }
  stepField.call(this, dt);
};
function ownAt(sim, ch, x, y) {   // as Tank.read
  const { gw, gh, p } = sim, F = ch.own, c = (v, n) => Math.min(n - 1.001, Math.max(0, v / p.cell - 0.5));
  const fx = c(x, gw), fy = c(y, gh), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, o = (y0 - ch.oy) * N + x0 - ch.ox;
  return (F[o] * (1 - u) + F[o + 1] * u) * (1 - v) + (F[o + N] * (1 - u) + F[o + N + 1] * u) * v;
}
P.smellAt = function (a, x, y) {
  let s = smellAt.call(this, a, x, y);
  if (!W || !this.kindOf) return s;
  const self = SELF === '0' && W.own ? a[W.ownKind] * ownAt(this, W, x, y) : 0;
  if (OFF < 1 && W.off) for (const [k, t0] of W.off) {
    if (this.t - t0 >= this.p.aversion) { W.off.delete(k); continue; }
    const mine = self && k === W.ownKind ? self : 0;
    s -= (1 - kept(this, t0)) * (a[k] * this.read(ONE, 0, k, x, y, 1) - mine);
  }
  return Math.max(0, s - self);
};

async function run(name, seed, minutes, params) {
  const { open, pump, save, SEARCH } = require('./common.js'), FROM = 5, NEAR = 150, AT = [10, 20];
  const { sim } = await open(seed, params), p = sim.p, perMin = Math.round(60 / p.dt), wait = [], moved = [];
  const none = () => ({ n: 0, near: 0, gone: 0, died: 0, d: 0, dN: 0 });
  const R = { name, minutes: minutes - FROM, spits: { live: 0, dead: 0, loose: 0 }, after: {}, went: [0, 0], wentN: [0, 0], usual: [0, 0], usualN: [0, 0],
    n: 0, pale: 0, near: 0, flee: 0, search: 0, fresh: 0, share: 0, shareN: 0, own: 0, ownN: 0, turn: 0, flip: 0, back: 0, over: 0, worst: 0 };
  for (const k of ['live', 'dead', 'loose']) R.after[k] = [none(), none()];
  let late = false;
  onSpit = (H, F, kind) => {
    H.spatAt = sim.t; if (!late) return;
    const what = F.alive ? 'live' : F.words.length > 1 ? 'dead' : 'loose'; R.spits[what]++;
    AT.forEach((s, i) => wait.push({ t: sim.t + s, i, what, H, F, kind, x: H.hx, y: H.hy, spat: sim.t }));
  };
  const here = (Q) => sim.chains.get(Q.id) === Q && !Q.eaten;
  for (let s = 1; s <= minutes * perMin; s++) {
    late = s > FROM * perMin;
    sim.step(); sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    for (let i = wait.length - 1; i >= 0; i--) {
      const w = wait[i]; if (w.t > sim.t) continue;
      wait.splice(i, 1);
      if (w.usual) { if (w.H.alive) { R.usual[w.i] += Math.hypot(w.H.hx - w.x, w.H.hy - w.y); R.usualN[w.i]++; } continue; }
      const A = R.after[w.what][w.i]; A.n++;
      if (w.H.alive) { R.went[w.i] += Math.hypot(w.H.hx - w.x, w.H.hy - w.y); R.wentN[w.i]++; }
      if (!w.H.alive) A.died++; else if (!here(w.F)) A.gone++;
      else { const d = Math.hypot(w.F.hx - w.H.hx, w.F.hy - w.H.hy); A.d += d; A.dN++; if (d < NEAR) A.near++; }
    }
    if (!late || s % 30) continue;
    const live = [...sim.chains.values()].filter((Q) => Q.alive && Q.crave);
    for (const Q of live) {
      R.n++;
      if (Q.carnivory < 0.1) { R.pale++; if (Q.flee > sim.t) R.flee++; for (const o of live) if (o !== Q && Math.hypot(o.hx - Q.hx, o.hy - Q.hy) < NEAR) R.near++; }
      if (Q.state !== SEARCH || Q.target || Q.flee > sim.t || Q.heldBy) continue;
      R.search++;
      const recent = sim.t - (Q.spatAt ?? -1e9) < p.aversion; if (recent) R.fresh++;
      if (!recent && (s / 30 + Q.id) % 10 === 0) AT.forEach((q, i) => wait.push({ t: sim.t + q, i, usual: 1, H: Q, x: Q.hx, y: Q.hy }));
      if (!sim.kindOf) continue;
      const a = Q.crave.a, all = smellAt.call(sim, a, Q.hx, Q.hy);
      if (!(all > 0)) continue;
      if (recent && Q.off) { let v = 0; for (const [k, t0] of Q.off) if (sim.t - t0 < p.aversion) v += a[k] * sim.read(ONE, 0, k, Q.hx, Q.hy, 1); R.share += v / all; R.shareN++; }
      if (Q.own) {                       // how much of what it smells is its own, and does that change which way it turns?
        const at = (g) => { const x = Q.hx + p.noseOff * Math.cos(Q.th + g), y = Q.hy + p.noseOff * Math.sin(Q.th + g); return [smellAt.call(sim, a, x, y), a[Q.ownKind] * ownAt(sim, Q, x, y)]; };
        const o = a[Q.ownKind] * ownAt(sim, Q, Q.hx, Q.hy), [L, l] = at(p.noseAngle), [M, m] = at(-p.noseAngle);
        R.own += o / all; R.ownN++; R.worst = Math.max(R.worst, o / all); if (o > all * 1.0001) R.over++;
        R.turn++; if ((L > M) !== (L - l > M - m)) R.flip++;
      }
    }
  }
  save(`aversion_${name}_${seed}`, R); console.log(`${name} ${seed} done`);
}

function table() {
  const { load } = require('./common.js'), by = {};
  for (const r of load('aversion_')) (by[r.name] ||= []).push(r);
  const pc = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '');
  for (const [name, f] of Object.entries(by)) {
    const s = (g) => f.reduce((t, r) => t + g(r), 0), min = s((r) => r.minutes);
    console.log(`\n${name} (${f.length}): pale worms: ${(s((r) => r.near) / s((r) => r.pale)).toFixed(2)} [${f.map((r) => (r.near / r.pale).toFixed(2))}] within 150 px, fleeing ${pc(s((r) => r.flee), s((r) => r.pale))} [${f.map((r) => pc(r.flee, r.pale))}]`);
    console.log(`  spits a minute: ${['live', 'dead', 'loose'].map((k) => `${k} ${(s((r) => r.spits[k]) / min).toFixed(1)}`).join(', ')}; of the time following the nose, ${pc(s((r) => r.fresh), s((r) => r.search))} is within 25 s of a spit; refused kinds are ${pc(s((r) => r.share), s((r) => r.shareN))} of the smell then`);
    for (const k of ['live', 'dead', 'loose']) console.log(`  ${k}: ` + [0, 1].map((i) => { const g = (q) => s((r) => r.after[k][i][q]), left = g('dN'); return `after ${[10, 20][i]} s, of ${g('n')}: ${pc(g('gone'), g('n'))} gone, ${pc(g('died'), g('n'))} worm dead, of the rest ${pc(g('near'), left)} within 150 px (mean ${(g('d') / left).toFixed(0)} px)`; }).join('; '));
    console.log(`  px from the spot after 10 and 20 s: from a spit ${[0, 1].map((i) => (s((r) => r.went[i]) / s((r) => r.wentN[i])).toFixed(0)).join(', ')}; from anywhere, following its nose ${[0, 1].map((i) => (s((r) => r.usual[i]) / s((r) => r.usualN[i])).toFixed(0)).join(', ')}`);
    if (s((r) => r.ownN)) console.log(`  its own scent is ${pc(s((r) => r.own), s((r) => r.ownN))} of what it smells; without it the nose would turn the other way ${pc(s((r) => r.flip), s((r) => r.turn))} of the time (more than all: ${s((r) => r.over)})`);
  }
}

module.exports = { ownAt };
if (require.main === module) { if (process.argv[2] === 'table') table(); else run(process.argv[2], +process.argv[3] || 1, +process.argv[4] || 20, JSON.parse(process.argv[5] || '{}')); }
