// Run one tank without drawing, with some of its settings changed, and write down where
// its words, energy and time go, minute by minute. The server (tank.py) must be running.
//
//   node experiments/settings/run.js <change> <seed> [minutes]
//
// <change> is a name from changes.js, or default for none (the tank as it was when they were
// first made: see AS_MEASURED there). Writes
// cache/settings/<change>_s<seed>.json, which experiments/coherence/judge.py can score
// for word order. The tank is the one these runs were made on, with hunters and foragers
// (experiments/old_tank/tank_sim.js). It is not changed: its methods are wrapped on one tank, and
// nothing here draws on the tank's own dice.
//
// Each minute's books are checked against the tank itself. `off` in a row is how far they
// are out, in words and in energy, and should be 0.
const { Tank, TASTE, SWALLOW } = require('../old_tank/tank_sim.js');
const CHANGES = require('./changes.js');
const fs = require('fs'), path = require('path');
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const DIR = process.env.RUNS || path.join(__dirname, '../../cache/settings');
const r1 = (v) => +v.toFixed(1), r3 = (v) => +v.toFixed(3);

async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return 0;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', {
    method: 'POST',
    body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]) }),
  })).json();
  crave.forEach((r, i) => sim.deliver(r.id, res.crave[i]));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
  return rq.length;
}

// words in living worms (with what is going down their throats), in dead strings, and loose
function pools(sim) {
  const n = { worms: 0, dead: 0, loose: 0 };
  let energy = 0;
  for (const c of sim.chains.values()) {
    if (c.alive) { n.worms += c.words.length + c.gut.length; energy += c.E; }
    else if (c.eaten) n.worms += c.words.length;
    else if (c.words.length > 1) n.dead += c.words.length;
    else n.loose++;
  }
  return { ...n, energy };
}

const zeros = (keys) => Object.fromEntries(keys.split(' ').map((k) => [k, 0]));

// Keeps the books on one tank: `take()` gives what has happened since it was last called.
function watch(sim) {
  const P = Tank.prototype, p = sim.p;
  const fresh = () => ({
    // words moved, from where to where and why
    words: zeros('hatched looseEaten deadEaten killed splitOff deadBorn brokeToDead brokeToLoose starvedToDead starvedToLoose droppedToDead droppedToLoose decayed'),
    // energy into and out of the living; `capped` and `fromPrey` are for information: the
    // first never reached a worm and the second only changed hands
    energy: zeros('eaten hatched born living body wasted overdrawn capped fromPrey'),
    more: zeros('looseMeals deadMeals hunterKills liveSpits fleeing starvedAge killedAge'),
  });
  let b = fresh();

  sim.stepWorm = function (ch, dt) {
    b.energy.living -= p.meta0 * dt;
    b.energy.body -= p.meta1 * (ch.words.length + ch.gut.length) * dt;
    if (ch.flee > this.t && !ch.heldBy && ch.state !== TASTE && ch.state !== SWALLOW) b.more.fleeing += dt;
    P.stepWorm.call(this, ch, dt);
    if (!ch.alive) b.energy.overdrawn -= ch.E;   // it starves a hair below nothing
  };
  sim.gulp = function (H) {
    const F = H.swallow && this.chains.get(H.swallow.food), n = F ? F.words.length : 0, E = H.E;
    P.gulp.call(this, H);
    if (!F || F.words.length === n) return;
    b.energy.eaten += H.E - E;
    b.energy.capped += p.gain - (H.E - E);
  };
  sim.resolve = function (H, prey, v) {
    const live = prey.alive, E = H.E, hunter = !!(H.crave && H.crave.hunter), born = prey.born;
    P.resolve.call(this, H, prey, v);
    if (!H.swallow) { if (live) b.more.liveSpits++; return; }
    const n = prey.words.length;
    if (live) {
      b.words.killed += n;
      b.energy.fromPrey += H.E - E;
      b.energy.wasted -= prey.E - (H.E - E);
      b.more.killedAge += this.t - born;
      if (hunter) b.more.hunterKills++;
    } else if (n > 1) { b.words.deadEaten += n; b.more.deadMeals++; } else { b.words.looseEaten++; b.more.looseMeals++; }
  };
  sim.wake = function (ch, E, why) {
    if (why === 'hatch') { b.words.hatched++; b.energy.hatched += E; } else b.energy.born += E;
    return P.wake.call(this, ch, E, why);
  };
  sim.split = function (ch, j, why) {
    const alive = ch.alive, E = ch.E, back = P.split.call(this, ch, j, why), n = back.words.length;
    if (alive) {
      b.energy.born -= E - ch.E;                 // what its parent gave it
      if (back.alive) b.words.splitOff += n;
      else if (n > 1) b.words.brokeToDead += n;
      else b.words.brokeToLoose++;
    } else {
      if (ch.words.length === 1) b.words.decayed++;
      if (back.alive) b.words.deadBorn += n;
      else if (n === 1) b.words.decayed++;
    }
    return back;
  };
  sim.interrupt = function (H) {
    const F = H.swallow && this.chains.get(H.swallow.food);
    P.interrupt.call(this, H);
    if (F && F.words.length > 1) b.words.droppedToDead += F.words.length;
    else if (F && F.words.length) b.words.droppedToLoose++;
  };
  sim.die = function (ch) {
    const born = ch.born;
    P.die.call(this, ch);
    b.more.starvedAge += this.t - born;
    if (ch.words.length > 1) b.words.starvedToDead += ch.words.length; else b.words.starvedToLoose++;
  };

  let was = pools(sim);
  return function take() {
    const now = pools(sim), w = b.words, e = b.energy;
    const toDead = w.brokeToDead + w.starvedToDead + w.droppedToDead;
    const toLoose = w.brokeToLoose + w.starvedToLoose + w.droppedToLoose;
    const off = {
      words: Math.abs(now.dead - was.dead - (toDead - w.deadEaten - w.deadBorn - w.decayed)) +
        Math.abs(now.loose - was.loose - (toLoose + w.decayed - w.hatched - w.looseEaten)) +
        Math.abs(now.worms - was.worms - (w.hatched + w.looseEaten + w.deadEaten + w.deadBorn - toDead - toLoose)),
      energy: now.energy - was.energy - (e.eaten + e.hatched + e.born + e.living + e.body + e.wasted + e.overdrawn),
    };
    const got = { in: now, ...b, off };
    was = now; b = fresh();
    return got;
  };
}

