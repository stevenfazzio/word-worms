// One tank without drawing, at one of the steps toward worms that steer with no memory, and
// what it did from minute 9 on. The server (tank.py) must be running; a run's book and model
// are the server's.
//
//   node experiments/steering/trial.js <name> <lock|free|own|now> <seed> [minutes] ['{"param": value}']
//
// lock is the tank as gold left it, with a worm held to what it chased (tank_sim.js at commit
// 0044d2d). free is that tank without the hold, where a worm going for a living one still
// turned all gold (57d559e). own is that one with a chasing worm keeping its own gold, where
// a worm still leaked one measure of scent whatever its length, a dead string half and a loose
// word none (00f8e5c). All three are read out of git into cache/steering/. now is the repo's
// tank_sim.js, where every string leaks in proportion to its length; with '{"scent": 0}' it is
// the tank with no smell at all. (Loudness by joints, tried beside it, was a line changed for
// the trial and is not kept: scent * (words - 1), at 0.19.)
//
// No tank is asked what state a worm is in, since only the first has a state for chasing.
// Chases are read from outside, the same way for both: a worm is going for whatever it is
// swimming at (ch.target), and a chase of a living worm lasts from the first moment a worm goes
// for it until it bites it, or has not gone for it for a second (GAP). So a worm that looks away
// and back within a second is on one chase, in two pieces.
//
// Writes cache/steering/<name>_s<seed>.json, which experiments/coherence/judge.py can score for
// word order (--dir cache/steering), and experiments/gold/table.js can set side by side
// (RUNS=cache/steering).
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const [,, name, which, seed, minutes = 30, ps] = process.argv;
const ROOT = path.join(__dirname, '../..'), AT = { lock: '0044d2d', free: '57d559e', own: '00f8e5c', now: '' }, GAP = 1, FROM = 9;
if (!(which in AT) || !(+seed >= 0)) { console.error('usage: trial.js <name> <lock|free|own|now> <seed> [minutes] [settings as JSON]'); process.exit(1); }
const BASE = process.env.TANK || 'http://127.0.0.1:8765', DIR = path.resolve(process.env.RUNS || ROOT + '/cache/steering');
fs.mkdirSync(DIR, { recursive: true });

