// Run the tank without drawing, as fast as the model server answers, and print
// how the population is doing. The server (tank.py) must be running.
//
//   node tank_headless.js [minutes] [seed] ['{"param": value, ...}']
const { Tank } = require('./tank_sim.js');
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const minutes = +(process.argv[2] || 20), seed = +(process.argv[3] || 1);
const params = JSON.parse(process.argv[4] || '{}');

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
  return rq.length;
}

function line(sim, ch) {
  const w = sim.names(ch.words);
  let s = w[0];
  for (let i = 1; i < w.length; i++) s += (ch.bonds[i - 1] < sim.theta ? ' · ' : ' ') + w[i];
  return s;
}

(async () => {
  const init = await (await fetch(BASE + '/init')).json();
  const sim = new Tank(init, { seed, params });
  const perMin = Math.round(60 / sim.p.dt), t0 = Date.now();
  let last = Object.assign({}, sim.count), asked = 0;
  console.log(`${sim.N} words, ${sim.opener.reduce((a, b) => a + b, 0)} openers, tank ${sim.p.W}x${sim.p.H}, params ${JSON.stringify(params)}`);
  console.log(' min worms  len  max  bond weak%    E | frags fbond free | hatch eat fuse tear spit esc snap decay death | asked');
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    sim.events.length = 0;
    if (s % 12 === 0) asked += (await pump(sim)) || 0;
    if (s % perMin === 0) {
      const st = sim.stats(), c = sim.count, d = (k) => String(c[k] - last[k]).padStart(4);
      console.log(
        `${String(s / perMin).padStart(4)} ${String(st.worms).padStart(5)} ${st.meanLen.toFixed(1).padStart(4)} ${String(st.longest).padStart(4)} ` +
        `${st.meanBond.toFixed(2).padStart(5)} ${(100 * st.weak).toFixed(0).padStart(4)} ${st.meanE.toFixed(0).padStart(5)} | ` +
        `${String(st.frags).padStart(5)} ${st.fragBond.toFixed(2).padStart(5)} ${String(st.free).padStart(4)} | ` +
        `${d('hatch')} ${d('eat')} ${d('fuse')} ${d('tear')} ${d('spit')} ${d('escape')} ${d('snap')} ${d('decay')} ${d('death')} | ${asked}`);
      const st2 = sim.stateTime, tot = st2.reduce((a, b) => a + b, 0) || 1;
      console.log('       time: ' + ['', 'digest', 'hunt', 'chase', 'taste', 'held'].map((n, i) => i ? `${n} ${(100 * st2[i] / tot).toFixed(0)}%` : '').filter(Boolean).join('  ') +
        `   bites ${c.bite - last.bite} (on worms ${c.wbite - last.wbite})  gave up ${c.giveup - last.giveup}  lost ${c.lost - last.lost}`);
      sim.stateTime.fill(0);
      last = Object.assign({}, c); asked = 0;
    }
  }
  const worms = [...sim.chains.values()].filter((c) => c.alive).sort((a, b) => b.words.length - a.words.length);
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s of real time. Longest worms:`);
  for (const ch of worms.slice(0, 14)) console.log(`  [${ch.words.length}w E${ch.E.toFixed(0)} phi${ch.phi.toFixed(2)}] ${line(sim, ch)}`);
  const frags = [...sim.chains.values()].filter((c) => !c.alive && c.words.length > 2).sort((a, b) => b.words.length - a.words.length);
  console.log('Dead fragments:');
  for (const ch of frags.slice(0, 8)) console.log(`  [${ch.words.length}w] ${line(sim, ch)}`);
})();
