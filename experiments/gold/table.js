// The runs trial.js wrote, side by side: mean and standard deviation over seeds of each figure.
//   node experiments/gold/table.js [name ...]
const fs = require('fs'), path = require('path'), DIR = process.env.RUNS || path.join(__dirname, '../../cache/gold'); const by = {};
for (const f of fs.readdirSync(DIR).filter(f => /_s\d+\.json$/.test(f)).sort()) { const o = JSON.parse(fs.readFileSync(path.join(DIR, f))).o; (by[o.name] ||= []).push(o); }
const want = process.argv.slice(2), names = want.length ? want : Object.keys(by), keys = Object.keys(by[names[0]][0]).filter(k => k !== 'name' && k !== 'seed');
console.log('metric'.padEnd(11) + names.map(n => `${n} (${by[n].length})`.padStart(20)).join(''));
for (const k of keys) console.log(k.padEnd(11) + names.map(n => { const v = by[n].map(o => o[k]), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); return `${m.toFixed(1)} ±${sd.toFixed(1)}`.padStart(20); }).join(''));
