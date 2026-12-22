// The language model, running in the page. It answers the two questions the tank asks:
//
//   crave   what a worm wants next, given its last words: for every word in the tank,
//           how much likelier than usual the model expects it to come next
//   taste   the bond between a worm's last words L and a meal's first words R:
//           log P(R | L) - log P(R), less what a short window shifts it by
//
// A worm asks with the whole of itself, which is more than the three words the bond scale
// was set for (`span` in tank_sim.js). score.edge says what each length of left side does to
// a bond, up to score.span words, and that is taken off: from a taste, and from a craving.
//
// The words are every word the text prints, the tank's own first: the scent channels were
// fitted on those (`fit` of them), so a craving is read in the channels from those alone.
//
// This is the arithmetic of Bonds.score in tank.py. The tables it starts from are made
// there, once, and come with the tank's words ("score"). The larger model runs on the
// graphics chip (WebGPU), the smaller one on a CPU thread; model.gpu says which this is.
//
//   in    { model, score, scent, vocab, fit }  start: load the model
//         { id, crave: [[word...]...], taste: [[L, R]...] }
//   out   { loaded, total }                    bytes of the model so far
//         { ready: true } or { failed: why }
//         { unfit: why }                     this graphics chip cannot run it, or not fast enough
//         { id, crave: [{ a, x }...], taste: [bond...] } or { id, failed: why }
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const BATCH = 32;
const SLOWEST = 400;                     // ms for a batch: at normal speed a tank asks for over two a second

let ort, session, S, scent, cols, wordAt, fit;
const usualOf = new Map();               // R -> log P(R) after a typical stretch of text
let queue = Promise.resolve();

const lse = (a) => { const m = Math.max(...a); return m + Math.log(a.reduce((s, v) => s + Math.exp(v - m), 0)); };
const longs = (a, dims) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), dims);

const TRIES = 5, STALLED = 20_000;          // ms without a byte before a piece is asked for again

async function download({ files, bytes, piece }) {  // the model comes in pieces, in order
  const buf = new Uint8Array(bytes);
  for (const [i, file] of files.entries()) {
    const part = buf.subarray(i * piece, (i + 1) * piece);
    for (let tries = 1; ; tries++) {
      try { await fill(part, file, tries > 1, (n) => postMessage({ loaded: i * piece + n, total: bytes })); break; }
      catch (e) {
        if (tries === TRIES) throw e;
        console.warn(`language model: asking again for ${file}, because`, String(e));
        await new Promise((r) => setTimeout(r, 1000 * 2 ** (tries - 1)));
      }
    }
  }
  return buf;
}

async function fill(part, file, again, progress) {  // again: not from the browser's cache
  const stop = new AbortController();
  let timer, n = 0;
  const waiting = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error(`${file} stalled`)), STALLED); };
  try {
    waiting();
    const res = await fetch(file, { signal: stop.signal, cache: again ? 'reload' : 'default' });
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      waiting();
      if (n + value.length > part.length) throw new Error(`${file} is longer than expected`);
      part.set(value, n);
      n += value.length;
      progress(n);
    }
    if (n !== part.length) throw new Error(`${file} stopped at ${n} of ${part.length} bytes`);
  } finally {
    clearTimeout(timer);
    stop.abort();                        // a piece given up on should not go on arriving
  }
}

async function start(m) {
  S = m.score; scent = m.scent; fit = m.fit || m.vocab.length;
  wordAt = new Map(m.vocab.map((w, i) => [w, i]));
  const { gpu } = m.model;
  const [lib, weights] = await Promise.all([import(`${ORT}ort.${gpu ? 'webgpu' : 'wasm'}.bundle.min.mjs`), download(m.model)]);
  ort = lib;
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = 1;           // more needs headers a plain web host does not send
  cols = longs(S.toks.map((t) => t[0]), [S.toks.length]);
  if (!gpu) { session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] }); return ''; }
  try {
    session = await ort.InferenceSession.create(weights, { executionProviders: ['webgpu'] });
    // The first batch also prepares the chip, so the quickest of a few is what it can do.
    const jobs = Array.from({ length: BATCH }, (_, i) => ({ ids: [S.bos, ...S.contexts[i % S.contexts.length], ...S.toks[i]], from: 4 }));
    let best = Infinity;
    for (let i = 0; i < 4; i++) {
      const t = performance.now(), lp = await run(jobs);
      if (!lp.every((v) => v < 0 && v > -1000)) return 'its answers make no sense';
      best = Math.min(best, performance.now() - t);
    }
    return best > SLOWEST ? `a batch takes ${Math.round(best)} ms` : '';
  } catch (e) { return String((e && e.message) || e); }
}

