// Run every change in changes.js, several tanks side by side.
//
//   node experiments/settings/batch.js [--jobs 6] [--rounds 2] [--minutes 30] [--only <regexp>] [--list]
//
// A round is one run of each change and six of the tank as it is, in shuffled order with
// the six spread among them, so a batch stopped after one round is still a whole, if rougher,
// study. Every run has a seed of its own: a seed also sets the water's currents, and runs
// sharing one would share those. Runs already in cache/settings are skipped, so the same
// command picks up where a stopped one left off. TANK may name several servers, with commas.
//
// While it runs, http://127.0.0.1:8770 shows how far it has got (see progress.js). It gives
// up if several runs in a row fail, as they would with a server down.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const changes = require('./changes.js'), { summary, PAGE } = require('./progress.js');

const args = process.argv.slice(2);
const opt = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : args[i + 1]; };
const jobs = +opt('jobs', 6), rounds = +opt('rounds', 2), minutes = +opt('minutes', 30), only = new RegExp(opt('only', '.'));
const servers = (process.env.TANK || 'http://127.0.0.1:8765').split(',');
const dir = process.env.RUNS || path.join(__dirname, '../../cache/settings');
const CONTROLS = 6, PORT = +opt('port', 8770);

let z = 20261219;                        // the order is the same every time
const dice = () => { z = (Math.imul(z, 1103515245) + 12345) & 0x7fffffff; return z / 0x80000000; };

const plan = [];
for (let round = 1; round <= rounds; round++) {
  const runs = changes.map((c, i) => ({ name: c.name, seed: 1000 * round + i, cost: 'dt' in c.params ? 2 : 1 }));
  for (let i = runs.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [runs[i], runs[j]] = [runs[j], runs[i]]; }
  const stretch = runs.length / CONTROLS;
  for (let i = CONTROLS - 1; i >= 0; i--)
    runs.splice(Math.floor((i + dice()) * stretch), 0, { name: 'default', seed: 1000 * round + 900 + i, cost: 1 });
  plan.push(...runs);
}

const done = (r) => fs.existsSync(path.join(dir, `${r.name}_s${r.seed}.json`));
const wanted = plan.filter((r) => only.test(r.name)), queue = wanted.filter((r) => !done(r));

if (args.includes('--list')) {
  for (const r of queue) console.log(r.name, r.seed);
  console.log(`${queue.length} of ${plan.length} runs still to do`);
} else {
  const cost = (runs) => runs.reduce((a, r) => a + r.cost, 0);
  const state = {                        // all that progress.js needs, kept in batch.json
    pid: process.pid, started: Date.now(), ended: null, jobs, minutes, total: wanted.length, finished: wanted.length - queue.length,
    costAll: cost(wanted), costLeft: cost(queue), running: [], seconds: [], problems: [],
  };
  const save = () => { const f = path.join(dir, 'batch.json'); fs.writeFileSync(f + '.part', JSON.stringify(state)); fs.renameSync(f + '.part', f); };
  const page = http.createServer((q, a) => {
    const json = q.url === '/state';
    a.writeHead(200, { 'Content-Type': json ? 'application/json' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    a.end(json ? JSON.stringify(summary(state)) : PAGE);
  });
  page.on('error', (e) => console.log(`no progress page: ${e.message}`));
  page.listen(PORT, '127.0.0.1');
  let inARow = 0, gaveUp = false;
  const next = (slot) => {
    if (inARow >= 6 && !gaveUp) { gaveUp = true; queue.length = 0; state.problems.push(`gave up: ${inARow} runs in a row failed. Are the servers up?`); }
    const r = queue.shift();
    if (!r) { if (!state.running.length) end(); return; }
    const now = { ...r, started: Date.now() };
    state.running.push(now); save();
    const child = spawn(process.execPath, [path.join(__dirname, 'run.js'), r.name, r.seed, minutes], { env: { ...process.env, RUNS: dir, TANK: servers[slot % servers.length] } });
    let said = '';
    child.stdout.on('data', (d) => { said += d; }); child.stderr.on('data', (d) => { said += d; });
    child.on('close', (code) => {
      state.running.splice(state.running.indexOf(now), 1);
      said = said.trim();
      if (code) {
        inARow++;
        if (gaveUp) ; else if (!r.again) { r.again = true; queue.push(r); } else state.problems.push(`${r.name} s${r.seed} failed twice: ${said}`);
      } else {
        inARow = 0;
        state.finished++; state.costLeft -= r.cost; state.seconds.push((Date.now() - now.started) / 1000 / r.cost);
        if (/[A-Z]{4}/.test(said)) state.problems.push(`${r.name} s${r.seed}: ${said}`);   // run.js shouts when something is wrong
      }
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
    setTimeout(() => { page.close(); page.closeAllConnections(); }, 90000);   // long enough for an open page to hear of it
  };
  fs.mkdirSync(dir, { recursive: true });
  console.log(`${queue.length} runs of ${minutes} minutes to do, ${jobs} at a time. Progress: http://127.0.0.1:${PORT}`);
  save();
  for (let i = 0; i < jobs; i++) next(i);
}
