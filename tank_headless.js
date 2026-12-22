// Run the tank without drawing, as fast as the model server answers, and print
// how the population is doing. The server (tank.py) must be running.
//
//   node tank_headless.js [minutes] [seed] ['{"param": value, ...}']
//
// Words leave the tank and others come from the whole book (turnover, see tank_sim.js), and
// each minute gets a line saying how many; with '{"looseLife": 0}' none do.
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
    body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]), pack: 1 }),
  })).json();
  crave.forEach((r, i) => sim.deliver(r.id, unpack(res.crave[i])));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
  return rq.length;
}

// a craving comes packed, one number for every word the book prints: tenths, 16 bits each
function unpack(c) {
  const b = Uint8Array.from(Buffer.from(c.x, 'base64')), t = new Int16Array(b.buffer), x = new Float32Array(t.length);
  for (let i = 0; i < t.length; i++) x[i] = t[i] / 10;
  return { a: c.a, x };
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
  const perMin = Math.round(60 / sim.p.dt), t0 = Date.now(), pad = (v, n) => String(v).padStart(n);
  let last = Object.assign({}, sim.count), asked = 0;
  const fit = init.fit || sim.V;         // the words the tank opens with come first
  const tally = () => { const o = { caps: 0, fresh: 0, kinds: new Set(sim.type).size }; for (const t of sim.type) { o.caps += sim.cap[t]; if (t >= fit) o.fresh++; } return o; };
  console.log(`${sim.N} words, ${tally().caps} capitals, theta ${sim.theta}, real ${sim.real}, tank ${sim.p.W}x${sim.p.H}, params ${JSON.stringify(params)}`);
  console.log(' min worms hunt  len  max  bond weak%    E | frags free eggs | hatch birth  eat | hunts flee grab tear kill part spit | snap decay death | asked');
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step();
    sim.events.length = 0;
    if (s % 12 === 0) asked += (await pump(sim)) || 0;
    if (s % perMin === 0) {
      const st = sim.stats(), c = sim.count, d = (k, n) => pad(c[k] - last[k], n || 4);
      console.log(
        `${pad(s / perMin, 4)} ${pad(st.worms, 5)} ${pad(st.hunters, 4)} ${st.meanLen.toFixed(1).padStart(4)} ${pad(st.longest, 4)} ` +
        `${st.meanBond.toFixed(2).padStart(5)} ${(100 * st.weak).toFixed(0).padStart(4)} ${st.meanE.toFixed(0).padStart(5)} | ` +
        `${pad(st.frags, 5)} ${pad(st.free, 4)} ${pad(st.eggs, 4)} | ${d('hatch', 5)} ${d('birth', 5)} ${d('eat')} | ` +
        `${d('hunt', 5)} ${d('flee')} ${d('grab')} ${d('tear')} ${d('kill')} ${d('part')} ${d('spit')} | ${d('snap')} ${d('decay', 5)} ${d('death', 5)} | ${asked}`);
      const st2 = sim.stateTime, tot = st2.reduce((a, b) => a + b, 0) || 1;
      console.log('       time: ' + ['', 'digest', 'search', 'taste', 'swallow', 'caught', 'going for'].map((n, i) => i ? `${n} ${(100 * st2[i] / tot).toFixed(0)}%` : '').filter(Boolean).join('  ') +
        `   bites ${c.bite - last.bite} (on worms ${c.wbite - last.wbite}, ${c.caughtFleeing - last.caughtFleeing} of them fleeing)` +
        `  going for a living worm ${((c.huntTime - last.huntTime) / Math.max(1, c.hunt - last.hunt)).toFixed(1)}s at a time`);
      if (sim.turnover) {
        const now = tally();
        console.log(`       turnover: lost ${c.lostLoose - last.lostLoose} loose words and ${c.lostStrings - last.lostStrings} dead strings of ${c.lostDead - last.lostDead} words; ${c.arrive - last.arrive} words came, ${c.arriveCap - last.arriveCap} of them capitals.` +
          `  The tank has ${now.caps} capitals, ${now.kinds} different words, and ${now.fresh} words it did not open with`);
      }
      sim.stateTime.fill(0);
      last = Object.assign({}, c); asked = 0;
    }
  }
  const worms = [...sim.chains.values()].filter((c) => c.alive).sort((a, b) => b.words.length - a.words.length);
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s of real time. Longest worms:`);
  for (const ch of worms.slice(0, 14)) console.log(`  [${ch.words.length}w E${ch.E.toFixed(0)} phi${ch.phi.toFixed(2)} carnivory ${Math.round(100 * ch.carnivory)}%] ${line(sim, ch)}`);
  const heads = {};
  for (const ch of worms) { const h = sim.vocab[sim.type[ch.words[0]]]; heads[h] = (heads[h] || 0) + 1; }
  console.log('Heads: ' + Object.entries(heads).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([h, n]) => `${h}×${n}`).join(' '));
  const frags = [...sim.chains.values()].filter((c) => !c.alive && c.words.length > 2).sort((a, b) => b.words.length - a.words.length);
  console.log('Dead strings:');
  for (const ch of frags.slice(0, 8)) console.log(`  [${ch.words.length}w${ch.corpse ? ' corpse' : ''}] ${line(sim, ch)}`);
})();
