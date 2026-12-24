// Two tanks that were tried and are not in tank_sim.js, laid over it in memory. Load it before a
// script that runs the tank:
//
//   VARIANT=perfect node -r ./experiments/smell/variants.js experiments/steering/trial.js perfect before 51
//   VARIANT=floppy node -r ./experiments/smell/variants.js experiments/steering/trial.js floppy before 51 30 '{"speed": 84}'
//
// perfect: worms steer by a nose that cannot be built, which smells only what the worm wants, each
//          string exactly as the model judges it. The most that smell could do at that sight.
// floppy:  a joint has to be two better before it is as stiff, so coherence tells more on speed
//          (`speed` 84 keeps the usual worm as fast as it was).
const { Tank } = require('../../tank_sim.js'), P = Tank.prototype, which = process.env.VARIANT;
if (which === 'floppy') P.stiff = function (b) { return 1 / (1 + Math.exp(-(b - this.theta - 2) / this.p.transSoft)); };
else if (which === 'perfect') {
  const SQ = 300, BAR = 1.2, { stepWorm, stepField } = P;
  let W = null;
  P.stepWorm = function (ch, dt) { W = ch; stepWorm.call(this, ch, dt); W = null; };
  P.stepField = function (dt) {        // strings by coarse square, so that a worm need not go over the whole tank
    stepField.call(this, dt);
    this.squares = new Map();
    for (const Q of this.chains.values()) if (!Q.eaten) { const k = ((Q.hx / SQ) | 0) + ((Q.hy / SQ) | 0) * 99, b = this.squares.get(k); if (b) b.push(Q); else this.squares.set(k, [Q]); }
  };
  P.smellAt = function (a, x, y) {
    if (!W || !W.crave) return 0;
    let s = 0;
    const gx = (x / SQ) | 0, gy = (y / SQ) | 0;
    for (let j = gy - 2; j <= gy + 2; j++) for (let i = gx - 2; i <= gx + 2; i++) for (const Q of this.squares.get(i + j * 99) || []) {
      const v = W.crave.x[this.type[Q.words[0]]] - BAR; if (Q === W || Q.eaten || v <= 0) continue;
      const d = Math.hypot(Q.hx - x, Q.hy - y); s += (v * Q.words.length * Math.exp(-d / 200)) / Math.sqrt(d + 20);
    }
    return s;
  };
} else throw new Error('VARIANT is perfect or floppy');
