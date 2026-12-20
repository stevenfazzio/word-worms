// A scene for the intro: a moment of a real tank, and how to start the simulation from it.
// Used by the scripts here to find and record a scene, and by the page to play it. The worms
// are run by the tank as it was when the film was recorded (experiments/old_tank/tank_sim.js);
// a scene only says where everything is at the start and holds the model's answers, so that
// nothing has to wait for the model.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IntroScene = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  // The scene in scene.json was recorded when a worm went by its last three words only, was
  // less fussy, and could not find things by smell; the answers it holds are to what happened
  // then. It is played that way, and a new one is looked for that way, until one is recorded
  // with the tank as it is.
  const AS_RECORDED = {
    span: 0, biteStarve: -1, biteSated: 1,
    diffusion: 2200, vane: 3.5, tumbleUp: 0.704, relScent: 0,
  };

  // Where everything is now. The water is left out: it starts clear, and fills as they swim.
  function snapshot(sim) {
    const out = [];
    for (const ch of sim.chains.values()) if (ch.alive && ch.gut.length) sim.flush(ch);
    for (const ch of sim.chains.values()) {
      if (!ch.words.length) continue;
      const c = { w: ch.words.map((i) => sim.type[i]), x: ch.xs.map(r1), y: ch.ys.map(r1) };
      if (ch.words.length > 1) c.b = ch.bonds.map(r2);
      else c.a = r2(ch.ang);
      if (ch.alive) { c.e = r1(ch.E); c.h = r2(ch.hd); } else if (ch.corpse) c.c = 1;
      out.push(c);
    }
    return out;
  }

  // A tank that starts as the snapshot says. Its chance is the simulation's own generator,
  // written out again here so that where it has got to can be saved.
  function start(Tank, init, widths, chains, seed) {
    class Kept extends Tank {
      get rand() { return this.chance; }
      set rand(_) {
        this.dice = seed | 0;
        this.chance = () => {
          const a = (this.dice = (this.dice + 0x6d2b79f5) | 0);
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }
    }
    const sim = new Kept(Object.assign({}, init, { inst: chains.flatMap((c) => c.w) }), { seed, widths, params: AS_RECORDED });
    sim.chains.clear();
    let i = 0;
    for (const c of chains) {
      const ch = sim.newChain(c.w.map(() => i++), (c.b || []).slice(), c.x.slice(), c.y.slice());
      if (c.a !== undefined) ch.ang = c.a;
      if (c.e !== undefined) {
        sim.wake(ch, c.e, 'birth');
        ch.th = ch.hd = c.h;
      } else if (c.c) ch.corpse = true;
    }
    sim.events.length = 0;
    for (const k in sim.count) sim.count[k] = 0;
    return sim;
  }

  // Everything that can change in a tank between steps, to come back to later. What a worm
  // wants is never changed in place, so it is shared; the answers already given are kept too,
  // as one given before is used a step sooner than one that has to be asked for.
  const PLAIN = ['t', 'tick', 'nextId', 'tok', 'reqId', 'dice'], MAPS = ['tasteCache', 'craveCache', 'craveWait', 'pending'];
  function copyChain(ch) {
    const c = Object.assign({}, ch);
    for (const k in c) if (Array.isArray(c[k])) c[k] = c[k].slice();
    c.gut = ch.gut.map((g) => Object.assign({}, g));
    if (ch.hold) c.hold = Object.assign({}, ch.hold);
    if (ch.swallow) c.swallow = Object.assign({}, ch.swallow);
    if (ch.avoid) c.avoid = new Map(ch.avoid);
    return c;
  }
  const copyChains = (chains) => new Map([...chains].map(([id, ch]) => [id, copyChain(ch)]));
  function save(sim) {
    const s = { chains: copyChains(sim.chains), chainOf: sim.chainOf.slice(), F: sim.F.slice(), out: sim.out.slice(), outLow: sim.outLow.slice() };
    for (const k of PLAIN) s[k] = sim[k];
    for (const k of MAPS) s[k] = new Map(sim[k]);
    return s;
  }
  function restore(sim, s) {
    sim.chains = copyChains(s.chains); sim.chainOf.set(s.chainOf); sim.F.set(s.F);
    for (const k of PLAIN) sim[k] = s[k];
    for (const k of MAPS) sim[k] = new Map(s[k]);
    sim.out = s.out.slice(); sim.outLow = s.outLow.slice(); sim.events = [];
    sim.buckets.clear();
  }

  // Answer what the worms ask from a table, at once; what is not in it stays unanswered.
  function answer(sim, table) {
    for (const r of sim.takeRequests()) {
      const v = r.kind === 'crave' ? table.crave[r.words.join(' ')] : table.taste[r.L.join(' ') + '|' + r.R.join(' ')];
      if (v !== undefined) sim.deliver(r.id, v); else table.missed = (table.missed || 0) + 1;
    }
  }

  // Cravings are kept as one byte a word: tenths, from -12.8 to 12.7.
  const pack = (x) => Int8Array.from(x, (v) => Math.max(-128, Math.min(127, Math.round(v * 10))));
  const unpack = (q) => Float32Array.from(q, (v) => v / 10);

  // Words the tank does not hold but the scene needs: { word, like, width }, where `like` is the
  // same word in other punctuation. A word smells by its first token, so the two smell the same.
  function extend(init, extra) {
    const at = extra.map((e) => init.vocab.indexOf(e.like));
    return Object.assign({}, init, {
      vocab: init.vocab.concat(extra.map((e) => e.word)), fam: Array.from(init.fam).concat(at.map((i) => init.fam[i])),
      scent: init.scent.concat(at.map((i) => init.scent[i])), at,
    });
  }
  const stretch = (x, at) => Array.from(x).concat(at.map((i) => x[i]));

  // Node only: the tank the film was recorded on, running on steady.js
  function steadySim() {
    const fs = require('fs'), path = require('path'), m = { exports: {} };
    new Function('module', 'Math', fs.readFileSync(path.join(__dirname, '../old_tank/tank_sim.js'), 'utf8'))(m, require('./steady.js'));
    return m.exports;
  }

  return { snapshot, start, save, restore, answer, pack, unpack, extend, stretch, steadySim, AS_RECORDED };
});
