// SPECTRA — main game. Canvas 2D, vanilla JS, zero external resources.
import { LEVELS, CHAPTERS } from './levels.js';
import { parseLevel, simulate, solve, COLOR_HEX } from './sim.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');

const PROGRESS_KEY = 'spectra-progress-v1';
const MIRROR_ANIM_MS = 160;
const WIN_DELAY_MS = 750;

// ---------------------------------------------------------------- progress
function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null');
    if (p && typeof p === 'object') {
      return { stars: p.stars || {}, best: p.best || {}, unlocked: Math.max(1, p.unlocked || 1) };
    }
  } catch (e) { /* corrupted save: start fresh */ }
  return { stars: {}, best: {}, unlocked: 1 };
}
let progress = loadProgress();
function saveProgress() {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ }
}

// ---------------------------------------------------------------- state
let screen = 'title'; // title | levels | game
let levelIndex = 0;
let parsed = null;
let orientations = [];   // '/' | '\' per rotatable mirror
let steps = 0;
let undoStack = [];
let sim = null;          // last simulation result
let won = false;
let winShown = false;
let cursor = { x: 0, y: 0 };
let hover = null;        // {x, y} cell under the mouse
let mirrorAnims = new Map(); // "x,y" -> {from, to, start}
let particles = [];
let prevLit = new Set();
let layout = { cell: 40, ox: 0, oy: 0, w: 0, h: 0 };

// ambient demo behind the title screen: level 11 in its solved state
const demoParsed = parseLevel(LEVELS[10]);
const demoSolution = solve(demoParsed).solution || [];
const demoOrientations = demoParsed.rotatables.map((m) => m.initial);
for (const mi of demoSolution) {
  demoOrientations[mi] = demoOrientations[mi] === '/' ? '\\' : '/';
}
const demoSim = simulate(demoParsed, demoOrientations);

// starfield (fixed random stars, twinkle by time)
const stars = Array.from({ length: 150 }, () => ({
  x: Math.random(), y: Math.random(),
  r: 0.4 + Math.random() * 1.3,
  phase: Math.random() * Math.PI * 2,
  speed: 0.4 + Math.random() * 1.2,
}));

// ---------------------------------------------------------------- helpers
function rotatableIndexAt(x, y) {
  for (let i = 0; i < parsed.rotatables.length; i++) {
    const m = parsed.rotatables[i];
    if (m.x === x && m.y === y) return i;
  }
  return -1;
}
function mirrorAngle(ch) { return ch === '/' ? -Math.PI / 4 : Math.PI / 4; }
function cellCenterPx(cx, cy) {
  return { x: layout.ox + (cx + 0.5) * layout.cell, y: layout.oy + (cy + 0.5) * layout.cell };
}
function cellFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  const cx = Math.floor((px - layout.ox) / layout.cell);
  const cy = Math.floor((py - layout.oy) / layout.cell);
  if (cx < 0 || cy < 0 || cx >= parsed.w || cy >= parsed.h) return null;
  return { x: cx, y: cy };
}

// ---------------------------------------------------------------- screens
function show(id) {
  for (const s of ['screen-title', 'screen-levels', 'screen-game', 'modal-win', 'screen-complete']) {
    $(s).classList.toggle('hidden', s !== id);
  }
  if (id === 'screen-title') screen = 'title';
  else if (id === 'screen-levels') { screen = 'levels'; renderLevels(); }
  else if (id === 'screen-game') screen = 'game';
}
function showOverlay(id) {
  // win / complete overlays sit above the game screen
  $('modal-win').classList.toggle('hidden', id !== 'modal-win');
  $('screen-complete').classList.toggle('hidden', id !== 'screen-complete');
}

