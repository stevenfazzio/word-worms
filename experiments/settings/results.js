// Reads every run batch.js made, sets each change against the tank as it is, marks the
// predictions in README.md, and writes it all to results.html.
//
//   node experiments/settings/results.js          # write the page, print a summary
//   node experiments/settings/results.js --list   # and every change, strongest first
//   node experiments/settings/results.js --rounds 2   # only the first two runs of each
const fs = require('fs'), path = require('path');
const CHANGES = require('./changes.js');
const RUNS = process.env.RUNS || path.join(__dirname, '../../cache/settings');
const FROM = 9;       // minutes before this are the tank filling up
const CLEAR = 3;      // standard errors that count as a clear effect
const ROUNDS = process.argv.includes('--rounds') ? +process.argv[process.argv.indexOf('--rounds') + 1] : Infinity;
const round = (r) => Math.floor(r.seed / 1000);      // batch.js numbers its seeds this way

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

// ---------------------------------------------------------------- what is measured

// name, heading, how to read it off one minute, and what a doubling of it would be called
const OUT = [
  ['worms', 'Worms', (r) => r.stats.worms],
  ['len', 'Length', (r) => r.stats.meanLen],
  ['kills', 'Killed', (r) => r.count.kill || 0],
  ['split', 'Split off', (r) => r.count.birth || 0],
  ['starved', 'Starved', (r) => r.count.death || 0],
  ['spits', 'Spat out', (r) => r.count.spit || 0],
  ['dead', 'Dead words', (r) => r.stats.fragWords],
  ['loose', 'Loose words', (r) => r.stats.free],
];
const runs = {};
for (const f of fs.readdirSync(RUNS).filter((f) => /_s\d+\.json$/.test(f))) {
  const r = JSON.parse(fs.readFileSync(path.join(RUNS, f)));
  if (r.rows.length < 30 || round(r) > ROUNDS) continue;      // a short test run, or left out
  const late = r.rows.filter((x) => x.min >= FROM), o = { seed: r.seed };
  for (const [k, , get] of OUT) o[k] = mean(late.map(get));
  o.trace = r.rows.map((x) => x.stats.worms);
  o.wasted = mean(late.map((x) => x.energy.capped / (x.energy.capped + x.energy.eaten)));
  // where the capitals are: each worm needs one for a head, and none is ever made
  const cap = r.type.map((t) => /^[A-Z]/.test(r.vocab[t])), at = [];
  o.capitals = cap.filter(Boolean).length;
  for (const [m, snap] of Object.entries(r.snaps)) {
    let head = 0, buried = 0, dead = 0;
    for (const c of snap) c.w.forEach((w, i) => { if (cap[w]) { if (!c.alive) dead++; else if (i) buried++; else head++; } });
    const worms = r.rows.find((x) => x.min === +m).stats.worms;    // counts worms of one word too
    at.push({ worms, buried, dead, rest: o.capitals - worms - buried - dead });
  }
  // how full the worms are, from 0 to 1 at 60 energy: what they go for depends on it
  o.full = mean(Object.entries(r.snaps).filter(([m]) => +m >= FROM).flatMap(([, s]) => s.filter((c) => c.alive).map((c) => Math.min(1, Math.max(0, c.E / 60)))));
  o.caps = Object.fromEntries(['worms', 'buried', 'dead', 'rest'].map((k) => [k, mean(at.map((a) => a[k]))]));
  const scored = path.join(RUNS, f.replace('.json', '.order.qwen.json'));
  if (fs.existsSync(scored)) {
    const v = JSON.parse(fs.readFileSync(scored)).flatMap((w) => w.adds);
    o.order = mean(v);
  }
  (runs[r.change] = runs[r.change] || []).push(o);
}
const names = CHANGES.filter((c) => runs[c.name]).map((c) => c.name);
const groups = ['default', ...names];
const ORDER = groups.every((g) => runs[g].every((o) => o.order !== undefined));
if (ORDER) OUT.push(['order', 'Word order']);

// ---------------------------------------------------------------- effects

// Counts are compared as ratios, word order as a difference. The spread between runs of
// the same tank is pooled over every change, which is steadier than two runs' own.
const scale = (k) => (k === 'order' ? (x) => x : Math.log);
const base = {}, sd = {};
for (const [k] of OUT) {
  const s = scale(k);
  base[k] = mean(runs.default.map((o) => s(o[k])));
  let sum = 0, n = 0;
  for (const g of groups) {
    const v = runs[g].map((o) => s(o[k])), m = mean(v);
    sum += v.reduce((a, x) => a + (x - m) ** 2, 0); n += v.length - 1;
  }
  sd[k] = Math.sqrt(sum / n);
}
const effect = {};
for (const g of names) {
  effect[g] = {};
  for (const [k] of OUT) {
    const s = scale(k), d = mean(runs[g].map((o) => s(o[k]))) - base[k];
    const se = sd[k] * Math.sqrt(1 / runs[g].length + 1 / runs.default.length);
    effect[g][k] = { d, z: d / se, show: k === 'order' ? d : 100 * (Math.exp(d) - 1) };
  }
}

