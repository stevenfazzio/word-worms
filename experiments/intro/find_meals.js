// Carry the scene on: after the hunt, the same worm should refuse one word, swallow another
// that ends its sentence, and so start hunting again. All that is chosen is where the two
// words start (each changes places with another loose word). Nothing is steered, so most
// starts come to nothing: this tries many and keeps the good ones. It first finds starts that
// get the one word refused, then tries the other along the way the worm went after that.
// tank.py must be running. hunt.json is a scene.json that make_intro.js recorded from what
// find_scene.js found, with nothing moved yet: moving words twice leaves others in the way.
//
// The model's answers differ by a hair with what else is asked at the time, enough to change
// the outcome, so each find is saved with the answers it was given.
//
//   node find_meals.js hunt.json out_dir worker seconds_to_search refused accepted [instead width]
//
// If the tank does not hold the accepted word, it takes the place of `instead`, a loose word
// that it does; `width` is from measure_widths.js.
const fs = require('fs'), path = require('path');
const { start, pack, unpack, extend, stretch, steadySim } = require('./scene.js');
const { Tank, CHASE } = steadySim();
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const [, , huntFile, outDir, worker, budget, refused, accepted, instead, width] = process.argv;
let scene = JSON.parse(fs.readFileSync(huntFile));
const extra = scene.extra || [], known = { crave: new Map(), taste: new Map(Object.entries(scene.taste)) };
let fresh = [];
if (!scene.vocab.includes(accepted)) {
  fresh = [{ word: accepted, like: accepted.replace(/[^a-z]+$/, ''), width: +width }];
  scene = extend(scene, fresh);
  scene.widths = scene.widths.concat(+width);
  const i = scene.vocab.indexOf(instead), c = scene.chains.find((q) => q.w.length === 1 && q.w[0] === i);
  c.w = [scene.vocab.length - 1];
}
const at = scene.vocab.slice(-fresh.length - extra.length).map((_, i) => scene.vocab.indexOf(extra.concat(fresh)[i].like));
const freshAt = fresh.map((e) => scene.vocab.indexOf(e.like));
for (const k in scene.crave) known.crave.set(k, { a: scene.crave[k][0], x: Float32Array.from(stretch(unpack(new Int8Array(Buffer.from(scene.crave[k][1], 'base64'))), freshAt)) });
const key = (r) => (r.kind === 'crave' ? r.words.join(' ') : r.L.join(' ') + '|' + r.R.join(' '));

let used;                                  // the answers this try was given
async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return;
  const c = rq.filter((r) => r.kind === 'crave' && !known.crave.has(key(r))), t = rq.filter((r) => r.kind === 'taste' && !known.taste.has(key(r)));
  if (c.length || t.length) {
    const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: c.map((r) => r.words), taste: t.map((r) => [r.L, r.R]) }) })).json();
    c.forEach((r, i) => known.crave.set(key(r), { a: res.crave[i].a, x: unpack(pack(stretch(res.crave[i].x, at))) }));
    t.forEach((r, i) => known.taste.set(key(r), res.taste[i]));
  }
  for (const r of rq) { const k = key(r); used[r.kind].add(k); sim.deliver(r.id, known[r.kind].get(k)); }
}

const loose = (c) => c.w.length === 1 && c.e === undefined && !/^[A-Z]/.test(scene.vocab[c.w[0]]);
// put a loose `word` near (x, y), and what was nearest there where the word had been
function place(chains, word, x, y, taken) {
  const i = chains.findIndex((c, j) => loose(c) && scene.vocab[c.w[0]] === word && !taken.has(j));
  let k = -1, best = Infinity;
  chains.forEach((c, j) => { const d = Math.hypot(c.x[0] - x, c.y[0] - y); if (j !== i && !taken.has(j) && loose(c) && d < best) { best = d; k = j; } });
  const a = chains[i], b = chains[k];
  chains[k] = Object.assign({}, b, { x: a.x, y: a.y });
  chains[i] = Object.assign({}, a, { x: [Math.round(x * 10) / 10], y: [Math.round(y * 10) / 10] });
  taken.add(i); taken.add(k);
}

