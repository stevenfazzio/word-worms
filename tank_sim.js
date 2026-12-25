// The worm tank: a spatial artificial-life simulation whose matter is words.
//
// Every thing is a string of words, exactly as printed. Some words are heads: they
// were drawn from the words that begin the book's sentences. A string that begins with
// a head is alive: a worm. Its mouth and nose are at that FIRST word, and it swims head
// first. What it wants is whatever would come next after its LAST words, so a meal goes
// in at the head and comes out on the tail. Being a head belongs to each word in the
// tank and not to its kind: one "I" leads a worm, and another, from the middle of a
// sentence, is a word like any other.
//
//   carnivory  a worm's carnivory is how likely the model thinks its next word is to be
//           a head, and heads are alive: a finished sentence is nearly all
//           carnivorous, most worms hardly at all.
//   smell   there are two scents, and both spread and fade. Food scent: every string
//           leaks the scent of its first word into the water, living or dead, and the
//           longer it is the louder: one measure for each word, so a loose word is the
//           faintest thing there is. Every word belongs to one of 16 kinds and smells
//           only of its kind, and a worm smells only the kinds it likes. Predator
//           scent: while a worm searches it leaks as much as it is carnivorous,
//           whatever it is going for.
//   sight   within sight of its mouth a worm can tell things apart, each first word
//           as the model judges it for its next.
//   steering  it goes for the best first word in sight, if that is good enough for how
//           hungry it is, choosing afresh at every look: nothing holds it to its last
//           choice, and it leaves a thing only for a better one, or when the thing is
//           out of sight. With nothing in sight it climbs the food scent, read through
//           its own craving, by one reflex: curve toward the stronger side
//           (chemotaxis). It flees water with twice the tank's average predator
//           scent, and a carnivorous worm only water that smells more of predators
//           still: the more carnivorous, the bolder, and its own scent does not
//           frighten it.
//   taste   it bites a first word and holds on while the language model scores the
//           bond between its own last words and the meal's first (asked of
//           whoever holds the model; see takeRequests / deliver), then swallows or spits.
//   swallow the meal goes down word by word, each a bulge that travels along the
//           body and lands on the tail. Until the last one lands the worm cannot
//           bite again. A living meal pulls: it tears at its weakest joint if that
//           joint is weaker than the pull, and what tears off gets away.
//   catch   a worm that bites a living head tastes it and swallows it whole, or spits
//           it out, and leaves alone for a while what it spat (taste aversion). Grabbed
//           by the body, prey tears at its weakest joint ahead of the grip and leaves
//           its tail in the chaser's mouth (autotomy), or stumbles if nothing gives.
//           Living prey goes down more easily than dead.
//   body    a weak joint is floppy: it passes on little of the swimming wave, so
//           everything behind it is dragged, and the worm is slower.
//   life    swimming costs energy, more for a longer body. A hungry worm is less
//           picky. A starved worm goes limp. Joints give way, the weak ones first,
//           slowly in the living and faster in the dead; a head inside a body
//           pulls at the joint before it. Any piece that begins with a head is a
//           worm (fragmentation), so a swallowed worm can come loose again. What is
//           not alive is detritus: loose words and dead strings.
//   turnover words leave the tank and others come. Detritus is lost by chance, after
//           `looseLife` seconds on average: a loose word, or a dead string whole. A
//           starved worm lies dead with its head on, so a head leaves only in a
//           dead string that is lost. For each word lost another arrives somewhere in
//           the tank, drawn from the whole book by how often the book prints it, so in
//           time the tank holds words it did not open with. The tank is held to as many
//           heads as the book has capitals: the newcomer is a head only while the tank is
//           short of them, so in effect a head takes the place of a head and any
//           other word of another. With `looseLife` 0 there is no turnover, and none
//           either in a tank that was not given the book's words (`init.book`):
//           nothing is ever lost.
//
// No DOM here: the page (tank.html) and the headless runner (tank_headless.js)
// both drive this file.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TankSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Dials: one for each thing that shapes the tank. The notes are what turning one up did to
  // a tank that usually has 163 worms of 7 words and 24 kills a minute (experiments/settings).
  // That was before the nose was repaired and the bite dials raised (experiments/settings/smell.md),
  // before carnivory, then called gold, replaced hunters and foragers (experiments/gold/README.md), and
  // before smell by kinds, for which the bite dials and `gain` went up again (experiments/smell/README.md).
  const DIALS = {
    sight: 150,                            // food a worm meets, px it can see: doubled, longer worms, +35% kills, better word order
    biteStarve: 0, biteSated: 2,           // what it goes for, hungry and full: both +0.5, word order hardly better, 13% shorter, -17% kills, +26% starved
    acceptStarve: 0.05, acceptSated: 2.35, // what it agrees to swallow, hungry and full: both +0.7, +66% spits, -18% kills
    gain: 21,                              // energy in a word: doubled, +10% worms, -40% starved; at 14, -8% worms, +24% starved
    decayNu: 0.05,                         // how fast dead strings break: doubled, +11% worms, -33% words in dead strings
    stressNu: 0.005,                       // how fast living worms break: doubled, +10% worms, 7% shorter, +34% kills
    fearAvg: 2,                            // water with how many times the tank's average predator scent a worm flees: at 2.33, +15% kills, -5% worms
    acceptLive: -1.2,                      // how much easier living prey goes down: at 0, -26% kills
    pull: 4.0,                             // what a grab tears off: doubled, +17% worms, 19% shorter
    W: 6400, H: 4400,                      // the tank, px: half the area does what twice the sight does
    span: 99,                              // words a worm judges by: 99 all of it, 0 only the three the bond scale was set by
  };

  // Everything else, with no reason to touch it.
  const FIXED = {
    // these do a dial's job
    speed: 70,                                                        // sight
    acceptSoft: 0.5,                                                  // accept
    meta0: 0.3, meta1: 0.03, eCap: 110,                               // gain
    decayT: 2.0,                                                      // decayNu: rate = nu * exp(-(bond - theta) / T) per second
    stressT: 1.5, stressCap: 6,                                       // stressNu; a joint before a head breaks stressCap times as readily
    fleeBoost: 1.5, predatorDecay: 0.3,                               // fearAvg

    // these barely matter, or not at all: halved or doubled, the tank is much the same
    speedMin: 16, chaseBoost: 1.6, turnMax: 3.2, wander: 0.45,        // swimming
    sweepAmp: 0.36, sweepHz: 1.1, limp: 22, stiffen: 0.04,
    heldSpeed: 0.3, tasteSpeed: 0.15, digestSpeed: 0.65,
    transSoft: 1.2,                                                   // how sharply a joint's stiffness follows its bond
    fleeTurn: 2.5, fleeTime: 1.6,                                     // being hunted
    biteR: 14, grabR: 13, aversion: 25, letGo: 8,                    // close range; seconds it leaves alone what it spat (taste aversion), and a torn-off piece its attacker
    tasteMin: 0.5, tasteTimeout: 10, swallowT: 0.22, bulgeSpeed: 170, digestMin: 0.3,  // mouth and gut
    stun: 0.5, grabCool: 0.8, tearPause: 0.6,
    e0: 50, eBirth: 25, hatchMin: 2, hatchMax: 8, startSpread: 25, maxLen: 36,         // life
    brown: 5, flow: 5, gap: 7,                                        // water, and px between words

    // smell, set together so that worms find things by it (experiments/settings/smell.md)
    diffusion: 8800, decay: 0.09,                                     // food scent carries sqrt(diffusion / decay) = 313 px, twice sight
    scent: 0.08,                                                      // what a string leaks for each of its words; at 0 the water smells of nothing and worms go by sight alone
    noseOff: 45, noseAngle: 0.6,
    vane: 20,                                                         // how hard it turns to the side that smells stronger: at 42, more worms crowd round the same smells and flee
    cEps: 0.0002,                                                     // next to nothing, so that it answers to how much stronger, however faint both sides are
    tumbleUp: 0.077, tumbleDown: 0.077,                               // turns about a second, smell falling and rising: alike, as fleeing a fading smell lost ground
    kinds: 16,                                                        // how many kinds of scent words are sorted into; 0: the nose before (BEFORE, below), where what a worm did not want cancelled what it did
    kindsBar: 1.2,                                                    // the bond above which a word is wanted, to the nose: raised with the bite dials, it made no difference
    relScent: 1,                                                      // only with `kinds` 0. 1: scent counts against the average word; 0: as it comes, and nearly all of it smells bad

    // carnivory (experiments/gold/README.md, where it is called gold)
    fearOwn: 0.08,                             // a worm's own predator scent reads about 0.035 x its carnivory at its mouth: this keeps it from fleeing itself

    // turnover
    looseLife: 660,                            // seconds a loose word or a dead string lasts, on average; 0: no turnover, nothing is ever lost and nothing comes
    source: 1,                                 // where a new word is drawn from, and whose share of capitals its share of heads is held to: 1 the whole book, 0 the words the tank opened with
    craveKeep: 4e6,                            // cravings kept in case another worm ends the same way, as numbers: each is one for every word

    // leave these alone: the arithmetic rests on them
    dt: 1 / 30, cell: 40, predatorDiffusion: 12000,   // predator scent spreads as fast as this step and grid can carry: 5% more and the water blows up
    eRef: 60,                                  // the energy that counts as full: the unit the other energies are in
    base: 17,                                  // font px; the page supplies measured word widths
  };
  const DEFAULTS = Object.assign({}, DIALS, FIXED);

  // The tank as it was until 23 December 2026, for comparing with: its nose added up every scent in
  // the water, wanted and not, its worms were half a step less picky about what they went for, and
  // food was two thirds as rich. What was measured before then was measured on this
  // (experiments/smell/README.md).
  const BEFORE = { kinds: 0, vane: 10.5, cEps: 0.02, biteStarve: -0.5, biteSated: 1.5, gain: 14 };

  // What a worm's mouth and gut are doing. Going for something is not among them: while it searches
  // it swims at the best thing in sight (ch.target), if there is one, and that is chosen at every look.
  const DIGEST = 1, SEARCH = 2, TASTE = 3, SWALLOW = 4;
  const STATE_NAMES = ['dead', 'digesting', 'searching', 'tasting', 'swallowing'];
  const TAU = Math.PI * 2, ONE = [1];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

  // Which words lead worms, and which are the rest, in a tank with no opening. The heads are drawn
  // from the words that begin the book's sentences, by how often each does (`starts`), and the rest
  // from all its other words, so a name or an "I" from the middle of a sentence is a loose word.
  // Sentences are 20 words long or so, and one head to each would be half the worms the tank was
  // tuned with: so as many words lead as the book has capitals, as with an opening. `count`: how
  // often the book has each word. What `open` returns, below.
  function unopened(vocab, count, starts) {
    const { all, share } = capitals(vocab, count), sum = starts.reduce((a, b) => a + b, 0), rest = all - sum;
    return { heads: Array.from(starts, (v) => (v / sum) * share * all), words: Array.from(count, (c, w) => ((c - starts[w]) / rest) * (1 - share) * all) };
  }
  function capitals(vocab, count) {        // of the book's words: how many, and the share that are capitals
    let all = 0, caps = 0;
    vocab.forEach((w, i) => { all += count[i]; if (/^[A-Z]/.test(w)) caps += count[i]; });
    return { all, share: caps / all };
  }

  // An opening is some text the language model reads before every worm, as if each worm went on
  // from it. No worm holds it. It decides two things about the tank's words, here:
  //
  //   heads   the words that can lead a worm, in place of those that begin sentences: drawn by how likely the
  //           model finds each to come straight after the opening (`next`, its log-probability).
  //           One word may lead half the worms, which costs little variety: by their third word
  //           they are as unlike as if none could (experiments/prompt/README.md).
  //   words   the rest: the book's words, those the opening makes likelier coming more often
  //           (`lift`, in nats, after the beginnings of worms such as `beginnings` picks). `tilt` is
  //           how much of that counts: with all of it there is a third less hunting or worse, with
  //           none the tank soon runs short of what its worms want (experiments/prompt/README.md).
  //
  // As many of the tank's words lead as the book has capitals, so there are as many worms. Being
  // able to lead belongs to each word in the tank and not to its kind: one "the" leads a worm, and
  // the others are words like any other.
  const OPENING = { kept: 0.9, tilt: 0.5 };

  function headsAfter(vocab, next, o) {
    o = Object.assign({}, OPENING, o);
    const q = Float64Array.from(next, (v) => Math.exp(v)), V = q.length;
    const all = q.reduce((a, b) => a + b, 0), order = Array.from(q.keys()).sort((a, b) => q[b] - q[a]);
    let sum = 0;                           // the unlikeliest go, or a long tail of them would lead many worms between them
    for (const w of order) { if (sum >= o.kept * all) q[w] = 0; else sum += q[w]; }
    for (let w = 0; w < V; w++) q[w] /= sum;
    return q;                              // sums to 1
  }

  // Beginnings of worms to try the opening on: stretches of the book that start with a head, of one to four words.
  function beginnings(vocab, heads, passages, n) {
    const at = new Map(vocab.map((w, i) => [w, i])), out = [];
    for (const s of passages) s.forEach((w, i) => { if (heads[at.get(w)] > 0) out.push(s.slice(i, i + 1 + (out.length % 4))); });
    return out.length <= n ? out : Array.from({ length: n }, (_, k) => out[Math.floor((k * out.length) / n)]);
  }

  // `count`: how often the book has each word; `heads` from headsAfter. What a Tank takes as init.opening.
  function open(vocab, count, heads, lift, o) {
    o = Object.assign({}, OPENING, o);
    let sum = 0, rest = 0;
    const { all, share } = capitals(vocab, count), words = Float64Array.from(count, (c, w) => c * Math.exp(o.tilt * lift[w]));
    for (const v of words) sum += v;
    for (let w = 0; w < words.length; w++) { words[w] = Math.max(0, words[w] / sum - share * heads[w]); rest += words[w]; }   // those that lead are taken from the book's
    return { heads: Array.from(heads, (v) => v * share * all), words: Array.from(words, (v) => (v / rest) * (1 - share) * all) };
  }

  class Tank {
    constructor(init, opts) {
      opts = opts || {};
      const p = (this.p = Object.assign({}, DEFAULTS, opts.params || {}));
      for (const k in opts.params || {}) if (!(k in DEFAULTS)) console.warn(`tank_sim: there is no setting called ${k}`);
      const m = (this.meta = init.meta);
      this.K = m.k; this.theta = m.theta; this.real = m.real;
      this.KL = p.span > 0 ? p.span : this.K;   // words to the left of a joint; to its right, always K
      this.vocab = init.vocab;
      this.type = Int32Array.from(init.inst);
      this.N = this.type.length; this.V = this.vocab.length; this.D = p.kinds > 0 ? p.kinds : m.channels;   // D: channels of food scent
      this.cap = Uint8Array.from(this.vocab, (w) => (/^[A-Z]/.test(w) ? 1 : 0));
      // How common each word is where the tank's words come from: the tank itself as it opens or,
      // if words are being replaced from the book, the book. Carnivory and the average scent are counted by it.
      // A tank that was not given the book's words has no turnover, unless told to draw on its own.
      this.turnover = p.looseLife > 0 && (p.source <= 0 || !!init.book);
      this.cnt = new Float32Array(this.V);
      const book = this.turnover && p.source > 0;
      if (book) this.cnt.set(init.book);
      else for (let i = 0; i < this.N; i++) this.cnt[this.type[i]]++;
      // Which words lead, and how common each is as a head and otherwise: as the opening has it, if the
      // tank was given one (`open`, above), and as the book's sentences begin if not. A tank told
      // neither has the rule of before 24 December 2026, by which every capital leads and nothing else.
      let from = init.opening;
      if (!from && init.starts) {
        let starts = init.bookStarts;
        if (!book) { starts = new Array(this.V).fill(0); for (const i of init.starts) starts[this.type[i]]++; }
        from = unopened(this.vocab, this.cnt, starts);
      }
      if (from) for (let w = 0; w < this.V; w++) this.cnt[w] = from.heads[w] + from.words[w];
      this.lead = from ? Float32Array.from(from.heads) : this.cnt.map((c, w) => c * this.cap[w]);   // how much of that is heads
      // Tables for drawing a word of one kind (0: any but a head, 1: a head) by how common it is at
      // the source; the heads the tank is held to, which is the source's share of its words; and the
      // heads it has. Where the code says cap, read head.
      this.rand = mulberry32(opts.seed === undefined ? 1 : opts.seed);
      const n = this.turnover || from ? this.V : 0, all = [0, 0];
      this.cum = [new Float64Array(n), new Float64Array(n)];
      for (let w = 0; w < n; w++) { all[0] += this.cnt[w] - this.lead[w]; all[1] += this.lead[w]; this.cum[0][w] = all[0]; this.cum[1][w] = all[1]; }
      this.capsHeld = Math.round((this.N * all[1]) / (all[0] + all[1] || 1));
      if (from) for (let i = 0; i < this.N; i++) this.type[i] = this.draw(i < this.capsHeld ? 1 : 0);
      this.leads = from ? Uint8Array.from(this.type, (t, i) => (i < this.capsHeld ? 1 : 0)) : Uint8Array.from(this.type, (t) => this.cap[t]);   // each word in the tank: can it lead a worm
      this.caps = 0;
      for (let i = 0; i < this.N; i++) this.caps += this.leads[i];
      // what each word leaks from the front of a string: its scent channels, and (for
      // drawing only) a dye of its colour. Field layout: food scent, predator scent, dye.
      const cols = opts.colors, D = this.D;
      this.E = D + (cols ? 3 : 0);
      this.C = D + 1 + (cols ? 3 : 0);
      this.emit = new Float32Array(this.V * this.E);
      for (let w = 0; w < this.V; w++) {
        if (!(p.kinds > 0)) for (let c = 0; c < D; c++) this.emit[w * this.E + c] = init.scent[w][c];
        if (cols) for (let c = 0; c < 3; c++) this.emit[w * this.E + D + c] = cols[w][c];
      }
      if (p.kinds > 0) {                       // one channel to a kind
        this.kindOf = this.sortKinds(init.scent, D);
        this.kindN = new Float64Array(D);
        for (let w = 0; w < this.V; w++) { this.emit[w * this.E + this.kindOf[w]] = 1; this.kindN[this.kindOf[w]] += this.cnt[w]; }
      }
      this.leak = this.emit;                   // what goes into the water as scent
      if (p.relScent && !(p.kinds > 0)) {                        // less the average over the source's words, so that only what stands out smells
        this.leak = this.emit.slice();
        for (let c = 0; c < D; c++) {
          let sum = 0, all = 0;
          for (let w = 0; w < this.V; w++) { sum += this.cnt[w] * this.emit[w * this.E + c]; all += this.cnt[w]; }
          for (let w = 0; w < this.V; w++) this.leak[w * this.E + c] -= sum / all;
        }
      }
      this.wlen = new Float32Array(this.V);
      for (let w = 0; w < this.V; w++)
        this.wlen[w] = opts.widths ? opts.widths[w] : this.vocab[w].length * p.base * 0.5 + 2;
      this.gw = Math.ceil(p.W / p.cell); this.gh = Math.ceil(p.H / p.cell);
      this.F = new Float32Array(this.gw * this.gh * this.C);
      this.F2 = new Float32Array(this.F.length);
      this.predatorMean = 0;
      this.fa = new Float32Array(this.C); this.fk = new Float32Array(this.C);
      for (let c = 0; c < this.C; c++) {
        const predator = c === D;
        this.fa[c] = ((predator ? p.predatorDiffusion : p.diffusion) * p.dt) / (p.cell * p.cell);
        this.fk[c] = 1 - (predator ? p.predatorDecay : p.decay) * p.dt;
      }
      this.chains = new Map(); this.chainOf = new Int32Array(this.N);
      this.nextId = 0; this.tok = 0; this.reqId = 0; this.t = 0; this.tick = 0;
      this.out = []; this.outLow = []; this.pending = new Map(); this.events = [];
      this.tasteCache = new Map(); this.craveCache = new Map(); this.craveWait = new Map();
      this.count = {
        hatch: 0, birth: 0, bite: 0, wbite: 0, eat: 0, kill: 0, part: 0, grab: 0, tear: 0, spit: 0,
        hunt: 0, huntTime: 0, caughtFleeing: 0, flee: 0, decay: 0, snap: 0, death: 0, land: 0,
        lostLoose: 0, lostDead: 0, lostStrings: 0, arrive: 0, arriveCap: 0,   // lostDead: words that left in dead strings
      };   // hunt: times a worm turned to a living worm it was not already going for; huntTime: seconds spent going for one
      this.stateTime = [0, 0, 0, 0, 0, 0, 0];  // seconds worms spent: -, digesting, searching, tasting, swallowing, caught, going for something in sight
      this.buckets = new Map();
      this.modes = [];
      for (let i = 0; i < 3; i++) {
        const lam = 1700 + 1500 * this.rand(), a = this.rand() * TAU, k = TAU / lam;
        this.modes.push({ kx: k * Math.cos(a), ky: k * Math.sin(a), w: 0.015 + 0.02 * this.rand(), p: this.rand() * TAU, a: p.flow / k / 1.7 });
      }
      this.fu = 0; this.fv = 0;
      const pad = 60;
      for (let i = 0; i < this.N; i++) {
        const ch = this.newChain([i], [], [pad + this.rand() * (p.W - 2 * pad)], [pad + this.rand() * (p.H - 2 * pad)]);
        if (this.isCap(i)) ch.hatchAt = this.rand() * p.startSpread;
      }
    }

    // Sort the words into K kinds by their scent, common words counting for more (k-means). The same
    // words come out in the same kinds every time, whatever the tank's seed.
    sortKinds(scent, K) {
      const V = this.V, n = scent[0].length, X = scent.map((s) => Float32Array.from(s)), of = new Int32Array(V), mid = [];
      const far = (a, b) => { let s = 0; for (let k = 0; k < n; k++) s += (a[k] - b[k]) ** 2; return s; };
      let r = 1;
      const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      const near = new Float64Array(V).fill(1);
      for (let k = 0; k < K; k++) {            // to begin with, words that lie far from one another
        let all = 0;
        for (let w = 0; w < V; w++) {
          if (k > 0) { const d = far(X[w], mid[k - 1]); near[w] = k > 1 ? Math.min(near[w], d) : d; }
          all += near[w] * this.cnt[w];
        }
        let u = rnd() * all, w = 0;
        while (w < V - 1 && (u -= near[w] * this.cnt[w]) > 0) w++;
        mid.push(Array.from(X[w]));
      }
      for (let turn = 0; turn < 25; turn++) {
        const sum = mid.map(() => new Float64Array(n)), all = new Float64Array(K);
        for (let w = 0; w < V; w++) {
          let b = 0, bd = Infinity;
          for (let k = 0; k < K; k++) { const d = far(X[w], mid[k]); if (d < bd) { bd = d; b = k; } }
          of[w] = b; all[b] += this.cnt[w];
          for (let c = 0; c < n; c++) sum[b][c] += this.cnt[w] * X[w][c];
        }
        for (let k = 0; k < K; k++) if (all[k] > 0) for (let c = 0; c < n; c++) mid[k][c] = sum[k][c] / all[k];
      }
      return of;
    }

    // What a worm's nose makes of each kind, from what it thinks of every word: by how much the kind's
    // words are better than the bar, on average, a word below the bar counting nothing. Never less than nothing.
    noseFor(x) {
      const a = new Float32Array(this.D), bar = this.p.kindsBar;
      for (let w = 0; w < this.V; w++) if (x[w] > bar) a[this.kindOf[w]] += (x[w] - bar) * this.cnt[w];
      for (let k = 0; k < this.D; k++) if (this.kindN[k] > 0) a[k] /= this.kindN[k];
      return a;
    }

    gauss() {
      const u = 1 - this.rand(), v = this.rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
    }

    isCap(i) { return this.leads[i] === 1; }   // is this word a head: can it lead a worm

    draw(kind) {  // a word of that kind, by how common each is at the source
      const cum = this.cum[kind], r = this.rand() * cum[this.V - 1];
      let w = 0, hi = this.V - 1;
      while (w < hi) { const m = (w + hi) >> 1; if (cum[m] > r) hi = m; else w = m + 1; }
      return w;
    }

    // ------------------------------------------------------------------ chains

    // words are in reading order: words[0] is the first word (a worm's head)
    newChain(words, bonds, xs, ys) {
      const ch = {
        id: ++this.nextId, words, bonds, xs, ys, pxs: xs.slice(), pys: ys.slice(),
        alive: false, corpse: false, eaten: false, state: 0, ts: 0,
        ang: this.rand() * TAU, spin: (this.rand() - 0.5) * 0.3,   // ang: reading direction of a lone word
        heldBy: 0, hold: null, swallow: null, gut: [], mealAt: 0, hatchAt: undefined, hx: 0, hy: 0,
        th: 0, hd: 0, phase: 0, E: 0, crave: null, craveKey: '', target: 0, turnLeft: 0,
        c0: 0, slope: 0, carnivory: 0, flee: 0, fleeTh: 0, stun: 0, grabCool: 0, avoid: null,
        born: this.t, fed: this.t, grew: -9, trans: [1], phi: 1, blen: 0,
      };
      this.chains.set(ch.id, ch);
      for (const w of words) this.chainOf[w] = ch.id;
      this.refresh(ch);
      return ch;
    }

    link(ch, k) {  // distance between the centres of word k and word k+1
      return (this.wlen[this.type[ch.words[k]]] + this.wlen[this.type[ch.words[k + 1]]]) / 2 + this.p.gap;
    }

    readAng(ch) {  // the direction the text reads at the first word
      return ch.words.length > 1 ? Math.atan2(ch.ys[1] - ch.ys[0], ch.xs[1] - ch.xs[0]) : ch.ang;
    }

    heading(ch) {  // the way the first word faces: against the reading direction
      return ch.words.length > 1 ? Math.atan2(ch.ys[0] - ch.ys[1], ch.xs[0] - ch.xs[1]) : ch.alive ? ch.hd : ch.ang + Math.PI;
    }

    tip(ch) {  // the outer end of the first word: where a string is bitten, and a worm's mouth
      const r = this.readAng(ch), half = this.wlen[this.type[ch.words[0]]] / 2;
      ch.hx = ch.xs[0] - Math.cos(r) * half; ch.hy = ch.ys[0] - Math.sin(r) * half;
    }

    stiff(b) { return 1 / (1 + Math.exp(-(b - this.theta) / this.p.transSoft)); }

    refresh(ch) {
      // how much of the swimming wave reaches each word, counting back from the head
      const n = ch.words.length, tr = new Array(n);
      let t = 1, sum = 0, len = 0;
      for (let k = 0; k < n; k++) {
        if (k > 0) t *= this.stiff(ch.bonds[k - 1]);
        tr[k] = t; sum += t; len += this.wlen[this.type[ch.words[k]]];
      }
      ch.trans = tr; ch.phi = sum / n; ch.blen = len + (n - 1) * this.p.gap;
    }

    wake(ch, E, why) {  // 'hatch': a head on its own; 'birth': a piece that begins with one
      ch.th = ch.hd = this.heading(ch);
      ch.alive = true; ch.corpse = false; ch.E = E; ch.phase = this.rand() * TAU;
      ch.avoid = new Map(); ch.born = this.t; ch.fed = this.t; ch.hatchAt = undefined;
      ch.gut = []; ch.crave = null; ch.craveKey = ''; ch.carnivory = 0; ch.flee = 0; ch.stun = 0;
      this.setState(ch, DIGEST);
      this.needCrave(ch);
      this.count[why]++;
      this.events.push({ type: why, x: ch.xs[0], y: ch.ys[0], id: ch.id, a: this.type[ch.words[0]] });
    }

    setState(ch, s) { ch.state = s; ch.ts = 0; }

    die(ch) {  // starved: it goes limp, and comes apart like any dead string
      if (ch.gut.length) this.flush(ch);
      this.interrupt(ch);
      const n = ch.words.length;
      ch.ang = this.readAng(ch);
      ch.alive = false; ch.corpse = n > 1; ch.state = 0; ch.crave = null; ch.craveKey = '';
      ch.target = 0; ch.avoid = null; ch.hatchAt = undefined;
      this.count.death++;
      this.events.push({ type: 'death', x: ch.xs[0], y: ch.ys[0], id: ch.id, n });
    }

    // Detritus leaves the tank for good: a loose word, or a dead string whole, each of its words
    // as a loose word does.
    lose(ch) {
      const n = ch.words.length;
      this.chains.delete(ch.id);
      if (n === 1) return this.replace(ch.words[0], 'lostLoose', ch.xs[0], ch.ys[0], ch.id, ch.ang);
      for (let k = 0; k < n; k++) {
        const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);   // the way the text read at this word
        this.replace(ch.words[k], 'lostDead', ch.xs[k], ch.ys[k], ch.id, Math.atan2(ch.ys[b] - ch.ys[a], ch.xs[b] - ch.xs[a]));
      }
      this.count.lostStrings++;
    }

    // The word at place i goes, from (x0, y0), and another comes in its place, somewhere else: a
    // head if the tank is short of heads and otherwise not, drawn from the source's words of
    // that kind by how common each is there. A head that comes wakes, as any lone head does.
    replace(i, why, x0, y0, id, ang) {
      const p = this.p, gone = this.type[i], pad = 60;
      this.caps -= this.leads[i];
      const kind = this.caps < this.capsHeld ? 1 : 0, w = this.draw(kind);
      this.type[i] = w; this.leads[i] = kind;
      this.caps += kind;
      const x = pad + this.rand() * (p.W - 2 * pad), y = pad + this.rand() * (p.H - 2 * pad);
      const nu = this.newChain([i], [], [x], [y]);
      nu.arrived = this.t;               // for drawing: it was not there a moment ago
      this.count[why]++; this.count.arrive++; if (kind) this.count.arriveCap++;
      this.events.push({ type: why, x: x0, y: y0, id, a: gone, ang });
      this.events.push({ type: 'arrive', x, y, id: nu.id, a: w });
    }

    release(H) {
      const P = this.chains.get(H.hold.prey);
      if (P && P.heldBy === H.id) P.heldBy = 0;
      H.hold = null;
    }

    interrupt(H) {  // drop whatever is in its mouth
      if (H.hold) this.release(H);
      if (H.swallow) {
        const F = this.chains.get(H.swallow.food);
        if (F) { F.eaten = false; F.heldBy = 0; F.corpse = F.words.length > 1 && this.isCap(F.words[0]); }
        H.swallow = null;
        if (!H.gut.length) this.settle(H);   // what it got down is already on its tail
      }
    }

    // -------------------------------------------------------------- the model

    request(body, ctx, low) {
      const id = ++this.reqId;
      body.id = id;
      (low ? this.outLow : this.out).push(body);
      this.pending.set(id, ctx);
    }

    // What to ask the model now. Cravings and tastes a worm is waiting on always go;
    // re-measuring old joints can wait, so at most `maxLow` of those ride along.
    takeRequests(maxLow) {
      const o = this.out, low = this.outLow;
      this.out = [];
      const k = maxLow === undefined ? low.length : Math.min(maxLow, low.length);
      for (const r of low.splice(0, k)) o.push(r);
      if (low.length > 600) for (const r of low.splice(0, low.length - 600)) this.pending.delete(r.id);
      return o;
    }

    deliver(id, res) {
      const p = this.p, rq = this.pending.get(id);
      if (!rq) return;
      this.pending.delete(id);
      if (rq.t === 'crave') {
        const cr = { a: Float32Array.from(res.a), x: Float32Array.from(res.x), carnivory: 0 };
        if (p.kinds > 0) cr.a = this.noseFor(cr.x);
        let all = 0;                      // its carnivory: how likely the next word is to be a head
        for (let w = 0; w < this.V; w++) {
          if (this.cnt[w] === 0) continue;
          const m = Math.exp(cr.x[w]);
          all += this.cnt[w] * m; cr.carnivory += this.lead[w] * m;
        }
        cr.carnivory /= all;
        if (this.craveCache.size * this.V > p.craveKeep) this.craveCache.clear();
        this.craveCache.set(rq.key, cr);
        for (const cid of this.craveWait.get(rq.key) || []) {
          const ch = this.chains.get(cid);
          if (ch && ch.alive && ch.craveKey === rq.key) { ch.crave = cr; ch.carnivory = cr.carnivory; }
        }
        this.craveWait.delete(rq.key);
        return;
      }
      if (this.tasteCache.size > 40000) this.tasteCache.clear();
      this.tasteCache.set(rq.key, res);
      if (rq.t === 'hold') {
        const H = this.chains.get(rq.id);
        if (H && H.hold && H.hold.token === rq.token) H.hold.v = res;
      } else this.applyBond(rq.a, rq.key, res);
    }

    names(ids) { return ids.map((i) => this.vocab[this.type[i]]); }
    tkey(ids) { let s = ''; for (const i of ids) s += this.type[i] + ','; return s; }

    needCrave(ch) {
      const ids = ch.words.slice(-this.KL), key = this.tkey(ids);
      if (key === ch.craveKey && ch.crave) return;
      ch.craveKey = key;
      ch.crave = this.craveCache.get(key) || null;
      if (ch.crave) { ch.carnivory = ch.crave.carnivory; return; }
      const w = this.craveWait.get(key);
      if (w) { w.push(ch.id); return; }
      this.craveWait.set(key, [ch.id]);
      this.request({ kind: 'crave', words: this.names(ids) }, { t: 'crave', key });
    }

    askTaste(H) {
      const P = this.chains.get(H.hold.prey);
      const L = H.words.slice(-this.KL), R = P.words.slice(0, this.K);
      const key = this.tkey(L) + '|' + this.tkey(R);
      const c = this.tasteCache.get(key);
      if (c !== undefined) { H.hold.v = c; return; }
      this.request({ kind: 'taste', L: this.names(L), R: this.names(R) }, { t: 'hold', id: H.id, token: H.hold.token, key });
    }

    retaste(H) { H.hold.token = ++this.tok; H.hold.v = null; this.askTaste(H); }

    jointKey(ch, i) {
      const L = ch.words.slice(Math.max(0, i - this.KL + 1), i + 1), R = ch.words.slice(i + 1, i + 1 + this.K);
      return [this.tkey(L) + '|' + this.tkey(R), L, R];
    }

    rescore(ch, i) {  // a joint whose surroundings changed gets its bond measured again
      if (i < 0 || i >= ch.words.length - 1) return;
      const [key, L, R] = this.jointKey(ch, i);
      const c = this.tasteCache.get(key);
      if (c !== undefined) { ch.bonds[i] = c; return; }
      this.request({ kind: 'taste', L: this.names(L), R: this.names(R) }, { t: 'bond', a: ch.words[i], key }, true);
    }

    applyBond(a, key, v) {
      const ch = this.chains.get(this.chainOf[a]);
      if (!ch) return;
      const i = ch.words.indexOf(a);
      if (i < 0 || i >= ch.words.length - 1 || this.jointKey(ch, i)[0] !== key) return;
      ch.bonds[i] = v;
      this.refresh(ch);
    }

    // ---------------------------------------------------------------- the water

    stepField(dt) {
      const p = this.p, D = this.D, C = this.C, E = this.E, gw = this.gw, gh = this.gh, F = this.F, S = this.emit;
      for (const ch of this.chains.values()) {
        if (ch.eaten) continue;
        const q = p.scent * ch.words.length * dt;   // louder the longer it is
        const own = ch.alive && !ch.heldBy && ch.state === SEARCH ? ch.carnivory : 0;   // its predator scent; a full mouth wants nothing
        if (q === 0 && own === 0) continue;
        const gx = clamp((ch.hx / p.cell) | 0, 0, gw - 1), gy = clamp((ch.hy / p.cell) | 0, 0, gh - 1);
        const o = (gy * gw + gx) * C;
        if (q > 0) {
          const s = this.type[ch.words[0]] * E;
          for (let c = 0; c < D; c++) F[o + c] += this.leak[s + c] * q;
          for (let c = D; c < E; c++) F[o + 1 + c] += S[s + c] * q;
        }
        F[o + D] += own * dt;
      }
      const fa = this.fa, fk = this.fk, G = this.F2, row = gw * C;
      for (let y = 0; y < gh; y++) {
        const up = y > 0 ? -row : 0, dn = y < gh - 1 ? row : 0;
        for (let x = 0; x < gw; x++) {
          const o = (y * gw + x) * C, lf = x > 0 ? -C : 0, rt = x < gw - 1 ? C : 0;
          for (let c = 0; c < C; c++) {
            const i = o + c, v = F[i];
            G[i] = (v + fa[c] * (F[i + lf] + F[i + rt] + F[i + up] + F[i + dn] - 4 * v)) * fk[c];
          }
        }
      }
      let g = 0; for (let i = D; i < G.length; i += C) g += G[i];
      this.predatorMean = g / (gw * gh);   // the tank's average predator scent, which fear is measured against
      this.F = G; this.F2 = F;
    }

    // The water at a point, read through a vector: `vec[vo..vo+D)` against the D
    // channels that start at `co` (0: food scent; D, with D = 1: predator scent).
    read(vec, vo, co, x, y, D = this.D) {
      const p = this.p, C = this.C, gw = this.gw, gh = this.gh, F = this.F;
      const fx = clamp(x / p.cell - 0.5, 0, gw - 1.001), fy = clamp(y / p.cell - 0.5, 0, gh - 1.001);
      const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0;
      const o = (y0 * gw + x0) * C + co, d = gw * C;
      let s = 0;
      for (let c = 0; c < D; c++) {
        const i = o + c;
        s += vec[vo + c] * ((F[i] * (1 - u) + F[i + C] * u) * (1 - v) + (F[i + d] * (1 - u) + F[i + d + C] * u) * v);
      }
      return s;
    }

    smellAt(a, x, y) { return this.read(a, 0, 0, x, y); }   // scent, as a worm with craving `a` perceives it

    flowAt(x, y) {
      let u = 0, v = 0;
      for (const m of this.modes) {
        const c = Math.cos(m.kx * x + m.ky * y + m.w * this.t + m.p) * m.a;
        u += c * m.ky; v -= c * m.kx;
      }
      this.fu = u; this.fv = v;
    }

    // --------------------------------------------------------------- the step

    step() {
      const p = this.p, dt = p.dt;
      this.t += dt; this.tick++;
      const worms = [];
      this.buckets.clear();
      for (const ch of this.chains.values()) {
        const n = ch.words.length;
        for (let k = 0; k < n; k++) { ch.pxs[k] = ch.xs[k]; ch.pys[k] = ch.ys[k]; }
        this.tip(ch);
        if (!ch.eaten) {
          const key = ((ch.hx / p.sight) | 0) + ((ch.hy / p.sight) | 0) * 4096;
          const b = this.buckets.get(key);
          if (b) b.push(ch); else this.buckets.set(key, [ch]);
        }
        if (ch.alive) worms.push(ch);
      }
      this.stepField(dt);
      for (const ch of worms) if (ch.alive) this.stepWorm(ch, dt);
      for (const ch of this.chains.values()) if (!ch.alive) this.drift(ch, dt);
      for (const H of worms) {
        if (!H.alive) continue;
        if (H.state === TASTE) {
          const P = H.hold && this.chains.get(H.hold.prey);
          if (!P) { H.hold = null; this.setState(H, SEARCH); continue; }
          this.pin(H, P);
          const held = this.t - H.hold.t0;
          if (H.hold.v !== null && held >= p.tasteMin) this.resolve(H, P, H.hold.v);
          else if (held > p.tasteTimeout) { H.avoid.set(P.id, this.t + p.letGo); this.release(H); this.setState(H, SEARCH); }
        } else if (H.state === SWALLOW) this.gulp(H);
      }
      if (this.tick % 10 === 0) this.slow(dt * 10);
    }

    stepWorm(ch, dt) {
      const p = this.p;
      ch.ts += dt;
      ch.E -= (p.meta0 + p.meta1 * (ch.words.length + ch.gut.length)) * dt;
      if (ch.E <= 0) { this.die(ch); return; }
      this.stateTime[ch.heldBy ? 5 : ch.state === SEARCH && ch.target ? 6 : ch.state] += dt;
      if (ch.gut.length) this.digest(ch, dt);
      const n = ch.words.length, ef = clamp(ch.E / p.eRef, 0, 1);
      if (ch.heldBy) { ch.phase += TAU * 3.2 * dt; return; }   // caught by the head: the body thrashes, and goes nowhere
      if (ch.state === SEARCH && !ch.crave) { ch.target = 0; this.setState(ch, DIGEST); }  // its ending changed: wait for the new craving
      const mx = ch.hx, my = ch.hy, busy = ch.state === TASTE || ch.state === SWALLOW;
      if (!busy && (this.tick + ch.id) % 3 === 0) this.sense(ch, mx, my);
      let mul = 1, sweep = 1;

      if (busy) { mul = p.tasteSpeed; sweep = 0.3; }
      else if (ch.stun > this.t) { mul = p.heldSpeed; sweep = 1.5; }
      else if (ch.flee > this.t) {
        mul = p.fleeBoost * (ch.gut.length ? p.digestSpeed : 1); sweep = 0.6;
        const ft = p.turnMax * p.fleeTurn * dt;   // a startled worm doubles back sharply
        ch.th += clamp(wrap(ch.fleeTh - ch.th), -ft, ft);
        ch.target = 0;                            // whatever it was going for is dropped
      } else if (ch.state === DIGEST) {
        mul = p.digestSpeed;
        ch.th += p.wander * this.gauss() * Math.sqrt(dt);
        if (ch.ts >= p.digestMin && ch.crave && !ch.gut.length) this.setState(ch, SEARCH);
      } else if (ch.state === SEARCH) {
        // What it goes for is chosen afresh at every look, ten a second: the best first word in sight,
        // if any is good enough for how hungry it is. Nothing holds it to the last choice.
        if (n < p.maxLen && (this.tick + ch.id) % 3 === 0) {
          const best = this.sniff(ch, ef, mx, my), id = best ? best.id : 0;
          if (best && best.alive && id !== ch.target) this.count.hunt++;
          ch.target = id;
        }
        const P = ch.target ? this.chains.get(ch.target) : null;
        if (P && !P.heldBy && !P.eaten) {         // something in sight that it wants: swim at it
          const dx = P.hx - mx, dy = P.hy - my, d = Math.hypot(dx, dy);
          if (d < p.biteR) {
            if (this.beaten(ch, P)) { this.latch(P, ch); return; }
            this.latch(ch, P);
          } else {
            if (P.alive) this.count.huntTime += dt;
            if (P.alive && P.words.length > 1 && ch.grabCool < this.t) this.tryGrab(ch, P, mx, my);
            const tm = p.turnMax * (d < 60 ? 2.6 : 1.3) * dt;
            ch.th += clamp(wrap(Math.atan2(dy, dx) - ch.th), -tm, tm);
            mul = p.chaseBoost * (!P.alive && d < 50 ? Math.max(0.4, d / 50) : 1);
            sweep = d < 70 ? 0.2 : 0.7;
          }
        } else {                                  // nothing: follow its nose
          ch.target = 0;
          const a = ch.crave.a;
          const c = this.smellAt(a, mx, my);
          ch.slope += ((c - ch.c0) / dt - ch.slope) * Math.min(1, dt * 3);
          ch.c0 = c;
          const cl = this.smellAt(a, mx + p.noseOff * Math.cos(ch.th + p.noseAngle), my + p.noseOff * Math.sin(ch.th + p.noseAngle));
          const cr = this.smellAt(a, mx + p.noseOff * Math.cos(ch.th - p.noseAngle), my + p.noseOff * Math.sin(ch.th - p.noseAngle));
          ch.th += p.vane * ((cl - cr) / (Math.abs(cl) + Math.abs(cr) + p.cEps)) * dt;
          if (ch.turnLeft === 0 && this.rand() < (ch.slope < 0 ? p.tumbleUp : p.tumbleDown) * dt)
            ch.turnLeft = (this.rand() < 0.5 ? -1 : 1) * (1 + 1.6 * this.rand());
          if (ch.turnLeft !== 0) {
            const s = clamp(ch.turnLeft, -p.turnMax * dt, p.turnMax * dt);
            ch.th += s; ch.turnLeft -= s;
            if (Math.abs(ch.turnLeft) < 1e-3) ch.turnLeft = 0;
          }
          ch.th += p.wander * this.gauss() * Math.sqrt(dt);
        }
      }

      const v = (p.speedMin + (p.speed - p.speedMin) * ch.phi) * mul;
      ch.phase += TAU * p.sweepHz * dt * (0.4 + 0.6 * Math.min(1.8, mul));
      ch.hd = ch.th + p.sweepAmp * sweep * Math.sin(ch.phase);
      const x = ch.xs[0] + Math.cos(ch.hd) * v * dt, y = ch.ys[0] + Math.sin(ch.hd) * v * dt;
      const wall = 130, k = 2.5 * dt;      // turn back from the glass
      if (x < wall) ch.th += wrap(0 - ch.th) * k;
      else if (x > p.W - wall) ch.th += wrap(Math.PI - ch.th) * k;
      if (y < wall) ch.th += wrap(Math.PI / 2 - ch.th) * k;
      else if (y > p.H - wall) ch.th += wrap(-Math.PI / 2 - ch.th) * k;
      ch.xs[0] = clamp(x, 20, p.W - 20); ch.ys[0] = clamp(y, 20, p.H - 20);
      if (n === 1) ch.ang = ch.hd + Math.PI;
      this.follow(ch, dt);
    }

    predatorAt(x, y) { return this.read(ONE, 0, this.D, x, y, 1); }

    fearAt(ch) { return this.p.fearAvg * this.predatorMean + this.p.fearOwn * ch.carnivory; }   // the predator scent a worm flees

    sense(ch, x, y) {  // does the water smell more of predators than usual, and than I do? then away, down the gradient
      const p = this.p, d = 30, lvl = this.predatorAt(x, y);
      if (lvl <= this.fearAt(ch)) return;
      const gx = this.predatorAt(x + d, y) - this.predatorAt(x - d, y), gy = this.predatorAt(x, y + d) - this.predatorAt(x, y - d);
      if (ch.flee <= this.t) {
        this.count.flee++;
        this.events.push({ type: 'flee', x, y, id: ch.id });
        if (Math.abs(gx) + Math.abs(gy) < 1e-7) ch.fleeTh = ch.th;
      }
      if (Math.abs(gx) + Math.abs(gy) >= 1e-7) ch.fleeTh = Math.atan2(-gy, -gx);
      ch.flee = this.t + p.fleeTime;
    }

    follow(ch, dt) {  // the body trails the head; limp parts wander, stiff parts resist kinks
      const p = this.p, n = ch.words.length, xs = ch.xs, ys = ch.ys, sq = Math.sqrt(dt);
      for (let k = 1; k < n; k++) {
        const ax = xs[k - 1], ay = ys[k - 1], loose = 1 - ch.trans[k];
        let dx = xs[k] + this.gauss() * p.limp * loose * sq - ax, dy = ys[k] + this.gauss() * p.limp * loose * sq - ay;
        let d = Math.hypot(dx, dy) || 1e-6;
        dx /= d; dy /= d;
        if (k >= 2) {
          const sx = ax - xs[k - 2], sy = ay - ys[k - 2];
          const sd = Math.hypot(sx, sy) || 1e-6, beta = p.stiffen * ch.trans[k];
          dx += (sx / sd - dx) * beta; dy += (sy / sd - dy) * beta;
          d = Math.hypot(dx, dy) || 1e-6; dx /= d; dy /= d;
        }
        const L = this.link(ch, k - 1);
        xs[k] = ax + dx * L; ys[k] = ay + dy * L;
      }
    }

    drag(ch, from) {  // re-space a string outward from its first word
      const xs = ch.xs, ys = ch.ys, n = ch.words.length;
      for (let k = from; k < n; k++) {
        const dx = xs[k] - xs[k - 1], dy = ys[k] - ys[k - 1];
        const d = Math.hypot(dx, dy) || 1e-6, L = this.link(ch, k - 1);
        xs[k] = xs[k - 1] + (dx / d) * L; ys[k] = ys[k - 1] + (dy / d) * L;
      }
    }

    drift(ch, dt) {
      const p = this.p, n = ch.words.length, xs = ch.xs, ys = ch.ys, sq = Math.sqrt(dt) * p.brown;
      for (let k = 0; k < n; k++) {
        this.flowAt(xs[k], ys[k]);
        xs[k] = clamp(xs[k] + this.fu * dt + this.gauss() * sq, 20, p.W - 20);
        ys[k] = clamp(ys[k] + this.fv * dt + this.gauss() * sq, 20, p.H - 20);
      }
      if (n === 1) { if (!ch.heldBy) ch.ang += ch.spin * dt; return; }
      if (this.tick & 1) this.drag(ch, 1);
      else for (let k = n - 2; k >= 0; k--) {
        const dx = xs[k] - xs[k + 1], dy = ys[k] - ys[k + 1];
        const d = Math.hypot(dx, dy) || 1e-6, L = this.link(ch, k);
        xs[k] = xs[k + 1] + (dx / d) * L; ys[k] = ys[k + 1] + (dy / d) * L;
      }
    }

    sniff(ch, ef, mx, my) {  // at close range a worm tells things apart: go for the best first word
      const p = this.p, x = ch.crave.x, R2 = p.sight * p.sight;
      let best = null, bs = lerp(p.biteStarve, p.biteSated, ef);
      const bx = (mx / p.sight) | 0, by = (my / p.sight) | 0;
      for (let j = by - 1; j <= by + 1; j++)
        for (let i = bx - 1; i <= bx + 1; i++) {
          const b = this.buckets.get(i + j * 4096);
          if (!b) continue;
          for (const P of b) {
            if (P === ch || P.heldBy || P.eaten || !this.chains.has(P.id)) continue;
            const until = ch.avoid.get(P.id);
            if (until !== undefined) { if (until > this.t) continue; ch.avoid.delete(P.id); }
            const d2 = (P.hx - mx) * (P.hx - mx) + (P.hy - my) * (P.hy - my);
            if (d2 > R2) continue;
            const s = x[this.type[P.words[0]]] - 0.5 * Math.sqrt(d2) / p.sight;
            if (s > bs) { bs = s; best = P; }
          }
        }
      return best;
    }

    // ------------------------------------------------------------ mouth and gut

    latch(H, P) {
      if (P.alive) {                       // whatever the prey had in its own mouth is dropped
        this.interrupt(P);
        if (P.state === TASTE || P.state === SWALLOW) this.setState(P, P.gut.length ? DIGEST : SEARCH);
        P.target = 0;
      }
      this.setState(H, TASTE);
      H.target = 0;
      this.count.bite++;
      if (P.alive) { this.count.wbite++; if (P.flee > this.t) this.count.caughtFleeing++; }
      P.heldBy = H.id;
      H.hold = { prey: P.id, token: ++this.tok, t0: this.t, v: null };
      this.askTaste(H);
      this.events.push({ type: 'bite', x: H.hx, y: H.hy, id: H.id, a: this.type[H.words[0]], b: this.type[P.words[0]], live: P.alive });
    }

    // Two worms going for each other come within reach in the same step, so without a rule the one that
    // happens to be stepped first would always win. The one that wants the other more bites first.
    beaten(H, P) {
      if (!P.alive || P.state !== SEARCH || P.target !== H.id || !P.crave || P.heldBy || P.stun > this.t || P.flee > this.t) return false;
      return P.crave.x[this.type[H.words[0]]] > H.crave.x[this.type[P.words[0]]];
    }

    pin(H, F) {  // what is in the mouth sits in front of it, its first word against the lips
      const a = this.heading(H), ca = Math.cos(a), sa = Math.sin(a);
      const L = (this.wlen[this.type[H.words[0]]] + this.wlen[this.type[F.words[0]]]) / 2 + this.p.gap;
      // drawn in over a few steps rather than snapped, so a caught word swings round to line up
      F.xs[0] += (H.xs[0] + ca * L - F.xs[0]) * 0.3; F.ys[0] += (H.ys[0] + sa * L - F.ys[0]) * 0.3;
      const n = F.words.length;
      if (n === 1) { F.ang += wrap(a - F.ang) * 0.25; return; }
      for (let k = 1; k < n; k++) {        // the rest is pulled out straight ahead, bit by bit
        const l = this.link(F, k - 1);
        F.xs[k] += (F.xs[k - 1] + ca * l - F.xs[k]) * 0.1; F.ys[k] += (F.ys[k - 1] + sa * l - F.ys[k]) * 0.1;
      }
      this.drag(F, 1);
    }

    resolve(H, P, v) {
      const p = this.p;
      const ef = clamp(H.E / p.eRef, 0, 1);
      const ev = { x: H.hx, y: H.hy, id: H.id, v, a: this.type[H.words[0]], b: this.type[P.words[0]], live: P.alive };
      const want = 1 / (1 + Math.exp(-(v - lerp(p.acceptStarve, p.acceptSated, ef) - (P.alive ? p.acceptLive : 0)) / p.acceptSoft));
      if (this.rand() >= want) {           // spit it out
        H.avoid.set(P.id, this.t + p.aversion);
        this.release(H); this.setState(H, SEARCH);
        if (P.alive) {
          P.avoid.set(H.id, this.t + p.aversion);
          P.flee = this.t + 1.5 * p.fleeTime; P.fleeTh = this.heading(H) + (this.rand() - 0.5);
        }
        this.count.spit++; ev.type = 'spit'; this.events.push(ev);
        return;
      }
      const live = P.alive;
      if (live && P.gut.length) this.flush(P);
      const m = P.words.length;
      // the meal tears at its weakest joint if that joint is weaker than the pull on it:
      // a living meal pulls with what strength it has, a dead string only parts where it was weak
      let j = -1, bmin = Infinity;
      for (let i = 0; i < m - 1; i++) if (P.bonds[i] < bmin) { bmin = P.bonds[i]; j = i; }
      const pull = live ? p.pull * clamp(P.E / p.eRef, 0, 1) * (0.7 + 0.6 * this.rand()) : this.theta;
      let upto = bmin < pull ? j + 1 : m;
      upto = Math.max(1, Math.min(upto, p.maxLen - H.words.length));
      H.hold = null;
      if (upto < m) {
        const back = this.split(P, upto - 1, 'part');
        if (back.alive) { back.flee = this.t + 2 * p.fleeTime; back.fleeTh = this.heading(H) + (this.rand() - 0.5); back.avoid.set(H.id, this.t + p.aversion); }
      }
      if (live) {
        H.E = Math.min(p.eCap, H.E + P.E);
        P.alive = false; P.state = 0; P.crave = null; P.craveKey = ''; P.avoid = null; P.target = 0;
      }
      P.eaten = true; P.corpse = false; P.hatchAt = undefined;
      H.target = 0; H.turnLeft = 0; H.fed = this.t; H.mealAt = H.words.length;
      H.swallow = { food: P.id, next: this.t, first: true, v, nb: 0 };
      this.setState(H, SWALLOW);
      ev.type = live ? 'kill' : 'eat'; ev.took = upto; ev.of = m;
      this.count[ev.type]++;
      this.events.push(ev);
    }

    gulp(H) {  // one word at a time goes into the gut
      const p = this.p, F = H.swallow && this.chains.get(H.swallow.food);
      if (!F || !F.words.length) { H.swallow = null; this.setState(H, DIGEST); if (!H.gut.length) this.settle(H); return; }
      this.pin(H, F);
      if (this.t < H.swallow.next) return;
      const s = H.swallow, w = F.words.shift(), b = s.first ? s.v : s.nb;
      s.nb = F.bonds.length ? F.bonds.shift() : 0;
      F.xs.shift(); F.ys.shift(); F.pxs.shift(); F.pys.shift();
      H.gut.push({ w, b, s: 0 });
      this.chainOf[w] = H.id;
      H.E = Math.min(p.eCap, H.E + p.gain);
      s.first = false; s.next = this.t + p.swallowT;
      this.events.push({ type: 'gulp', x: H.hx, y: H.hy, id: H.id, a: this.type[w] });
      if (F.words.length) this.refresh(F);
      else { this.chains.delete(F.id); H.swallow = null; this.setState(H, DIGEST); }
    }

    digest(ch, dt) {  // bulges travel down the body and land on the tail
      const g = ch.gut;
      for (const it of g) it.s += this.p.bulgeSpeed * dt;
      while (g.length && g[0].s >= ch.blen) this.land(ch, g.shift());
      if (!g.length && !ch.swallow) this.settle(ch);
    }

    land(H, it) {
      const p = this.p, n = H.words.length;
      const a = n > 1 ? Math.atan2(H.ys[n - 1] - H.ys[n - 2], H.xs[n - 1] - H.xs[n - 2]) : this.readAng(H);
      const L = (this.wlen[this.type[H.words[n - 1]]] + this.wlen[this.type[it.w]]) / 2 + p.gap;
      const x = clamp(H.xs[n - 1] + Math.cos(a) * L, 20, p.W - 20), y = clamp(H.ys[n - 1] + Math.sin(a) * L, 20, p.H - 20);
      H.words.push(it.w); H.bonds.push(it.b);
      H.xs.push(x); H.ys.push(y); H.pxs.push(x); H.pys.push(y);
      this.chainOf[it.w] = H.id;
      H.grew = this.t;
      this.refresh(H);
      this.count.land++;
      this.events.push({ type: 'land', x, y, id: H.id, a: this.type[it.w] });
    }

    settle(H) {  // the meal is on the tail: measure the joints around the join again, and want anew
      this.rejoin(H);
      this.refresh(H);
      if (H.alive) this.needCrave(H);
    }

    flush(H) {  // everything in the gut lands at once
      while (H.gut.length) this.land(H, H.gut.shift());
      this.rejoin(H);
    }

    // The joints a meal changed: the few before the join, whose right side now reaches into
    // the meal, and those in the meal whose left side now reaches back into the eater.
    rejoin(H) {
      for (let i = H.mealAt - 3; i <= H.mealAt + this.KL - 2; i++) this.rescore(H, i);
    }

    tryGrab(H, P, mx, my) {  // the mouth has run into the prey's body instead of its head
      const p = this.p, n = P.words.length;
      let k = -1, bd = Infinity;
      for (let i = 1; i < n; i++) {
        const d = Math.hypot(P.xs[i] - mx, P.ys[i] - my) - 0.3 * this.wlen[this.type[P.words[i]]];
        if (d < p.grabR && d < bd) { bd = d; k = i; }
      }
      if (k < 0) return;
      H.grabCool = this.t + p.grabCool;
      if (P.gut.length) this.flush(P);
      let j = -1, bmin = Infinity;        // the weakest joint between the grip and the head
      for (let i = 0; i < k; i++) if (P.bonds[i] < bmin) { bmin = P.bonds[i]; j = i; }
      const pull = p.pull * clamp(P.E / p.eRef, 0, 1) * (0.7 + 0.6 * this.rand());
      const ev = { x: mx, y: my, id: H.id, prey: P.id };
      if (bmin < pull) {
        const back = this.split(P, j, 'tear');
        P.flee = this.t + p.fleeTime; P.fleeTh = P.th;
        H.stun = this.t + p.tearPause;     // left holding the tail for a moment
        if (back.alive) { back.flee = this.t + p.fleeTime; back.fleeTh = P.th + Math.PI + (this.rand() - 0.5); back.avoid.set(H.id, this.t + p.letGo); }
        ev.type = 'tear'; ev.left = back.words.length;
      } else {
        P.stun = this.t + p.stun;
        this.count.grab++; ev.type = 'grab';
      }
      this.events.push(ev);
    }

    // The bond after word j gives way. `ch` keeps the words up to j; the rest is a new
    // string, which is alive if it begins with a head. why: snap, decay, tear or part.
    split(ch, j, why) {
      const p = this.p;
      if (ch.alive && ch.gut.length) this.flush(ch);
      const n = ch.words.length, x = (ch.xs[j] + ch.xs[j + 1]) / 2, y = (ch.ys[j] + ch.ys[j + 1]) / 2;
      const ra = Math.atan2(ch.ys[j + 1] - ch.ys[j], ch.xs[j + 1] - ch.xs[j]);   // the way the text read across the break
      const back = this.newChain(ch.words.slice(j + 1), ch.bonds.slice(j + 1), ch.xs.slice(j + 1), ch.ys.slice(j + 1));
      const m = back.words.length;
      ch.words.length = j + 1; ch.bonds.length = j;
      ch.xs.length = ch.ys.length = ch.pxs.length = ch.pys.length = j + 1;
      if (ch.mealAt > j + 1) ch.mealAt = j + 1;   // a meal still on its way down will land on the new tail
      back.ang = m > 1 ? this.readAng(back) : ra;
      if (j === 0 && !ch.alive) ch.ang = ra;
      this.refresh(ch); this.refresh(back);
      if (ch.hold) this.retaste(ch);       // its ending changed under what it is tasting
      if (ch.heldBy && j + 1 < this.K) { const C = this.chains.get(ch.heldBy); if (C && C.hold) this.retaste(C); }
      this.rescore(ch, j - 1); this.rescore(ch, j - 2);
      for (let i = 0; i < this.KL - 1; i++) this.rescore(back, i);   // what came away has lost what was to its left
      if (this.isCap(back.words[0]) && (ch.alive || m > 1)) {
        let E = p.e0;
        if (ch.alive) { const share = (ch.E * m) / n; ch.E -= share; E = Math.max(share, p.eBirth); }
        this.wake(back, E, 'birth');
      }
      if (ch.alive) this.needCrave(ch);
      else if (ch.corpse && ch.words.length === 1) ch.corpse = false;
      this.count[why]++;
      this.events.push({ type: why, x, y, id: ch.id, born: back.alive });
      return back;
    }

    slow(dt) {  // things that need not be checked every step: breaking, hatching and being lost
      const p = this.p;
      for (const ch of Array.from(this.chains.values())) {
        if (ch.eaten || !this.chains.has(ch.id)) continue;
        const n = ch.words.length;
        if (n === 1) {
          if (ch.alive || ch.heldBy) continue;
          if (!this.isCap(ch.words[0])) {  // a loose word is lost by chance, if words are lost at all
            if (this.turnover && this.rand() < dt / p.looseLife) this.lose(ch);
            continue;
          }
          // a head on its own is an egg
          if (ch.hatchAt === undefined) ch.hatchAt = this.t + lerp(p.hatchMin, p.hatchMax, this.rand());
          else if (this.t >= ch.hatchAt) this.wake(ch, p.e0, 'hatch');
          continue;
        }
        if (ch.heldBy || (ch.alive && (ch.gut.length || ch.state === TASTE || ch.state === SWALLOW))) continue;
        if (!ch.alive && this.turnover && this.rand() < dt / p.looseLife) { this.lose(ch); continue; }   // a dead string is lost by the same chance, whole
        const nu = ch.alive ? p.stressNu : p.decayNu, T = ch.alive ? p.stressT : p.decayT;
        for (let j = 0; j < n - 1; j++) {
          const k = ch.alive && this.isCap(ch.words[j + 1]) ? p.stressCap : 1;
          if (this.rand() < k * nu * Math.exp(-(ch.bonds[j] - this.theta) / T) * dt) { this.split(ch, j, ch.alive ? 'snap' : 'decay'); break; }
        }
      }
    }

    // ---------------------------------------------------------------- reading

    text(ch) { return this.names(ch.words).join(' '); }

    stats() {
      let worms = 0, hunters = 0, wwords = 0, bsum = 0, bn = 0, weak = 0, longest = 0, E = 0;
      let frags = 0, fwords = 0, free = 0, eggs = 0, fb = 0, fbn = 0;
      for (const ch of this.chains.values()) {
        const n = ch.words.length;
        if (ch.alive) {
          worms++; wwords += n; E += ch.E; if (n > longest) longest = n;
          if (ch.carnivory > 0.5) hunters++;
          for (const b of ch.bonds) { bsum += b; bn++; if (b < this.theta) weak++; }
        } else if (n > 1) { frags++; fwords += n; for (const b of ch.bonds) { fb += b; fbn++; } }
        else if (this.isCap(ch.words[0])) eggs++;
        else free++;
      }
      return {
        t: this.t, worms, hunters, wormWords: wwords, meanLen: worms ? wwords / worms : 0, longest,
        meanBond: bn ? bsum / bn : 0, weak: bn ? weak / bn : 0, meanE: worms ? E / worms : 0,
        frags, fragWords: fwords, fragBond: fbn ? fb / fbn : 0, free, eggs,
      };
    }
  }

  return { Tank, headsAfter, beginnings, open, OPENING, DEFAULTS, BEFORE, STATE_NAMES, DIGEST, SEARCH, TASTE, SWALLOW };
});
