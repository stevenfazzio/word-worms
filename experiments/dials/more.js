// The second round of the dials study: dials turned together, and another book.
// `node experiments/dials/batch.js --study more --list` prints the runs.
//
// The ends here are those of the ranges the first round left (README.md), not of the levels it tried.
const { pickiness } = require('./plan.js');
const USUAL = require('../../tank_sim.js').DEFAULTS;

const ENDS = {                           // [low, high]: how each is written in a run's name, and its settings
  pickiness: [[-2, pickiness(-2)], [1, pickiness(1)]],
  gain: [[2.5, { gain: 2.5 }], [84, { gain: 84 }]],
  stressNu: [[0, { stressNu: 0 }], [0.15, { stressNu: 0.15 }]],
  sight: [[40, { sight: 40 }], [600, { sight: 600 }]],
  decayNu: [[0.0025, { decayNu: 0.0025 }], [3, { decayNu: 3 }]],
  acceptLive: [[-3, { acceptLive: -3 }], [6, { acceptLive: 6 }]],
};
const NAMES = Object.keys(ENDS), MINUTES = 20, FROM = 10, BACK = [10, 20, 35];
const FIRST = 'frankenstein', SECOND = 'leaves_of_grass';

// ends: for each dial 0 (low), 1 (high) or null (as usual)
const together = (ends) => Object.assign({}, ...NAMES.map((d, i) => (ends[i] === null ? {} : ENDS[d][ends[i]][1])));
const called = (ends) => NAMES.map((d, i) => (ends[i] === null ? '' : `${d}_${ends[i] ? ENDS[d][1][0] : ENDS[d][0][0]}`)).filter(Boolean).join('+');
const run = (kind, ends, text = FIRST) => ({ kind, ends, text, name: `${kind}_${called(ends)}`, steps: [[0, together(ends)]], minutes: MINUTES });

const PAIRS = [];
for (let i = 0; i < NAMES.length; i++) for (let j = i + 1; j < NAMES.length; j++)
  for (const a of [0, 1]) for (const b of [0, 1]) PAIRS.push(run('pair', NAMES.map((_, k) => (k === i ? a : k === j ? b : null))));

// All six at an end at once: eight of the sixty-four ways, chosen so that every dial is at each end four times
// and every two dials meet at all four pairs of ends twice. (The last three follow from the first three.)
const ALL = [];
for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) ALL.push(run('all', [a, b, c, a ^ b, a ^ c, b ^ c]));
// And the two I expect to be the worst: every dial where, alone, it asks the model the most, and where it leaves the fewest worms.
const WORST = [run('worst', [0, 0, 1, 1, 1, 1]), run('worst', [1, 0, 0, 1, 0, 0])];
const usual = (set) => Object.fromEntries(Object.keys(set).map((k) => [k, USUAL[k]]));
const RETURNS = WORST.map((w) => ({ ...w, kind: 'back', name: w.name.replace('worst', 'back'), steps: [[BACK[0], together(w.ends)], [BACK[1], usual(together(w.ends))]], minutes: BACK[2] }));

const OTHER = NAMES.flatMap((_, i) => [0, 1].map((e) => run('book', NAMES.map((_, k) => (k === i ? e : null)), SECOND)));
const CONTROL = [0, 1, 2].map(() => ({ kind: 'bookusual', ends: [], text: SECOND, name: 'bookusual', steps: [], minutes: MINUTES }));

// Again with pickiness no lower than -1, as -2 asked the model too much with worms that break easily, and by itself on
// Leaves of Grass. That pair twice, the two pairs that were just inside the limit, the five of all six that had
// it at that end, and Leaves of Grass twice. And turned back, the two of all six that broke by something else than
// questions: worms too short, and no loose words left.
const closer = (r) => { const steps = r.steps.map(([m, set]) => [m, set.biteStarve === pickiness(-2).biteStarve ? { ...set, ...pickiness(-1) } : set]); return { ...r, steps, name: r.name.replace('pickiness_-2', 'pickiness_-1'), moved: true }; };
const there = (r) => ({ ...r, kind: 'back', name: r.name.replace('all', 'back'), steps: [[BACK[0], r.steps[0][1]], [BACK[1], usual(r.steps[0][1])]], minutes: BACK[2] });
const named = (n) => [...PAIRS, ...ALL, ...WORST, ...OTHER].find((r) => r.name === n);
const [SNAPS, POOR, ROTS, BOOK] = ['pair_pickiness_-2+stressNu_0.15', 'pair_pickiness_-2+gain_2.5', 'pair_pickiness_-2+decayNu_3', 'book_pickiness_-2'].map(named);
const AGAIN = [SNAPS, SNAPS, POOR, ROTS, ...[...ALL, ...WORST].filter((r) => r.ends[0] === 0), BOOK, BOOK].map(closer).concat(
  there(ALL.find((r) => r.ends.join('') === '111000')), closer(there(ALL.find((r) => r.ends.join('') === '010101'))));

const RUNS = [...PAIRS, ...ALL, ...WORST, ...RETURNS, ...OTHER, ...CONTROL, ...AGAIN].map((r, i) => ({ ...r, seed: 3000 + i }));
module.exports = { RUNS, NAMES, ENDS, MINUTES, FROM, BACK, FIRST, SECOND };
