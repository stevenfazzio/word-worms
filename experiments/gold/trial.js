// One tank without drawing, the old rules or the gold ones, and what it did over minutes 9 to the end.
// The server (tank.py) must be running; a run's book and model are the server's.
//
//   node experiments/gold/trial.js <name> <old|new> <seed> [minutes] ['{"param": value}']
//
// old is experiments/old_tank/tank_sim.js (hunters and foragers). new is the tank as gold left it
// (tank_sim.js at commit 0044d2d), read out of git into cache/gold/. The repo's own tank_sim.js has
// since lost the state for chasing, which this script reads: experiments/steering/trial.js
// measures chases without it.
// Writes cache/gold/<name>_s<seed>.json, which experiments/coherence/judge.py can score for word
// order (--dir cache/gold). "Gold" below is always the chance a worm's next word is a capital,
// worked out here the same way for both, so that old and new are measured alike.
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const [,, name, which, seed, minutes = 30, ps] = process.argv;
const ROOT = path.join(__dirname, '../..'), GOLD = '0044d2d';
const BASE = process.env.TANK || 'http://127.0.0.1:8765', DIR = path.resolve(process.env.RUNS || ROOT + '/cache/gold');
fs.mkdirSync(DIR, { recursive: true });
function simFile() {
  if (which === 'old') return ROOT + '/experiments/old_tank/tank_sim.js';
  const f = `${DIR}/tank_sim_${GOLD}.js`;
  if (!fs.existsSync(f)) {                 // whole or not at all: several runs may start at once
    const tmp = `${f}.${process.pid}`;
    fs.writeFileSync(tmp, execFileSync('git', ['-C', ROOT, 'show', `${GOLD}:tank_sim.js`]));
    fs.renameSync(tmp, f);
  }
  return f;
}
const { Tank, HUNT, CHASE, TASTE, SWALLOW } = require(simFile());
async function pump(sim) {
  const rq = sim.takeRequests(); if (!rq.length) return;
  const crave = rq.filter(r => r.kind === 'crave'), taste = rq.filter(r => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: crave.map(r => r.words), taste: taste.map(r => [r.L, r.R]) }) })).json();
  crave.forEach((r, i) => sim.deliver(r.id, res.crave[i])); taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}
