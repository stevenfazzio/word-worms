// Nose blindness, and what holds the least carnivorous worms (under 10%) in a crowd: tried over
// tank_sim.js in memory. Only for the nose of kinds (`kinds` > 0).
//
// Each worm keeps a running average, by kind, of the scent at its mouth, over about TAU seconds
// (15 if not given), whatever it is doing and whatever it wants. DULL says how that dulls a kind:
//
//   DULL=ratio   by how much of what it smells now it is already used to: nothing is left of a
//                scent no stronger than its average, and a scent that grows stays fresh
//   DULL=level   by how strong the scent is that it is used to, against the tank's average of that
//                kind: half is left at the average, a third at twice that
//
// It is the turn that is weakened: the difference between the two sides is taken from the dulled
// kinds and their sum from the kinds as they are, or a worm smelling only one kind would lose nothing.
//
// Laid over another script:   DULL=ratio node -r ./experiments/smell/crowd.js experiments/steering/trial.js ...
// By itself it watches a tank from minute 5: how long worms stay in a crowd, and whose scent they smell there.
//
//   DULL=ratio node experiments/smell/crowd.js <name> <seed> [minutes] ['{"param": value}']
//   node experiments/smell/crowd.js table
const { Tank } = require('../../tank_sim.js'), P = Tank.prototype;
const DULL = process.env.DULL || '', TAU = +process.env.TAU || 15, ONE = new Float32Array([1]);
if (DULL && DULL !== 'ratio' && DULL !== 'level') throw new Error('DULL is ratio or level');
const { stepWorm, stepField, smellAt } = P;
let W = null, call = 0, right = 0, freshOf = null;

// how much is left of kind k to worm ch, which smells `now` of it
const left = (sim, ch, k, now) => (DULL === 'ratio' ? 1 - Math.min(1, now > 0 ? ch.used[k] / now : 1) : 1 / (1 + ch.used[k] / (sim.kindMean[k] || 1e-9)));
if (DULL) {
  P.stepField = function (dt) {
    stepField.call(this, dt);
    if (this.kindMean && this.tick % 30) return;
    const { F, C, D } = this, m = this.kindMean = new Float32Array(D), n = F.length / C;
    for (let o = 0; o < F.length; o += C) for (let k = 0; k < D; k++) m[k] += F[o + k] / n;
  };
  P.stepWorm = function (ch, dt) {
    ch.used ||= new Float32Array(this.D);
    if ((this.tick + ch.id) % 5 === 0) for (let k = 0; k < this.D; k++) ch.used[k] += (this.read(ONE, 0, k, ch.hx, ch.hy, 1) - ch.used[k]) * Math.min(1, (5 * dt) / TAU);
    W = ch; call = 0; stepWorm.call(this, ch, dt); W = null;
  };
  // A step reads the water three times: at the mouth, to the left, to the right. The two sides are
  // handed back with the sum they had and the difference that is left.
  P.smellAt = function (a, x, y) {
    if (!W || !this.kindOf || call++ === 0) return smellAt.call(this, a, x, y);
    if (call === 3) return right;
    const p = this.p, th = W.th - p.noseAngle, rx = W.hx + p.noseOff * Math.cos(th), ry = W.hy + p.noseOff * Math.sin(th);
    let sum = 0, diff = 0, all = 0;
    for (let k = 0; k < this.D; k++) {
      if (!(a[k] > 0)) continue;
      const l = a[k] * this.read(ONE, 0, k, x, y, 1), r = a[k] * this.read(ONE, 0, k, rx, ry, 1), f = left(this, W, k, (l + r) / (2 * a[k]));
      sum += l + r; diff += f * (l - r); all += f * (l + r);
    }
    if (freshOf) freshOf(W, sum > 0 ? all / sum : 1);
    right = (sum - diff) / 2;
    return (sum + diff) / 2;
  };
}