// ---------------------------------------------------------------- level select
function starsHtml(n) {
  let s = '';
  for (let i = 0; i < 3; i++) s += `<span class="${i < n ? '' : 'off'}">★</span>`;
  return s;
}
function renderLevels() {
  const host = $('chapters');
  host.innerHTML = '';
  CHAPTERS.forEach((ch, ci) => {
    const div = document.createElement('div');
    div.className = 'chapter';
    const done = LEVELS.filter((l, i) => l.chapter === ci && progress.stars[i]).length;
    div.innerHTML = `<h2>CHAPTER ${ci + 1} — ${ch.name.toUpperCase()}</h2><p>${ch.sub} · ${done}/6 solved</p>`;
    const grid = document.createElement('div');
    grid.className = 'level-grid';
    LEVELS.forEach((lv, i) => {
      if (lv.chapter !== ci) return;
      const locked = i >= progress.unlocked;
      const btn = document.createElement('button');
      btn.className = 'level-card';
      btn.disabled = locked;
      const st = progress.stars[i] || 0;
      const best = progress.best[i];
      btn.innerHTML = `<div class="lc-num">LEVEL ${i + 1}${locked ? ' · LOCKED' : ''}</div>` +
        `<div class="lc-name">${lv.name}</div>` +
        `<div class="lc-meta"><span class="stars">${starsHtml(st)}</span>` +
        `<span>${best !== undefined ? `best ${best} · par ${lv.par}` : `par ${lv.par}`}</span></div>`;
      btn.addEventListener('click', () => { sfx.click(); startLevel(i); });
      grid.appendChild(btn);
    });
    div.appendChild(grid);
    host.appendChild(div);
  });
}

// ---------------------------------------------------------------- level flow
function startLevel(i) {
  levelIndex = i;
  const def = LEVELS[i];
  parsed = parseLevel(def);
  orientations = parsed.rotatables.map((m) => m.initial);
  steps = 0;
  undoStack = [];
  won = false;
  winShown = false;
  mirrorAnims.clear();
  particles = [];
  prevLit = new Set();
  cursor = parsed.rotatables.length
    ? { x: parsed.rotatables[0].x, y: parsed.rotatables[0].y }
    : { x: 0, y: 0 };
  hover = null;
  recomputeSim();
  $('hud-level').textContent = `L${i + 1} · ${def.name}`;
  $('hud-sub').textContent = `Chapter ${def.chapter + 1} — ${CHAPTERS[def.chapter].name} · ${parsed.receivers.length} receiver${parsed.receivers.length > 1 ? 's' : ''}`;
  updateHud();
  $('hint').textContent = i === 0
    ? 'Click a mirror to rotate it. Light every receiver.'
    : 'Click a mirror to rotate it. Light every receiver.';
  show('screen-game');
  resize();
}

function updateHud() {
  $('hud-steps').textContent = `Steps ${steps} / par ${LEVELS[levelIndex].par}`;
  $('btn-undo').disabled = undoStack.length === 0;
}

function recomputeSim() {
  sim = simulate(parsed, orientations);
}

function rotateMirror(i, { record = true } = {}) {
  if (won) return;
  const m = parsed.rotatables[i];
  const prev = orientations[i];
  const next = prev === '/' ? '\\' : '/';
  if (record) {
    undoStack.push({ index: i, prev });
    steps++;
  }
  orientations[i] = next;
  mirrorAnims.set(m.x + ',' + m.y, { from: mirrorAngle(prev), to: mirrorAngle(next), start: performance.now() });
  sfx.rotate();
  const litBefore = new Set(sim.lit);
  recomputeSim();
  // newly lit receivers: particles + chime
  for (const ri of sim.lit) {
    if (!litBefore.has(ri)) {
      const r = parsed.receivers[ri];
      const c = cellCenterPx(r.x, r.y);
      spawnParticles(c.x, c.y, COLOR_HEX[r.color], 16);
      if (!sim.win) sfx.lit();
    }
  }
  prevLit = new Set(sim.lit);
  updateHud();
  if (sim.win) onWin();
}

function undo() {
  if (won || !undoStack.length) return;
  const { index, prev } = undoStack.pop();
  const m = parsed.rotatables[index];
  mirrorAnims.set(m.x + ',' + m.y, { from: mirrorAngle(orientations[index]), to: mirrorAngle(prev), start: performance.now() });
  orientations[index] = prev;
  steps = Math.max(0, steps - 1);
  sfx.click();
  recomputeSim();
  prevLit = new Set(sim.lit);
  updateHud();
}

