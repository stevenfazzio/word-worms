// Run every change in changes.js, several tanks side by side.
//
//   node experiments/settings/batch.js [--jobs 6] [--rounds 2] [--minutes 30] [--only <regexp>] [--list]
//
// A round is one run of each change and six of the tank as it is, in shuffled order with
// the six spread among them, so a batch stopped after one round is still a whole, if rougher,
// study. Every run has a seed of its own: a seed also sets the water's currents, and runs
// sharing one would share those. Runs already in cache/settings are skipped, so the same
// command picks up where a stopped one left off. TANK may name several servers, with commas.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const changes = require('./changes.js');

const args = process.argv.slice(2);
const opt = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : args[i + 1]; };
const jobs = +opt('jobs', 6), rounds = +opt('rounds', 2), minutes = +opt('minutes', 30), only = new RegExp(opt('only', '.'));
const servers = (process.env.TANK || 'http://127.0.0.1:8765').split(',');
const dir = process.env.RUNS || path.join(__dirname, '../../cache/settings');
const CONTROLS = 6;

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
const queue = plan.filter((r) => only.test(r.name) && !done(r));
const clock = (s) => (s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

if (args.includes('--list')) {
  for (const r of queue) console.log(r.name, r.seed);
  console.log(`${queue.length} of ${plan.length} runs still to do`);
} else {
  const t0 = Date.now(), all = queue.length, failed = [];
  let left = queue.reduce((a, r) => a + r.cost, 0), finished = 0, n = 0, running = 0;
  console.log(`${all} runs of ${minutes} minutes, ${jobs} at a time`);
  const next = (slot) => {
    const r = queue.shift();
    if (!r) { if (!running) end(); return; }
    running++;
    const child = spawn(process.execPath, [path.join(__dirname, 'run.js'), r.name, r.seed, minutes], { env: { ...process.env, RUNS: dir, TANK: servers[slot % servers.length] } });
    let said = '';
    child.stdout.on('data', (d) => { said += d; }); child.stderr.on('data', (d) => { said += d; });
    child.on('close', (code) => {
      running--;
      if (code && !r.again) { r.again = true; queue.push(r); console.log(`${r.name} s${r.seed} failed, will try again: ${said.trim()}`); } else {
        n++; left -= r.cost;
        if (code) failed.push(`${r.name} s${r.seed}`); else finished += r.cost;
        const spent = (Date.now() - t0) / 1000;
        console.log(`${n}/${all} ${r.name} s${r.seed}: ${said.trim()} | ${clock(spent)} gone, about ${clock((spent / Math.max(1, finished)) * left)} to go`);
      }
      next(slot);
    });
  };
  const end = () => {
    if (end.said) return;
    end.said = true;
    console.log(failed.length ? `finished, but these failed twice: ${failed.join(', ')}` : 'finished');
    process.exitCode = failed.length ? 1 : 0;
  };
  for (let i = 0; i < jobs; i++) next(i);
}