// The changes nearest the line were run again (rounds 3 and 4). Runs picked for looking
// large look smaller the next time, so the new runs are also set apart here, against the
// new runs of the tank as it is.
const again = [];
for (const g of names.filter((g) => runs[g].some((o) => round(o) > 2))) {
  const part = (late) => (name) => runs[name].filter((o) => round(o) > 2 === late);
  const z = (get, k) => {
    const s = scale(k), a = get(g).map((o) => s(o[k])), b = get('default').map((o) => s(o[k]));
    return (mean(a) - mean(b)) / (sd[k] * Math.sqrt(1 / a.length + 1 / b.length));
  };
  for (const [k] of OUT) again.push({ g, k, first: z(part(false), k), then: z(part(true), k), both: effect[g][k].z });
}
// of the effects near the line, how many the new runs show on their own, and how many not at all
const near = again.filter((a) => Math.abs(a.first) >= 2 && Math.abs(a.first) < 4);
const back = near.filter((a) => a.then * Math.sign(a.first) >= 2), gone = near.filter((a) => a.then * Math.sign(a.first) < 1);
// and of those that were clear, how many still are with every run counted
const is = (z) => Math.abs(z) >= CLEAR;
const held = again.filter((a) => is(a.first) && is(a.both)), lost = again.filter((a) => is(a.first) && !is(a.both)), fresh = again.filter((a) => !is(a.first) && is(a.both));

// ---------------------------------------------------------------- the predictions

const readme = {};
for (const line of fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').split('\n')) {
  const m = line.match(/^\| `(\w+)` \|(.*)\|(.*)\|(.*)\|(.*)\|$/);
  if (m) readme[m[1]] = { now: m[2].trim(), means: m[3].trim(), says: m[4].trim() };
}
// the row of the README that speaks for a group
const ROW = {
  area: 'W', chaseAndFlee: 'chaseBoost', bite: 'biteStarve', biteHunger: 'biteSated', accept: 'acceptStarve',
  acceptHunger: 'acceptSated', mealTime: 'swallowT', nose: 'noseOff', hatch: 'hatchMin', look: 'sweepAmp',
  pauses: 'tasteMin', smell: 'emitWorm',
};
const TITLE = {
  area: 'W and H', chaseAndFlee: 'chaseBoost and fleeBoost', bite: 'bite, both', biteHunger: 'bite, the gap',
  accept: 'accept, both', acceptHunger: 'accept, the gap', mealTime: 'swallowT and bulgeSpeed',
  nose: 'noseOff and noseAngle', hatch: 'hatchMin and hatchMax', look: 'look (6 settings)',
  pauses: 'pauses (7 settings)', smell: 'emitWorm and emitFrag', decayT: 'decayT', stressT: 'stressT',
};
// what was said where one word does not do for both ways
const SAID = {
  eCap_low: 'modest', biteR_low: 'modest', biteR_high: 'weak', chaseMax_low: 'modest', chaseMax_high: 'weak',
  turnMax_low: 'modest', turnMax_high: 'weak', fearThr_off: 'strong', smell_off: 'modest', dt_low: 'weak',
};
const GRADES = ['weak', 'modest', 'strong'];
const said = (c) => SAID[c.name] || (readme[ROW[c.setting] || c.setting].says.match(/\*\*(\w+)\*\*/) || [, 'weak'])[1];
const was = (e) => {
  const w = Math.abs(e.worms.show), k = Math.abs(e.kills.show);
  return w > 10 || k > 25 ? 'strong' : w < 4 && k < 9 ? 'weak' : 'modest';
};
// which way things were said to go when the setting is raised, as the README has it
const WAY = {
  gain: { worms: 1, len: 1, starved: -1 }, meta0: { starved: 1, worms: -1 }, meta1: { len: -1, worms: -1 },
  e0: { starved: -1, worms: 1 }, eBirth: { starved: -1 }, nearR: { worms: 1, kills: 1 },
  bite: { spits: -1, worms: -1 }, biteHunger: { starved: -1 }, spitAvoid: { spits: -1 },
  accept: { starved: 1, order: 1 }, acceptHunger: { starved: -1, order: -1 }, acceptSoft: { order: -1 },
  acceptLive: { kills: -1, spits: 1 }, stun: { kills: 1 }, decayNu: { dead: -1, loose: 1 }, decayT: { order: -1 },
  stressNu: { len: -1 }, stressT: { order: -1 }, stressCap: { split: 1, worms: 1 }, fearThr: { kills: 1 },
  wantLunge: { kills: -1 }, wDecay: { kills: 1 }, fleeBoost: { kills: -1 }, fleeTime: { kills: -1 },
  decay: { kills: -1 }, vane: { kills: 1 }, speed: { kills: 1, worms: 1 }, chaseAndFlee: { kills: 1 },
  area: { worms: -1, kills: -1 },
};
const claims = [];
for (const [setting, way] of Object.entries(WAY)) for (const [k, sign] of Object.entries(way)) {
  if (!OUT.some(([o]) => o === k)) continue;
  const lo = effect[`${setting}_low`][k], hi = effect[`${setting}_high`][k];
  const z = sign * (hi.z - lo.z) / Math.SQRT2;       // (a little strict: the controls' share cancels)
  claims.push({ setting, k, sign, low: lo.show, high: hi.show, verdict: z >= CLEAR ? 'right' : z <= -CLEAR ? 'wrong' : 'not seen' });
}