function restartLevel() {
  if (won) return;
  orientations = parsed.rotatables.map((m) => m.initial);
  steps = 0;
  undoStack = [];
  mirrorAnims.clear();
  particles = [];
  recomputeSim();
  prevLit = new Set(sim.lit);
  sfx.click();
  updateHud();
}

function starsFor(stepsDone, par) {
  if (stepsDone <= par) return 3;
  if (stepsDone <= par + 2) return 2;
  return 1;
}

function onWin() {
  won = true;
  const def = LEVELS[levelIndex];
  const stars = starsFor(steps, def.par);
  const prevBest = progress.best[levelIndex];
  const isNewBest = prevBest === undefined || steps < prevBest;
  progress.stars[levelIndex] = Math.max(progress.stars[levelIndex] || 0, stars);
  if (isNewBest) progress.best[levelIndex] = steps;
  progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, levelIndex + 2));
  saveProgress();
  sfx.win();
  for (const r of parsed.receivers) {
    const c = cellCenterPx(r.x, r.y);
    spawnParticles(c.x, c.y, COLOR_HEX[r.color], 26);
  }
  setTimeout(() => {
    if (winShown) return;
    winShown = true;
    $('win-stars').innerHTML = starsHtml(stars);
    $('win-title').textContent = 'Level complete!';
    $('win-stats').textContent = `Solved in ${steps} step${steps === 1 ? '' : 's'} · par ${def.par}`;
    $('win-best').textContent = isNewBest ? '★ New best!' : `Best: ${prevBest} steps`;
    $('btn-next').textContent = levelIndex + 1 < LEVELS.length ? 'Next level  ›' : 'See the finale  ›';
    showOverlay('modal-win');
  }, WIN_DELAY_MS);
}

function nextLevel() {
  showOverlay(null);
  if (levelIndex + 1 < LEVELS.length) {
    startLevel(levelIndex + 1);
  } else {
    const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);
    const totalSteps = Object.values(progress.best).reduce((a, b) => a + b, 0);
    $('complete-stats').textContent = `${totalStars} / 54 stars · ${totalSteps} steps across all 18 levels.`;
    show('screen-complete');
    showOverlay('screen-complete');
  }
}

// ---------------------------------------------------------------- particles
function spawnParticles(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 140;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: 0.7 + Math.random() * 0.5, age: 0,
      color, size: 1.5 + Math.random() * 2.5,
    });
  }
}

// ---------------------------------------------------------------- canvas sizing
function resize() {
  const wrap = $('board-wrap');
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout.w = w; layout.h = h;
  if (parsed) {
    const cell = Math.max(10, Math.min((w - 24) / parsed.w, (h - 24) / parsed.h));
    layout.cell = cell;
    layout.ox = (w - cell * parsed.w) / 2;
    layout.oy = (h - cell * parsed.h) / 2;
  }
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- input
canvas.addEventListener('mousemove', (e) => {
  if (!parsed || screen !== 'game') return;
  hover = cellFromEvent(e);
});
canvas.addEventListener('mouseleave', () => { hover = null; });
canvas.addEventListener('click', (e) => {
  if (!parsed || screen !== 'game' || won) return;
  const cell = cellFromEvent(e);
  if (!cell) return;
  const i = rotatableIndexAt(cell.x, cell.y);
  if (i >= 0) {
    cursor = { x: cell.x, y: cell.y };
    rotateMirror(i);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') {
    const muted = sfx.toggleMute();
    syncMuteButtons(muted);
    return;
  }
  if (screen === 'game' && parsed) {
    const k = e.key;
    if (k === 'Escape') { sfx.click(); show('screen-levels'); return; }
    if (k === 'u' || k === 'U') { undo(); return; }
    if (k === 'r' || k === 'R') { restartLevel(); return; }
    if (k === 'n' || k === 'N') {
      if (winShown) { sfx.click(); nextLevel(); }
      return;
    }
    const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
      W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] }[k];
    if (move) {
      e.preventDefault();
      cursor.x = Math.max(0, Math.min(parsed.w - 1, cursor.x + move[0]));
      cursor.y = Math.max(0, Math.min(parsed.h - 1, cursor.y + move[1]));
      return;
    }
    if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      const i = rotatableIndexAt(cursor.x, cursor.y);
      if (i >= 0) rotateMirror(i);
      else sfx.denied();
    }
  } else if (screen === 'levels' && e.key === 'Escape') {
    show('screen-title');
  }
});

