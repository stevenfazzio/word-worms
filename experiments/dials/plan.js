// The runs of the dials study: which settings, how far each is turned, and how long the tanks last.
// `node experiments/dials/batch.js --list` prints them.
//
// A run is a list of [minute, settings]: at that minute of the tank's own clock the tank is given
// those settings, as a visitor would by moving a dial while it runs.
const USUAL = require('../../tank_sim.js').DEFAULTS;
const by = (k, vs) => vs.map((v) => [String(v), { [k]: v }]);

// Pickiness moves the four thresholds together: what a worm goes for and what it swallows, hungry and full.
const pickiness = (d) => ({
  biteStarve: USUAL.biteStarve + d, biteSated: USUAL.biteSated + d,
  acceptStarve: USUAL.acceptStarve + d, acceptSated: USUAL.acceptSated + d,
});

// Five levels each, from as low to as high as I thought might be of any use. The usual value is not among them.
const DIALS = {
  pickiness: [-3, -2, -1, 1, 2].map((d) => [String(d), pickiness(d)]),   // usual 0
  gain: by('gain', [2.5, 5, 10, 42, 84]),                                // usual 21
  stressNu: by('stressNu', [0, 0.001, 0.015, 0.05, 0.15]),               // usual 0.005
  sight: by('sight', [40, 75, 250, 400, 600]),                           // usual 150
  looseLife: by('looseLife', [30, 90, 240, 2000, 1e9]),                  // usual 660. 1e9: no word is ever lost (0 would lose them all at once, in a running tank)
  decayNu: by('decayNu', [0.0025, 0.0125, 0.2, 0.8, 3]),                 // usual 0.05
  pull: by('pull', [0, 2, 8, 16, 32]),                                   // usual 4
  acceptLive: by('acceptLive', [-6, -3, 0, 1.5, 6]),                     // usual -1.2
};

const MINUTES = 25, FROM = 10;           // a tank's life, and where its averages start
const BACK = [10, 20, 35];               // turned to an end, turned back, and stopped

const CURVES = Object.entries(DIALS).flatMap(([dial, levels]) => levels.map(([at, params]) => ({
  name: `${dial}_${at}`, dial, at: +at, steps: [[0, params]], minutes: MINUTES })));

const usual = (params) => Object.fromEntries(Object.keys(params).map((k) => [k, USUAL[k]]));
const RETURNS = Object.entries(DIALS).flatMap(([dial, levels]) => [levels[0], levels[levels.length - 1]].map(([at, params]) => ({
  name: `back_${dial}_${at}`, dial, at: +at, steps: [[BACK[0], params], [BACK[1], usual(params)]], minutes: BACK[2] })));

const CONTROL = { name: 'usual', steps: [], minutes: MINUTES };

module.exports = { DIALS, CURVES, RETURNS, CONTROL, MINUTES, FROM, BACK, pickiness };
