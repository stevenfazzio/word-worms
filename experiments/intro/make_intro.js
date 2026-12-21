// Record a scene, with every answer the model gives in it, and write the intro's test page.
// With tank.py running, record and build:
//
//   node make_intro.js record found.json widths.json seed hunter_id seconds
//
// (found.json comes from find_scene.js, or from find_meals.js, which carries a scene on and
// saves the answers it was given; widths.json from measure_widths.js.) From the scene already
// recorded (scene.json), only build the page:
//
//   node make_intro.js
const fs = require('fs'), path = require('path');
const { start, pack, unpack, extend, stretch, steadySim } = require('./scene.js');
const { Tank, CHASE } = steadySim();
const BASE = process.env.TANK || 'http://127.0.0.1:8765';
const here = (p) => path.join(__dirname, p);

async function record(foundFile, widthsFile, seed, hunter, seconds) {
  const found = JSON.parse(fs.readFileSync(foundFile)), chains = found.chains || found, extra = found.extra || [];
  const init = extend(await (await fetch(BASE + '/init')).json(), extra);
  const widths = JSON.parse(fs.readFileSync(widthsFile)).concat(extra.map((e) => e.width));
  const had = { crave: found.crave || {}, taste: found.taste || {} }, used = { crave: {}, taste: {} }, log = [];
  const sim = start(Tank, init, widths, chains, seed);
  let asked = 0;
  const marks = {}, at = (k) => { if (!(k in marks)) marks[k] = +sim.t.toFixed(3); };   // when what the page tells of happens
  while (sim.t < seconds) {
    sim.step();
    const h = sim.chains.get(hunter), T = h && h.state === CHASE && sim.chains.get(h.target);
    if (T && T.alive && sim.t > 5) at(marks.yes ? 'after' : 'chase');
    if (marks.caught && h && !(h.crave && h.crave.hunter)) at('again');   // its catch has landed, and it hunts no longer
    for (const e of sim.events) {
      if (e.id !== hunter) continue;
      const word = init.vocab[e.b === undefined ? e.a : e.b];
      if (e.type === 'kill') at(marks.meal ? 'caught' : 'meal');
      else if (e.type === 'spit' && marks.meal && !marks.no) { at('no'); marks.refused = word; }
      else if (e.type === 'eat' && marks.no && !marks.yes) { at('yes'); marks.accepted = word; }
      else if (e.type === 'eat' && marks.again) at('fed');
      else if (e.type === 'land' && marks.yes) at('land');
    }
    for (const e of sim.events) if (e.id === hunter && ['snap', 'spit', 'eat', 'kill'].includes(e.type)) log.push(`${sim.t.toFixed(2)} ${e.type} ${e.b === undefined ? '' : init.vocab[e.b]}`);
    sim.events.length = 0;
    const rq = sim.takeRequests(), key = (r) => (r.kind === 'crave' ? r.words.join(' ') : r.L.join(' ') + '|' + r.R.join(' '));
    const c = rq.filter((r) => r.kind === 'crave' && !(key(r) in had.crave)), t = rq.filter((r) => r.kind === 'taste' && !(key(r) in had.taste));
    if (c.length || t.length) {
      asked += c.length + t.length;
      const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: c.map((r) => r.words), taste: t.map((r) => [r.L, r.R]) }) })).json();
      c.forEach((r, j) => { had.crave[key(r)] = [res.crave[j].a, Buffer.from(pack(stretch(res.crave[j].x, init.at)).buffer).toString('base64')]; });
      t.forEach((r, j) => { had.taste[key(r)] = res.taste[j]; });
    }
    for (const r of rq) {
      const v = (used[r.kind][key(r)] = had[r.kind][key(r)]);
      sim.deliver(r.id, r.kind === 'crave' ? { a: v[0], x: unpack(new Int8Array(Buffer.from(v[1], 'base64'))) } : v);
    }
  }
  console.log(`what the worm does:\n  ${log.join('\n  ')}\n  => ${sim.chains.has(hunter) ? sim.text(sim.chains.get(hunter)) : 'gone'}`);
  fs.writeFileSync(here('scene.json'), JSON.stringify({
    seed, hunter, marks, extra, chains, widths, meta: init.meta, vocab: init.vocab, fam: init.fam, families: init.families, scent: init.scent, crave: used.crave, taste: used.taste,
  }));
  console.log(JSON.stringify(marks));
  console.log(`${Object.keys(used.crave).length} cravings, ${Object.keys(used.taste).length} tastes (${asked} asked anew), ${(fs.statSync(here('scene.json')).size / 1e6).toFixed(2)} MB`);
}

function build() {
  const put = {
    STEADY: fs.readFileSync(here('steady.js'), 'utf8'), SIM: fs.readFileSync(here('../old_tank/tank_sim.js'), 'utf8'),
    SCENE_JS: fs.readFileSync(here('scene.js'), 'utf8'), SCENE_JSON: fs.readFileSync(here('scene.json'), 'utf8').replace(/</g, '\\u003c'),
  };
  const page = fs.readFileSync(here('intro_template.html'), 'utf8').replace(/\/\*(STEADY|SIM|SCENE_JS|SCENE_JSON)\*\//g, (_, k) => put[k]);
  fs.mkdirSync(here('../out'), { recursive: true });
  fs.writeFileSync(here('../out/intro.html'), page);
  console.log(`wrote experiments/out/intro.html, ${(page.length / 1e6).toFixed(2)} MB`);
}

(async () => {
  const [, , what, found, widths, seed, hunter, seconds] = process.argv;
  if (what === 'record') await record(found, widths, +seed, +hunter, +seconds);
  build();
})();
