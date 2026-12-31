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
//         { id, front }                      text to read before every worm from now on (an opening)
//         { id, lift: [[word...]...] }       beginnings of worms to try it on
//   out   { loaded, total }                    bytes of the model so far
//         { ready: true } or { failed: why }
//         { unfit: why }                     this graphics chip cannot run it, or not fast enough
//         { id, crave: [{ a, x }...], taste: [bond...] } or { id, failed: why }
//         { id, next, glued }                log P(each word comes straight after the opening), and
//                                            whether it does so with no space between, as after a quote
//         { id, lift }                       how much likelier the opening makes each word, on average
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const BATCH = 32;
const SLOWEST = 400;                     // ms for a batch: at normal speed a tank asks for over two a second

let ort, session, S, scent, cols, wordAt, fit, tokenFile;
let front = [];                          // the opening's tokens, read before every worm
let headToks = null;                     // each word's tokens as a worm's first, where the opening wants no space before it
const usualOf = new Map();               // R -> log P(R) after a typical stretch of text
let queue = Promise.resolve();

const lse = (a) => { const m = Math.max(...a); return m + Math.log(a.reduce((s, v) => s + Math.exp(v - m), 0)); };
const longs = (a, dims) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), dims);

const TRIES = 5, STALLED = 20_000;          // ms without a byte before a piece is asked for again
const HOST_STALLED = 8_000, STRIKES = 2;    // the other host gets less patience, and no third chance
const KEPT = 'word-worms: model';

// The model comes in pieces, in order. A piece is asked for at `host` first, if there is one, and
// if that fails, beside the page. Browsers keep nothing from there (every download has an address
// of its own), and choosing a book loads the page again, so whole pieces are kept here.
async function download({ files, bytes, piece, host }) {
  const buf = new Uint8Array(bytes), kept = await keeper(files);
  let strikes = host ? 0 : STRIKES;
  for (const [i, file] of files.entries()) {
    const part = buf.subarray(i * piece, (i + 1) * piece);
    const progress = (n) => postMessage({ loaded: i * piece + n, total: bytes });
    if (await kept.take(file, part)) { progress(part.length); continue; }
    let done = false;
    if (strikes < STRIKES) {
      try { await fill(part, host + file.split('?')[0], 'default', HOST_STALLED, progress); done = true; }
      catch (e) { strikes++; console.warn(`language model: asking the page's own host for ${file}, because`, String(e)); }
    }
    for (let tries = 1; !done; tries++) {
      try { await fill(part, file, tries > 1 ? 'reload' : 'default', STALLED, progress); done = true; }
      catch (e) {
        if (tries === TRIES) throw e;
        console.warn(`language model: asking again for ${file}, because`, String(e));
        await new Promise((r) => setTimeout(r, 1000 * 2 ** (tries - 1)));
      }
    }
    await kept.put(file, part);
  }
  return buf;
}

// Pieces from an earlier visit. A browser may have nowhere to keep them, or no room: then each is
// downloaded every time.
async function keeper(files) {
  let store = null;
  try {
    store = await caches.open(KEPT);
    const now = new Set(files.map((f) => new URL(f, location.href).href)), stem = (u) => u.split('?')[0];
    const names = new Set([...now].map(stem));
    for (const { url } of await store.keys()) if (names.has(stem(url)) && !now.has(url)) await store.delete(url);   // of an older version
  } catch { store = null; }
  return {
    async take(file, part) {
      try {
        const got = store && await store.match(file);
        if (!got) return false;
        const a = new Uint8Array(await got.arrayBuffer());
        if (a.length !== part.length) return false;
        part.set(a);
        return true;
      } catch { return false; }
    },
    async put(file, part) {
      try { if (store) await store.put(file, new Response(part)); } catch { store = null; }
    },
  };
}

async function fill(part, file, cache, patience, progress) {
  const stop = new AbortController();
  let timer, n = 0;
  const waiting = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error(`${file} stalled`)), patience); };
  try {
    waiting();
    const res = await fetch(file, { signal: stop.signal, cache });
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
  S = m.score; scent = m.scent; tokenFile = m.model.tokens; fit = m.fit || m.vocab.length;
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
async function run(jobs, of = cols) {     // of: the tokens to report on, for a job with no `from`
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
      ids: longs(ids, [part.length, T]), at: longs(at, [at.length]), target: longs(target, [at.length]), cols: of,
    });
    owner.forEach((j, i) => {
      if (jobs[j].from === undefined) out[j] = res.rows.data.slice(i * V, (i + 1) * V);
      else out[j] += res.tail.data[i];
    });
  }
  return out;
}

