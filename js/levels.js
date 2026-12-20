// SPECTRA — level data
// Legend:
//   . empty   # wall (absorbs light)
//   > < ^ v   white emitter (right/left/up/down)
//   / \       fixed mirror (not rotatable)
//   m / M     rotatable mirror (m starts '/', M starts '\'); click to flip
//   1 2 3     crystal: beam passing through becomes red / green / blue
//   A S D W   receiver: red / green / blue / white (lit when hit by matching colour)
//   *         splitter: beam splits into the two perpendicular directions
//   p/P q/Q   portal pairs: beam enters one, exits the other, same dir & colour
//
// `par` is filled in by test/solver.mjs (BFS minimum mirror flips) and
// asserted by the solver on every run. Keep it in sync with the solver.

export const CHAPTERS = [
  { name: 'First Light', sub: 'Mirrors only' },
  { name: 'True Colors', sub: 'Crystals tint the beam' },
  { name: 'Entangled', sub: 'Splitters & portals' },
];

export const LEVELS = [
  { chapter: 0, name: 'First Light', par: 1, grid: [
    '......',
    '.>...m',
    '.....W',
    '......',
  ]},
  { chapter: 0, name: 'Around the Corner', par: 2, grid: [
    '........',
    '.>..m...',
    '........',
    '....m..W',
    '........',
  ]},
  { chapter: 0, name: 'The Long Way', par: 3, grid: [
    '.........',
    '.>...m...',
    '.........',
    '.....m..m',
    '.........',
    '........W',
  ]},
  { chapter: 0, name: 'Two Ways Home', par: 2, grid: [
    '..........',
    '.>....m...',
    '..........',
    '......W.W.',
    '..........',
    '.>......M.',
  ]},
  { chapter: 0, name: 'The Wall', par: 3, grid: [
    '..........',
    '.>m.#.W...',
    '..........',
    '..m...M...',
    '..........',
  ]},
  { chapter: 0, name: 'Crossroads', par: 3, grid: [
    '...........',
    '.>.....m...',
    '.....M...W.',
    '.......mW..',
    '...........',
    '.....^.....',
  ]},
  { chapter: 1, name: 'True Colors', par: 1, grid: [
    '..........',
    '.>....m...',
    '......1...',
    '......A...',
  ]},
  { chapter: 1, name: 'Pick a Hue', par: 2, grid: [
    '...........',
    '.>..m......',
    '....1...2..',
    '....m...A..',
    '...........',
  ]},
  { chapter: 1, name: 'Double Tint', par: 2, grid: [
    '............',
    '.>..m.......',
    '....1.......',
    '....A.......',
    '............',
    '.>....m.....',
    '......2.....',
    '......S.....',
  ]},
  { chapter: 1, name: 'Crystal Road', par: 2, grid: [
    '............',
    '.>....m.....',
    '............',
    '....1.m.1.A.',
    '............',
  ]},
  { chapter: 1, name: 'The Rainbow', par: 5, grid: [
    '...........',
    '.>...m.....',
    '.....1.....',
    '.....A.....',
    '.....m...m.',
    '.........2.',
    '.........S.',
    '..M......M.',
    '..3........',
    '..D........',
    '...........',
  ]},
  { chapter: 1, name: 'The Gauntlet', par: 4, grid: [
    '............',
    '.>..m.......',
    '...#.#......',
    '....m...m...',
    '...#.#......',
    '........m..W',
  ]},
  { chapter: 2, name: 'Split Decision', par: 1, grid: [
    '...........',
    '.>..m......',
    '...........',
    '.W..*...W..',
    '...........',
  ]},
  { chapter: 2, name: 'Two Tones', par: 3, grid: [
    '.............',
    '.>...m.......',
    '.............',
    '..M..*....m..',
    '.............',
    '..1.......2..',
    '.............',
    '..A.......S..',
  ]},
  { chapter: 2, name: 'Portal Hop', par: 2, grid: [
    '............',
    '.>..m.......',
    '....p.......',
    '..########..',
    '............',
    '....P.......',
    '....m...W...',
  ]},
  { chapter: 2, name: 'Through the Wall', par: 3, grid: [
    '...............',
    '.>....m........',
    '...............',
    '......p........',
    '..#########....',
    '...............',
    '......P........',
    '..M...*...m....',
    '...............',
    '..W.......W....',
  ]},
  { chapter: 2, name: 'Threefold', par: 3, grid: [
    '...............',
    '.>...m.........',
    '...............',
    '..M..*.....m...',
    '...............',
    '..1........2...',
    '...............',
    '..A........S...',
    '...............',
    '..3............',
    '...............',
    '..D............',
  ]},
  { chapter: 2, name: 'The Prism Gate', par: 3, grid: [
    '................',
    '.>....m.........',
    '................',
    '......p.........',
    '..##########....',
    '................',
    '......P.........',
    '..M...*.....m...',
    '................',
    '..1.........2...',
    '................',
    '..A.........S...',
    '................',
    '................',
    '..3.............',
    '..D.............',
  ]},
];
