// Run the plan (plan.js), several tanks side by side.
//
//   TANK=http://127.0.0.1:8791,http://127.0.0.1:8792 caffeinate -i node experiments/dials/batch.js [--jobs 10] [--list]
//
// Two rounds: each has one run of every level of every dial and four of the usual tank, and half of the
// runs that turn a dial and turn it back, all in shuffled order, so that a batch stopped after one
// round is a whole study, if a rougher one. Every run has a seed of its own. What is in cache/dials already is
// skipped, so the same command goes on from where a stopped one was. It starts no more tanks once
// the Mac is on battery with less than 35% left.
//
// `--study more` runs the second round (more.js) instead, into cache/dials/more. It has runs on a second book,
// whose server is named in TANK_leaves_of_grass.
//
// While it runs http://127.0.0.1:8770 shows how far it has got.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const { summary, PAGE } = require('../settings/progress.js');

const args = process.argv.slice(2), opt = (n, or) => { const i = args.indexOf('--' + n); return i < 0 ? or : args[i + 1]; };
const jobs = +opt('jobs', 10), PORT = +opt('port', 8770), more = opt('study') === 'more';
const { CURVES, RETURNS, CONTROL } = require('./plan.js'), { MINUTES } = require(more ? './more.js' : './plan.js');
const dir = process.env.RUNS || path.join(__dirname, '../../cache/dials', more ? 'more' : '');
const servers = (text) => ((text && process.env[`TANK_${text}`]) || process.env.TANK || 'http://127.0.0.1:8765').split(',');

let z = 20261230;                        // the order is the same every time
const dice = () => { z = (Math.imul(z, 1103515245) + 12345) & 0x7fffffff; return z / 0x80000000; };
const plan = [], shuffle = (runs) => { for (let i = runs.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [runs[i], runs[j]] = [runs[j], runs[i]]; } return runs; };
if (more) plan.push(...shuffle([...require('./more.js').RUNS]));
else for (const round of [1, 2]) {
  const runs = [
    ...CURVES.map((c, i) => ({ ...c, seed: 1000 * round + i })),
    ...RETURNS.map((c, i) => ({ ...c, seed: 1000 * round + 500 + i })).filter((_, i) => (i % 4 === 0 || i % 4 === 3) === (round === 1)),   // one end of a dial in each round
    ...[0, 1, 2, 3].map((i) => ({ ...CONTROL, seed: 1000 * round + 900 + i })),
  ];
  plan.push(...shuffle(runs));
}
for (const r of plan) r.cost = r.minutes / MINUTES;
const queue = plan.filter((r) => !fs.existsSync(path.join(dir, `${r.name}_s${r.seed}.json`)));

const low = () => {
  try { const s = execFileSync('pmset', ['-g', 'batt'], { encoding: 'utf8' }); return /Battery Power/.test(s) && +s.match(/(\d+)%/)[1] < 35; } catch { return false; }
};

if (args.includes('--list')) {
  for (const r of queue) console.log(r.name, r.seed, r.minutes);
  console.log(`${queue.length} of ${plan.length} runs still to do, ${queue.reduce((a, r) => a + r.minutes, 0)} minutes of tanks`);
} else {
  const cost = (runs) => runs.reduce((a, r) => a + r.cost, 0);
  const state = { pid: process.pid, started: Date.now(), ended: null, jobs, minutes: MINUTES, total: plan.length, finished: plan.length - queue.length,
    costAll: cost(plan), costLeft: cost(queue), running: [], seconds: [], problems: [] };
  fs.mkdirSync(dir, { recursive: true });
  const save = () => { const f = path.join(dir, 'batch.json'); fs.writeFileSync(f + '.part', JSON.stringify(state)); fs.renameSync(f + '.part', f); };
  const page = http.createServer((q, a) => {
    const json = q.url === '/state';
    a.writeHead(200, { 'Content-Type': json ? 'application/json' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    a.end(json ? JSON.stringify(summary(state)) : PAGE);
  });
  page.on('error', (e) => console.log(`no progress page: ${e.message}`));
  page.listen(PORT, '127.0.0.1');
  let inARow = 0;
  const stop = (why) => { if (queue.length) { queue.length = 0; state.problems.push(why); } };
  const next = (slot) => {
    if (inARow >= 6) stop(`gave up: ${inARow} runs in a row failed. Are the servers up?`);
    if (queue.length && low()) stop('stopped early: on battery, with less than 35% left. The same command goes on from here');
    const r = queue.shift();
    if (!r) { if (!state.running.length) end(); return; }
    const now = { name: r.name, seed: r.seed, cost: r.cost, started: Date.now() };
    state.running.push(now); save();
    const child = spawn(process.execPath, [path.join(__dirname, 'run.js'), r.name, r.seed, r.minutes, JSON.stringify(r.steps)], { env: { ...process.env, RUNS: dir, BOOK: r.text || '', TANK: servers(r.text)[slot % servers(r.text).length] } });
    let said = '';
    child.stdout.on('data', (d) => { said += d; }); child.stderr.on('data', (d) => { said += d; });
    child.on('close', (code) => {
      state.running.splice(state.running.indexOf(now), 1);
      said = said.trim();
      if (code) {
        inARow++;
        if (!r.again) { r.again = true; queue.push(r); } else state.problems.push(`${r.name} s${r.seed} failed twice: ${said}`);
      } else { inARow = 0; state.finished++; state.costLeft -= r.cost; state.seconds.push((Date.now() - now.started) / 1000 / r.cost); }
      save();
      const p = summary(state);
      console.log(`${p.finished}/${p.total} ${r.name} s${r.seed}${code ? ' FAILED' : ''}: ${said} | ${Math.floor(100 * p.share)}%, finish about ${new Date(p.finish).toTimeString().slice(0, 5)}`);
      next(slot);
    });
  };
  const end = () => {
    if (state.ended) return;
    state.ended = state.finished === state.total ? 'finished' : 'failed'; save();
    console.log([state.ended, ...state.problems].join('\n'));
    process.exitCode = state.ended === 'finished' ? 0 : 1;
    page.close(); page.closeAllConnections();
  };
  console.log(`${queue.length} runs to do, ${jobs} at a time. Progress: http://127.0.0.1:${PORT}`);
  save();
  for (let i = 0; i < jobs; i++) next(i);
}