const toks = (words) => words.flatMap((w) => S.toks[w]);
const worm = (words) => (headToks && words.length ? [...front, ...headToks[words[0]], ...toks(words.slice(1))] : [...front, ...toks(words)]);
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
  const jobs = m.crave.map((words) => ({ ids: [S.bos, ...worm(at(words))] }));
  const fresh = new Map();
  if (usualOf.size > 50000) usualOf.clear();
  const tastes = m.taste.map(([l, r]) => {
    const L = at(l), R = at(r), key = R.join(), head = [S.bos, ...worm(L)];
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

// ---------------------------------------------------------------- an opening
// The page knows the tokens of the book's words only, and an opening can be anything, so for one
// the model's own list of tokens is fetched: byte-level BPE, as GPT-2 has it. Words are split
// off first and each is encoded with a space before it, as the book's were (score.word_ids).
async function encoder() {
  const res = await fetch(tokenFile);
  if (!res.ok) throw new Error(`${tokenFile}: ${res.status}`);
  const { vocab, merges, nfc } = await res.json();
  const id = new Map(vocab.map((t, i) => [t, i])), rank = new Map(merges.map((t, i) => [t, i])), byte = [];
  for (let b = 0, extra = 256; b < 256; b++) {   // every byte stands as a character that prints
    byte.push(String.fromCharCode((b > 32 && b < 127) || (b > 160 && b !== 173) ? b : extra++));
  }
  const PARTS = /'(?:s|t|re|ve|m|ll|d)| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+/gu;
  const bytes = new TextEncoder();
  return (word) => ((nfc ? word.normalize('NFC') : word).match(PARTS) || []).flatMap((part) => {
    let t = Array.from(bytes.encode(part), (b) => byte[b]);
    for (;;) {
      let best = Infinity, at = -1;
      for (let i = 0; i + 1 < t.length; i++) { const r = rank.get(`${t[i]} ${t[i + 1]}`); if (r < best) { best = r; at = i; } }
      if (at < 0) return t.map((x) => id.get(x));
      t = [...t.slice(0, at), t[at] + t[at + 1], ...t.slice(at + 2)];
    }
  });
}

// How likely each word is to come straight after the opening. The tank's words are read with a
// space before each, but after an open quote or bracket the model wants none, so it is asked both
// ways, and worms' first words are written whichever way it expects more of. The model gives every
// word's first token at once. Words of more tokens are followed a token at a time, all that begin
// alike together, likeliest first, and dropped once what is known of them puts them below the TOP
// likeliest: the rest of a word can only make it less likely.
const TOP = 400;
async function after(text) {
  front = []; headToks = null;
  if (!text) return { next: null, glued: false };   // back to none
  const encode = await encoder();
  front = text.split(/\s+/).filter(Boolean).flatMap((w) => encode(` ${w}`));
  const head = [S.bos, ...front], bare = [...wordAt.keys()].map(encode), firsts = bare.map((t) => t[0]);
  const [spaced] = await run([{ ids: head }]), [close] = await run([{ ids: head }], longs(firsts, [firsts.length]));
  const share = (lp, tokens) => { const p = new Map(tokens.map((t, w) => [t, Math.exp(lp[w])])); let s = 0; for (const v of p.values()) s += v; return s; };
  const glued = share(close, firsts) > share(spaced, S.toks.map((t) => t[0]));
  if (glued) headToks = bare;
  const as = glued ? bare : S.toks, next = Float32Array.from(glued ? close : spaced), so = next.slice();
  let left = [...next.keys()].filter((w) => as[w].length > 1);
  for (const w of left) next[w] = -Infinity;
  for (let d = 1; left.length; d++) {      // so[w]: how likely the first d tokens of w are
    const of = longs(as.map((t) => t[d] || 0), [as.length]), stems = new Map(), on = [];
    for (const w of left.sort((a, b) => so[b] - so[a])) {
      const key = as[w].slice(0, d).join();
      if (stems.has(key)) stems.get(key).push(w); else stems.set(key, [w]);
    }
    const all = [...stems.values()];       // likeliest first
    for (let i = 0; i < all.length; i += 2 * BATCH) {
      const bar = Float32Array.from(next).sort()[Math.max(0, next.length - TOP)];
      const some = all.slice(i, i + 2 * BATCH).filter(([w]) => so[w] > bar);
      if (!some.length) break;
      const rows = await run(some.map(([w]) => ({ ids: [...head, ...as[w].slice(0, d)] })), of);
      some.forEach((words, k) => { for (const w of words) { so[w] += rows[k][w]; if (as[w].length === d + 1) next[w] = so[w]; else on.push(w); } });
    }
    left = on;
  }
  return { next, glued };
}

async function lifted(ends) {
  const at = ends.map((words) => words.map((w) => wordAt.get(w))), sum = new Float32Array(S.toks.length);
  for (let b = 0; b < at.length; b += 8) {   // a few at a time: each answer is a number for every word
    const some = at.slice(b, b + 8), n = some.length;
    const lp = await run([...some.map((e) => ({ ids: [S.bos, ...worm(e)] })), ...some.map((e) => ({ ids: [S.bos, ...toks(e)] }))]);
    for (let i = 0; i < n; i++) for (let w = 0; w < sum.length; w++) sum[w] += (lp[i][w] - lp[n + i][w]) / at.length;
  }
  return sum;
}

self.onmessage = ({ data: m }) => {
  queue = queue.then(async () => {       // one at a time: the model cannot run twice at once
    try {
      if (m.score) { const unfit = await start(m); postMessage(unfit ? { unfit } : { ready: true }); } else if (m.front !== undefined) postMessage({ id: m.id, ...await after(m.front) });
      else if (m.lift) postMessage({ id: m.id, lift: await lifted(m.lift) });
      else postMessage(await answer(m));
    } catch (e) {
      postMessage({ id: m.id, failed: String((e && e.message) || e) });
    }
  });
};