// Each job is { ids, from }: the log-probability of everything from token `from` on, or,
// with no `from`, of every tank word's first token coming after the last one.
async function run(jobs) {
  const out = new Array(jobs.length), V = S.toks.length;
  const order = jobs.map((_, i) => i).sort((a, b) => jobs[a].ids.length - jobs[b].ids.length);
  for (let b = 0; b < order.length; b += BATCH) {
    const part = order.slice(b, b + BATCH), T = Math.max(2, jobs[part[part.length - 1]].ids.length);
    const ids = new Array(part.length * T).fill(0), at = [], target = [], owner = [];
    part.forEach((j, r) => {
      const { ids: seq, from } = jobs[j];
      seq.forEach((t, k) => { ids[r * T + k] = t; });
      if (from === undefined) { at.push(r * T + seq.length - 1); target.push(0); owner.push(j); return; }
      out[j] = 0;
      for (let k = from; k < seq.length; k++) { at.push(r * T + k - 1); target.push(seq[k]); owner.push(j); }
    });
    const res = await session.run({
      ids: longs(ids, [part.length, T]), at: longs(at, [at.length]), target: longs(target, [at.length]), cols,
    });
    owner.forEach((j, i) => {
      if (jobs[j].from === undefined) out[j] = res.rows.data.slice(i * V, (i + 1) * V);
      else out[j] += res.tail.data[i];
    });
  }
  return out;
}

const toks = (words) => words.flatMap((w) => S.toks[w]);
const edge = (nl, nr) => S.edge[`${Math.min(nl, S.span)},${nr}`] || 0;
const long = (n) => (n > S.k ? edge(n, 1) - edge(S.k, 1) : 0);   // what words beyond the usual add to a craving

// P(R) is a mix over the reference contexts. How likely the first word is after each of
// them is known; the rest of R is scored after only the few that make that word likeliest.
function usualJobs(R) {
  const a = S.logw.map((lw, c) => lw + S.first[R[0]][c]);
  if (R.length === 1) return { a, top: [], jobs: [] };
  const top = a.map((_, c) => c).sort((i, j) => a[j] - a[i]).slice(0, S.top);
  const tail = toks(R);
  return { a, top, jobs: top.map((c) => ({ ids: [S.bos, ...S.contexts[c], ...tail], from: 1 + S.contexts[c].length })) };
}
function usual({ a, top }, lps) {
  if (!top.length) return lse(a);
  return lse(top.map((c, i) => S.logw[c] + lps[i])) + lse(a) - lse(top.map((c) => a[c]));
}

async function answer(m) {
  const at = (words) => words.map((w) => wordAt.get(w));
  const jobs = m.crave.map((words) => ({ ids: [S.bos, ...toks(at(words))] }));
  const fresh = new Map();
  if (usualOf.size > 50000) usualOf.clear();
  const tastes = m.taste.map(([l, r]) => {
    const L = at(l), R = at(r), key = R.join(), head = [S.bos, ...toks(L)];
    if (!usualOf.has(key) && !fresh.has(key)) {
      const u = usualJobs(R);
      fresh.set(key, { u, i: jobs.length });
      jobs.push(...u.jobs);
    }
    jobs.push({ ids: [...head, ...toks(R)], from: head.length });
    return { key, i: jobs.length - 1, edge: edge(L.length, R.length) };
  });
  const lp = await run(jobs);
  for (const [key, { u, i }] of fresh) usualOf.set(key, usual(u, lp.slice(i, i + u.jobs.length)));
  const D = scent[0].length;
  const crave = m.crave.map((words, i) => {
    const x = lp[i], a = new Float32Array(D), off = long(words.length);
    for (let w = 0; w < x.length; w++) {
      x[w] -= S.usual[w] + off;
      if (w < fit) for (let c = 0; c < D; c++) a[c] += x[w] * scent[w][c];
    }
    return { a, x };
  });
  return { id: m.id, crave, taste: tastes.map((t) => lp[t.i] - usualOf.get(t.key) - t.edge) };
}

self.onmessage = ({ data: m }) => {
  queue = queue.then(async () => {       // one at a time: the model cannot run twice at once
    try {
      if (m.score) { const unfit = await start(m); postMessage(unfit ? { unfit } : { ready: true }); } else postMessage(await answer(m));
    } catch (e) {
      postMessage({ id: m.id, failed: String((e && e.message) || e) });
    }
  });
};