const rounded = (x) => (typeof x === 'number' ? r3(x) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, rounded(v)])));

async function main() {
  const [name, seed, minutes] = [process.argv[2], +process.argv[3], +(process.argv[4] || 30)];
  const change = name === 'default' ? { params: {} } : CHANGES.find((c) => c.name === name);
  if (!change || !Number.isInteger(seed)) throw new Error('usage: run.js <change> <seed> [minutes]; changes.js lists the changes');
  const init = await (await fetch(BASE + '/init')).json(), page = require('./widths.json');
  const widths = init.vocab.map((w) => page[w]);
  if (widths.some((w) => !(w > 0))) throw new Error('widths.json is for another text: see README.md');

  const sim = new Tank(init, { seed, params: { ...CHANGES.AS_MEASURED, ...change.params }, widths }), take = watch(sim);
  const perMin = Math.round(60 / sim.p.dt), ask = Math.round(0.4 / sim.p.dt), t0 = Date.now();
  const rows = [], snaps = {}, times = ['', 'digesting', 'searching', 'chasing', 'tasting', 'swallowing', 'caught'];
  let last = { ...sim.count }, asked = 0, broken = null;
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    sim.events.length = 0;
    if (s % ask === 0) asked += await pump(sim);
    if (s % perMin) continue;
    const min = s / perMin, count = {}, time = {};
    for (const k of Object.keys(sim.count)) count[k] = sim.count[k] - last[k];
    times.forEach((k, i) => { if (k) time[k] = sim.stateTime[i]; });
    last = { ...sim.count }; sim.stateTime.fill(0);
    rows.push(rounded({ min, stats: sim.stats(), count, time, ...take(), asked }));
    asked = 0;
    if (!sim.F.every((v) => Math.abs(v) < 1e6)) { broken = min; break; }   // the water's arithmetic has run away
    if (min >= 10 && min % 3 === 1)              // the minutes judge.py reads
      snaps[min] = [...sim.chains.values()].filter((c) => !c.eaten && c.words.length > 1).map((c) => (
        { alive: c.alive, E: Math.round(c.E), phi: r3(c.phi), w: c.words.slice(), bonds: c.bonds.map(r3) }));
  }
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${name}_s${seed}.json`), seconds = r1((Date.now() - t0) / 1000);
  fs.writeFileSync(file + '.part', JSON.stringify({ change: name, params: change.params, seed, minutes, seconds, broken, vocab: sim.vocab, type: [...sim.type], rows, snaps, broke: [] }));
  fs.renameSync(file + '.part', file);
  const worst = Math.max(...rows.map((r) => r.off.words + Math.abs(r.off.energy)));
  console.log(`${seconds} s, ${rows.at(-1).stats.worms} worms${broken ? `, WATER RAN AWAY in minute ${broken}` : ''}${worst > 0.5 ? `, BOOKS OFF by ${worst}` : ''}`);
}

module.exports = { watch };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
