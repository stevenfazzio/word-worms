// The changes to the tank that README.md plans, each as the settings it overrides.
//
//   node experiments/settings/changes.js        # list them
//
// A name is a setting, or a group moved together, and which way it goes: _low, _high
// or _off. Changes to one thing share all of the name before the last underscore.
const { DEFAULTS } = require('../old_tank/tank_sim.js');

// The tank these runs were made on, before its nose was repaired and its worms made fussier
// (smell.md). Every run starts from these, so that new ones can stand beside the old. To study
// the tank as it is now, empty this and cache/settings.
const AS_MEASURED = { biteStarve: -1, biteSated: 1, diffusion: 2200, vane: 3.5, tumbleUp: 0.704, relScent: 0 };
const D = { ...DEFAULTS, ...AS_MEASURED };

const list = [];
const add = (name, way, params) => list.push({ name: `${name}_${way}`, setting: name, way, params });
const times = (keys, k) => Object.fromEntries(keys.map((s) => [s, D[s] * k]));
const halfAndDouble = (name, keys = [name]) => { add(name, 'low', times(keys, 0.5)); add(name, 'high', times(keys, 2)); };

// settings that stand alone
for (const s of [
  'gain', 'meta0', 'meta1', 'e0', 'eBirth', 'eCap',
  'nearR', 'biteR', 'grabR', 'chaseMax', 'chaseAvoid', 'spitAvoid',
  'acceptSoft', 'pull', 'stun',
  'decayNu', 'stressNu', 'stressCap', 'transSoft',
  'fearThr', 'wantLunge', 'wDecay', 'fleeTurn', 'fleeTime', 'calm',
  'emitFrag', 'cEps', 'diffusion', 'decay', 'vane', 'tumbleUp', 'tumbleDown',
  'speed', 'speedMin', 'turnMax', 'wander', 'flow',
]) halfAndDouble(s);

// groups moved together
halfAndDouble('nose', ['noseOff', 'noseAngle']);
halfAndDouble('hatch', ['hatchMin', 'hatchMax']);
halfAndDouble('look', ['sweepAmp', 'sweepHz', 'limp', 'stiffen', 'brown', 'gap']);
add('area', 'low', times(['W', 'H'], Math.SQRT1_2));
add('area', 'high', times(['W', 'H'], Math.SQRT2));
add('mealTime', 'low', { swallowT: D.swallowT / 2, bulgeSpeed: D.bulgeSpeed * 2 });
add('mealTime', 'high', { swallowT: D.swallowT * 2, bulgeSpeed: D.bulgeSpeed / 2 });
const waits = ['tasteMin', 'digestMin', 'grabCool', 'tearPause'];
add('pauses', 'low', { ...times(waits, 0.5), ...times(['tasteSpeed', 'heldSpeed'], 2), digestSpeed: 1 });
add('pauses', 'high', { ...times(waits, 2), ...times(['tasteSpeed', 'heldSpeed', 'digestSpeed'], 0.5) });

// speeds of hunter and prey: both, then the prey's alone
add('chaseAndFlee', 'low', times(['chaseBoost', 'fleeBoost'], 0.75));
add('chaseAndFlee', 'high', times(['chaseBoost', 'fleeBoost'], 1.25));
add('fleeBoost', 'low', { fleeBoost: 1.2 });
add('fleeBoost', 'high', { fleeBoost: 1.8 });

// bonuses on the bond and craving scales, where doubling means nothing
add('liveBonus', 'low', { liveBonus: 0 });
add('liveBonus', 'high', { liveBonus: 2 });
add('grazeBonus', 'low', { grazeBonus: -2 });
add('grazeBonus', 'high', { grazeBonus: 0 });
add('acceptLive', 'low', { acceptLive: -2.4 });
add('acceptLive', 'high', { acceptLive: 0 });

// thresholds that hunger moves: the level, then the gap between starving and full, turned
// about a typical worm (53.5 energy of the 60 that counts as full) so that its own stays put
const TYPICAL = 53.5 / 60;
for (const [name, starve, sated, shift] of [['bite', 'biteStarve', 'biteSated', 1], ['accept', 'acceptStarve', 'acceptSated', 0.7]]) {
  const gap = D[sated] - D[starve], there = D[starve] + gap * TYPICAL;
  add(name, 'low', { [starve]: D[starve] - shift, [sated]: D[sated] - shift });
  add(name, 'high', { [starve]: D[starve] + shift, [sated]: D[sated] + shift });
  for (const [way, k] of [['low', 0.5], ['high', 1.5]])
    add(`${name}Hunger`, way, { [starve]: there - k * gap * TYPICAL, [sated]: there + k * gap * (1 - TYPICAL) });
}

// how sharply joints are sorted by their bond, the rate reset so that about as many break
add('decayT', 'low', { decayT: 1, decayNu: 0.161 });
add('decayT', 'high', { decayT: 4, decayNu: 0.0196 });
add('stressT', 'low', { stressT: 0.75, stressNu: 0.006 });
add('stressT', 'high', { stressT: 3, stressNu: 0.00228 });

// wanting cannot spread any faster at this step length, so there the step is halved too
add('wDiffusion', 'low', times(['wDiffusion'], 0.5));
add('wDiffusion', 'high', { wDiffusion: D.wDiffusion * 2, dt: D.dt / 2 });

// switched off
add('smell', 'off', { emitWorm: 0, emitFrag: 0 });
add('fearThr', 'off', { fearThr: 1e9 });
add('pull', 'off', { pull: 0 });

// a check on the arithmetic: this should change nothing
add('dt', 'low', { dt: D.dt / 2 });

for (const c of list) for (const k of Object.keys(c.params)) if (!(k in D)) throw new Error(`${c.name}: no setting called ${k}`);
module.exports = list;
module.exports.AS_MEASURED = AS_MEASURED;

if (require.main === module) {
  for (const c of list) console.log(c.name.padEnd(20), JSON.stringify(c.params));
  console.log(`${list.length} changes`);
}