const SOURCES = ['itself', 'living, wanted', 'living, not', 'dead, wanted', 'dead, not', 'loose, wanted', 'loose, not', 'refused', 'gone'];
async function run(name, seed, minutes, params) {
  const { open, pump, save, bar } = require('./common.js'), FROM = 5, NEAR = 150, KEEP = 30, GAP = 3;
  const { sim } = await open(seed, params), p = sim.p, perMin = Math.round(60 / p.dt);
  const part = () => ({ n: 0, by: SOURCES.map(() => 0), told: 0 });
  const R = { name, minutes: minutes - FROM, n: 0, near: 0, crowd: [0, 0, 0], flee: 0, stays: [], pairs: [], smell: [part(), part(), part()], fresh: [0, 0, 0], freshN: [0, 0, 0] };
  const stay = new Map(), pair = new Map(), puffs = [];     // puffs: what each string leaked, second by second
  const crowdOf = new Map();
  freshOf = (ch, f) => { const c = crowdOf.get(ch.id); if (c !== undefined) { R.fresh[c] += f; R.freshN[c]++; } };
  const end = (m, list, t) => { for (const [k, s] of m) if (t - s.last > GAP) { list.push(+(s.last - s.t0 + 1).toFixed(0)); m.delete(k); } };
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step(); sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    if (s % 30) continue;
    const late = s > FROM * perMin;
    if (sim.kindOf && s > (FROM - 1) * perMin) {
      for (const Q of sim.chains.values()) if (!Q.eaten) puffs.push({ t: sim.t, x: Q.hx, y: Q.hy, q: p.scent * Q.words.length, k: sim.kindOf[sim.type[Q.words[0]]], Q });
      let i = 0; while (puffs[i].t < sim.t - KEEP) i++; if (i) puffs.splice(0, i);
    }
    if (!late) continue;
    const live = [...sim.chains.values()].filter((Q) => Q.alive && Q.crave), look = s % 300 === 0 && sim.kindOf;
    crowdOf.clear();
    for (const Q of live) {
      if (Q.carnivory >= 0.1) continue;
      let n = 0;
      for (const o of live) if (o !== Q && Math.hypot(o.hx - Q.hx, o.hy - Q.hy) < NEAR) {
        n++; const key = Q.id + ':' + o.id, r = pair.get(key); if (r) r.last = sim.t; else pair.set(key, { t0: sim.t, last: sim.t });
      }
      const c = Math.min(2, n); R.n++; R.near += n; R.crowd[c]++; if (Q.flee > sim.t) R.flee++; crowdOf.set(Q.id, c);
      if (n) { const r = stay.get(Q.id); if (r) r.last = sim.t; else stay.set(Q.id, { t0: sim.t, last: sim.t }); }
      if (!look) continue;
      const a = Q.crave.a, by = SOURCES.map(() => 0), bite = bar(sim, Q); let all = 0;
      for (const f of puffs) {
        if (!(a[f.k] > 0)) continue;
        const age = sim.t - f.t + 0.5, r2 = (f.x - Q.hx) ** 2 + (f.y - Q.hy) ** 2, w = 4 * p.diffusion * age; if (r2 > 9 * w) continue;
        const v = (a[f.k] * f.q * p.cell * p.cell * Math.exp(-r2 / w - p.decay * age)) / (Math.PI * w), B = f.Q; all += v;
        const kind = B === Q ? 0 : sim.chains.get(B.id) !== B || B.eaten ? 8 : Q.avoid.get(B.id) > sim.t ? 7
          : (B.alive ? 1 : B.words.length > 1 ? 3 : 5) + (Q.crave.x[sim.type[B.words[0]]] > bite ? 0 : 1);
        by[kind] += v;
      }
      const real = smellAt.call(sim, a, Q.hx, Q.hy); if (!(all > 0) || !(real > 0)) continue;
      const S = R.smell[c]; S.n++; S.told += all / real; by.forEach((v, i) => { S.by[i] += v / all; });
    }
    end(stay, R.stays, sim.t); end(pair, R.pairs, sim.t);
  }
  for (const m of [[stay, R.stays], [pair, R.pairs]]) for (const s of m[0].values()) m[1].push(+(s.last - s.t0 + 1).toFixed(0));
  save(`crowd_${name}_${seed}`, R); console.log(`${name} ${seed} done`);
}

function table() {
  const by = {}; for (const r of require('./common.js').load('crowd_')) (by[r.name] ||= []).push(r);
  const pc = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '');
  for (const [name, f] of Object.entries(by)) {
    const s = (g) => f.reduce((t, r) => t + g(r), 0);
    console.log(`\n${name} (${f.length}): pale worms: ${(s((r) => r.near) / s((r) => r.n)).toFixed(2)} [${f.map((r) => (r.near / r.n).toFixed(2))}] others within 150 px; none ${pc(s((r) => r.crowd[0]), s((r) => r.n))}, one ${pc(s((r) => r.crowd[1]), s((r) => r.n))}, more ${pc(s((r) => r.crowd[2]), s((r) => r.n))}; fleeing ${pc(s((r) => r.flee), s((r) => r.n))} [${f.map((r) => pc(r.flee, r.n))}]`);
    for (const [what, key] of [['with anyone', 'stays'], ['with one particular worm', 'pairs']]) {
      const v = f.flatMap((r) => r[key]).sort((a, b) => a - b), all = v.reduce((a, b) => a + b, 0), over = (q) => pc(v.filter((x) => x > q).reduce((a, b) => a + b, 0), all);
      console.log(`  stays ${what}: ${v.length}, median ${v[v.length >> 1]} s, mean ${(all / v.length).toFixed(1)} s; of all that time, ${over(10)} was in stays over 10 s, ${over(20)} over 20 s, ${over(40)} over 40 s`);
    }
    if (s((r) => r.smell[0].n)) for (const c of [0, 1, 2]) { const n = s((r) => r.smell[c].n); console.log(`  smell with ${['nobody', 'one', 'two or more'][c]} near (${n} looks, sources come to ${pc(s((r) => r.smell[c].told), n)} of the real): ` + SOURCES.map((k, i) => `${k} ${pc(s((r) => r.smell[c].by[i]), n)}`).join(', ')); }
    if (s((r) => r.freshN[0])) console.log(`  left of its nose: ${[0, 1, 2].map((c) => `${pc(s((r) => r.fresh[c]), s((r) => r.freshN[c]))} with ${['nobody', 'one', 'two or more'][c]} near`).join(', ')}`);
  }
}

if (require.main === module) { if (process.argv[2] === 'table') table(); else run(process.argv[2], +process.argv[3] || 1, +process.argv[4] || 20, JSON.parse(process.argv[5] || '{}')); }