// ---------------------------------------------------------------- buttons
function syncMuteButtons(muted) {
  for (const id of ['btn-mute', 'btn-mute-title']) {
    $(id).classList.toggle('muted', muted);
    $(id).textContent = muted ? '♪̶' : '♪';
  }
}
$('btn-play').addEventListener('click', () => {
  sfx.ensure(); sfx.click();
  const firstOpen = LEVELS.findIndex((_, i) => !progress.stars[i] && i < progress.unlocked);
  startLevel(firstOpen >= 0 ? firstOpen : 0);
});
$('btn-levels').addEventListener('click', () => { sfx.click(); show('screen-levels'); });
$('btn-how').addEventListener('click', () => { sfx.click(); $('howto').classList.toggle('hidden'); });
$('btn-back-title').addEventListener('click', () => { sfx.click(); show('screen-title'); });
$('btn-menu').addEventListener('click', () => { sfx.click(); show('screen-levels'); });
$('btn-undo').addEventListener('click', undo);
$('btn-restart').addEventListener('click', restartLevel);
$('btn-mute').addEventListener('click', () => syncMuteButtons(sfx.toggleMute()));
$('btn-mute-title').addEventListener('click', () => syncMuteButtons(sfx.toggleMute()));
$('btn-next').addEventListener('click', () => { sfx.click(); nextLevel(); });
$('btn-replay').addEventListener('click', () => { sfx.click(); showOverlay(null); startLevel(levelIndex); });
$('btn-win-levels').addEventListener('click', () => { sfx.click(); showOverlay(null); show('screen-levels'); });
$('btn-complete-levels').addEventListener('click', () => { sfx.click(); showOverlay(null); show('screen-levels'); });
$('btn-complete-title').addEventListener('click', () => { sfx.click(); showOverlay(null); show('screen-title'); });
syncMuteButtons(sfx.muted);

