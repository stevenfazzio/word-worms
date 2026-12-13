// The worm tank: a spatial artificial-life simulation whose matter is words.
//
// Everything is a chain of words. A dead chain is food: it drifts. A living chain
// is a worm: its mouth is its LAST word, its tail tip its FIRST. A worm wants what
// would come next after its last words, so mouth, nose and craving are at one end,
// and a bond forms exactly where two bodies touch: mouth on tail tip.
//
//   scent   every chain leaks the scent of its first word from its tail tip into a
//           field of a few channels, which spreads and fades. A worm reads that
//           field through its own craving and has only reflexes: keep going while
//           the smell improves, turn when it fades, curve toward the stronger side.
//           Within a body length it can tell things apart and goes for the best.
//   taste   on contact the worm holds on while the language model scores the bond
//           (asked of the server; see takeRequests / deliver), then swallows or spits.
//   pull    a living prey pulls back. The chain snaps at its weakest link if that
//           link is weaker than the pull: the prey escapes whole, or loses its tail,
//           or (if nothing gives) is absorbed and its head leads the merged worm.
//   body    a weak joint is floppy: it passes on little of the swimming wave, so
//           everything behind it is dragged, and the worm is slower.
//   hunger  swimming costs energy, more for a longer body. A hungry worm is less
//           picky. A starved worm dies, and dead matter comes apart weakest joint
//           first. A sentence opener left on its own hatches into a new worm.
//
// No DOM here: the page (tank.html) and the headless runner (tank_headless.js)
// both drive this file.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TankSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULTS = {
    W: 6400, H: 4400, cell: 40, dt: 1 / 30,
    base: 17, gap: 7,                    // font px; the page supplies measured word widths
    // swimming
    speed: 70, speedMin: 16, chaseBoost: 1.5, turnMax: 3.2,
    sweepAmp: 0.36, sweepHz: 1.1, wander: 0.45, limp: 22, stiffen: 0.04,
    heldSpeed: 0.3, tasteSpeed: 0.2, digestSpeed: 0.6, fleeBoost: 1.6, fleeTime: 2.5,
    // scent field
    diffusion: 2200, decay: 0.09,
    emitWorm: 1.0, emitFrag: 0.5, emitDead: 0,   // worms leave trails; dead bodies smell fainter; loose words not at all
    noseOff: 45, noseAngle: 0.6, vane: 3.5, cEps: 0.02,
    tumble: 0.22, tumbleUp: 3.2, tumbleDown: 0.35,
    // close range
    nearR: 150, biteR: 14, chaseMax: 7, chaseAvoid: 8, spitAvoid: 25,
    biteStarve: -1.0, biteSated: 1.0,   // scent needed to go for something, by hunger
    // taste and pull
    tasteMin: 0.5, tasteTimeout: 10, digestMin: 0.5,
    acceptStarve: -1.5, acceptSated: 0.8, acceptSoft: 0.5,
    pull: 1.8, liveBonus: 1.0,           // worms smell stronger than dead matter

    // energy
    e0: 50, eRef: 60, eCap: 110, gain: 14, meta0: 0.3, meta1: 0.03,
    // breaking: rate = nu * exp(-(bond - theta) / T) per second
    decayNu: 0.05, decayT: 2.0, stressNu: 0.005, stressT: 1.5,
    transSoft: 1.2,                      // how sharply a joint's stiffness follows its bond
    // life
    hatchMin: 4, hatchMax: 14, startSpread: 25, maxLen: 36,
    // water
    brown: 5, flow: 5,
  };

  const DIGEST = 1, HUNT = 2, CHASE = 3, TASTE = 4;
  const STATE_NAMES = ['dead', 'digesting', 'hunting', 'chasing', 'tasting'];
  const TAU = Math.PI * 2;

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

  class Tank {
    constructor(init, opts) {
      opts = opts || {};
      const p = (this.p = Object.assign({}, DEFAULTS, opts.params || {}));
      const m = (this.meta = init.meta);
      this.K = m.k; this.theta = m.theta; this.real = m.real;
      this.vocab = init.vocab;
      this.type = Int32Array.from(init.inst);
      this.opener = Uint8Array.from(init.opener);
      this.N = this.type.length; this.V = this.vocab.length; this.D = m.channels;
      // what each word leaks: its scent channels, and (for drawing only) a dye of its colour
      const cols = opts.colors;
      this.C = this.D + (cols ? 3 : 0);
      this.emit = new Float32Array(this.V * this.C);
      for (let w = 0; w < this.V; w++) {
        for (let c = 0; c < this.D; c++) this.emit[w * this.C + c] = init.scent[w][c];
        if (cols) for (let c = 0; c < 3; c++) this.emit[w * this.C + this.D + c] = cols[w][c];
      }
      this.wlen = new Float32Array(this.V);
      for (let w = 0; w < this.V; w++)
        this.wlen[w] = opts.widths ? opts.widths[w] : this.vocab[w].length * p.base * 0.5 + 2;
      this.rand = mulberry32(opts.seed === undefined ? 1 : opts.seed);
      this.gw = Math.ceil(p.W / p.cell); this.gh = Math.ceil(p.H / p.cell);
      this.F = new Float32Array(this.gw * this.gh * this.C);
      this.F2 = new Float32Array(this.F.length);
      this.chains = new Map(); this.chainOf = new Int32Array(this.N);
      this.nextId = 0; this.tok = 0; this.reqId = 0; this.t = 0; this.tick = 0;
      this.out = []; this.outLow = []; this.pending = new Map(); this.events = [];
      this.tasteCache = new Map(); this.craveCache = new Map(); this.craveWait = new Map();
      this.count = { hatch: 0, bite: 0, wbite: 0, eat: 0, fuse: 0, tear: 0, spit: 0, escape: 0, giveup: 0, lost: 0, decay: 0, snap: 0, death: 0 };
      this.stateTime = [0, 0, 0, 0, 0, 0];  // seconds worms spent: -, digesting, hunting, chasing, tasting, held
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
        if (this.opener[i]) ch.hatchAt = this.rand() * p.startSpread;
      }
    }

    gauss() {
      const u = 1 - this.rand(), v = this.rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
    }

    // ------------------------------------------------------------------ chains

    newChain(words, bonds, xs, ys) {
      const ch = {
        id: ++this.nextId, words, bonds, xs, ys, pxs: xs.slice(), pys: ys.slice(),
        alive: false, state: 0, ts: 0, ang: this.rand() * TAU, spin: (this.rand() - 0.5) * 0.3,
        heldBy: 0, hold: null, hatchAt: undefined, tx: 0, ty: 0,
        th: 0, hd: 0, phase: 0, E: 0, crave: null, craveKey: '', target: 0, turnLeft: 0,
        c0: 0, slope: 0, flee: 0, fleeTh: 0, avoid: null, born: this.t, fed: this.t,
        trans: [1], phi: 1,
      };
      this.chains.set(ch.id, ch);
      for (const w of words) this.chainOf[w] = ch.id;
      this.refresh(ch);
      return ch;
    }

    link(ch, k) {  // distance between the centres of word k and word k+1
      return (this.wlen[this.type[ch.words[k]]] + this.wlen[this.type[ch.words[k + 1]]]) / 2 + this.p.gap;
    }

    headAng(ch) {
      const n = ch.words.length;
      return n > 1 ? Math.atan2(ch.ys[n - 1] - ch.ys[n - 2], ch.xs[n - 1] - ch.xs[n - 2]) : ch.ang;
    }

    tailAng(ch) {
      return ch.words.length > 1 ? Math.atan2(ch.ys[1] - ch.ys[0], ch.xs[1] - ch.xs[0]) : ch.ang;
    }

    stiff(b) { return 1 / (1 + Math.exp(-(b - this.theta) / this.p.transSoft)); }

    refresh(ch) {
      // how much of the swimming wave reaches each word, counting back from the head
      const n = ch.words.length, tr = new Array(n);
      let t = 1, sum = 0;
      for (let k = n - 1; k >= 0; k--) {
        tr[k] = t; sum += t;
        if (k > 0) t *= this.stiff(ch.bonds[k - 1]);
      }
      ch.trans = tr; ch.phi = sum / n;
    }

    wake(ch) {
      const p = this.p;
      ch.alive = true; ch.E = p.e0; ch.th = ch.ang; ch.phase = this.rand() * TAU;
      ch.avoid = new Map(); ch.born = this.t; ch.fed = this.t; ch.hatchAt = undefined;
      this.setState(ch, DIGEST);
      this.needCrave(ch);
      this.count.hatch++;
      this.events.push({ type: 'hatch', x: ch.xs[0], y: ch.ys[0], id: ch.id, a: this.type[ch.words[0]] });
    }

    setState(ch, s) { ch.state = s; ch.ts = 0; }

    die(ch) {
      const n = ch.words.length;
      if (ch.hold) this.release(ch);
      ch.ang = this.headAng(ch);
      ch.alive = false; ch.state = 0; ch.crave = null; ch.target = 0; ch.avoid = null; ch.hatchAt = undefined;
      this.count.death++;
      this.events.push({ type: 'death', x: ch.xs[n - 1], y: ch.ys[n - 1], id: ch.id, n });
    }

    release(H) {
      const P = this.chains.get(H.hold.prey);
      if (P && P.heldBy === H.id) P.heldBy = 0;
      H.hold = null;
    }

    // ------------------------------------------------------------- the server

    request(body, ctx, low) {
      const id = ++this.reqId;
      body.id = id;
      (low ? this.outLow : this.out).push(body);
      this.pending.set(id, ctx);
    }

    // What to ask the server now. Cravings and tastes a worm is waiting on always go;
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
      const rq = this.pending.get(id);
      if (!rq) return;
      this.pending.delete(id);
      if (rq.t === 'crave') {
        const cr = { a: Float32Array.from(res.a), x: Float32Array.from(res.x) };
        if (this.craveCache.size > 3000) this.craveCache.clear();
        this.craveCache.set(rq.key, cr);
        for (const cid of this.craveWait.get(rq.key) || []) {
          const ch = this.chains.get(cid);
          if (ch && ch.alive && ch.craveKey === rq.key) ch.crave = cr;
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
      const ids = ch.words.slice(-this.K), key = this.tkey(ids);
      if (key === ch.craveKey && ch.crave) return;
      ch.craveKey = key;
      ch.crave = this.craveCache.get(key) || null;
      if (ch.crave) return;
      const w = this.craveWait.get(key);
      if (w) { w.push(ch.id); return; }
      this.craveWait.set(key, [ch.id]);
      this.request({ kind: 'crave', words: this.names(ids) }, { t: 'crave', key });
    }

    askTaste(H) {
      const P = this.chains.get(H.hold.prey);
      const L = H.words.slice(-this.K), R = P.words.slice(0, this.K);
      const key = this.tkey(L) + '|' + this.tkey(R);
      const c = this.tasteCache.get(key);
      if (c !== undefined) { H.hold.v = c; return; }
      this.request({ kind: 'taste', L: this.names(L), R: this.names(R) }, { t: 'hold', id: H.id, token: H.hold.token, key });
    }

    retaste(H) { H.hold.token = ++this.tok; H.hold.v = null; this.askTaste(H); }

    jointKey(ch, i) {
      const L = ch.words.slice(Math.max(0, i - this.K + 1), i + 1), R = ch.words.slice(i + 1, i + 1 + this.K);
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

    // ---------------------------------------------------------------- scent

    stepField(dt) {
      const p = this.p, D = this.C, gw = this.gw, gh = this.gh, F = this.F, S = this.emit;
      for (const ch of this.chains.values()) {
        const q = (ch.alive ? p.emitWorm : ch.words.length > 1 ? p.emitFrag : p.emitDead) * dt;
        if (q === 0) continue;
        const gx = clamp((ch.tx / p.cell) | 0, 0, gw - 1), gy = clamp((ch.ty / p.cell) | 0, 0, gh - 1);
        const o = (gy * gw + gx) * D, s = this.type[ch.words[0]] * D;
        for (let c = 0; c < D; c++) F[o + c] += S[s + c] * q;
      }
      const a = (p.diffusion * dt) / (p.cell * p.cell), keep = 1 - p.decay * dt, G = this.F2, row = gw * D;
      for (let y = 0; y < gh; y++) {
        const up = y > 0 ? -row : 0, dn = y < gh - 1 ? row : 0;
        for (let x = 0; x < gw; x++) {
          const o = (y * gw + x) * D, lf = x > 0 ? -D : 0, rt = x < gw - 1 ? D : 0;
          for (let c = 0; c < D; c++) {
            const i = o + c, v = F[i];
            G[i] = (v + a * (F[i + lf] + F[i + rt] + F[i + up] + F[i + dn] - 4 * v)) * keep;
          }
        }
      }
      this.F = G; this.F2 = F;
    }

    smellAt(a, x, y) {  // the field at a point, as a worm with craving `a` perceives it
      const p = this.p, D = this.D, C = this.C, gw = this.gw, gh = this.gh, F = this.F;
      const fx = clamp(x / p.cell - 0.5, 0, gw - 1.001), fy = clamp(y / p.cell - 0.5, 0, gh - 1.001);
      const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0;
      const o = (y0 * gw + x0) * C, r = C, d = gw * C;
      let s = 0;
      for (let c = 0; c < D; c++) {
        const i = o + c;
        s += a[c] * ((F[i] * (1 - u) + F[i + r] * u) * (1 - v) + (F[i + d] * (1 - u) + F[i + d + r] * u) * v);
      }
      return s;
    }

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
        const a = this.tailAng(ch), half = this.wlen[this.type[ch.words[0]]] / 2;
        ch.tx = ch.xs[0] - Math.cos(a) * half; ch.ty = ch.ys[0] - Math.sin(a) * half;
        const key = ((ch.tx / p.nearR) | 0) + ((ch.ty / p.nearR) | 0) * 4096;
        const b = this.buckets.get(key);
        if (b) b.push(ch); else this.buckets.set(key, [ch]);
        if (ch.alive) worms.push(ch);
      }
      this.stepField(dt);
      for (const ch of worms) if (ch.alive) this.stepWorm(ch, dt);
      for (const ch of this.chains.values()) if (!ch.alive) this.drift(ch, dt);
      for (const H of worms) {
        if (!H.alive || H.state !== TASTE || !H.hold) continue;
        const P = this.chains.get(H.hold.prey);
        if (!P) { H.hold = null; this.setState(H, HUNT); continue; }
        this.pin(H, P);
        const held = this.t - H.hold.t0;
        if (H.hold.v !== null && held >= p.tasteMin) this.resolve(H, P, H.hold.v);
        else if (held > p.tasteTimeout) { H.avoid.set(P.id, this.t + p.chaseAvoid); this.release(H); this.setState(H, HUNT); }
      }
      if (this.tick % 10 === 0) this.slow(dt * 10);
    }

    mouth(ch) {
      const n = ch.words.length, a = ch.alive && n === 1 ? ch.hd : this.headAng(ch);
      const r = this.wlen[this.type[ch.words[n - 1]]] / 2 + 3;
      this.mx = ch.xs[n - 1] + Math.cos(a) * r; this.my = ch.ys[n - 1] + Math.sin(a) * r;
    }

    stepWorm(ch, dt) {
      const p = this.p, n = ch.words.length;
      ch.ts += dt;
      ch.E -= (p.meta0 + p.meta1 * n) * dt;
      if (ch.E <= 0) { this.die(ch); return; }
      const ef = clamp(ch.E / p.eRef, 0, 1);
      let mul = 1, sweep = 1;
      this.stateTime[ch.heldBy ? 5 : ch.state] += dt;
      if (ch.state === HUNT && !ch.crave) this.setState(ch, DIGEST);  // its ending changed: wait for the new craving
      this.mouth(ch);
      const mx = this.mx, my = this.my;

      if (ch.heldBy) {                     // caught by the tail: thrash
        mul = p.heldSpeed;
        ch.th += this.gauss() * 2.2 * Math.sqrt(dt);
      } else if (ch.flee > this.t) {
        mul = p.fleeBoost;
        ch.th += clamp(wrap(ch.fleeTh - ch.th), -p.turnMax * dt, p.turnMax * dt);
      } else if (ch.state === DIGEST) {
        mul = p.digestSpeed;
        ch.th += p.wander * this.gauss() * Math.sqrt(dt);
        if (ch.ts >= p.digestMin && ch.crave) this.setState(ch, HUNT);
      } else if (ch.state === HUNT) {
        const a = ch.crave.a;
        const c = this.smellAt(a, mx, my);
        ch.slope += ((c - ch.c0) / dt - ch.slope) * Math.min(1, dt * 3);
        ch.c0 = c;
        const cl = this.smellAt(a, mx + p.noseOff * Math.cos(ch.th + p.noseAngle), my + p.noseOff * Math.sin(ch.th + p.noseAngle));
        const cr = this.smellAt(a, mx + p.noseOff * Math.cos(ch.th - p.noseAngle), my + p.noseOff * Math.sin(ch.th - p.noseAngle));
        ch.th += p.vane * ((cl - cr) / (Math.abs(cl) + Math.abs(cr) + p.cEps)) * dt;
        if (ch.turnLeft === 0 && this.rand() < p.tumble * (ch.slope < 0 ? p.tumbleUp : p.tumbleDown) * dt)
          ch.turnLeft = (this.rand() < 0.5 ? -1 : 1) * (1 + 1.6 * this.rand());
        if (ch.turnLeft !== 0) {
          const s = clamp(ch.turnLeft, -p.turnMax * dt, p.turnMax * dt);
          ch.th += s; ch.turnLeft -= s;
          if (Math.abs(ch.turnLeft) < 1e-3) ch.turnLeft = 0;
        }
        ch.th += p.wander * this.gauss() * Math.sqrt(dt);
        if ((this.tick + ch.id) % 3 === 0) {
          const prey = this.sniff(ch, ef, mx, my);
          if (prey) { ch.target = prey.id; this.setState(ch, CHASE); }
        }
      } else if (ch.state === CHASE) {
        const P = this.chains.get(ch.target);
        const lost = !P || P.heldBy || P.state === TASTE || n + P.words.length > p.maxLen;
        if (lost || ch.ts > p.chaseMax) {
          if (!lost) ch.avoid.set(P.id, this.t + p.chaseAvoid);
          this.count[lost ? 'lost' : 'giveup']++;
          ch.target = 0; this.setState(ch, HUNT);
        } else {
          const dx = P.tx - mx, dy = P.ty - my, d = Math.hypot(dx, dy);
          if (d < p.biteR) this.latch(ch, P);
          else if (d > p.nearR * 2.2) { ch.target = 0; this.setState(ch, HUNT); }
          else {
            const tm = p.turnMax * (d < 60 ? 2.6 : 1.3) * dt;
            ch.th += clamp(wrap(Math.atan2(dy, dx) - ch.th), -tm, tm);
            mul = p.chaseBoost * (d < 50 ? Math.max(0.4, d / 50) : 1);
            sweep = d < 70 ? 0.2 : 0.7;
          }
        }
      }
      if (ch.state === TASTE) { mul = p.tasteSpeed; sweep = 0.3; }

      const v = (p.speedMin + (p.speed - p.speedMin) * ch.phi) * mul;
      ch.phase += TAU * p.sweepHz * dt * (0.4 + 0.6 * Math.min(1, mul));
      ch.hd = ch.th + p.sweepAmp * sweep * Math.sin(ch.phase);
      let x = ch.xs[n - 1] + Math.cos(ch.hd) * v * dt, y = ch.ys[n - 1] + Math.sin(ch.hd) * v * dt;
      const wall = 130, k = 2.5 * dt;      // turn back from the glass
      if (x < wall) ch.th += wrap(0 - ch.th) * k;
      else if (x > p.W - wall) ch.th += wrap(Math.PI - ch.th) * k;
      if (y < wall) ch.th += wrap(Math.PI / 2 - ch.th) * k;
      else if (y > p.H - wall) ch.th += wrap(-Math.PI / 2 - ch.th) * k;
      ch.xs[n - 1] = clamp(x, 20, p.W - 20); ch.ys[n - 1] = clamp(y, 20, p.H - 20);
      if (n === 1) ch.ang = ch.hd;
      this.follow(ch, dt);
    }

    follow(ch, dt) {  // the body trails the head; limp parts wander, stiff parts resist kinks
      const p = this.p, n = ch.words.length, xs = ch.xs, ys = ch.ys, sq = Math.sqrt(dt);
      for (let k = n - 2; k >= 0; k--) {
        const ax = xs[k + 1], ay = ys[k + 1], loose = 1 - ch.trans[k];
        let dx = xs[k] + this.gauss() * p.limp * loose * sq - ax, dy = ys[k] + this.gauss() * p.limp * loose * sq - ay;
        let d = Math.hypot(dx, dy) || 1e-6;
        dx /= d; dy /= d;
        if (k + 2 < n) {
          let sx = ax - xs[k + 2], sy = ay - ys[k + 2];
          const sd = Math.hypot(sx, sy) || 1e-6, beta = p.stiffen * ch.trans[k];
          dx += (sx / sd - dx) * beta; dy += (sy / sd - dy) * beta;
          d = Math.hypot(dx, dy) || 1e-6; dx /= d; dy /= d;
        }
        const L = this.link(ch, k);
        xs[k] = ax + dx * L; ys[k] = ay + dy * L;
      }
    }

    drag(ch, from) {  // re-space a body starting from its tail end (used when the tail is held)
      const xs = ch.xs, ys = ch.ys, n = ch.words.length;
      for (let k = from; k < n; k++) {
        let dx = xs[k] - xs[k - 1], dy = ys[k] - ys[k - 1];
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
      if (n === 1) { ch.ang += ch.spin * dt; return; }
      if (this.tick & 1) this.drag(ch, 1);
      else for (let k = n - 2; k >= 0; k--) {
        let dx = xs[k] - xs[k + 1], dy = ys[k] - ys[k + 1];
        const d = Math.hypot(dx, dy) || 1e-6, L = this.link(ch, k);
        xs[k] = xs[k + 1] + (dx / d) * L; ys[k] = ys[k + 1] + (dy / d) * L;
      }
    }

    sniff(ch, ef, mx, my) {  // at close range a worm tells things apart: go for the best
      const p = this.p, x = ch.crave.x, n = ch.words.length, R2 = p.nearR * p.nearR;
      let best = null, bs = lerp(p.biteStarve, p.biteSated, ef);
      const bx = (mx / p.nearR) | 0, by = (my / p.nearR) | 0;
      for (let j = by - 1; j <= by + 1; j++)
        for (let i = bx - 1; i <= bx + 1; i++) {
          const b = this.buckets.get(i + j * 4096);
          if (!b) continue;
          for (const P of b) {
            if (P === ch || P.heldBy || P.state === TASTE || n + P.words.length > p.maxLen) continue;
            if (!this.chains.has(P.id)) continue;
            const until = ch.avoid.get(P.id);
            if (until !== undefined) { if (until > this.t) continue; ch.avoid.delete(P.id); }
            const d2 = (P.tx - mx) * (P.tx - mx) + (P.ty - my) * (P.ty - my);
            if (d2 > R2) continue;
            const s = x[this.type[P.words[0]]] + (P.alive ? p.liveBonus : 0) - 0.5 * Math.sqrt(d2) / p.nearR;
            if (s > bs) { bs = s; best = P; }
          }
        }
      return best;
    }

    latch(H, P) {
      this.setState(H, TASTE);
      H.target = 0;
      this.count.bite++;
      if (P.alive) this.count.wbite++;
      P.heldBy = H.id;
      H.hold = { prey: P.id, token: ++this.tok, t0: this.t, v: null };
      this.askTaste(H);
      const n = H.words.length;
      this.events.push({ type: 'bite', x: H.xs[n - 1], y: H.ys[n - 1], id: H.id, a: this.type[H.words[n - 1]], b: this.type[P.words[0]] });
    }

    pin(H, P) {  // the prey's first word sits at the hunter's mouth, in reading order
      const n = H.words.length, a = H.words.length === 1 ? H.hd : this.headAng(H);
      const L = (this.wlen[this.type[H.words[n - 1]]] + this.wlen[this.type[P.words[0]]]) / 2 + this.p.gap;
      // drawn in over a few steps rather than snapped, so a caught word swings round to line up
      P.xs[0] += (H.xs[n - 1] + Math.cos(a) * L - P.xs[0]) * 0.3; P.ys[0] += (H.ys[n - 1] + Math.sin(a) * L - P.ys[0]) * 0.3;
      if (P.words.length === 1) P.ang += wrap(a - P.ang) * 0.25; else this.drag(P, 1);
    }

    resolve(H, P, v) {
      const p = this.p, n = H.words.length, m = P.words.length;
      const ef = clamp(H.E / p.eRef, 0, 1);
      const ev = { x: H.xs[n - 1], y: H.ys[n - 1], id: H.id, v, a: this.type[H.words[n - 1]], b: this.type[P.words[0]] };
      const want = 1 / (1 + Math.exp(-(v - lerp(p.acceptStarve, p.acceptSated, ef)) / p.acceptSoft));
      if (this.rand() >= want) {           // spit it out
        H.avoid.set(P.id, this.t + p.spitAvoid);
        this.release(H); this.setState(H, HUNT);
        this.count.spit++; ev.type = 'spit'; this.events.push(ev);
        return;
      }
      let upto = m;
      if (P.alive) {                       // tug of war: the weakest link gives, if the pull beats it
        const pull = p.pull * clamp(P.E / p.eRef, 0, 1) * (0.7 + 0.6 * this.rand());
        let j = -1, bmin = Infinity;
        for (let i = 0; i < m - 1; i++) if (P.bonds[i] < bmin) { bmin = P.bonds[i]; j = i; }
        if (v < pull && v <= bmin) {
          H.avoid.set(P.id, this.t + p.spitAvoid); P.avoid.set(H.id, this.t + p.spitAvoid);
          P.flee = this.t + p.fleeTime; P.fleeTh = this.headAng(H) + (this.rand() - 0.5);
          this.release(H); this.setState(H, HUNT);
          this.count.escape++; ev.type = 'escape'; this.events.push(ev);
          return;
        }
        if (bmin < pull && bmin < v) upto = j + 1;
      }
      ev.type = upto < m ? 'tear' : P.alive ? 'fuse' : 'eat';
      this.count[ev.type]++;
      this.fuse(H, P, v, upto);
      ev.n = H.words.length; ev.took = upto;
      this.events.push(ev);
    }

    fuse(H, P, v, upto) {
      const p = this.p, m = P.words.length, all = upto >= m, n0 = H.words.length;
      for (let i = 0; i < upto; i++) this.chainOf[P.words[i]] = H.id;
      H.words = H.words.concat(P.words.slice(0, upto));
      H.bonds = H.bonds.concat([v], P.bonds.slice(0, upto - 1));
      H.xs = H.xs.concat(P.xs.slice(0, upto)); H.ys = H.ys.concat(P.ys.slice(0, upto));
      H.pxs = H.xs.slice(); H.pys = H.ys.slice();
      const n = H.words.length;
      if (P.alive && all) { H.E += P.E; H.th = P.th; H.phase = P.phase; }
      else {
        H.E += p.gain * upto;
        H.th = Math.atan2(H.ys[n - 1] - H.ys[n - 2], H.xs[n - 1] - H.xs[n - 2]);
      }
      H.E = Math.min(H.E, p.eCap);
      H.hold = null; H.target = 0; H.turnLeft = 0; H.fed = this.t;
      this.setState(H, DIGEST);
      if (all) this.chains.delete(P.id);
      else {
        P.words = P.words.slice(upto); P.bonds = P.bonds.slice(upto);
        P.xs = P.xs.slice(upto); P.ys = P.ys.slice(upto); P.pxs = P.xs.slice(); P.pys = P.ys.slice();
        P.heldBy = 0; P.E *= (m - upto) / m;
        P.flee = this.t + p.fleeTime; P.fleeTh = P.th;
        P.avoid.set(H.id, this.t + p.spitAvoid); H.avoid.set(P.id, this.t + p.spitAvoid);
        this.rescore(P, 0); this.rescore(P, 1);
        this.refresh(P); this.needCrave(P);
      }
      for (let i = n0 - 3; i <= n0 + 1; i++) this.rescore(H, i);
      this.refresh(H); this.needCrave(H);
    }

    cut(ch, j) {  // the bond after word j gives way
      const n = ch.words.length, x = (ch.xs[j] + ch.xs[j + 1]) / 2, y = (ch.ys[j] + ch.ys[j + 1]) / 2;
      const part = (a, b) => [ch.words.slice(a, b), ch.bonds.slice(a, b - 1), ch.xs.slice(a, b), ch.ys.slice(a, b)];
      const tail = part(0, j + 1), head = part(j + 1, n);
      const set = (c, q) => { c.words = q[0]; c.bonds = q[1]; c.xs = q[2]; c.ys = q[3]; c.pxs = q[2].slice(); c.pys = q[3].slice(); };
      let other;
      if (ch.alive) {                      // the head swims on; what it shed is dead matter
        other = this.newChain(tail[0], tail[1], tail[2], tail[3]);
        set(ch, head);
        if (ch.heldBy) {
          const C = this.chains.get(ch.heldBy);
          ch.heldBy = 0;
          if (C && C.hold) { other.heldBy = C.id; C.hold.prey = other.id; if (j + 1 < this.K) this.retaste(C); }
        }
        this.rescore(other, j - 1); this.rescore(other, j - 2);
        this.rescore(ch, 0); this.rescore(ch, 1);
        this.needCrave(ch);
        if (ch.hold && ch.words.length < this.K) this.retaste(ch);
        this.count.snap++;
      } else {                             // dead matter: the tail part keeps this body, so a grip on it holds
        other = this.newChain(head[0], head[1], head[2], head[3]);
        set(ch, tail);
        ch.hatchAt = undefined;
        if (ch.heldBy && j + 1 < this.K) { const C = this.chains.get(ch.heldBy); if (C && C.hold) this.retaste(C); }
        this.rescore(ch, j - 1); this.rescore(ch, j - 2);
        this.rescore(other, 0); this.rescore(other, 1);
        this.count.decay++;
      }
      other.ang = this.headAng(other);
      this.refresh(ch); this.refresh(other);
      this.events.push({ type: ch.alive ? 'snap' : 'decay', x, y, id: ch.id });
    }

    slow(dt) {  // things that need not be checked every step: breaking and hatching
      const p = this.p;
      for (const ch of Array.from(this.chains.values())) {
        const n = ch.words.length;
        if (n === 1) {
          if (ch.alive || ch.heldBy || !this.opener[ch.words[0]]) continue;
          if (ch.hatchAt === undefined) ch.hatchAt = this.t + lerp(p.hatchMin, p.hatchMax, this.rand());
          else if (this.t >= ch.hatchAt) this.wake(ch);
          continue;
        }
        const nu = ch.alive ? p.stressNu : p.decayNu, T = ch.alive ? p.stressT : p.decayT;
        for (let j = 0; j < n - 1; j++)
          if (this.rand() < nu * Math.exp(-(ch.bonds[j] - this.theta) / T) * dt) { this.cut(ch, j); break; }
      }
    }

    // ---------------------------------------------------------------- reading

    text(ch) { return this.names(ch.words).join(' '); }

    stats() {
      let worms = 0, wwords = 0, bsum = 0, bn = 0, weak = 0, longest = 0, E = 0, frags = 0, fwords = 0, free = 0, fb = 0, fbn = 0;
      for (const ch of this.chains.values()) {
        const n = ch.words.length;
        if (ch.alive) {
          worms++; wwords += n; E += ch.E; if (n > longest) longest = n;
          for (const b of ch.bonds) { bsum += b; bn++; if (b < this.theta) weak++; }
        } else if (n > 1) { frags++; fwords += n; for (const b of ch.bonds) { fb += b; fbn++; } }
        else free++;
      }
      return {
        t: this.t, worms, wormWords: wwords, meanLen: worms ? wwords / worms : 0, longest,
        meanBond: bn ? bsum / bn : 0, weak: bn ? weak / bn : 0, meanE: worms ? E / worms : 0,
        frags, fragWords: fwords, fragBond: fbn ? fb / fbn : 0, free,
      };
    }
  }

  return { Tank, DEFAULTS, STATE_NAMES, DIGEST, HUNT, CHASE, TASTE };
});
