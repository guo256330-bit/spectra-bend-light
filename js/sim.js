// SPECTRA — beam simulation + BFS solver core.
// Shared by the game (game.js) and the Node test solver (test/solver.mjs).
// Pure logic, no DOM, no audio.

export const DIRS = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };

// '/' mirror: E->N, N->E, W->S, S->W
export const REFLECT_SLASH = { E: 'N', N: 'E', W: 'S', S: 'W' };
// '\' mirror: E->S, S->E, W->N, N->W
export const REFLECT_BACK = { E: 'S', S: 'E', W: 'N', N: 'W' };

const PERP = { E: ['N', 'S'], W: ['N', 'S'], N: ['E', 'W'], S: ['E', 'W'] };
const CRYSTAL_COLOR = { '1': 'R', '2': 'G', '3': 'B' };
const RECEIVER_COLOR = { A: 'R', S: 'G', D: 'B', W: 'W' };
const EMITTER_DIR = { '>': 'E', '<': 'W', '^': 'N', v: 'S' };

export const COLOR_HEX = {
  R: '#ff4d5e',
  G: '#3dff8e',
  B: '#4da6ff',
  W: '#f2f5ff',
};

// Parse a level definition into a structure the simulator can use.
export function parseLevel(def) {
  const grid = def.grid;
  const h = grid.length;
  const w = grid[0].length;
  const p = {
    w, h, grid,
    emitters: [],
    receivers: [],          // {x, y, color}
    receiverIndex: new Map(),
    rotatables: [],         // {x, y, initial: '/' | '\\'}
    fixed: new Map(),       // "x,y" -> '/' | '\\'
    crystals: new Map(),    // "x,y" -> 'R' | 'G' | 'B'
    splitters: new Set(),   // "x,y"
    portalPair: new Map(),  // "x,y" -> {x, y} of the paired portal
  };
  const portals = { p: [], q: [] };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = grid[y][x];
      const key = x + ',' + y;
      if (EMITTER_DIR[ch]) {
        p.emitters.push({ x, y, dir: EMITTER_DIR[ch] });
      } else if (RECEIVER_COLOR[ch]) {
        p.receiverIndex.set(key, p.receivers.length);
        p.receivers.push({ x, y, color: RECEIVER_COLOR[ch] });
      } else if (ch === 'm') {
        p.rotatables.push({ x, y, initial: '/' });
      } else if (ch === 'M') {
        p.rotatables.push({ x, y, initial: '\\' });
      } else if (ch === '/' || ch === '\\') {
        p.fixed.set(key, ch);
      } else if (CRYSTAL_COLOR[ch]) {
        p.crystals.set(key, CRYSTAL_COLOR[ch]);
      } else if (ch === '*') {
        p.splitters.add(key);
      } else if (ch === 'p' || ch === 'P') {
        portals.p.push({ x, y });
      } else if (ch === 'q' || ch === 'Q') {
        portals.q.push({ x, y });
      }
    }
  }
  for (const pair of [portals.p, portals.q]) {
    if (pair.length === 2) {
      p.portalPair.set(pair[0].x + ',' + pair[0].y, pair[1]);
      p.portalPair.set(pair[1].x + ',' + pair[1].y, pair[0]);
    }
  }
  return p;
}