// ---------------------------------------------------------------- what they control

// Sorted after the runs, by which settings leave the same pattern across the columns
// (cosine of the two ways' half-difference, 0.8 or more within all but the fussy group).
const KNOBS = [
  ['How much food a worm meets', 'Faster, longer-sighted or more crowded worms all come to the same thing: longer worms, more killed, fewer starved, better word order, and no more worms.', ['speed', 'nearR', 'area']],
  ['How fussy a worm is', '<code>bite</code> is what it goes for, <code>accept</code> what it swallows. Only <code>bite</code> changes word order.', ['bite', 'biteHunger', 'accept', 'acceptHunger', 'acceptSoft']],
  ['What living costs', 'Dearer living starves worms, and their words wait in dead strings. Halving <code>gain</code> or <code>eCap</code> also worsens word order.', ['meta0', 'meta1', 'gain', 'eCap']],
  ['How long dead strings last', 'A dead string keeps its capitals from hatching until it breaks up.', ['decayT', 'decayNu']],
  ['How easily a living worm breaks', 'More breaking means more worms split off, and as many more killed.', ['stressT', 'stressNu', 'stressCap']],
  ['How dangerous hunters are', 'These move kills most. Only taking fear away altogether costs many worms.', ['fearThr', 'acceptLive', 'grazeBonus', 'wantLunge', 'fleeBoost', 'wDecay']],
  ['How much a grab tears off', 'The only setting that makes worms both shorter and more numerous by much.', ['pull']],
];
const SMALL = ['Small effects', 'One or two columns move. With this many comparisons about three would by luck alone, so some of these may be nothing.'];
// what each way does, where it is not a half and a double
const LABEL = {
  mealTime: ['½ time', '2× time'], chaseAndFlee: ['¾', '1¼×'], fleeBoost: ['1.2', '1.8'], liveBonus: ['0', '2'],
  grazeBonus: ['−2', '0'], acceptLive: ['−2.4', '0'], bite: ['−1', '+1'], accept: ['−0.7', '+0.7'],
  biteHunger: ['½', '1½×'], acceptHunger: ['½', '1½×'], decayT: ['1', '4'], stressT: ['0.75', '3'],
};
const label = (c) => c.way === 'off' ? (c.setting === 'fearThr' ? 'never' : 'off') : (LABEL[c.setting] || ['½', '2×'])[c.way === 'low' ? 0 : 1];

// ---------------------------------------------------------------- put together

const settings = [...new Set(CHANGES.map((c) => c.setting))].map((setting) => {
  const row = readme[ROW[setting] || setting];
  const ways = CHANGES.filter((c) => c.setting === setting && runs[c.name]).map((c) => ({
    name: c.name, way: c.way, label: label(c), said: said(c), was: was(effect[c.name]),
    e: Object.fromEntries(OUT.map(([k]) => [k, [+effect[c.name][k].show.toFixed(3), +effect[c.name][k].z.toFixed(2)]])),
    n: runs[c.name].length,
    trace: runs[c.name][0].trace.map((_, i) => +mean(runs[c.name].map((o) => o.trace[i])).toFixed(1)),
    caps: Object.fromEntries(['worms', 'buried', 'dead', 'rest'].map((k) => [k, +mean(runs[c.name].map((o) => o.caps[k])).toFixed(1)])),
    wasted: +mean(runs[c.name].map((o) => o.wasted)).toFixed(3),
  }));
  // how far it moves the tank: the size of its clear effects, root mean square, either way
  const size = Math.max(...ways.map((w) => Math.sqrt(mean(OUT.map(([k]) => {
    const { d, z } = effect[w.name][k];
    return Math.abs(z) < CLEAR ? 0 : d ** 2;
  })))));
  return { setting, title: TITLE[setting] || setting, now: ROW[setting] ? '' : row.now, means: row.means, says: row.says, ways, size };
}).sort((a, b) => b.size - a.size);

