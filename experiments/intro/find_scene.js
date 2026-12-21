// Look for a moment worth opening on: run real tanks for a few minutes, then run on from
// each of several moments with several seeds, and list the hunts that would film well.
// tank.py must be running.
//
//   node find_scene.js widths.json out_dir [tank seed]
const fs = require('fs'), path = require('path');
const { Tank, CHASE } = require('../old_tank/tank_sim.js');
const { snapshot, start, pack, unpack, AS_RECORDED } = require('./scene.js');
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const [, , widthsFile, outDir, seedArg] = process.argv;
const AT = [4, 5, 6, 7], TRIES = 36, LOOK = 20;
const known = { crave: new Map(), taste: new Map() };

async function pump(sim) {
  const rq = sim.takeRequests(), need = { crave: [], taste: [] };
  if (!rq.length) return;
  const key = (r) => (r.kind === 'crave' ? r.words.join(' ') : r.L.join(' ') + '|' + r.R.join(' '));
  for (const r of rq) if (!known[r.kind].has(key(r))) need[r.kind].push(r);
  if (need.crave.length || need.taste.length) {
    const res = await (await fetch(BASE + '/batch', {
      method: 'POST', body: JSON.stringify({ crave: need.crave.map((r) => r.words), taste: need.taste.map((r) => [r.L, r.R]) }),
    })).json();
    need.crave.forEach((r, i) => known.crave.set(key(r), { a: res.crave[i].a, x: unpack(pack(res.crave[i].x)) }));
    need.taste.forEach((r, i) => known.taste.set(key(r), res.taste[i]));
  }
  for (const r of rq) sim.deliver(r.id, known[r.kind].get(key(r)));
}

(async () => {
  const init = await (await fetch(BASE + '/init')).json();
  const widths = JSON.parse(fs.readFileSync(widthsFile)), seed = +(seedArg || 1);
  const sim = new Tank(init, { seed, widths, params: AS_RECORDED });
  const found = [];
  for (const min of AT) {
    while (sim.t < min * 60) { sim.step(); sim.events.length = 0; if (sim.tick % 12 === 0) await pump(sim); }
    const chains = snapshot(sim), name = `s${seed}_m${min}`;
    fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(chains));
    for (let k = 1; k <= TRIES; k++) {
      const S = start(Tank, init, widths, chains, k);
      const chase = new Map(), kills = [];
      for (let i = 0; i < LOOK * 30; i++) {
        S.step(); await pump(S);
        for (const ch of S.chains.values()) {   // who has been after whom, and since when
          if (!ch.alive || ch.state !== CHASE) continue;
          const T = S.chains.get(ch.target), c = chase.get(ch.id);
          if (T && T.alive && (!c || c.prey !== T.id || S.t - c.last > 0.5)) chase.set(ch.id, { prey: T.id, t: S.t, hunter: ch.crave.hunter, text: S.text(ch), prey_text: S.text(T), fled: false, x: ch.xs[0], y: ch.ys[0], gap: 0, n: 0 });
          else if (c && T && T.alive) { if (T.flee > S.t) c.fled = true; c.gap += Math.hypot(T.hx - ch.hx, T.hy - ch.hy); c.n++; }
          if (chase.has(ch.id)) chase.get(ch.id).last = S.t;
        }
        for (const e of S.events) {
          if (e.type !== 'kill') continue;
          const c = chase.get(e.id), H = S.chains.get(e.id);
          if (c && c.hunter) kills.push({ id: e.id, at: S.t, took: S.t - c.t, whole: e.took === e.of, n: e.of, x: e.x, y: e.y, c, far: Math.hypot(e.x - c.x, e.y - c.y), gap: c.gap / Math.max(1, c.n), weak: H.bonds.some((b) => b < S.theta), v: e.v });
        }
        S.events.length = 0;
      }
      for (const q of kills) {
        const H = S.chains.get(q.id);
        if (q.at < 8 || q.at > 14 || q.took < 2 || !q.c.fled || q.weak || q.x < 1500 || q.x > 4900 || q.y < 1100 || q.y > 3300) continue;
        const words = q.c.text.split(' ').length;
        const fits = (q.c.text + ' ' + q.c.prey_text).length <= 52;   // so the finished worm can be read whole on a phone
        if (words < 4 || q.n < 3 || !q.whole || !fits || q.far < 220) continue;
        found.push({ scene: name, seed: k, id: q.id, at: +q.at.toFixed(2), chase: +q.took.toFixed(1), x: Math.round(q.x), y: Math.round(q.y), bond: q.v, far: Math.round(q.far), gap: Math.round(q.gap),
          hunter: q.c.text, prey: q.c.prey_text, after: H && H.alive ? S.text(H) : 'gone' });
      }
    }
  }
  fs.writeFileSync(path.join(outDir, `found_${seed}.json`), JSON.stringify(found, null, 1));
  for (const f of found) console.log(`${f.scene} seed ${f.seed} at ${f.at}s after ${f.chase}s, ${f.far} px, gap ${f.gap} (${f.x},${f.y}) bond ${f.bond}\n   ${f.hunter}  <-  ${f.prey}\n   => ${f.after}`);
})();