// ---------------------------------------------------------------- rendering
function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, layout.h);
  g.addColorStop(0, '#0a1026');
  g.addColorStop(1, '#070b1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, layout.w, layout.h);
  for (const s of stars) {
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.001 * s.speed + s.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#cdd8ff';
    ctx.beginPath();
    ctx.arc(s.x * layout.w, s.y * layout.h, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBoardGrid() {
  const { cell, ox, oy } = layout;
  ctx.strokeStyle = 'rgba(130, 155, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= parsed.w; x++) {
    ctx.moveTo(ox + x * cell, oy);
    ctx.lineTo(ox + x * cell, oy + parsed.h * cell);
  }
  for (let y = 0; y <= parsed.h; y++) {
    ctx.moveTo(ox, oy + y * cell);
    ctx.lineTo(ox + parsed.w * cell, oy + y * cell);
  }
  ctx.stroke();
}

function drawCellObjects(t) {
  const { cell } = layout;
  for (let y = 0; y < parsed.h; y++) {
    for (let x = 0; x < parsed.w; x++) {
      const ch = parsed.grid[y][x];
      const c = cellCenterPx(x, y);
      if (ch === '#') {
        ctx.fillStyle = '#141d3d';
        ctx.strokeStyle = 'rgba(160, 180, 255, 0.14)';
        ctx.lineWidth = 1;
        const s = cell * 0.92;
        ctx.beginPath();
        ctx.roundRect(c.x - s / 2, c.y - s / 2, s, s, cell * 0.12);
        ctx.fill(); ctx.stroke();
      } else if (ch === '>' || ch === '<' || ch === '^' || ch === 'v') {
        drawEmitter(c.x, c.y, ch);
      } else if (ch === '1' || ch === '2' || ch === '3') {
        drawCrystal(c.x, c.y, COLOR_HEX[{ 1: 'R', 2: 'G', 3: 'B' }[ch]], t);
      } else if (ch === 'A' || ch === 'S' || ch === 'D' || ch === 'W') {
        const ri = parsed.receiverIndex.get(x + ',' + y);
        drawReceiver(c.x, c.y, COLOR_HEX[parsed.receivers[ri].color], sim.lit.has(ri), t);
      } else if (ch === '*') {
        drawSplitter(c.x, c.y, t);
      } else if (ch === 'p' || ch === 'P') {
        drawPortal(c.x, c.y, '#c084fc', t);
      } else if (ch === 'q' || ch === 'Q') {
        drawPortal(c.x, c.y, '#2dd4bf', t);
      }
    }
  }
  // mirrors (fixed + rotatable) drawn last so they sit above beams' glow
  for (const [key, ch] of parsed.fixed) {
    const [x, y] = key.split(',').map(Number);
    drawMirror(x, y, ch, 1);
  }
  for (let i = 0; i < parsed.rotatables.length; i++) {
    const m = parsed.rotatables[i];
    drawMirror(m.x, m.y, orientations[i], 1, m.x + ',' + m.y);
  }
}

function drawEmitter(cx, cy, ch) {
  const r = layout.cell * 0.3;
  const dir = { '>': 0, v: Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 }[ch];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(dir);
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = layout.cell * 0.35;
  ctx.fillStyle = '#f2f5ff';
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * 0.7, r * 0.62);
  ctx.lineTo(-r * 0.7, -r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrystal(cx, cy, color, t) {
  const r = layout.cell * 0.3 * (1 + 0.05 * Math.sin(t * 0.003));
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = layout.cell * 0.4;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.75, cy);
  ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.75, cy);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, layout.cell * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawReceiver(cx, cy, color, lit, t) {
  const r = layout.cell * 0.32;
  ctx.save();
  if (lit) {
    const pulse = 1 + 0.12 * Math.sin(t * 0.006);
    ctx.shadowColor = color;
    ctx.shadowBlur = layout.cell * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, layout.cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([layout.cell * 0.12, layout.cell * 0.1]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSplitter(cx, cy, t) {
  const r = layout.cell * 0.26;
  ctx.save();
  ctx.strokeStyle = '#e8eeff';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = layout.cell * 0.25;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e8eeff';
  const d = r * 0.55;
  for (const [dx, dy] of [[0, -d], [d, 0], [0, d], [-d, 0]]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, layout.cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPortal(cx, cy, color, t) {
  const r = layout.cell * 0.3;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = layout.cell * 0.35;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(cx, cy, r, t * 0.0016, t * 0.0016 + Math.PI * 1.25);
  ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(cx, cy, r, t * 0.0016 + Math.PI, t * 0.0016 + Math.PI * 1.6);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, layout.cell * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMirror(x, y, ch, alpha, animKey) {
  const c = cellCenterPx(x, y);
  const r = layout.cell * 0.36;
  let angle = mirrorAngle(ch);
  if (animKey && mirrorAnims.has(animKey)) {
    const a = mirrorAnims.get(animKey);
    const k = Math.min(1, (performance.now() - a.start) / MIRROR_ANIM_MS);
    const eased = 1 - Math.pow(1 - k, 3);
    angle = a.from + (a.to - a.from) * eased;
    if (k >= 1) mirrorAnims.delete(animKey);
  }
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#d7e2ff';
  ctx.lineWidth = Math.max(2, layout.cell * 0.09);
  ctx.lineCap = 'round';
  ctx.shadowColor = '#9db6ff';
  ctx.shadowBlur = layout.cell * 0.3;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.restore();
  // hover / cursor highlight for rotatable mirrors
  if (animKey) {
    const isHover = hover && hover.x === x && hover.y === y;
    const isCursor = cursor.x === x && cursor.y === y;
    if (isHover || isCursor) {
      ctx.save();
      ctx.strokeStyle = isCursor ? 'rgba(126,162,255,0.95)' : 'rgba(126,162,255,0.4)';
      ctx.lineWidth = 2;
      const s = layout.cell * 0.46;
      ctx.beginPath();
      ctx.roundRect(c.x - s, c.y - s, s * 2, s * 2, layout.cell * 0.1);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawBeams(t, legs) {
  const { cell, ox, oy } = layout;
  const px = (v) => ox + (v + 0.5) * cell;
  const py = (v) => oy + (v + 0.5) * cell;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const leg of legs) {
    const color = COLOR_HEX[leg.color];
    // glow pass
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = cell * 0.3;
    ctx.shadowColor = color;
    ctx.shadowBlur = cell * 0.55;
    ctx.beginPath();
    ctx.moveTo(px(leg.x1), py(leg.y1));
    ctx.lineTo(px(leg.x2), py(leg.y2));
    ctx.stroke();
    // core pass
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.lineWidth = cell * 0.11;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(px(leg.x1), py(leg.y1));
    ctx.lineTo(px(leg.x2), py(leg.y2));
    ctx.stroke();
    // flowing dashes
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = cell * 0.16;
    ctx.setLineDash([cell * 0.16, cell * 0.42]);
    ctx.lineDashOffset = -t * 0.045;
    ctx.beginPath();
    ctx.moveTo(px(leg.x1), py(leg.y1));
    ctx.lineTo(px(leg.x2), py(leg.y2));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawParticles(dt) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  particles = particles.filter((pt) => pt.age < pt.life);
  for (const pt of particles) {
    pt.age += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 120 * dt;
    const a = 1 - pt.age / pt.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * a + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCursor() {
  if (screen !== 'game' || !parsed) return;
  const c = cellCenterPx(cursor.x, cursor.y);
  const s = layout.cell * 0.48;
  ctx.save();
  ctx.strokeStyle = 'rgba(126,162,255,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.roundRect(c.x - s, c.y - s, s * 2, s * 2, layout.cell * 0.12);
  ctx.stroke();
  ctx.restore();
}

// ambient demo board behind the title / level-select screens
function drawDemo(t) {
  const w = layout.w, h = layout.h;
  const cell = Math.max(10, Math.min((w - 24) / demoParsed.w, (h - 24) / demoParsed.h));
  const ox = (w - cell * demoParsed.w) / 2;
  const oy = (h - cell * demoParsed.h) / 2;
  const saved = { ...layout };
  layout.cell = cell; layout.ox = ox; layout.oy = oy;
  const savedParsed = parsed, savedSim = sim;
  parsed = demoParsed; sim = demoSim;
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawBeams(t, demoSim.legs);
  ctx.restore();
  // dim the demo so the menu stays readable
  ctx.fillStyle = 'rgba(7, 11, 26, 0.45)';
  ctx.fillRect(0, 0, w, h);
  parsed = savedParsed; sim = savedSim;
  Object.assign(layout, saved);
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  resizeIfNeeded();
  drawBackground(now);
  if (screen === 'game' && parsed) {
    drawBoardGrid();
    drawBeams(now, sim.legs);
    drawCellObjects(now);
    drawCursor();
    drawParticles(dt);
  } else {
    drawDemo(now);
  }
  requestAnimationFrame(frame);
}
let lastWrapW = 0, lastWrapH = 0;
function resizeIfNeeded() {
  const wrap = $('board-wrap');
  if (wrap.clientWidth !== lastWrapW || wrap.clientHeight !== lastWrapH) {
    lastWrapW = wrap.clientWidth; lastWrapH = wrap.clientHeight;
    resize();
  }
}

// ---------------------------------------------------------------- test hook
window.__spectra = {
  version: '1.0.0',
  get screen() { return screen; },
  get levelIndex() { return levelIndex; },
  get steps() { return steps; },
  get won() { return won; },
  get winShown() { return winShown; },
  get cursor() { return { ...cursor }; },
  get progress() { return JSON.parse(JSON.stringify(progress)); },
  loadLevel(i) { startLevel(i); },
  resetProgress() {
    progress = { stars: {}, best: {}, unlocked: 1 };
    saveProgress();
  },
  cellCenter(x, y) {
    const c = cellCenterPx(x, y);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + c.x, y: rect.top + c.y };
  },
  // Apply the BFS solution instantly (used by tests / screenshots).
  solveCurrent() {
    const { solution } = solve(parsed);
    if (!solution) return false;
    for (const mi of solution) rotateMirror(mi, { record: true });
    return true;
  },
};

// ---------------------------------------------------------------- boot
show('screen-title');
resize();
requestAnimationFrame(frame);