// whether hungrier tanks make worse word order, over the changes to what living costs
const costs = names.filter((n) => /^(gain|eCap|meta0|meta1|e0)_/.test(n));
const corr = (a, b) => {
  const p = mean(a), q = mean(b), s = (v, w, m, n) => mean(v.map((x, i) => (x - m) * (w[i] - n)));
  return s(a, b, p, q) / Math.sqrt(s(a, a, p, p) * s(b, b, q, q));
};
const hunger = ORDER ? { n: costs.length, r: +corr(costs.map((n) => mean(runs[n].map((o) => o.full))), costs.map((n) => effect[n].order.d)).toFixed(2) } : null;

const D0 = runs.default;
const data = {
  out: OUT.map(([k, h]) => [k, h]), settings, claims, clear: CLEAR,
  knobs: [...KNOBS, [...SMALL, settings.filter((s) => s.size && !KNOBS.some((k) => k[2].includes(s.setting))).map((s) => s.setting)]],
  base: Object.fromEntries(OUT.map(([k]) => [k, +(k === 'order' ? base[k] : Math.exp(base[k])).toFixed(2)])),
  se: Object.fromEntries(OUT.map(([k]) => [k, +(sd[k] * Math.sqrt(1 / 2 + 1 / D0.length) * (k === 'order' ? 1 : 100)).toFixed(2)])),
  trace: {
    mean: D0[0].trace.map((_, i) => +mean(D0.map((o) => o.trace[i])).toFixed(1)),
    low: D0[0].trace.map((_, i) => Math.min(...D0.map((o) => o.trace[i]))),
    high: D0[0].trace.map((_, i) => Math.max(...D0.map((o) => o.trace[i]))),
  },
  caps: Object.fromEntries(['worms', 'buried', 'dead', 'rest'].map((k) => [k, +mean(D0.map((o) => o.caps[k])).toFixed(1)])),
  capitals: D0[0].capitals, wasted: +mean(D0.map((o) => o.wasted)).toFixed(3),
  runs: groups.reduce((n, g) => n + runs[g].length, 0), controls: D0.length, again: new Set(again.map((a) => a.g)).size,
  hunger, near: near.length, back: back.length, gone: gone.length, held: held.length, lost: lost.map((a) => [a.g, a.k]), fresh: fresh.length,
};

const page = fs.readFileSync(path.join(__dirname, 'results.template.html'), 'utf8')
  .replace('/*DATA*/null', () => JSON.stringify(data).replace(/</g, '\\u003c'));
fs.writeFileSync(path.join(__dirname, 'results.html'), page);

// ---------------------------------------------------------------- said aloud

const some = settings.filter((s) => s.size > 0), none = settings.filter((s) => !s.size);
console.log(`${data.runs} runs, ${D0.length} of them the tank as it is${ORDER ? '' : '; word order not all scored yet, so left out'}`);
console.log(`smallest clear effect, two runs: ${OUT.map(([k]) => `${k} ${(CLEAR * data.se[k]).toFixed(k === 'order' ? 2 : 0)}${k === 'order' ? '' : '%'}`).join(', ')}`);
console.log(`${some.length} settings with a clear effect: ${some.map((s) => s.setting).join(' ')}`);
console.log(`${none.length} without: ${none.map((s) => s.setting).join(' ')}`);
if (again.length) {
  console.log(`${data.again} changes run again: of ${near.length} effects that were 2 to 4 standard errors, ${back.length} came back at 2 or more, ${gone.length} at less than 1`);
  console.log(`of ${held.length + lost.length} that were clear, ${held.length} still are; ${fresh.length} more now are`);
  for (const a of [...lost, ...fresh]) console.log(`  ${a.g} ${a.k}: ${a.first.toFixed(1)}, then ${a.then.toFixed(1)}, together ${a.both.toFixed(1)}${is(a.both) ? ' now clear' : ' no longer clear'}`);
}
const tally = {};
for (const s of settings) for (const w of s.ways) { const k = `${w.said} -> ${w.was}`; tally[k] = (tally[k] || 0) + 1; }
console.log('said -> was:', JSON.stringify(tally));
for (const v of ['right', 'wrong', 'not seen']) console.log(`${v}: ${claims.filter((c) => c.verdict === v).map((c) => `${c.setting} ${c.k}`).join(', ')}`);
if (process.argv.includes('--list')) for (const s of settings) for (const w of s.ways) {
  console.log(w.name.padEnd(20), OUT.map(([k]) => { const [v, z] = w.e[k]; return ((k === 'order' ? v.toFixed(2) : v.toFixed(0)) + (Math.abs(z) >= CLEAR ? '*' : ' ')).padStart(8); }).join(''), ` ${w.said} -> ${w.was}`);
}
