// How worms fare by how carnivorous they are, and what a worm's speed does for it. Only watches.
//
//   node experiments/smell/worms.js <seed> [minutes] ['{"param": value}']   one tank, measured from minute 9
//   node experiments/smell/worms.js table                                   every tank so far, together
const { open, pump, save, load, band, BANDS, SEARCH } = require('./common.js');
const FROM = 9;

async function run(seed, minutes, params) {
  const { sim } = await open(seed, params), p = sim.p, perMin = Math.round(60 / p.dt);
  const B = BANDS.map(() => ({ n: 0, search: 0, blind: 0, flee: 0, E: 0, kill: 0, loose: 0, dead: 0, words: 0, starve: 0 })), chases = [], going = new Map(), speeds = [];
  const speed = (ch) => p.speedMin + (p.speed - p.speedMin) * ch.phi;
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    const late = s > FROM * perMin;
    if (late) for (const e of sim.events) {
      const H = sim.chains.get(e.id); if (!H) continue;
      const b = B[band(H.carnivory)];
      if (e.type === 'kill') b.kill++;
      else if (e.type === 'eat') b[e.of > 1 ? 'dead' : 'loose']++;
      else if (e.type === 'gulp') b.words++;
      else if (e.type === 'death') b.starve++;
      if (e.type === 'bite' && e.live && H.hold) { const k = e.id + ':' + H.hold.prey, r = going.get(k); if (r) { r.caught = 1; chases.push(r); going.delete(k); } }
    }
    sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    if (!late) continue;
    for (const W of sim.chains.values()) {
      const P = W.alive && W.target && W.state === SEARCH ? sim.chains.get(W.target) : null;
      if (P && P.alive) {              // on one chase until it bites, or has not gone for it for a second
        const k = W.id + ':' + P.id; let r = going.get(k);
        if (!r) going.set(k, r = { faster: (speed(W) * p.chaseBoost) / (speed(P) * p.fleeBoost), fled: 0, caught: 0 });
        r.last = sim.t; if (P.flee > sim.t) r.fled = 1;
      }
      if (s % 30 || !W.alive || !W.crave) continue;
      const b = B[band(W.carnivory)];
      b.n++; b.E += W.E; if (W.flee > sim.t) b.flee++;
      if (W.state === SEARCH) { b.search++; if (!W.target) b.blind++; }
      if (s % 900 === 0 && W.words.length > 1) speeds.push([+speed(W).toFixed(1), W.words.length]);
    }
    for (const [k, r] of going) if (sim.t - r.last > 1) { chases.push(r); going.delete(k); }
  }
  save(`worms_${seed}`, { B, chases, speeds });
}

function table() {
  const F = load('worms_'), pc = (a, b) => Math.round((100 * a) / b) + '%', all = (i, k) => F.reduce((t, f) => t + f.B[i][k], 0), total = BANDS.reduce((t, _, i) => t + all(i, 'n'), 0);
  console.log('| Carnivory | Share of worms | Searching with nothing in sight | Fleeing | Energy | Kills | Loose words | Dead strings | Words swallowed | Starved |');
  BANDS.forEach((name, i) => { const m = all(i, 'n') / 60, per = (k, d = 2) => (all(i, k) / m).toFixed(d);
    console.log(`| ${name} | ${pc(all(i, 'n'), total)} | ${pc(all(i, 'blind'), all(i, 'search'))} | ${pc(all(i, 'flee'), all(i, 'n'))} | ${(all(i, 'E') / all(i, 'n')).toFixed(0)} | ${per('kill')} | ${per('loose')} | ${per('dead')} | ${per('words', 1)} | ${per('starve', 3)} |`); });
  const v = F.flatMap((f) => f.speeds), sp = v.map((q) => q[0]).sort((a, b) => a - b), at = (f) => sp[Math.floor(f * (sp.length - 1))];
  const mean = (i) => v.reduce((t, q) => t + q[i], 0) / v.length, cov = (i, j) => v.reduce((t, q) => t + (q[i] - mean(i)) * (q[j] - mean(j)), 0);
  console.log(`\nspeed, px a second: middle half ${at(0.25)} to ${at(0.75)}; against length r = ${(cov(0, 1) / Math.sqrt(cov(0, 0) * cov(1, 1))).toFixed(2)}`);
  for (const [a, b] of [[0, 0.95], [0.95, 1], [1, 1.05], [1.05, 1.1], [1.1, 1.25], [1.25, 99]]) { const c = F.flatMap((f) => f.chases).filter((r) => r.fled && r.faster >= a && r.faster < b);
    console.log(`prey that fled, chaser ${a} to ${b} times as fast: caught ${pc(c.filter((r) => r.caught).length, c.length)} of ${c.length}`); }
}

if (process.argv[2] === 'table') table(); else run(+process.argv[2] || 1, +process.argv[3] || 30, JSON.parse(process.argv[4] || '{}'));