function simFile() {
  if (!AT[which]) return ROOT + '/tank_sim.js';
  const f = `${DIR}/tank_sim_${AT[which]}.js`;
  if (!fs.existsSync(f)) {                 // whole or not at all: several runs may start at once
    const tmp = `${f}.${process.pid}`;
    fs.writeFileSync(tmp, execFileSync('git', ['-C', ROOT, 'show', `${AT[which]}:tank_sim.js`]));
    fs.renameSync(tmp, f);
  }
  return f;
}
const M = require(simFile()), { Tank, HUNT, TASTE, SWALLOW } = M;
const GOING = M.CHASE === undefined ? HUNT : M.CHASE;   // the state in which a worm swims at something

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
  const dt = sim.p.dt, perMin = Math.round(60 / dt), perSec = Math.round(1 / dt);

  // how likely a worm's next word is to be a capital, worked out here so that both tanks are read alike
  const memo = new Map();
  const gold = (ch) => {
    const cr = ch.crave; if (!cr) return 0;
    let g = memo.get(cr);
    if (g === undefined) {
      let c = 0, a = 0;
      for (let w = 0; w < sim.V; w++) { const m = sim.cnt[w] * Math.exp(cr.x[w]); a += m; if (sim.cap[w]) c += m; }
      memo.set(cr, g = c / a);
    }
    return g;
  };
  const goingFor = (ch) => (ch.target && ch.state === GOING ? ch.target : 0);

  // The nose. Once a second, for each worm that is following it (searching, with nothing in reach
  // that it is going for): which side smells better to it, and on which side is the nearest head,
  // dead string and loose word that it would go for, within NOSE px. The same reading for every tank.
  const NOSE = 350, wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const NS = { looks: 0, sig: 0, live: { n: 0, hit: 0, d: 0 }, dead: { n: 0, hit: 0, d: 0 }, loose: { n: 0, hit: 0, d: 0 }, any: { n: 0, hit: 0, d: 0 }, first: { live: 0, dead: 0, loose: 0 } };
  const nose = (W) => {
    const q = sim.p, th = W.th, mx = W.hx, my = W.hy, a = W.crave.a, x = W.crave.x;
    const cl = sim.smellAt(a, mx + q.noseOff * Math.cos(th + q.noseAngle), my + q.noseOff * Math.sin(th + q.noseAngle));
    const cr = sim.smellAt(a, mx + q.noseOff * Math.cos(th - q.noseAngle), my + q.noseOff * Math.sin(th - q.noseAngle));
    const bs = q.biteStarve + (q.biteSated - q.biteStarve) * Math.min(1, Math.max(0, W.E / q.eRef));
    const near = { live: null, dead: null, loose: null }, at = { live: NOSE * NOSE, dead: NOSE * NOSE, loose: NOSE * NOSE };
    for (const Q of sim.chains.values()) {
      if (Q === W || Q.heldBy || Q.eaten || !(x[sim.type[Q.words[0]]] > bs)) continue;
      const kind = Q.alive ? 'live' : Q.words.length > 1 ? 'dead' : 'loose', dx = Q.hx - mx, dy = Q.hy - my, d2 = dx * dx + dy * dy;
      if (d2 >= at[kind] || (W.avoid && W.avoid.get(Q.id) > sim.t)) continue;
      at[kind] = d2; near[kind] = Q;
    }
    NS.looks++; NS.sig += Math.abs(cl - cr) / (Math.abs(cl) + Math.abs(cr) + q.cEps);
    let first = null;
    for (const kind of ['live', 'dead', 'loose']) {
      const Q = near[kind]; if (!Q) continue;
      const hit = cl !== cr && (cl > cr) === (wrap(Math.atan2(Q.hy - my, Q.hx - mx) - th) > 0) ? 1 : 0;
      NS[kind].n++; NS[kind].hit += hit; NS[kind].d += Math.sqrt(at[kind]);
      if (!first || at[kind] < at[first]) first = kind;
    }
    if (first) { const Q = near[first]; NS.any.n++; NS.first[first]++; NS.any.d += Math.sqrt(at[first]); NS.any.hit += cl !== cr && (cl > cr) === (wrap(Math.atan2(Q.hy - my, Q.hx - mx) - th) > 0) ? 1 : 0; }
  };

  const T = { n: 0, worms: 0, words: 0, hunters: 0, mid: 0, flee: 0, E: 0, loose: 0, dead: 0, gm: 0, capIn: 0, capDead: 0, capEgg: 0, capGut: 0 };
  const K = { kills: 0, killsLow: 0, spitsLive: 0, spits: 0, tears: 0, eats: 0, eatLoose: 0, eatDead: 0, deadWords: 0, killWords: 0, killOf: 0 }, fleeG = [0, 0, 0], nG = [0, 0, 0];
  const open = new Map(), bitten = new Map(), chases = [], lastWent = new Map();
  const go = { live: 0, dead: 0, wormTime: 0, switches: 0 };
  const rows = [], snaps = {};
  let c0, st0;

  const close = (key, r) => { open.delete(key); r.dur = r.last - r.t0; if (r.late) chases.push(r); };

  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    const late = s > FROM * perMin;
    if (s === FROM * perMin) { c0 = { ...sim.count }; st0 = [...sim.stateTime]; }

    for (const e of sim.events) {
      if (e.type === 'bite' && e.live) {          // the chase of what it has just bitten ends here, caught
        const H = sim.chains.get(e.id), prey = H && H.hold ? H.hold.prey : 0, key = e.id + ':' + prey;
        const r = open.get(key) || { w: e.id, p: prey, t0: sim.t, last: sim.t, on: 0, g: H ? gold(H) : 0, d0: 0, far: 0, fled: 0, pieces: 1, shared: 0, late };
        r.caught = true; close(key, r); bitten.set(e.id, r);
      } else if (e.type === 'kill' || (e.type === 'spit' && e.live)) {
        const r = bitten.get(e.id); if (r) { r.end = e.type; bitten.delete(e.id); }
      }
      if (!late) continue;
      if (e.type === 'kill') { K.kills++; K.killWords += e.took; K.killOf += e.of; const H = sim.chains.get(e.id); if (H && gold(H) < 0.1) K.killsLow++; }
      else if (e.type === 'eat') { K.eats++; if (e.of > 1) { K.eatDead++; K.deadWords += e.took; } else K.eatLoose++; }
      else if (e.type === 'spit') { K.spits++; if (e.live) K.spitsLive++; }
      else if (e.type === 'tear' && e.prey !== undefined) K.tears++;   // the tank tells of a tear twice, once for each worm
    }
    sim.events.length = 0;

    const pairs = [], after = new Map();          // who is going for what, and how many are after each living thing
    for (const W of sim.chains.values()) {
      if (!W.alive) continue;
      if (late) go.wormTime += dt;
      if (late && (s + W.id) % perSec === 0 && W.state === HUNT && W.crave && !W.heldBy && !goingFor(W) && !(W.flee > sim.t) && !(W.stun > sim.t)) nose(W);
      const id = W.heldBy ? 0 : goingFor(W), P = id ? sim.chains.get(id) : null;
      if (!P) continue;
      const was = lastWent.get(W.id);             // went for one thing, and within a second for another instead
      if (late && was && was.id !== id && sim.t - was.t <= GAP) go.switches++;
      lastWent.set(W.id, { id, t: sim.t });
      if (late) go[P.alive ? 'live' : 'dead'] += dt;
      if (P.alive) { pairs.push([W, P]); after.set(id, (after.get(id) || 0) + 1); }
    }
    for (const [W, P] of pairs) {
      const key = W.id + ':' + P.id, d = Math.hypot(P.hx - W.hx, P.hy - W.hy);
      let r = open.get(key);
      if (!r) { r = { w: W.id, p: P.id, t0: sim.t, last: sim.t, on: 0, g: gold(W), d0: d, far: d, fled: 0, pieces: 1, shared: 0, late, pl: P.words.length }; open.set(key, r); }
      else if (sim.t - r.last > 1.5 * dt) r.pieces++;
      r.last = sim.t; r.on += dt; r.left = '';
      if (d > r.far) r.far = d;
      if (P.flee > sim.t && !r.fled) { r.fled = 1; r.fledPx = d; r.fledAfter = sim.t - r.t0; }   // how near the chaser was when its prey took fright
      if (after.get(P.id) > 1) r.shared += dt;
    }
    for (const [key, r] of open) {
      const W = sim.chains.get(r.w), gone = !W || !W.alive;
      if (r.last < sim.t && !r.left) r.left = gone ? 'gone' : W.heldBy ? 'bitten' : W.flee > sim.t ? 'fright' : 'else';   // what it was doing when it stopped going for it
      if (gone || sim.t - r.last > GAP) close(key, r);
    }

    if (s % 12 === 0) await pump(sim);
    if (late && s % 60 === 0) {
      T.n++; T.gm += sim.goldMean || 0;
      for (const ch of sim.chains.values()) {
        // where the capitals are that are not a living worm's head: inside a living worm (or its gut), in a
        // dead string or a meal going down, or on their own and about to wake
        const caps = ch.words.reduce((n, w) => n + (sim.isCap(w) ? 1 : 0), 0);
        if (!ch.alive) {
          if (ch.words.length === 1 && !ch.eaten) T.capEgg += caps; else T.capDead += caps;
          if (!ch.eaten) { if (ch.words.length > 1) T.dead += ch.words.length; else T.loose++; }
          continue;
        }
        T.capIn += caps - 1; for (const it of ch.gut) if (sim.isCap(it.w)) T.capGut++;
        const g = gold(ch), b = g < 0.1 ? 0 : g < 0.5 ? 1 : 2;
        const f = ch.flee > sim.t && !ch.heldBy && ch.state !== TASTE && ch.state !== SWALLOW ? 1 : 0;
        T.worms++; T.words += ch.words.length; T.E += ch.E;
        if (g >= 0.5) T.hunters++; else if (g >= 0.1) T.mid++;
        T.flee += f; fleeG[b] += f; nG[b]++;
      }
    }
    const min = s / perMin;
    if (Number.isInteger(min)) {
      if (min % 5 === 0) process.stderr.write(`${name} seed ${seed}: minute ${min}\n`);
      rows.push(min);
      if (min >= 10 && min % 3 === 1) snaps[min] = [...sim.chains.values()].filter(c => !c.eaten && c.words.length > 1).map(c => ({ alive: c.alive, w: c.words.slice() }));
    }
  }
  for (const [key, r] of open) { r.open = true; close(key, r); }   // still going when the run stopped

  const N = minutes - FROM, d = k => (sim.count[k] - c0[k]) / N, per = v => v / T.n;
  const sorted = (a, k) => a.map(x => x[k]).sort((x, y) => x - y);
  const at = (a, k, f) => { const v = sorted(a, k); return v.length ? v[Math.min(v.length - 1, Math.floor(f * v.length))] : NaN; };
  const pc = (a, f) => a.length ? 100 * a.filter(f).length / a.length : NaN;
  const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  const wormMin = go.wormTime / 60;
  const o = {
    name, seed: +seed, worms: per(T.worms), len: T.words / T.worms, gold50: per(T.hunters), gold10_50: per(T.mid),
    kills: K.kills / N, killsLow: K.killsLow / N, spitsLive: K.spitsLive / N, tears: K.tears / N, eats: K.eats / N, starved: d('death'),
    flees: d('flee'), fleePct: 100 * T.flee / T.worms, fleeLow: 100 * fleeG[0] / nG[0], fleeMid: 100 * fleeG[1] / nG[1], fleeHi: 100 * fleeG[2] / nG[2],
    loose: per(T.loose), dead: per(T.dead), E: T.E / T.worms, goldMean: 1000 * per(T.gm),
    capIn: per(T.capIn), capGut: per(T.capGut), capDead: per(T.capDead), capEgg: per(T.capEgg),
    births: d('birth'), hatches: d('hatch'), snaps: d('snap'), decays: d('decay'), parts: d('part'), grabs: d('grab'), bitesLive: d('wbite'), bites: d('bite'),
    // chases of living worms, read from outside
    chases: chases.length / N, chaseMed: at(chases, 'dur', 0.5), chaseP90: at(chases, 'dur', 0.9), chaseMax: at(chases, 'dur', 1),
    over5: pc(chases, r => r.dur > 5), over10: pc(chases, r => r.dur > 10), over20: pc(chases, r => r.dur > 20),
    over10PerMin: chases.filter(r => r.dur > 10).length / N,
    fled: pc(chases, r => r.fled), caught: pc(chases, r => r.caught), killed: pc(chases, r => r.end === 'kill'),
    // warning: how far off the chaser was when its prey took fright, how long into the chase, and the share of bitten worms that were fleeing
    fledPx: at(chases.filter(r => r.fled), 'fledPx', 0.5), fledAfter: at(chases.filter(r => r.fled), 'fledAfter', 0.5), bitFleeing: 100 * d('caughtFleeing') / d('wbite'),
    // chases that caught nothing: the chaser took fright, or was bitten or died
    scared: pc(chases, r => !r.caught && r.left === 'fright'), chaserLost: pc(chases, r => !r.caught && (r.left === 'bitten' || r.left === 'gone')),
    startPx: at(chases, 'd0', 0.5), pieces: sum(chases, 'pieces') / chases.length, shared: 100 * sum(chases, 'shared') / sum(chases, 'on'),
    killsLate: 100 * chases.filter(r => r.end === 'kill' && r.dur > 5).length / chases.filter(r => r.end === 'kill').length,
    // seconds of each worm's minute spent going for living worms and for dead things, and changes of mind a minute for every 100 worms
    goLive: go.live / wormMin, goDead: go.dead / wormMin, switches: 100 * go.switches / wormMin,
    // meals a minute of loose words and of dead strings, the words those dead meals gave, and how long the prey was: chased, and killed
    eatLoose: K.eatLoose / N, eatDead: K.eatDead / N, deadWords: K.deadWords / N, preyLen: sum(chases.filter(r => r.pl), 'pl') / chases.filter(r => r.pl).length, killLen: K.killOf / K.kills, killWords: K.killWords / N,
    // the nose: of looks with such a thing within 350 px, the share where the better-smelling side is the side it is on
    noseLive: 100 * NS.live.hit / NS.live.n, noseDead: 100 * NS.dead.hit / NS.dead.n, noseLoose: 100 * NS.loose.hit / NS.loose.n, noseAny: 100 * NS.any.hit / NS.any.n,
    // of looks, the share with each in range, and which of them is nearest; how far off the nearest is; how strongly the nose pulls (0 to 1)
    hasLive: 100 * NS.live.n / NS.looks, hasDead: 100 * NS.dead.n / NS.looks, hasLoose: 100 * NS.loose.n / NS.looks,
    firstLive: 100 * NS.first.live / NS.any.n, firstDead: 100 * NS.first.dead / NS.any.n, firstLoose: 100 * NS.first.loose / NS.any.n,
    liveAt: NS.live.d / NS.live.n, deadAt: NS.dead.d / NS.dead.n, looseAt: NS.loose.d / NS.loose.n, noseSig: NS.sig / NS.looks, looks: NS.looks / N,
  };
  if (sim.stateTime.length === 7) { const dS = sim.stateTime.map((v, i) => v - st0[i]), all = dS.reduce((a, b) => a + b, 0); Object.assign(o, { searching: 100 * dS[2] / all, going: 100 * dS[6] / all, digesting: 100 * dS[1] / all }); }
  for (const [tag, set] of [['pale', chases.filter(r => r.g < 0.5)], ['gold', chases.filter(r => r.g >= 0.5)]])
    Object.assign(o, { [tag + 'Chases']: set.length / N, [tag + 'Med']: at(set, 'dur', 0.5), [tag + 'Fled']: pc(set, r => r.fled), [tag + 'Caught']: pc(set, r => r.caught), [tag + 'Killed']: pc(set, r => r.end === 'kill'), [tag + 'Kills']: set.filter(r => r.end === 'kill').length / N, [tag + 'Scared']: pc(set, r => !r.caught && r.left === 'fright') });
  for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(2);
  fs.writeFileSync(`${DIR}/${name}_s${seed}.json`, JSON.stringify({ o, vocab: sim.vocab, type: [...sim.type], rows, snaps, broke: [] }));
  fs.writeFileSync(`${DIR}/${name}_s${seed}.chases`, JSON.stringify(chases.map(r => [r.t0, r.dur, r.on, r.g, r.d0, r.far, r.fled, r.caught ? 1 : 0, r.end || '', r.pieces, r.shared].map(v => typeof v === 'number' ? +v.toFixed(2) : v))));
  console.log(`${name} seed ${seed}: worms ${o.worms}, kills ${o.kills} a minute, chases ${o.chases} a minute, median ${o.chaseMed} s`);
})();