// Run from a start, following the worm, for as long as it does what it should. Without the
// second word in reach (`toSpit`), only as far as the refusal, and on a while to see where it goes.
async function run(chains, toSpit) {
  used = { crave: new Set(), taste: new Set() };
  const s = start(Tank, scene, scene.widths, chains, scene.seed), log = { first: 0, spit: 0, eat: 0, gold: 0, hunt: 0, kill: 0 }, trail = [];
  let prey = '';
  const no = { log };
  while (s.t < 46) {
    s.step(); await pump(s);
    const h = s.chains.get(scene.hunter);
    for (const e of s.events) {
      // nothing may break or catch it once it has been shown (its tail comes off before the hunt: that is the prey)
      if (s.t > 11 && (e.type === 'snap' || e.type === 'tear' || e.type === 'grab') && (e.prey === scene.hunter || (e.type === 'snap' && e.id === scene.hunter))) return no;
      if (e.id !== scene.hunter) continue;
      const w = e.b === undefined ? '' : scene.vocab[e.b];
      if (e.type === 'flee' && s.t > 11 && !log.gold) return no;
      if (e.type === 'kill') {
        if (!log.first) { log.first = s.t; if (Math.abs(s.t - 9.867) > 0.4 || e.took !== 5) return no; }
        else if (log.hunt && !log.kill) { log.kill = s.t; if (s.t - log.hunt < 2 || e.took !== e.of || e.of < 3) return no; }
        else if (!log.hunt) return no;
      } else if (e.type === 'spit' && !log.gold) {
        if (w !== refused || log.spit || s.t < 17 || s.t > 21.5) return no;
        log.spit = s.t;
      } else if (e.type === 'eat' && !log.gold) {
        if (toSpit && log.spit) return { log, trail };
        if (w !== accepted || !log.spit || s.t - log.spit < 1.8) return no;
        log.eat = s.t;
      }
    }
    s.events.length = 0;
    if (!h || !h.alive || h.eaten || (s.t > 11 && h.heldBy) || (s.t > 12 && !log.first) || (s.t > 21.5 && !log.spit)) return no;
    if (log.spit) trail.push([h.hx, h.hy]);
    if (toSpit && log.spit && s.t > log.spit + 6) return { log, trail };
    if (log.spit && !log.eat && s.t > log.spit + 8) return no;
    if (log.eat && !log.gold && h.words.length === 10 && h.crave && h.crave.hunter) log.gold = s.t;
    if (log.gold && !log.hunt) {
      if (s.t > log.gold + 5) return no;
      const T = h.state === CHASE && s.chains.get(h.target);
      if (T && T.alive) { log.hunt = s.t; prey = s.text(T); if (log.hunt - log.gold < 0.8) return no; }   // time to see that it has changed
    }
    if (log.hunt && !log.kill && s.t > log.hunt + 9) return no;
    if (log.kill && s.t > log.kill + 8) return { log, prey, text: s.text(h), ok: true };
  }
  return no;
}

(async () => {
  const rnd = (a, b) => a + (b - a) * Math.random(), t0 = Date.now(), left = () => Date.now() - t0 < budget * 1000, far = [5600, 600];
  used = { crave: new Set(), taste: new Set() };
  const path0 = [];                        // the way it goes if left alone
  { const c = scene.chains.slice(), k = new Set(); place(c, refused, ...far, k); place(c, accepted, far[0], far[1] + 300, k);
    const s = start(Tank, scene, scene.widths, c, scene.seed); while (s.t < 22) { s.step(); s.events.length = 0; await pump(s); const h = s.chains.get(scene.hunter); path0.push([h.hx, h.hy]); } }
  let tries = 0, spits = 0, eats = 0, good = 0;
  while (left()) {
    const p = path0[Math.round(rnd(16.5, 20.5) * 30) - 1], p1 = [p[0] + rnd(-110, 110), p[1] + rnd(-110, 110)];
    let chains = scene.chains.slice(), taken = new Set();
    place(chains, accepted, ...far, taken); place(chains, refused, ...p1, taken);
    tries++;
    const a = await run(chains, true);
    if (!a.trail || a.trail.length < 60) continue;
    spits++;
    for (let i = 0; i < 24 && left(); i++) {
      const q = a.trail[Math.min(a.trail.length - 1, Math.round(rnd(1.5, 5.5) * 30))];
      chains = scene.chains.slice(); taken = new Set();
      place(chains, refused, ...p1, taken); place(chains, accepted, q[0] + rnd(-90, 90), q[1] + rnd(-90, 90), taken);
      tries++;
      const b = await run(chains, false);
      if (b.log.eat) eats++;
      if (!b.ok) continue;
      const id = `${worker}_${good++}`;
      fs.writeFileSync(path.join(outDir, `meal_${id}.json`), JSON.stringify({ log: b.log, prey: b.prey, text: b.text, extra: extra.concat(fresh), chains,
        crave: Object.fromEntries([...used.crave].map((k) => [k, [known.crave.get(k).a, Buffer.from(pack(known.crave.get(k).x).buffer).toString('base64')]])),
        taste: Object.fromEntries([...used.taste].map((k) => [k, known.taste.get(k)])) }));
      console.log(id, Object.entries(b.log).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  '), `| after "${b.prey}" | ${b.text}`);
    }
  }
  console.log(`worker ${worker}: ${tries} tries, ${spits} starts with a refusal, ${eats} meals, ${good} good`);
})();
