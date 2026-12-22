// Run the repo's tank without drawing and write down every joint made and every
// joint broken, with the cause, and every string at the end of each minute.
// The server (tank.py) must be running; a run's model is the server's.
//
//   node experiments/coherence/run_tank.js <group> <seed> [minutes] [feed]
//
// writes cache/coherence/<group>_s<seed>.json. tank_sim.js is not changed: its
// methods are wrapped on one tank, and nothing here draws on the tank's own dice.
//
// The tank is run without turnover (`looseLife` 0). Everything here and in the scripts that read
// these files follows a word by its place in the tank, and turnover puts a new word in a lost
// word's place. To score a tank with turnover for word order, use experiments/steering/trial.js,
// whose snapshots record the words themselves.
//
// feed is how a swallowed word pays:
//   flat      the same for any word, as in the tank (the default)
//   fit       in proportion to its bond, scaled so that the average word pays as before
//   shuffled  amounts spread as in fit, but each word gets that of another recent word
const { Tank } = require('../../tank_sim.js');
const fs = require('fs'), path = require('path');
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const [group, seed, minutes, feed] = [process.argv[2], +process.argv[3], +(process.argv[4] || 60), process.argv[5] || 'flat'];
const MEAN_BOND = 3.871;   // of the words swallowed in two ordinary Pythia tanks (seeds 7 and 8, minutes 6-15)
const dir = process.env.RUNS || path.join(__dirname, '../../cache/coherence');
const r1 = (v) => +v.toFixed(1), r3 = (v) => +v.toFixed(3);

async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', {
    method: 'POST',
    body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]) }),
  })).json();
  crave.forEach((r, i) => sim.deliver(r.id, res.crave[i]));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}

// every joint there is, counting meals still going down; the log is checked against this
function joints(sim) {
  const all = new Set();
  for (const c of sim.chains.values()) {
    let w = c.words;
    if (!c.eaten) {
      w = w.concat(c.gut.map((g) => g.w));
      const food = c.swallow && sim.chains.get(c.swallow.food);
      if (food) w = w.concat(food.words);
    } else if ([...sim.chains.values()].some((h) => h.swallow && h.swallow.food === c.id)) continue;
    for (let i = 0; i + 1 < w.length; i++) all.add(w[i] + ',' + w[i + 1]);
  }
  return all;
}

function watch(sim) {
  const P = Tank.prototype, log = { made: [], broke: [], spat: [], deaths: [] }, now = new Set();
  const broke = (a, b, bond, why, more) => {
    log.broke.push({ t: r1(sim.t), a, b, bond: r3(bond), why, ...more });
    now.delete(a + ',' + b);
  };
  sim.split = function (ch, j, why) {
    broke(ch.words[j], ch.words[j + 1], ch.bonds[j], why, { live: ch.alive, n: ch.words.length, j, w: ch.words.slice() });
    return P.split.call(this, ch, j, why);
  };
  sim.interrupt = function (H) {       // a meal dropped half way down
    const s = H.swallow, food = s && this.chains.get(s.food);
    if (food && food.words.length) {
      const down = H.words.concat(H.gut.map((g) => g.w));
      broke(down[down.length - 1], food.words[0], s.first ? s.v : s.nb, 'dropped', { live: true });
    }
    return P.interrupt.call(this, H);
  };
  sim.resolve = function (H, prey, v) {
    const L = H.words.slice(), a = L[L.length - 1], b = prey.words[0];
    const bite = { t: r1(this.t), a, b, v: r3(v), live: prey.alive, n: L.length, m: prey.words.length, L };
    P.resolve.call(this, H, prey, v);
    if (H.swallow) { log.made.push(bite); now.add(a + ',' + b); } else log.spat.push(bite);
  };
  sim.die = function (ch) {
    log.deaths.push({ t: r1(this.t), words: ch.words.concat(ch.gut.map((g) => g.w)) });
    return P.die.call(this, ch);
  };
  return { log, now };
}

function payByFit(sim) {
  let z = (seed * 7919) | 0;           // dice of its own
  const dice = () => {
    z = (z + 0x6d2b79f5) | 0;
    let t = Math.imul(z ^ (z >>> 15), 1 | z);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gain = sim.p.gain, recent = [];
  sim.gulp = function (H) {
    const s = H.swallow, food = s && this.chains.get(s.food);
    if (food && food.words.length && this.t >= s.next) {
      const bond = s.first ? s.v : s.nb;
      recent.push(bond);
      if (recent.length > 1000) recent.shift();
      const pays = feed === 'shuffled' ? recent[Math.floor(dice() * recent.length)] : bond;
      this.p.gain = (gain * Math.max(0, pays)) / MEAN_BOND;
    }
    Tank.prototype.gulp.call(this, H);
    this.p.gain = gain;
  };
}

(async () => {
  const init = await (await fetch(BASE + '/init')).json();
  const sim = new Tank(init, { seed, params: { looseLife: 0 } });
  const { log, now } = watch(sim);
  if (feed !== 'flat') payByFit(sim);
  const perMin = Math.round(60 / sim.p.dt), t0 = Date.now(), rows = [], snaps = {};
  let last = { ...sim.count };
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    if (s % perMin) continue;
    const min = s / perMin, row = { min, ...sim.stats() };
    for (const k of Object.keys(sim.count)) row[k] = sim.count[k] - last[k];
    last = { ...sim.count };
    const there = joints(sim);
    row.unlogged = [...there].filter((j) => !now.has(j)).length + [...now].filter((j) => !there.has(j)).length;
    rows.push(row);
    snaps[min] = [...sim.chains.values()].filter((c) => !c.eaten && c.words.length > 1).map((c) => (
      { alive: c.alive, E: Math.round(c.E), phi: r3(c.phi), w: c.words.slice(), bonds: c.bonds.map(r3) }));
    if (min % 10 === 0) console.log(`${group} seed ${seed} minute ${min} at ${((Date.now() - t0) / 1000).toFixed(0)} s: ${row.worms} worms, ${there.size} joints, ${row.unlogged} not matching the log`);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${group}_s${seed}.json`), JSON.stringify({ seed, feed, vocab: sim.vocab, type: [...sim.type], rows, snaps, ...log }));
})().catch((e) => { console.error(e); process.exit(1); });
