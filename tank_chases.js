// Run the tank without drawing and report how each chase of a living worm went:
// did the prey flee, how long did it last, and did it end in a kill, a spit or an escape?
// The server (tank.py) must be running.
//
//   node tank_chases.js [minutes] [seed] ['{"param": value, ...}'] [minutes to skip at the start]
const { Tank, CHASE, TASTE, SWALLOW } = require('./tank_sim.js');
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const minutes = +(process.argv[2] || 6), seed = +(process.argv[3] || 1), params = JSON.parse(process.argv[4] || '{}'), skip = +(process.argv[5] || 0);
async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]) }) })).json();
  crave.forEach((r, i) => sim.deliver(r.id, res.crave[i]));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}
const q = (a, f) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
(async () => {
  const init = await (await fetch(BASE + '/init')).json();
  const sim = new Tank(init, { seed, params });
  const open = new Map(), done = [];
  const perMin = Math.round(60 / sim.p.dt);
  let worms = 0, hunters = 0, samples = 0, fleeing = 0;
  let lastc = {};
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    const evs = sim.events.slice(); sim.events.length = 0;
    for (const e of evs) {
      const c = open.get(e.id);
      if (!c) continue;
      if (e.type === 'grab') c.grabs++;
      else if (e.type === 'tear' && e.prey !== undefined) c.tears++;
      else if (e.type === 'kill' || e.type === 'spit') { c.end = e.type; c.took = e.took; c.of = e.of; }
    }
    for (const ch of sim.chains.values()) {
      if (!ch.alive) continue;
      let c = open.get(ch.id);
      const P = ch.state === CHASE ? sim.chains.get(ch.target) : null;
      if (!c && P && P.alive) {
        c = { t0: sim.t, hunter: !!(ch.crave && ch.crave.hunter), hl: ch.words.length, pl: P.words.length, d0: Math.hypot(P.hx - ch.hx, P.hy - ch.hy), fled: false, grabs: 0, tears: 0, prey: P.id, tChase: 0, end: null, dmin: 1e9, fear: 0 };
        open.set(ch.id, c);
      }
      if (!c) continue;
      if (ch.state === CHASE && ch.target === c.prey) {
        c.tChase = sim.t - c.t0;
        const Q = sim.chains.get(c.prey);
        if (Q) { if (Q.flee > sim.t) c.fled = true; c.dmin = Math.min(c.dmin, Math.hypot(Q.hx - ch.hx, Q.hy - ch.hy)); c.fear = Math.max(c.fear, Q.fear || 0); }
      } else {
        if (!c.end && (ch.state === TASTE || ch.state === SWALLOW)) { c.bit = true; continue; }   // caught: wait for the verdict
        if (!c.end) c.end = c.bit ? 'unclear' : 'escaped';
        if (c.t0 >= skip * 60) done.push(c);   // each chase is recorded once
        open.delete(ch.id);
      }
    }
    for (const [id, c] of open) if (!sim.chains.has(id) || !sim.chains.get(id).alive) { c.end = c.end || 'hunter gone'; open.delete(id); }
    if (s % 12 === 0) await pump(sim);
    if (s % perMin === 0) {
      const st = sim.stats(), k = sim.count, d = (n) => String(k[n] - (lastc[n] || 0)).padStart(4);
      console.log(`min ${String(s / perMin).padStart(2)}: worms ${st.worms} hunters ${st.hunters} len ${st.meanLen.toFixed(1)} E ${st.meanE.toFixed(0)} free ${st.free} strings ${st.frags} | hunts${d('hunt')} kills${d('kill')} flee${d('flee')} tear${d('tear')} births${d('birth')} hatch${d('hatch')} deaths${d('death')} snaps${d('snap')}`);
      lastc = Object.assign({}, k);
    }
    if (s % 30 === 0 && sim.t >= skip * 60) { for (const ch of sim.chains.values()) if (ch.alive) { worms++; if (ch.crave && ch.crave.hunter) hunters++; if (ch.flee > sim.t) fleeing++; } samples++; }
  }
  const mins = minutes - skip;
  console.log(`params ${JSON.stringify(params)}  minutes ${skip}-${minutes}  worms ${(worms / samples).toFixed(0)}  hunters ${(hunters / samples).toFixed(1)}  fleeing at any moment ${(fleeing / samples).toFixed(1)}`);
  const H = done.filter((c) => c.hunter);
  console.log(`chases of living worms: ${(done.length / mins).toFixed(1)}/min (${(H.length / mins).toFixed(1)} by hunters)`);
  for (const [name, set] of [['prey of 1 word', H.filter((c) => c.pl === 1)], ['prey of 2-4', H.filter((c) => c.pl >= 2 && c.pl <= 4)], ['prey of 5+', H.filter((c) => c.pl >= 5)], ['all hunters', H], ['by others', done.filter((c) => !c.hunter)]]) {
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
