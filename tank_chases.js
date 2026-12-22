// Run the tank without drawing and report how each chase of a living worm went:
// did the prey flee, how long did it last, and did it end in a kill, a spit or an escape?
// A worm is chasing what it is swimming at (ch.target), which it chooses afresh at every look,
// so a chase goes on through up to a second of going for something else or for nothing.
// The server (tank.py) must be running. The tank has turnover unless given '{"looseLife": 0}'.
//
//   node tank_chases.js [minutes] [seed] ['{"param": value, ...}'] [minutes to skip at the start]
const { Tank, TASTE, SWALLOW } = require('./tank_sim.js');
const GAP = 1;
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const minutes = +(process.argv[2] || 6), seed = +(process.argv[3] || 1), params = JSON.parse(process.argv[4] || '{}'), skip = +(process.argv[5] || 0);
async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]), pack: 1 }) })).json();
  crave.forEach((r, i) => sim.deliver(r.id, unpack(res.crave[i])));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}
// a craving comes packed, one number for every word the book prints: tenths, 16 bits each
function unpack(c) {
  const b = Uint8Array.from(Buffer.from(c.x, 'base64')), t = new Int16Array(b.buffer), x = new Float32Array(t.length);
  for (let i = 0; i < t.length; i++) x[i] = t[i] / 10;
  return { a: c.a, x };
}
const q = (a, f) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
(async () => {
  const init = await (await fetch(BASE + '/init')).json();
  const sim = new Tank(init, { seed, params });
  const open = new Map(), done = [];   // open: for each chaser, its chases that are not over yet, by prey
  const perMin = Math.round(60 / sim.p.dt);
  let worms = 0, hunters = 0, samples = 0, fleeing = 0;
  let lastc = {};
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    const evs = sim.events.slice(); sim.events.length = 0;
    for (const e of evs) {
      const m = open.get(e.id);
      if (!m) continue;
      if (e.type === 'grab' || e.type === 'tear') { const c = m.get(e.prey); if (c) c[e.type + 's']++; }   // a tear is also told of the prey, with no prey named
      else if (e.type === 'kill' || e.type === 'spit') for (const c of m.values()) if (c.bit && !c.end) { c.end = e.type; c.took = e.took; c.of = e.of; }
    }
    for (const ch of sim.chains.values()) {
      if (!ch.alive) continue;
      let m = open.get(ch.id);
      const P = ch.target ? sim.chains.get(ch.target) : null;
      if (P && P.alive) {
        if (!m) open.set(ch.id, m = new Map());
        const d = Math.hypot(P.hx - ch.hx, P.hy - ch.hy);
        let c = m.get(P.id);
        if (!c) m.set(P.id, c = { t0: sim.t, hunter: ch.carnivory > 0.5, hl: ch.words.length, pl: P.words.length, d0: d, fled: false, grabs: 0, tears: 0, prey: P.id, tChase: 0, seen: sim.t, end: null, dmin: 1e9, fear: 0 });
        c.tChase = sim.t - c.t0; c.seen = sim.t;
        if (P.flee > sim.t) c.fled = true;
        c.dmin = Math.min(c.dmin, d); c.fear = Math.max(c.fear, P.fear || 0);
      }
      if (!m) continue;
      for (const c of m.values()) {
        if (c.seen === sim.t) continue;                                                         // it is going for this one now
        if (!c.end && ch.state === TASTE && ch.hold && ch.hold.prey === c.prey) c.bit = true;   // caught
        if (!c.end && c.bit && (ch.state === TASTE || ch.state === SWALLOW)) continue;          // wait for the verdict
        if (!c.end && !c.bit && sim.t - c.seen <= GAP) continue;                                // it may yet look back
        if (!c.end) c.end = c.bit ? 'unclear' : 'escaped';
        if (c.t0 >= skip * 60) done.push(c);   // each chase is recorded once
        m.delete(c.prey);
      }
      if (!m.size) open.delete(ch.id);
    }
    for (const id of open.keys()) if (!sim.chains.has(id) || !sim.chains.get(id).alive) open.delete(id);   // the chaser is gone, and its chases are not counted
    if (s % 12 === 0) await pump(sim);
    if (s % perMin === 0) {
      const st = sim.stats(), k = sim.count, d = (n) => String(k[n] - (lastc[n] || 0)).padStart(4);
      console.log(`min ${String(s / perMin).padStart(2)}: worms ${st.worms} hunters ${st.hunters} len ${st.meanLen.toFixed(1)} E ${st.meanE.toFixed(0)} free ${st.free} strings ${st.frags} | hunts${d('hunt')} kills${d('kill')} flee${d('flee')} tear${d('tear')} births${d('birth')} hatch${d('hatch')} deaths${d('death')} snaps${d('snap')}`);
      lastc = Object.assign({}, k);
    }
    if (s % 30 === 0 && sim.t >= skip * 60) { for (const ch of sim.chains.values()) if (ch.alive) { worms++; if (ch.carnivory > 0.5) hunters++; if (ch.flee > sim.t) fleeing++; } samples++; }
  }
  const mins = minutes - skip;
  console.log(`params ${JSON.stringify(params)}  minutes ${skip}-${minutes}  worms ${(worms / samples).toFixed(0)}  hunters ${(hunters / samples).toFixed(1)}  fleeing at any moment ${(fleeing / samples).toFixed(1)}`);
  const H = done.filter((c) => c.hunter);
  console.log(`chases of living worms: ${(done.length / mins).toFixed(1)}/min (${(H.length / mins).toFixed(1)} by hunters)`);
  for (const [name, set] of [['prey of 1 word', H.filter((c) => c.pl === 1)], ['prey of 2-4', H.filter((c) => c.pl >= 2 && c.pl <= 4)], ['prey of 5+', H.filter((c) => c.pl >= 5)], ['all hunters', H], ['by others', done.filter((c) => !c.hunter)], ['all', done]]) {
    if (!set.length) continue;
    const by = {}; for (const c of set) by[c.end] = (by[c.end] || 0) + 1;
    const fled = set.filter((c) => c.fled);
    const t = set.map((c) => c.tChase);
    console.log(`  ${name.padEnd(15)} n=${String(set.length).padStart(4)} (${(set.length / mins).toFixed(1)}/min)  ` +
      `prey fled ${(100 * fled.length / set.length).toFixed(0)}%  chase median ${q(t, 0.5).toFixed(1)}s p90 ${q(t, 0.9).toFixed(1)}s  start ${q(set.map((c) => c.d0), 0.5).toFixed(0)}px  ` +
      `grabs/chase ${(set.reduce((a, c) => a + c.grabs, 0) / set.length).toFixed(2)} tears/chase ${(set.reduce((a, c) => a + c.tears, 0) / set.length).toFixed(2)}  ` +
      Object.entries(by).map(([k, v]) => `${k} ${(100 * v / set.length).toFixed(0)}%`).join(' '));
    if (fled.length) {
      const by2 = {}; for (const c of fled) by2[c.end] = (by2[c.end] || 0) + 1;
      console.log(`  ${''.padEnd(15)} of those that fled: chase median ${q(fled.map((c) => c.tChase), 0.5).toFixed(1)}s  ` + Object.entries(by2).map(([k, v]) => `${k} ${(100 * v / fled.length).toFixed(0)}%`).join(' '));
    }
  }
  const k = sim.count;
  console.log(`totals: hunts ${k.hunt} kills ${k.kill} flee ${k.flee} grab ${k.grab} tear ${k.tear} births ${k.birth} deaths ${k.death} snaps ${k.snap}`);
})();
