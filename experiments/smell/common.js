// What scents.js and worms.js share: a tank run through the model server (tank.py must be running).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), BASE = process.env.TANK || 'http://127.0.0.1:8765';
const DIR = path.resolve(process.env.RUNS || ROOT + '/cache/smell');
const { Tank, BEFORE, SEARCH } = require(ROOT + '/tank_sim.js');

// a craving comes packed, one number for every word in the book: tenths, 16 bits each
function unpack(c) {
  const b = Uint8Array.from(Buffer.from(c.x, 'base64'));
  return { a: c.a, x: Float32Array.from(new Int16Array(b.buffer), (v) => v / 10) };
}

async function pump(sim) {
  const rq = sim.takeRequests(); if (!rq.length) return;
  const crave = rq.filter((r) => r.kind === 'crave'), taste = rq.filter((r) => r.kind === 'taste');
  const res = await (await fetch(BASE + '/batch', { method: 'POST', body: JSON.stringify({ crave: crave.map((r) => r.words), taste: taste.map((r) => [r.L, r.R]), pack: 1 }) })).json();
  crave.forEach((r, i) => sim.deliver(r.id, unpack(res.crave[i]))); taste.forEach((r, i) => sim.deliver(r.id, res.taste[i]));
}

// The tank here is the one these scripts were written about, as it was until 23 December 2026, with
// whatever `params` changes laid over that.
async function open(seed, params) {
  const init = await (await fetch(BASE + '/init')).json(), page = require(ROOT + '/experiments/settings/widths.json');
  const widths = init.vocab.map((w) => page[w]);   // the page's own, where known (Frankenstein)
  return { init, sim: new Tank(init, { seed, params: { ...BEFORE, ...params }, widths: widths.every((w) => w > 0) ? widths : undefined }) };
}

const save = (name, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(`${DIR}/${name}.json`, JSON.stringify(o)); };
const load = (start) => fs.readdirSync(DIR).filter((f) => f.startsWith(start) && f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(`${DIR}/${f}`)));
const band = (c) => (c < 0.1 ? 0 : c < 0.5 ? 1 : c < 0.9 ? 2 : 3), BANDS = ['under 10%', '10 to 50%', '50 to 90%', 'over 90%'];
// the bond a thing must promise before a worm goes for it, by how hungry the worm is
const bar = (sim, W) => sim.p.biteStarve + (sim.p.biteSated - sim.p.biteStarve) * Math.min(1, Math.max(0, W.E / sim.p.eRef));

module.exports = { open, pump, save, load, band, BANDS, bar, SEARCH };
