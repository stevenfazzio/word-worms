// One tank without drawing, its settings changed as it goes, and how it stood every ten seconds of its
// own clock. The server (tank.py) must be running; a run's book and model are the server's.
//
//   node experiments/dials/run.js <name> <seed> <minutes> '[[minute, {"setting": value}], ...]'
//
// Writes cache/dials/<name>_s<seed>.json: `rows`, one to ten seconds, with the counts since the row before,
// how many questions were put to the model (asks) and the time a step took (stepMs); and `snaps`, the
// strings at every third minute from the tenth on, which experiments/coherence/judge.py can score.
const { Tank } = require('../../tank_sim.js'), fs = require('fs'), path = require('path');
const BASE = process.env.TANK || 'http://127.0.0.1:8765', DIR = process.env.RUNS || path.join(__dirname, '../../cache/dials');
const [name, seed, minutes, steps] = [process.argv[2], +process.argv[3], +process.argv[4], JSON.parse(process.argv[5] || '[]')];

function unpack(c) {                       // a craving comes packed: tenths, 16 bits each
  const b = Uint8Array.from(Buffer.from(c.x, 'base64')), t = new Int16Array(b.buffer), x = new Float32Array(t.length);
  for (let i = 0; i < t.length; i++) x[i] = t[i] / 10;
  return { a: c.a, x };
}
async function pump(sim) {
  const rq = sim.takeRequests();
  if (!rq.length) return 0;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const a = await fetch(BASE + '/batch', { method: 'POST', signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]), pack: 1 }) });
  if (!a.ok) throw new Error(`the server said ${a.status}`);
  const res = await a.json();
  crave.forEach((r, i) => sim.deliver(r.id, unpack(res.crave[i])));
  taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
  return rq.length;
}

(async () => {
  const init = await (await fetch(BASE + '/init', { signal: AbortSignal.timeout(120000) })).json(), page = require('../settings/widths.json');
  const { text } = await (await fetch(BASE + '/tank.json')).json();   // the book the server opens on
  if (process.env.BOOK && text !== process.env.BOOK) throw new Error(`the server at ${BASE} has ${text}, not ${process.env.BOOK}`);
  const widths = init.vocab.map((w) => page[w]);   // the page's own, where known (Frankenstein)
  const sim = new Tank(init, { seed, widths: widths.every((w) => w > 0) ? widths : undefined });
  const r3 = (v) => +v.toFixed(3), perRow = Math.round(10 / sim.p.dt), perMin = Math.round(60 / sim.p.dt), t0 = Date.now();
  const rows = [], snaps = {}, todo = steps.map(([m, set]) => [Math.round(m * perMin), set]);
  let last = { ...sim.count }, asks = 0, spent = 0;
  for (let s = 0; s < minutes * perMin; s++) {
    for (const [at, set] of todo) if (at === s) {
      for (const k in set) if (!(k in sim.p)) throw new Error(`there is no setting called ${k}`);
      Object.assign(sim.p, set);
    }
    const a = performance.now();
    sim.step();
    spent += performance.now() - a;
    sim.events.length = 0;
    if (s % 12 === 11) asks += await pump(sim);
    if ((s + 1) % perRow) continue;
    const row = { min: r3((s + 1) / perMin), ...sim.stats(), asks, stepMs: spent / perRow };
    for (const k in sim.count) row['n_' + k] = sim.count[k] - last[k];
    for (const k in row) row[k] = r3(row[k]);
    last = { ...sim.count }; asks = spent = 0;
    rows.push(row);
    if (!sim.F.every((v) => Math.abs(v) < 1e6)) throw new Error(`THE WATER RAN AWAY at minute ${row.min}`);
    if (Number.isInteger(row.min) && row.min >= 10 && row.min % 3 === 1)
      snaps[row.min] = [...sim.chains.values()].filter((c) => !c.eaten && c.words.length > 1).map((c) => ({ alive: c.alive, w: c.words.map((i) => sim.type[i]) }));
  }
  if (rows.length !== minutes * 6) throw new Error(`${rows.length} rows, not ${minutes * 6}`);
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${name}_s${seed}.json`), seconds = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(file + '.part', JSON.stringify({ name, seed, book: text, minutes, steps, seconds, vocab: sim.vocab, type: sim.vocab.map((_, i) => i), rows, snaps, broke: [] }));
  fs.renameSync(file + '.part', file);
  console.log(`${seconds} s, ${rows.at(-1).worms} worms of ${rows.at(-1).meanLen.toFixed(1)} words`);
})().catch((e) => { console.error(e.message); process.exit(1); });
