// One tank without drawing, its worms read after a prompt. experiments/prompt/serve.py must be running.
//
//   TANK=http://127.0.0.1:8790 node experiments/prompt/run.js <name> <seed> <minutes> '{"prompt": "...", "gain": 1, "tilt": 0, "heads": false}'
//
// Writes cache/prompt/<name>_s<seed>.json in the shape experiments/coherence/judge.py reads
// (--dir cache/prompt), with the strings standing at minutes 10, 13, 16 ...
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '../..'), DIR = ROOT + '/cache/prompt', BASE = process.env.TANK || 'http://127.0.0.1:8790';
const [,, name, seed, minutes, opt] = process.argv, o = JSON.parse(opt || '{}');
// "spaced": true keeps the space before a worm's first word whatever the opening ends in, as it was before 23 December 2026
if (o.opening) o.prompt = o.opening;       // {"opening": "...", "how": {"tilt": 0.5}}: the tank as the page builds it, by tank_sim.js's own rules
fs.mkdirSync(DIR, { recursive: true });

// The repo's simulation, but for one line: which words are alive can be told to it.
const src = fs.readFileSync(ROOT + '/tank_sim.js', 'utf8'), was = "this.cap = Uint8Array.from(this.vocab, (w) => (/^[A-Z]/.test(w) ? 1 : 0));";
if (!src.includes(was)) throw new Error('tank_sim.js no longer decides capitals where this expects');
const mod = new Module('sim'); mod._compile(src.replace(was, was + ' if (init.heads) { this.cap.fill(0); for (const w of init.heads) this.cap[w] = 1; }'), 'sim.js');
const { Tank, headsAfter, beginnings, open } = mod.exports;

const post = async (at, body) => (await fetch(BASE + at, { method: 'POST', body: JSON.stringify(body) })).json();
function unpack(c) {
  const b = Uint8Array.from(Buffer.from(c.x, 'base64')), t = new Int16Array(b.buffer);
  return { a: c.a, x: Float32Array.from(t, (v) => v / 10) };
}
let glued = false;                         // worms follow the opening with no space between, as after a quote
async function pump(sim) {
  const rq = sim.takeRequests(); if (!rq.length) return;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await post('/batch', { prompt: o.prompt || '', glued, gain: o.gain || 1, crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]) });
  crave.forEach((r, i) => sim.deliver(r.id, unpack(res.crave[i]))); taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}

(async () => {
  const init = await post(o.opening ? '/book' : '/init', o);
  if (!o.opening) delete init.starts;      // every capital leads, as when these were run, or the words in init.heads
  if (o.opening) {
    const a = await post('/open', { front: o.opening, spaced: o.spaced }), heads = headsAfter(init.vocab, a.next, o.how);
    glued = a.glued;
    const { lift } = await post('/open', { front: o.opening, glued, lift: beginnings(init.vocab, heads, init.passages, 48) });
    init.opening = open(init.vocab, init.book, heads, lift, o.how);
    const top = [...heads.keys()].filter((w) => heads[w] > 0).sort((a, b) => heads[b] - heads[a]);
    console.log(`${name}: ${top.length} heads${glued ? ', no space before' : ''}: ` + top.slice(0, 24).map((w) => `${init.vocab[w]} ${(100 * heads[w]).toFixed(0)}`).join(' '));
    if (+minutes === 0) return;
  }
  const sim = new Tank(init, { seed: +seed, params: o.params || {} }), t0 = Date.now();
  const perMin = Math.round(60 / sim.p.dt), snaps = {}, rows = [], K = { worms: 0, hunters: 0, words: 0, n: 0 };
  let c0;
  for (let s = 1; s <= minutes * perMin; s++) {
    sim.step(); sim.events.length = 0;
    if (s % 12 === 0) await pump(sim);
    const min = s / perMin;
    if (min === 8) c0 = { ...sim.count };
    if (min > 8 && s % 300 === 0) for (const c of sim.chains.values()) if (c.alive) { K.worms++; K.words += c.words.length; if (c.carnivory >= 0.5) K.hunters++; }
    if (min > 8 && s % 300 === 0) K.n++;
    if (!Number.isInteger(min)) continue;
    rows.push(min);
    if (min >= 10 && min % 3 === 1) snaps[min] = [...sim.chains.values()].filter((c) => !c.eaten).map((c) => ({ alive: c.alive, w: c.words.map((i) => sim.type[i]) }));
  }
  const per = (k) => +((sim.count[k] - c0[k]) / (minutes - 8)).toFixed(1);
  const out = { name, seed: +seed, worms: Math.round(K.worms / K.n), len: +(K.words / K.worms).toFixed(1), hunters: +(K.hunters / K.n).toFixed(1), kills: per('kill'), eats: per('eat'), starved: per('death'), spits: per('spit'), secs: Math.round((Date.now() - t0) / 1000) };
  fs.writeFileSync(`${DIR}/${name}_s${seed}.json`, JSON.stringify({ o: out, opt: o, vocab: sim.vocab, type: sim.vocab.map((_, i) => i), rows, snaps, broke: [], heads: init.heads }));
  console.log(JSON.stringify(out));
})();