// Simulate all beams for a given mirror orientation array.
// orientations[i] is '/' or '\\' for rotatables[i].
// Returns { legs, lit, win } where legs are {x1,y1,x2,y2,color} in cell
// coordinates (cell centres, endpoints at cell edges) for rendering.
export function simulate(p, orientations) {
  const mirrorAt = new Map(p.fixed);
  for (let i = 0; i < p.rotatables.length; i++) {
    const m = p.rotatables[i];
    mirrorAt.set(m.x + ',' + m.y, orientations[i]);
  }
  const visited = new Set(); // "x,y,dir,color" — prevents infinite loops
  const legs = [];
  const lit = new Set();     // receiver indices lit by the matching colour
  const queue = [];
  for (const e of p.emitters) {
    queue.push({ x: e.x, y: e.y, dir: e.dir, color: 'W', sx: e.x, sy: e.y });
  }
  let guard = 0;
  while (queue.length && guard++ < 10000) {
    const b = queue.shift();
    const startKey = b.x + ',' + b.y + ',' + b.dir + ',' + b.color;
    if (visited.has(startKey)) continue;
    visited.add(startKey);
    let { x, y, dir, color } = b;
    let sx = b.sx, sy = b.sy;
    let steps = 0;
    while (steps++ < 500) {
      const d = DIRS[dir];
      const nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h) {
        legs.push({ x1: sx, y1: sy, x2: x + d[0] * 0.5, y2: y + d[1] * 0.5, color });
        break;
      }
      const ch = p.grid[ny][nx];
      if (ch === '#') {
        legs.push({ x1: sx, y1: sy, x2: x + d[0] * 0.5, y2: y + d[1] * 0.5, color });
        break;
      }
      x = nx; y = ny;
      const key = x + ',' + y + ',' + dir + ',' + color;
      if (visited.has(key)) break; // this exact beam state was already traced
      visited.add(key);
      const mk = mirrorAt.get(x + ',' + y);
      if (mk) {
        legs.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        dir = mk === '/' ? REFLECT_SLASH[dir] : REFLECT_BACK[dir];
        sx = x; sy = y;
        continue;
      }
      const cc = p.crystals.get(x + ',' + y);
      if (cc) {
        legs.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        color = cc;
        sx = x; sy = y;
        continue;
      }
      const ri = p.receiverIndex.get(x + ',' + y);
      if (ri !== undefined) {
        if (p.receivers[ri].color === color) lit.add(ri);
        continue; // beam passes through a receiver
      }
      if (p.splitters.has(x + ',' + y)) {
        legs.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        for (const nd of PERP[dir]) {
          queue.push({ x, y, dir: nd, color, sx: x, sy: y });
        }
        break; // splitter does not let the beam go straight
      }
      const exit = p.portalPair.get(x + ',' + y);
      if (exit) {
        legs.push({ x1: sx, y1: sy, x2: x, y2: y, color });
        const ek = exit.x + ',' + exit.y + ',' + dir + ',' + color;
        if (visited.has(ek)) break;
        visited.add(ek);
        x = exit.x; y = exit.y;
        sx = x; sy = y;
        continue;
      }
      // empty cell or emitter cell: beam continues straight
    }
  }
  return { legs, lit, win: lit.size === p.receivers.length };
}

function orientationsForMask(p, mask) {
  return p.rotatables.map((m, i) => {
    const flipped = (mask >> i) & 1;
    if (!flipped) return m.initial;
    return m.initial === '/' ? '\\' : '/';
  });
}

// BFS over rotatable-mirror states. State = bitmask, one bit per rotatable
// mirror (1 = flipped from its initial orientation). Each flip costs 1.
// Returns { par, solution } where solution is the list of mirror indices to
// flip in order, or { par: -1, solution: null } when unsolvable.
export function solve(p) {
  const n = p.rotatables.length;
  const start = 0;
  if (simulate(p, orientationsForMask(p, start)).win) {
    return { par: 0, solution: [] };
  }
  const prev = new Map(); // mask -> {from, mirror}
  prev.set(start, null);
  const queue = [start];
  while (queue.length) {
    const mask = queue.shift();
    for (let i = 0; i < n; i++) {
      const next = mask ^ (1 << i);
      if (prev.has(next)) continue;
      prev.set(next, { from: mask, mirror: i });
      if (simulate(p, orientationsForMask(p, next)).win) {
        const solution = [];
        let cur = next;
        while (prev.get(cur)) {
          solution.unshift(prev.get(cur).mirror);
          cur = prev.get(cur).from;
        }
        return { par: solution.length, solution };
      }
      queue.push(next);
    }
  }
  return { par: -1, solution: null };
}
