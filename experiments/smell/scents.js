// Which way would other kinds of scent have pointed? Runs the tank as it is and lets other scents
// spread through the same water. No worm acts on them: once a second, for each worm that is
// searching with nothing in sight, it asks which side of the nose each scent is stronger on, and
// whether that is the side of the nearest thing within 600 px that the worm would go for.
//
//   node experiments/smell/scents.js <seed> [minutes] [kinds]   one tank, measured from minute 7
//   node experiments/smell/scents.js table                      every tank so far, together
const { open, pump, save, load, band, bar, SEARCH } = require('./common.js');
const FROM = 7, GROUPS = ['least', 'middle', 'most', 'most'];   // under 10% carnivorous, 10 to 50%, and over

class Water {   // one more scent field, spread as the tank spreads its own
  constructor(sim, C, spread, fade) {
    const p = sim.p;
    Object.assign(this, { sim, C, F: new Float32Array(sim.gw * sim.gh * C), G: new Float32Array(sim.gw * sim.gh * C), a: (spread * p.dt) / (p.cell * p.cell), k: 1 - fade * p.dt });
  }
  at(x, y) { const { gw, gh, p } = this.sim, c = (v, n) => Math.min(n - 1, Math.max(0, (v / p.cell) | 0)); return (c(y, gh) * gw + c(x, gw)) * this.C; }
  step() {
    const { gw, gh } = this.sim, { C, F, G, a, k } = this, row = gw * C;
    for (let y = 0; y < gh; y++) {
      const up = y > 0 ? -row : 0, dn = y < gh - 1 ? row : 0;
      for (let x = 0; x < gw; x++) {
        const o = (y * gw + x) * C, l = x > 0 ? -C : 0, r = x < gw - 1 ? C : 0;
        for (let i = o; i < o + C; i++) G[i] = (F[i] + a * (F[i + l] + F[i + r] + F[i + up] + F[i + dn] - 4 * F[i])) * k;
      }
    }
    this.F = G; this.G = F;
  }
  read(v, x, y) {
    const { gw, gh, p } = this.sim, { C, F } = this, on = (q, n) => Math.min(n - 1.001, Math.max(0, q / p.cell - 0.5));
    const fx = on(x, gw), fy = on(y, gh), x0 = fx | 0, y0 = fy | 0, u = fx - x0, w = fy - y0, o = (y0 * gw + x0) * C, d = gw * C;
    let s = 0;
    for (let c = 0; c < C; c++) { const i = o + c; s += v[c] * ((F[i] * (1 - u) + F[i + C] * u) * (1 - w) + (F[i + d] * (1 - u) + F[i + d + C] * u) * w); }
    return s;
  }
}

