// How far the batch has got, and when it should finish.
//
//   node experiments/settings/progress.js
//
// batch.js serves the same thing as a page that keeps itself up to date, at
// http://127.0.0.1:8770, for as long as it runs.
const fs = require('fs'), path = require('path');
const PILOT = 1.6;                       // seconds to a minute of a tank's life, all tanks together

// `s` is what batch.js keeps in batch.json; costs count a run with halved steps as two
function summary(s, now = Date.now()) {
  const recent = s.seconds.slice(-30);   // of the runs that finished last, per unit of cost
  const each = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : PILOT * s.minutes * s.jobs;
  const under = s.running.reduce((a, r) => a + Math.min(0.97 * r.cost, (now - r.started) / 1000 / each), 0);
  const left = Math.max(0, s.costLeft - under);
  let alive = !s.ended;
  if (alive) try { process.kill(s.pid, 0); } catch (e) { alive = e.code === 'EPERM'; }
  const slow = s.running.filter((r) => (now - r.started) / 1000 > 2.5 * each * r.cost).map((r) => r.name);
  return {
    state: s.ended || (alive ? 'running' : 'stopped'), total: s.total, finished: s.finished, underWay: alive ? s.running.length : 0,
    toGo: s.total - s.finished, share: 1 - left / s.costAll, started: s.started, now,
    finish: alive ? now + (left * each * 1000) / Math.min(s.jobs, Math.max(1, s.total - s.finished)) : null,
    problems: [...s.problems, ...slow.map((n) => `${n} is taking more than twice as long as usual`)],
  };
}

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const span = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Batch progress</title>
<style>
  :root { color-scheme: light dark; --ink: #20242a; --soft: #626b76; --line: #dfe3e8; --bar: #6f5fc0; --bg: #fbfbfa; --bad: #b3401f; }
  @media (prefers-color-scheme: dark) { :root { --ink: #eceef1; --soft: #9aa4b0; --line: #2c323a; --bar: #9a8be6; --bg: #14171b; --bad: #ff9270; } }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
  main { width: min(34rem, calc(100vw - 3rem)); }
  #share { font-size: 4rem; font-weight: 650; line-height: 1; font-variant-numeric: tabular-nums; }
  .track { height: 12px; border-radius: 6px; background: var(--line); margin: 1rem 0 1.5rem; overflow: hidden; }
  #bar { height: 100%; width: 0; background: var(--bar); transition: width 1s; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: .35rem 1.5rem; margin: 0; font-variant-numeric: tabular-nums; }
  dt { color: var(--soft); } dd { margin: 0; }
  #finish { font-weight: 650; }
  #problems { color: var(--bad); margin: 1.2rem 0 0; white-space: pre-line; }
  footer { color: var(--soft); font-size: .85rem; margin-top: 1.5rem; }
</style>
<main><div id="share">…</div><div class="track"><div id="bar"></div></div>
<dl><dt>Expected finish</dt><dd id="finish">…</dd><dt>Finished</dt><dd id="finished"></dd><dt>Still to go</dt><dd id="togo"></dd><dt>Started</dt><dd id="started"></dd></dl>
<p id="problems" hidden></p><footer id="note"></footer></main>
<script>
  const $ = (id) => document.getElementById(id), clock = ${clock}, span = ${span};
  let last = null;
  async function look() {
    try { last = await (await fetch('/state')).json(); } catch { if (last && last.state === 'running') last = { ...last, state: 'gone' }; }
    if (!last) return;
    const p = last, pct = Math.floor(100 * p.share), over = { finished: 'Finished', failed: 'Finished, with failures', stopped: 'Stopped early', gone: 'No answer from the batch: it has stopped' }[p.state];
    $('share').textContent = pct + '%'; $('bar').style.width = 100 * p.share + '%'; document.title = pct + '% · batch progress';
    $('finish').textContent = over || clock(p.finish) + ', in about ' + span(p.finish - p.now);
    $('finished').textContent = p.finished + ' of ' + p.total + ' runs';
    $('togo').textContent = p.toGo + ' runs (' + Math.round((100 * p.toGo) / p.total) + '%)' + (p.underWay ? ', ' + p.underWay + ' of them under way' : '');
    $('started').textContent = clock(p.started) + ', ' + span(p.now - p.started) + ' ago';
    $('problems').hidden = !p.problems.length; $('problems').textContent = p.problems.join('\\n');
    $('note').textContent = 'As of ' + clock(p.now) + '. Refreshes by itself. The percentage counts runs under way.';
  }
  look(); setInterval(look, 5000);
</script></html>`;

module.exports = { summary, PAGE };

if (require.main === module) {
  const file = path.join(process.env.RUNS || path.join(__dirname, '../../cache/settings'), 'batch.json');
  if (!fs.existsSync(file)) { console.log('no batch has been started'); process.exit(); }
  const p = summary(JSON.parse(fs.readFileSync(file))), n = Math.round(30 * p.share);
  console.log(`[${'#'.repeat(n)}${'.'.repeat(30 - n)}] ${Math.floor(100 * p.share)}%`);
  console.log(`${p.finished} of ${p.total} runs finished, ${p.toGo} to go${p.underWay ? ` (${p.underWay} under way)` : ''}`);
  console.log(p.finish ? `expected to finish at ${clock(p.finish)}, in about ${span(p.finish - p.now)}` : `the batch is not running: ${p.state}`);
  for (const x of p.problems) console.log(`! ${x}`);
}
