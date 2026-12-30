// Read the dials study's runs (cache/dials) by the rules in README.md, and print what each level did.
//
//   node experiments/dials/results.js
const fs = require('fs'), path = require('path'), { DIALS, FROM, MINUTES, BACK } = require('./plan.js');
const DIR = process.env.RUNS || path.join(__dirname, '../../cache/dials');
const runs = fs.readdirSync(DIR).filter((f) => /_s\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f))));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };

const N = 3018;                          // words in the tank
const OF = {                             // from a row of ten seconds: what the page's graphs show, rates by the tank's own minute
  worms: (r) => r.worms, length: (r) => r.meanLen,
  living: (r) => 100 * (1 - (r.fragWords + r.free + r.eggs) / N), dead: (r) => (100 * r.fragWords) / N, loose: (r) => (100 * (r.free + r.eggs)) / N,
  born: (r) => 6 * (r.n_hatch + r.n_birth), eaten: (r) => 6 * r.n_kill, starved: (r) => 6 * r.n_death,
  asks: (r) => 6 * r.asks, stepMs: (r) => r.stepMs,
};
const SHOWN = Object.keys(OF).slice(0, 8);
const over = (run, a, b) => Object.fromEntries(Object.entries(OF).map(([k, f]) => [k, mean(run.rows.filter((r) => r.min > a && r.min <= b).map(f))]));
const pad = (v, n) => String(v).padStart(n), num = (v) => (Math.abs(v) < 10 ? v.toFixed(1) : v.toFixed(0));

const named = (n) => runs.filter((r) => r.name === n), usual = named('usual').map((r) => over(r, FROM, MINUTES));
console.log(`${runs.length} runs, ${usual.length} of the usual tank\n`);
const U = Object.fromEntries(Object.keys(OF).map((k) => [k, mean(usual.map((o) => o[k]))]));
const range = (k) => { const v = usual.map((o) => o[k]); return [Math.min(...v), Math.max(...v)]; };
const head = (t) => console.log(t.padEnd(22) + Object.keys(OF).map((k) => pad(k, 8)).join('') + '  tanks');
const line = (t, o, n, more = '') => console.log(t.padEnd(22) + Object.keys(OF).map((k) => pad(num(o[k]), 8)).join('') + pad(n, 7) + more);
head('usual'); line('mean', U, usual.length); line('sd of one tank', Object.fromEntries(Object.keys(OF).map((k) => [k, sd(usual.map((o) => o[k]))])), '');

const breaks = (o) => [o.worms < 50 && 'few worms', o.length < 2.5 && 'worms too short', o.loose < 10 && 'no loose words left', o.loose > 85 && 'nearly all loose', o.asks > 3 * U.asks && 'asks too much'].filter(Boolean);
const effects = {};
for (const [dial, levels] of Object.entries(DIALS)) {
  console.log(); head(dial);
  for (const [at] of levels) {
    const got = named(`${dial}_${at}`).map((r) => over(r, FROM, MINUTES));
    if (!got.length) { console.log(`${at}: no runs yet`); continue; }
    const o = Object.fromEntries(Object.keys(OF).map((k) => [k, mean(got.map((g) => g[k]))])), why = breaks(o);
    const moved = SHOWN.filter((k) => Math.abs(o[k] / U[k] - 1) >= 0.25);
    (effects[dial] = effects[dial] || {})[at] = SHOWN.map((k) => Math.log((o[k] + 0.5) / (U[k] + 0.5)));
    line(at, o, got.length, why.length ? `  BREAKS: ${why.join(', ')}` : moved.length ? `  moves ${moved.join(', ')}` : '  nothing by a quarter');
  }
}

// Is a level's tank still going somewhere when it is stopped? Minutes 10-15 against 20-25, the two tanks of a level together.
const drift = Object.entries(DIALS).flatMap(([d, levels]) => levels.map(([at]) => { const g = named(`${d}_${at}`), m = (a, b, k) => mean(g.map((r) => over(r, a, b)[k])); return [`${d} ${at}`, ...['worms', 'length'].map((k) => m(20, 25, k) / m(10, 15, k) - 1)]; }));
console.log('\nStill moving at the end? Largest change from minutes 10-15 to 20-25');
['worms', 'length'].forEach((k, i) => { const w = drift.reduce((x, y) => (Math.abs(y[i + 1]) > Math.abs(x[i + 1]) ? y : x)); console.log(`${k}: ${(100 * w[i + 1]).toFixed(0)}% (${w[0]})`); });

// Minutes after the dial was turned back until a two-minute average is within the usual tanks' range, or a tenth outside it.
const soon = (r, k) => { const [a, b] = range(k); for (let m = BACK[1]; m <= BACK[2] - 2; m += 0.5) { const v = over(r, m, m + 2)[k]; if (v >= 0.9 * a && v <= 1.1 * b) return m - BACK[1]; } return 'never'; };

console.log('\nThere and back: minutes 15-20 at the end of the dial, and 30-35, ten minutes after it was turned back.');
console.log('Then how many minutes it took each to come back (0: within the first two, or it never left)');
head('');
for (const r of runs.filter((x) => x.name.startsWith('back_')).sort((a, b) => a.name.localeCompare(b.name))) {
  const there = over(r, 15, 20), back = over(r, 30, 35);
  const out = ['worms', 'length', 'loose'].filter((k) => { const [a, b] = range(k); return back[k] < 0.9 * a || back[k] > 1.1 * b; });
  line(r.name.slice(5), there, ''); line('  back', back, '', (out.length ? `  NOT BACK: ${out.join(', ')}` : '  back') + `; ${['worms', 'length', 'dead', 'loose'].map((k) => `${k} ${soon(r, k)}`).join(', ')}`);
}

console.log('\nHow alike the ends of two dials are, over the eight things shown (1: the same, -1: opposite)');
const ends = Object.entries(effects).flatMap(([d, e]) => { const k = Object.keys(e), l = DIALS[d].map(([a]) => a).filter((a) => k.includes(a)); return [l[0], l[l.length - 1]].map((a) => [`${d} ${a}`, e[a]]); });
const corr = (a, b) => { const x = mean(a), y = mean(b); let s = 0, p = 0, q = 0; a.forEach((v, i) => { s += (v - x) * (b[i] - y); p += (v - x) ** 2; q += (b[i] - y) ** 2; }); return s / Math.sqrt(p * q); };
const pairs = [];
for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) if (ends[i][0].split(' ')[0] !== ends[j][0].split(' ')[0]) pairs.push([corr(ends[i][1], ends[j][1]), ends[i][0], ends[j][0]]);
for (const [c, a, b] of pairs.filter((p) => Math.abs(p[0]) > 0.9).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))) console.log(`${c.toFixed(2)}  ${a}  ~  ${b}`);