async function run(seed, minutes, K) {
  const { init, sim } = await open(seed), p = sim.p, D = sim.D, perMin = Math.round(60 / p.dt);
  const now = new Water(sim, D, p.diffusion, p.decay), trail = new Water(sim, D, 600, 0.05), life = new Water(sim, 1, 8800, 0.09), wound = new Water(sim, 1, 8800, 0.03), kinds = new Water(sim, K, 8800, 0.09);
  const all = [now, trail, life, wound, kinds], of = sim.sortKinds(init.scent, K), much = new Float64Array(K);
  for (let w = 0; w < sim.V; w++) much[of[w]] += sim.cnt[w];
  const likes = (x, bs) => {
    const a = new Float64Array(K);
    for (let w = 0; w < sim.V; w++) if (x[w] > bs) a[of[w]] += (x[w] - bs) * sim.cnt[w];
    return a.map((v, k) => (much[k] ? v / much[k] : 0));
  };
  const N = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (let s = 1; s <= minutes * perMin; s++) {
    for (const ch of sim.chains.values()) {
      if (ch.eaten) continue;
      const q = p.scent * ch.words.length * p.dt, t = sim.type[ch.words[0]], e = t * sim.E, o = now.at(ch.hx, ch.hy);
      for (let c = 0; c < D; c++) { now.F[o + c] += sim.leak[e + c] * q; trail.F[o + c] += sim.leak[e + c] * q; }
      kinds.F[kinds.at(ch.hx, ch.hy) + of[t]] += q;
      if (ch.alive) life.F[life.at(ch.hx, ch.hy)] += q;
    }
    for (const w of all) w.step();
    sim.step();
    for (const e of sim.events) if (e.type === 'kill' || (e.type === 'tear' && e.prey !== undefined)) wound.F[wound.at(e.x, e.y)] += 1;
    sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    if (s <= FROM * perMin || s % 30) continue;
    for (const W of sim.chains.values()) {
      if (!W.alive || !W.crave || W.state !== SEARCH || W.target || W.heldBy || W.flee > sim.t || W.stun > sim.t) continue;
      const bs = bar(sim, W), x = W.crave.x, near = {}, side = (g) => [W.hx + p.noseOff * Math.cos(W.th + g * p.noseAngle), W.hy + p.noseOff * Math.sin(W.th + g * p.noseAngle)], L = side(1), R = side(-1);
      // perfect scents: each string's own worth to this worm, with no grid and no lag. In one an unwanted word
      // pushes away, as in the tank; in the other it has no smell.
      const exact = [0, 0], wanted = [0, 0];
      for (const Q of sim.chains.values()) {
        if (Q === W || Q.eaten) continue;
        const v = x[sim.type[Q.words[0]]], d = Math.hypot(Q.hx - W.hx, Q.hy - W.hy);
        if (d < 950) [L, R].forEach(([ax, ay], i) => {
          const r = Math.hypot(Q.hx - ax, Q.hy - ay), f = (Q.words.length * Math.exp(-r / 200)) / Math.sqrt(r + 20);
          exact[i] += v * f; wanted[i] += Math.max(0, v - bs) * f;
        });
        if (Q.heldBy || !(v > bs) || d >= 600) continue;
        for (const what of Q.alive ? ['any', 'living'] : ['any']) if (!near[what] || d < near[what].d) near[what] = { d, left: wrap(Math.atan2(Q.hy - W.hy, Q.hx - W.hx) - W.th) > 0 };
      }
      if (!near.any) continue;
      const a = W.crave.a, one = [1], ka = likes(x, bs), both = (w, v) => [w.read(v, ...L), w.read(v, ...R)];
      const scents = { now: both(now, a), trail: both(trail, a), 'something alive': both(life, one), wounds: both(wound, one), [`${K} kinds`]: both(kinds, ka), 'perfect, unwanted words push away': exact, 'perfect, only wanted words smell': wanted };
      for (const what in near) for (const name in scents) {
        const [l, r] = scents[name]; if (l === r) continue;
        const n = (N[[name, what, near[what].d < 300 ? 'within 300 px' : '300 to 600 px', GROUPS[band(W.carnivory)]].join('|')] ||= [0, 0]);
        n[0]++; if ((l > r) === near[what].left) n[1]++;
      }
    }
  }
  save(`scents_${seed}_${K}`, { N });
}

function table() {
  const N = {}, cols = ['living|within 300 px|most', 'living|300 to 600 px|most', 'living|within 300 px|middle', 'living|300 to 600 px|middle', 'any|within 300 px|least', 'any|300 to 600 px|least'];
  for (const f of load('scents_')) for (const k in f.N) { const n = (N[k] ||= [0, 0]); n[0] += f.N[k][0]; n[1] += f.N[k][1]; }
  console.log('| | ' + cols.map((c) => c.replaceAll('|', ', ')).join(' | ') + ' |');
  for (const name of new Set(Object.keys(N).map((k) => k.split('|')[0]))) console.log(`| ${name} | ` + cols.map((c) => { const n = N[`${name}|${c}`]; return n ? Math.round((100 * n[1]) / n[0]) + '%' : ''; }).join(' | ') + ' |');
}

if (process.argv[2] === 'table') table(); else run(+process.argv[2] || 1, +process.argv[3] || 14, +process.argv[4] || 16);
