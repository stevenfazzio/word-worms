// Read the second round of the dials study (cache/dials/more) by the rules in README.md: every two dials at
// their ends, all six at once, and the ends of each on Leaves of Grass.
//
//   node experiments/dials/results_more.js
const fs = require('fs'), path = require('path'), { RUNS, NAMES, ENDS, MINUTES, FROM, BACK, FIRST } = require('./more.js');
const ROOT = process.env.RUNS || path.join(__dirname, '../../cache/dials');
const load = (dir) => fs.readdirSync(dir).filter((f) => /_s\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const OF = {
  worms: (r) => r.worms, length: (r) => r.meanLen, loose: (r, N) => (100 * (r.free + r.eggs)) / N,
  eaten: (r) => 6 * r.n_kill, starved: (r) => 6 * r.n_death, asks: (r) => 6 * r.asks,
};
const words = (run) => { const r = run.rows[0]; return r.wormWords + r.fragWords + r.free + r.eggs; };   // in the tank: none is in a gut yet
const over = (run, a, b) => { const N = words(run), rows = run.rows.filter((r) => r.min > a && r.min <= b); return Object.fromEntries(Object.entries(OF).map(([k, f]) => [k, mean(rows.map((r) => f(r, N)))])); };
const num = (v) => String(Math.abs(v) < 10 ? v.toFixed(1) : v.toFixed(0)).padStart(8);

const more = load(path.join(ROOT, 'more')), first = load(ROOT).filter((r) => r.name === 'usual');
const at = (r) => more.find((x) => x.name === r.name && x.seed === r.seed);
const usual = { first: first.map((r) => over(r, FROM, MINUTES)), second: more.filter((r) => r.name === 'bookusual').map((r) => over(r, FROM, MINUTES)) };
const U = Object.fromEntries(Object.entries(usual).map(([k, l]) => [k, l.length ? Object.fromEntries(Object.keys(OF).map((q) => [q, mean(l.map((o) => o[q]))])) : null]));
const breaks = (o, u, times) => [o.worms < 50 && 'few worms', o.length < 2.5 && 'worms too short', o.loose < 10 && 'no loose words left', o.loose > 85 && 'nearly all loose', o.asks > times * u.asks && 'asks too much'].filter(Boolean);

console.log(`${more.length} of ${RUNS.length} runs`);
const W = 74, line = (t, o, u, more = '') => console.log(t.padEnd(W) + Object.keys(OF).map((k) => num(o[k])).join('') + `${(o.asks / u.asks).toFixed(1)}×`.padStart(8) + more);
const head = (t) => console.log(`\n${t}\n${''.padEnd(W)}${Object.keys(OF).map((k) => k.padStart(8)).join('')}`);
const ended = (d, e, moved) => `${d} ${moved && d === 'pickiness' && !e ? -1 : ENDS[d][e][0]}`;   // moved: run again with that end further in

head('Usual'); line(FIRST, U.first, U.first); if (U.second) line('leaves_of_grass', U.second, U.second);
const blame = {};
for (const [kind, title, times, moved] of [['pair', 'Pairs', 4], ['all', 'All six at an end', 4], ['worst', 'The two expected to be the worst', 4], ['book', 'Each end on Leaves of Grass', 3]].flatMap((g) => [[...g, false], [...g, true]])) {
  head(moved ? `${title}, again with pickiness no lower than -1` : title);
  const u = kind === 'book' ? U.second : U.first;
  if (!u) continue;
  const got = RUNS.filter((r) => r.kind === kind && !!r.moved === moved && at(r)).map((r) => ({ r, o: over(at(r), FROM, MINUTES) }));
  for (const { r, o } of got.sort((a, b) => b.o.asks - a.o.asks)) {
    const why = breaks(o, u, times), on = r.ends.flatMap((e, i) => (e === null ? [] : [ended(NAMES[i], e, moved)]));
    if (!moved && kind === 'pair' && why.length) for (const x of on) blame[x] = (blame[x] || 0) + 1;
    line(on.length > 3 ? on.map((x) => x.replace(/^(\w{3})\w*/, '$1')).join(' ') : on.join('  +  '), o, u, why.length ? `  BREAKS: ${why.join(', ')}` : '');
  }
  const least = (k) => Math.min(...got.map((g) => g.o[k])), most = (k) => Math.max(...got.map((g) => g.o[k]));
  if (got.length) console.log(`${got.length} tanks: worms ${num(least('worms')).trim()} to ${num(most('worms')).trim()}, length ${num(least('length')).trim()} to ${num(most('length')).trim()}, loose ${num(least('loose')).trim()}% to ${num(most('loose')).trim()}%, asks up to ${(most('asks') / u.asks).toFixed(1)}×`);
}
console.log('\nEnds in broken pairs:', Object.keys(blame).length ? Object.entries(blame).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ') : 'none');

head('Turned back: minutes 15-20 there, and 30-35, ten minutes after');
for (const r of RUNS.filter((x) => x.kind === 'back' && at(x))) {
  const run = at(r), back = over(run, 30, 35), out = ['worms', 'length', 'loose'].filter((k) => { const v = usual.first.map((o) => o[k]); return back[k] < 0.9 * Math.min(...v) || back[k] > 1.1 * Math.max(...v); });
  line(r.ends.map((e, i) => ended(NAMES[i], e, r.moved).replace(/^(\w{3})\w*/, '$1')).join(' '), over(run, 15, BACK[1]), U.first);
  line('  back', back, U.first, out.length ? `  NOT BACK: ${out.join(', ')}` : '  back');
}