(async () => {
  const init = await (await fetch(BASE + '/init')).json(), page = require(ROOT + '/experiments/settings/widths.json');
  const widths = init.vocab.map(w => page[w]);   // the page's own, where known (Frankenstein)
  const sim = new Tank(init, { seed: +seed, params: JSON.parse(ps || '{}'), widths: widths.every(w => w > 0) ? widths : undefined });
  const memo = new Map();
  const gold = (ch) => { const cr = ch.crave; if (!cr) return 0; let g = memo.get(cr); if (g === undefined) { let c = 0, a = 0; for (let w = 0; w < sim.V; w++) { const m = sim.cnt[w] * Math.exp(cr.x[w]); a += m; if (sim.cap[w]) c += m; } memo.set(cr, g = c / a); } return g; };
  const bold = (ch) => which === 'old' && ch.crave && ((ch.crave.hunter && ch.state === HUNT) || (ch.state === CHASE && sim.lunging(ch)));   // the old rules' fearless worms
  const T = { n: 0, worms: 0, words: 0, hunters: 0, mid: 0, flee: 0, E: 0, loose: 0, dead: 0 }, K = { kills: 0, killsLow: 0, spitsLive: 0, spits: 0, tears: 0 }, fleeG = [0, 0, 0], nG = [0, 0, 0];
  let c0, hunts = 0; const rows = [], snaps = {};
  const on = new Map(), done = new Map(), C = [[], []]; let backN = 0, backF = 0;
  for (let s = 1; s <= minutes * 1800; s++) {
    sim.step(); const late = s > 9 * 1800;
    if (s === 9 * 1800) c0 = { ...sim.count };
    if (late) for (const e of sim.events) {
      if (e.type === 'kill') { K.kills++; const H = sim.chains.get(e.id); if (H && gold(H) < 0.1) K.killsLow++; }
      else if (e.type === 'spit') { K.spits++; if (e.live) K.spitsLive++; } else if (e.type === 'tear' && e.prey !== undefined) K.tears++;   // the tank tells of a tear twice, once for each worm
    }
    sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    if (late) for (const ch of sim.chains.values()) {   // chases of living worms: by whom, how long, how they end
      if (!ch.alive) continue;
      const P = ch.state === CHASE && sim.chains.get(ch.target), live = P && P.alive, r = on.get(ch.id);
      if (r && (!live || P.id !== r.t)) {
        on.delete(ch.id); const caught = ch.state === TASTE && ch.hold && ch.hold.prey === r.t;
        C[r.g < 0.5 ? 0 : 1].push({ caught, d: sim.t - r.t0, f: r.f }); if (!caught) done.set(ch.id, sim.t);
      }
      if (live) { const q = on.get(ch.id) || { t: P.id, t0: sim.t, g: gold(ch), f: 0 }; if (P.flee > sim.t) q.f = 1; on.set(ch.id, q); }
      const e = done.get(ch.id);         // the 4 s after a chase that came to nothing
      if (e !== undefined) { if (sim.t - e > 4 || ch.state !== HUNT) done.delete(ch.id); else { backN++; if (ch.flee > sim.t && !bold(ch)) backF++; } }
    }
    if (late && s % 60 === 0) {
      T.n++; T.gm = (T.gm || 0) + (sim.goldMean || 0); T.gx = (T.gx || 0) + Math.max(...Array.from({ length: sim.gw * sim.gh }, (_, k) => sim.F[k * sim.C + sim.D]));
      for (const ch of sim.chains.values()) {
        if (!ch.alive) { if (!ch.eaten) { if (ch.words.length > 1) T.dead += ch.words.length; else T.loose++; } continue; }
        const g = gold(ch), b = g < 0.1 ? 0 : g < 0.5 ? 1 : 2, f = ch.flee > sim.t && !ch.heldBy && !bold(ch) && ch.state !== TASTE && ch.state !== SWALLOW ? 1 : 0;
        T.worms++; T.words += ch.words.length; T.E += ch.E; if (g >= 0.5) T.hunters++; else if (g >= 0.1) T.mid++;
        T.flee += f; fleeG[b] += f; nG[b]++;
      }
    }
    const min = s / 1800;
    if (Number.isInteger(min)) { rows.push(min); if (min >= 10 && min % 3 === 1) snaps[min] = [...sim.chains.values()].filter(c => !c.eaten && c.words.length > 1).map(c => ({ alive: c.alive, w: c.words.slice() })); }
  }
  const M = minutes - 9, d = k => (sim.count[k] - c0[k]) / M, per = v => v / T.n;
  const o = { name, seed: +seed, worms: per(T.worms), len: T.words / T.worms, gold50: per(T.hunters), gold10_50: per(T.mid), chases: d('hunt'), chaseSec: (sim.count.huntTime - c0.huntTime) / (sim.count.hunt - c0.hunt), kills: K.kills / M, killsLow: K.killsLow / M, spitsLive: K.spitsLive / M, tears: K.tears / M, starved: d('death'), flees: d('flee'), fleePct: 100 * T.flee / T.worms, fleeLow: 100 * fleeG[0] / nG[0], fleeMid: 100 * fleeG[1] / nG[1], fleeHi: 100 * fleeG[2] / nG[2], loose: per(T.loose), dead: per(T.dead), E: T.E / T.worms, goldMean: 1000 * per(T.gm), goldMax: 1000 * per(T.gx) };
  const med = (a) => a.map(x => x.d).sort((x, y) => x - y)[a.length >> 1], pc = (a, k) => 100 * a.filter(x => x[k]).length / a.length;
  Object.assign(o, { violetChases: C[0].length / M, violetMed: med(C[0]), violetFled: pc(C[0], 'f'), violetCaught: pc(C[0], 'caught'), goldChases: C[1].length / M, goldMed: med(C[1]), goldFled: pc(C[1], 'f'), goldCaught: pc(C[1], 'caught'), fleeAfter: 100 * backF / backN });
  for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(2);
  fs.writeFileSync(`${DIR}/${name}_s${seed}.json`, JSON.stringify({ o, vocab: sim.vocab, type: [...sim.type], rows, snaps, broke: [] }));
})();
