// Why the least carnivorous worms (under 10%) take flight more when noses answer to faint scent.
// Only watches.
//
//   node experiments/smell/fright.js <name> <seed> [minutes] ['{"param": value}']   one tank, measured from minute 5
//   node experiments/smell/fright.js table                                          every tank so far, by name
//
// Once a second, for every such worm with a craving: how strong the predator scent is at its mouth,
// against the tank's average; how many worms are within 150 px; how far the nearest worm over half
// carnivorous is. For every fright: what the worm was doing, whether anything was going for it, and
// how long since its last fright ended (`again`: under 3 s, so it went straight back).
const { open, pump, save, load, SEARCH } = require('./common.js');
const FROM = 5, NEAR = 150, AGAIN = 3;

async function run(name, seed, minutes, params) {
  const { sim } = await open(seed, params), p = sim.p, perMin = Math.round(60 / p.dt);
  const R = { name, n: 0, flee: 0, scent: 0, over: 0, near: 0, far: 0, farN: 0, spot: 0, spotOver: 0, spots: 0,
    frights: 0, nosing: 0, going: 0, other: 0, hunted: 0, again: 0, up: 0, ups: 0, mean: 0, means: 0 };
  const ended = new Map(), doing = new Map();       // when each worm's last fright ended; what it was doing a step ago
  for (let s = 1; s <= minutes * perMin; s++) {
    for (const W of sim.chains.values()) if (W.alive) doing.set(W.id, W.state !== SEARCH ? 'other' : W.target ? 'going' : 'nosing');
    sim.step();
    const late = s > FROM * perMin, hunted = new Set();
    for (const W of sim.chains.values()) if (W.alive && W.state === SEARCH && W.target) hunted.add(W.target);
    for (const e of sim.events) {
      if (e.type !== 'flee' || !late) continue;
      const W = sim.chains.get(e.id); if (!W || !W.alive || W.carnivory >= 0.1) continue;
      R.frights++; R[doing.get(e.id) || 'other']++;
      if (hunted.has(e.id)) R.hunted++;
      if (sim.t - (ended.get(e.id) ?? -1e9) < AGAIN) R.again++;
    }
    sim.events.length = 0;
    for (const W of sim.chains.values()) if (W.alive && W.flee > sim.t) ended.set(W.id, W.flee);
    if (s % 12 === 0) await pump(sim);
    if (!late || s % 30) continue;
    const live = [...sim.chains.values()].filter((W) => W.alive && W.crave), mean = sim.predatorMean;
    R.mean += mean; R.means++;
    for (let k = 0; k < 40; k++) {                  // anywhere in the tank, to compare
      const l = sim.predatorAt(60 + Math.random() * (p.W - 120), 60 + Math.random() * (p.H - 120));
      R.spot += l / mean; R.spots++; if (l > p.fearAvg * mean) R.spotOver++;
    }
    for (const W of live) {
      if (W.carnivory >= 0.1) continue;
      const l = sim.predatorAt(W.hx, W.hy);
      R.n++; R.scent += l / mean; if (l > sim.fearAt(W)) R.over++; if (W.flee > sim.t) R.flee++;
      let far = Infinity;
      for (const Q of live) {
        if (Q === W) continue;
        const d = Math.hypot(Q.hx - W.hx, Q.hy - W.hy);
        if (d < NEAR) R.near++; if (Q.carnivory >= 0.5 && d < far) far = d;
      }
      if (far < Infinity) { R.far += far; R.farN++; }
      if (W.state === SEARCH && !W.target && !(W.flee > sim.t)) {   // its nose: does it turn it toward more predator scent?
        const a = W.crave.a, q = (g) => [W.hx + p.noseOff * Math.cos(W.th + g), W.hy + p.noseOff * Math.sin(W.th + g)];
        const L = q(p.noseAngle), Rr = q(-p.noseAngle), food = sim.smellAt(a, ...L) - sim.smellAt(a, ...Rr), dread = sim.predatorAt(...L) - sim.predatorAt(...Rr);
        if (food && dread) { R.ups++; if (food > 0 === dread > 0) R.up++; }
      }
    }
  }
  R.minutes = minutes - FROM;
  save(`fright_${name}_${seed}`, R);
  console.log(`${name} ${seed} done`);
}

function table() {
  const by = {}; for (const r of load('fright_')) (by[r.name] ||= []).push(r);
  console.log('| Tank | Tanks | Fleeing | Frights a minute, each worm | Predator scent at its mouth (1: average) | Anywhere | Worms within 150 px | Nearest hunter, px | Nose turns it toward predators | Frights: following its nose | Going for something | Something going for it | Again within 3 s |');
  for (const [name, f] of Object.entries(by)) {
    const s = (k) => f.reduce((t, r) => t + r[k], 0), pc = (a, b) => (100 * s(a) / s(b)).toFixed(1) + '%';
    console.log(`| ${name} | ${f.length} | ${pc('flee', 'n')} | ${(s('frights') / (s('n') / 60)).toFixed(2)} | ${(s('scent') / s('n')).toFixed(2)} | ${(s('spot') / s('spots')).toFixed(2)} | ${(s('near') / s('n')).toFixed(2)} | ${(s('far') / s('farN')).toFixed(0)} | ${pc('up', 'ups')} | ${pc('nosing', 'frights')} | ${pc('going', 'frights')} | ${pc('hunted', 'frights')} | ${pc('again', 'frights')} |`);
  }
}

if (process.argv[2] === 'table') table(); else run(process.argv[2], +process.argv[3] || 1, +process.argv[4] || 20, JSON.parse(process.argv[5] || '{}'));
