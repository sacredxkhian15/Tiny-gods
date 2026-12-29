(() => {
'use strict';

/* ---------- settings ---------- */
let brutal = true;             // Brutal mode: player setting, saved. false = fair dealing only
const KILL_FIRST_AT = 2000;    // first ever activation score
const KILL_PB_MARGIN = 500;    // after that: previous best + this
const KILL_REVIVE_WAIT = 2000; // after a revive: off until this many more points
const DAILY_GOAL = 30;
const N = 8;
/* stages: color stages alternate with normal mixed colors (null) */
const NORMAL = '#141833';
const STAGES = [[0, null, NORMAL], [1000, '#3ddc5a', '#0f2a1c'], [2000, null, NORMAL], [3000, '#35c7ff', '#0d2440'], [4000, null, NORMAL],
  [5000, '#ff5fb0', '#33102a'], [6500, null, NORMAL], [7500, '#ffc93a', '#33260a'], [9000, null, NORMAL], [10000, '#ff4d4d', '#340d0d'],
  [12000, null, NORMAL], [14000, '#e8ecff', '#05060f']];

/* ---------- shapes: [weight tier, rows] ---------- */
const BASE = [
  [0, ['1']], [0, ['11']], [0, ['111']], [0, ['11', '10']], [0, ['11', '11']],
  [1, ['1111']], [1, ['111', '111']], [1, ['111', '010']], [1, ['110', '011']], [1, ['011', '110']],
  [2, ['11111']], [2, ['111', '111', '111']], [2, ['111', '100']], [2, ['111', '001']], [2, ['111', '100', '100']],
];
const COLORS = ['#ff5c6c', '#ffa23a', '#ffd93a', '#4cd964', '#35c7ff', '#6c7bff', '#c86bff'];
const rotate = rows => [...rows[0]].map((_, c) => rows.map(r => r[c]).reverse().join(''));
const SHAPES = [];
{
  const seen = new Set();
  BASE.forEach(([tier, rows], family) => {
    for (let i = 0; i < 4; i++, rows = rotate(rows)) {
      const key = rows.join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      const cells = [];
      rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === '1') cells.push([x, y]); }));
      SHAPES.push({ tier, family, cells, w: rows[0].length, h: rows.length });
    }
  });
  // each family gets equal total weight however many rotations it has
  SHAPES.forEach(s => s.share = 1 / SHAPES.filter(o => o.family === s.family).length);
}

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('bb_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bb_' + k, JSON.stringify(v)); } catch (e) {} },
};
const dayKey = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function daily() {
  const d = store.get('daily', { day: '', lines: 0, streak: 0, last: '' });
  if (d.day !== dayKey()) { d.day = dayKey(); d.lines = 0; }
  if (d.last !== dayKey() && d.last !== dayKey(-1)) d.streak = 0;
  return d;
}

let stage = 0;
const stageFor = s => STAGES.reduce((n, [min], i) => s >= min ? i : n, 0);
const tint = c => STAGES[stage][1] || c;
function setStage(n, announce) {
  stage = n;
  document.documentElement.style.setProperty('--bg', STAGES[n][2]);
  if (!announce) return;
  const el = $('stage');
  el.textContent = STAGES[n][1] ? 'STAGE ' + ((n + 3) / 2) : 'NORMAL';
  el.style.color = tint('#fff');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  shake = 24; jolt('combo'); buzz(120);
  [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, i * .1, 'square', .1));
}

/* ---------- board logic ---------- */
let board, tray, score, combo, sinceClear, revivePrompted, killResumeAt, pbAtStart, firstGame, killFiredBefore, counted, state, gen = 0;
brutal = store.get('brutal', true);
let best = store.get('best', 0), muted = store.get('muted', false);

const canPlace = (b, s, x, y) => s.cells.every(([cx, cy]) => {
  const px = x + cx, py = y + cy;
  return px >= 0 && py >= 0 && px < N && py < N && !b[py][px];
});
function spots(b, s) {
  const out = [];
  for (let y = 0; y <= N - s.h; y++) for (let x = 0; x <= N - s.w; x++) if (canPlace(b, s, x, y)) out.push([x, y]);
  return out;
}
const fits = (b, s) => spots(b, s).length > 0;
function fullLines(b) {
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) {
    if (b[i].every(Boolean)) rows.push(i);
    if (b.every(r => r[i])) cols.push(i);
  }
  return { rows, cols };
}
function wouldClear(b, s, x, y) {
  const c = b.map(r => r.slice());
  s.cells.forEach(([cx, cy]) => c[y + cy][x + cx] = 1);
  return fullLines(c);
}
const canClearWith = s => spots(board, s).some(([x, y]) => { const l = wouldClear(board, s, x, y); return l.rows.length + l.cols.length > 0; });

/* ---------- dealing ---------- */
function pick(list, weight) {
  let r = Math.random() * list.reduce((a, s) => a + weight(s), 0);
  for (const s of list) if ((r -= weight(s)) <= 0) return s;
  return list[list.length - 1];
}
const piece = s => ({ shape: s, color: COLORS[Math.random() * COLORS.length | 0] });
const fill = () => board.flat().filter(Boolean).length / (N * N);

function fairSet() {
  const d = Math.min(1, score / 6000);
  const tierW = [5 - 3.5 * d, 2.5 + 0.5 * d, 0.4 + 3.1 * d];
  const crowded = fill() > 0.7;
  const fitting = new Set(SHAPES.filter(s => fits(board, s)));
  const weight = s => tierW[s.tier] * s.share * (crowded && fitting.has(s) ? 1.5 : 1);
  const set = [0, 1, 2].map(() => pick(SHAPES, weight));
  // early game: usually offer something that can clear a line
  if (score < 1500 && Math.random() < 0.6 && !set.some(canClearWith)) {
    const clearers = SHAPES.filter(canClearWith);
    if (clearers.length) set[Math.random() * 3 | 0] = pick(clearers, weight);
  }
  // guarantee: at least one piece can be placed
  if (!set.some(s => fitting.has(s)) && fitting.size) set[Math.random() * 3 | 0] = pick([...fitting], weight);
  return set;
}

const killThreshold = () => killFiredBefore ? pbAtStart + KILL_PB_MARGIN : KILL_FIRST_AT;
const killActive = () => brutal && !firstGame && score >= Math.max(killThreshold(), killResumeAt);

/* Uses only the normal shapes, chosen against the current board. One piece is the
   tightest that still fits (so never an instant game over), the other two are the worst. */
function killSet() {
  const rated = SHAPES.map(s => ({ s, n: spots(board, s).length }))
    .sort((a, b) => a.n - b.n || b.s.cells.length - a.s.cells.length);
  const fitting = rated.filter(r => r.n > 0);
  const hardest = rated.slice(0, 8).map(r => r.s);
  const set = [pick(hardest, s => s.cells.length), pick(hardest, s => s.cells.length)];
  if (fitting.length) {
    const tight = fitting.slice(0, 4).map(r => r.s);
    set.splice(Math.random() * 3 | 0, 0, pick(tight, s => s.cells.length));
  } else set.push(pick(hardest, s => s.cells.length));
  return set;
}

function deal() {
  const kill = killActive();
  if (kill) { store.set('killFired', true); if (!brutalShown) { brutalShown = true; toast('Brutal mode: hardest pieces'); } }
  tray = (kill ? killSet() : fairSet()).map(piece);
}

/* Revive: helpful pieces shaped for the gaps. Each fits right now; line clears come first,
   then the snuggest fit, planned one after another. */
function reviveSet() {
  const open = SHAPES.filter(s => fits(board, s));
  let sim = board.map(r => r.slice());
  const set = [];
  for (let n = 0; n < 3; n++) {
    let choice = null;
    for (const s of open) for (const [x, y] of spots(sim, s)) {
      const l = wouldClear(sim, s, x, y), own = new Set(s.cells.map(([cx, cy]) => (x + cx) + ',' + (y + cy)));
      let edges = 0, touching = 0;
      s.cells.forEach(([cx, cy]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const px = x + cx + dx, py = y + cy + dy;
        if (own.has(px + ',' + py)) return;
        edges++;
        if (px < 0 || py < 0 || px >= N || py >= N || sim[py][px]) touching++;
      }));
      const value = (l.rows.length + l.cols.length) * 100 + touching / edges * 20 + s.cells.length + Math.random() * 3 - (set.includes(s) ? 8 : 0);
      if (!choice || value > choice.value) choice = { s, x, y, value };
    }
    if (!choice) { set.push(open[Math.random() * open.length | 0]); continue; }
    set.push(choice.s);
    const l = wouldClear(sim, choice.s, choice.x, choice.y);
    choice.s.cells.forEach(([cx, cy]) => sim[choice.y + cy][choice.x + cx] = 1);
    l.rows.forEach(r => sim[r].fill(null));
    l.cols.forEach(c => sim.forEach(r => r[c] = null));
  }
  tray = set.map(piece);
  killResumeAt = score + KILL_REVIVE_WAIT;
}

const anyMove = () => tray.some(p => p && fits(board, p.shape));

/* ---------- audio and haptics ---------- */
let actx;
function tone(freq, dur, when = 0, type = 'square', vol = 0.06) {
  if (muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended' && state !== 'ad') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + when;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
function buzz(ms) {
  if (muted) return;
  const h = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics;
  if (h) h.vibrate({ duration: ms }).catch(() => {});
  else if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(ms);
}

/* ---------- game flow ---------- */
const $ = id => document.getElementById(id);
let particles = [], flashes = [], beams = [], rings = [], pops = [], shake = 0, drag = null, newBestShown;

function newGame() {
  gen++;
  board = Array.from({ length: N }, () => Array(N).fill(null));
  score = 0; combo = 0; sinceClear = 0; killResumeAt = 0; revivePrompted = false; counted = false; newBestShown = false;
  pbAtStart = best; brutalShown = false;
  firstGame = store.get('games', 0) === 0;
  killFiredBefore = store.get('killFired', false);
  setStage(0);
  drag = null; particles = []; flashes = []; beams = []; rings = []; pops = []; shake = 0;
  state = 'play';
  deal();
  hide();
  hud();
  Ads.preload();
}

function place(i, x, y) {
  const p = tray[i];
  if (state !== 'play' || !p || !canPlace(board, p.shape, x, y)) return false;
  const d = daily();
  if (!counted) { counted = true; store.set('games', store.get('games', 0) + 1); }
  if (d.last !== d.day) { d.streak++; d.last = d.day; }
  p.shape.cells.forEach(([cx, cy]) => board[y + cy][x + cx] = p.color);
  tray[i] = null;
  score += p.shape.cells.length;
  tone(220, 0.07); buzz(12);

  const { rows, cols } = fullLines(board), lines = rows.length + cols.length;
  if (lines) {
    combo++; sinceClear = 0;
    const mult = 1 + (combo - 1) * 0.5;
    let gain = Math.round((80 * lines + 40 * lines * (lines - 1)) * mult);
    const cells = new Set();
    rows.forEach(r => { for (let c = 0; c < N; c++) cells.add(r * N + c); });
    cols.forEach(c => { for (let r = 0; r < N; r++) cells.add(r * N + c); });
    cells.forEach(k => {
      const cx = k % N, cy = k / N | 0, color = board[cy][cx];
      board[cy][cx] = null;
      flashes.push({ x: cx, y: cy, color, t: 1 });
      const count = 6 + Math.min(combo, 6);
      for (let n = 0; n < count; n++) particles.push({ x: cx + .5, y: cy + .5, vx: (Math.random() - .5) * .35, vy: -Math.random() * .28, t: 1, color: n % 4 ? tint(color) : '#fff', size: .1 + Math.random() * .14, a: Math.random() * 6 });
    });
    const empty = board.flat().every(v => !v);
    if (empty) gain += 1000;
    score += gain;
    shake = Math.min(30, 7 + lines * 4 + combo * 3 + (empty ? 8 : 0));
    rows.forEach(r => beams.push({ row: r, color: tint(p.color), t: 1 }));
    cols.forEach(col => beams.push({ col, color: tint(p.color), t: 1 }));
    const mx = x + p.shape.w / 2, my = y + p.shape.h / 2;
    rings.push({ x: mx, y: my, color: tint(p.color), t: 1 });
    if (combo > 1) rings.push({ x: mx, y: my, color: '#ffd93a', t: 1.3 });
    pops.push({ x: mx, y: my, text: '+' + gain, t: 1 });
    jolt(combo > 1 ? 'combo' : 'clear');
    for (let n = 0; n < lines + 1; n++) tone(440 * Math.pow(1.19, n + Math.min(combo, 6)), 0.18, n * 0.07, 'triangle', 0.12);
    buzz(25 + lines * 20);
    d.lines += lines;
    toast(empty ? 'BOARD CLEAR! +1000' : combo > 1 ? `COMBO x${mult}  +${gain}` : `+${gain}`);
  } else {
    if (++sinceClear >= 3) combo = 0;
    p.shape.cells.forEach(([cx, cy]) => flashes.push({ x: x + cx, y: y + cy, t: .6 }));
  }
  store.set('daily', d);

  if (score > best) {
    best = score; store.set('best', best);
    if (pbAtStart > 0 && !newBestShown) { newBestShown = true; toast('New best!'); }
  }
  if (stageFor(score) > stage) setStage(stageFor(score), true);
  if (tray.every(t => !t)) deal();
  hud();
  if (!anyMove()) stuck();
  return true;
}

function stuck() {
  state = 'over';
  drag = null;
  const g = gen;
  setTimeout(() => {
    if (g !== gen) return;
    if (revivePrompted) return gameOver();
    revivePrompted = true;
    show('revive');
  }, 600);
}

function watchAd() {
  if (state !== 'over') return;
  state = 'ad';
  hide();
  const g = gen;
  Ads.showRevive((rewarded, result) => {
    if (g !== gen) return;
    if (rewarded) {
      reviveSet();
      state = 'play';
      toast('Revived!');
      hud();
      if (!anyMove()) gameOver();
    } else gameOver(result === 'unavailable' ? 'No ad available right now' : 'Ad not finished, no revive');
  });
}

function gameOver(note = '') {
  state = 'over';
  $('overNote').textContent = note;
  $('finalScore').textContent = score;
  $('overBest').textContent = score > pbAtStart && pbAtStart > 0 ? 'New best!' : 'Best ' + best;
  show('over');
  Board.submit(best).catch(() => {});
}

/* ---------- UI ---------- */
function show(id) { hide(); $(id).classList.add('on'); }
function hide() { document.querySelectorAll('.modal').forEach(m => m.classList.remove('on')); }
let toastTimer, brutalShown = false;
function jolt(kind) {
  const b = document.body;
  b.classList.remove('combo', 'clear'); void b.offsetWidth; b.classList.add(kind);
}
function menu() {
  gen++;
  state = 'menu';
  drag = null;
  const d = daily();
  $('menuBest').textContent = best;
  brutalBtn();
  $('menuStreak').textContent = d.streak;
  $('menuGoal').textContent = Math.min(d.lines, DAILY_GOAL) + '/' + DAILY_GOAL;
  show('menu');
}
function toast(t) {
  const el = $('toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 1100);
}
function hud() {
  const d = daily();
  $('score').textContent = score;
  $('best').textContent = best;
  $('combo').textContent = combo > 1 ? `COMBO x${1 + (combo - 1) * 0.5}` : '';
  $('chase').style.width = Math.min(100, best ? score / best * 100 : 0) + '%';
  $('daily').textContent = `🔥 ${d.streak} day streak · ${d.lines >= DAILY_GOAL ? 'Daily goal done ✓' : `Clear ${DAILY_GOAL} lines today: ${d.lines}/${DAILY_GOAL}`}`;
  $('mute').textContent = muted ? '🔇' : '🔊';
}

async function ranks() {
  if (state !== 'menu') return;
  show('ranks');
  $('nameInput').value = Board.name();
  const list = $('rankList'), status = $('rankStatus');
  const row = (n, s, me) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
    a.textContent = n; b.textContent = s; li.append(a, b);
    if (me) li.className = 'me';
    list.append(li);
  };
  list.textContent = '';
  if (!Board.online) { status.textContent = 'Online ranking is not set up yet. This is your best on this phone.'; row(Board.name() || 'You', best, true); return; }
  status.textContent = 'Loading...';
  try {
    await Board.submit(best);
    const all = await Board.top();
    list.textContent = '';
    all.forEach(e => row(e.name, e.score, e.me));
    status.textContent = Board.name() ? (all.length ? '' : 'No scores yet.') : 'Save a name to join the ranking.';
  } catch (e) { status.textContent = "Couldn't load the ranking. Check your internet."; }
}

/* ---------- canvas ---------- */
const cv = $('cv'), ctx = cv.getContext('2d');
let W, H, cell, bx, by, trayY, trayH;
function resize() {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  W = r.width; H = r.height;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cell = Math.floor(Math.min(W - 20, H * 0.68) / N);
  bx = (W - cell * N) / 2; by = 8;
  trayY = by + cell * N + 12; trayH = H - trayY;
}
function block(x, y, s, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.18); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.fillRect(x + s * .18, y + s * .12, s * .64, s * .14);
  ctx.globalAlpha = 1;
}
function target() {
  if (!drag) return null;
  const s = tray[drag.i].shape;
  const left = drag.x - s.w * cell / 2, top = drag.y - s.h * cell - cell; // lifted above the finger
  const gx = Math.round((left - bx) / cell), gy = Math.round((top - by) / cell);
  return { left, top, gx, gy, ok: canPlace(board, s, gx, gy) };
}
function frame() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > .3) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= .86; }
  const t = target();
  // lines this drop would complete take the dragged piece's color
  const l = t && t.ok ? wouldClear(board, tray[drag.i].shape, t.gx, t.gy) : null;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    block(bx + x * cell, by + y * cell, cell, '#232a4d');
    if (!board[y][x]) continue;
    const going = l && (l.rows.includes(y) || l.cols.includes(x));
    block(bx + x * cell, by + y * cell, cell, tint(going ? tray[drag.i].color : board[y][x]));
  }
  if (l) {
    const p = tray[drag.i];
    p.shape.cells.forEach(([x, y]) => block(bx + (t.gx + x) * cell, by + (t.gy + y) * cell, cell, tint(p.color), .4));
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    l.rows.forEach(r => ctx.fillRect(bx, by + r * cell, cell * N, cell));
    l.cols.forEach(c => ctx.fillRect(bx + c * cell, by, cell, cell * N));
  }
  beams = beams.filter(f => (f.t -= .045) > 0);
  beams.forEach(f => {
    const thick = cell * (.2 + f.t), mid = ((f.row ?? f.col) + .5) * cell;
    ctx.globalAlpha = Math.min(1, f.t); ctx.fillStyle = f.color; ctx.shadowColor = f.color; ctx.shadowBlur = 24;
    if (f.row !== undefined) ctx.fillRect(0, by + mid - thick / 2, W, thick);
    else ctx.fillRect(bx + mid - thick / 2, by, thick, cell * N);
  });
  rings = rings.filter(f => (f.t -= .035) > 0);
  rings.forEach(f => {
    ctx.globalAlpha = Math.min(1, f.t); ctx.strokeStyle = f.color; ctx.lineWidth = 2 + f.t * 6;
    ctx.beginPath(); ctx.arc(bx + f.x * cell, by + f.y * cell, Math.max(0, 1.3 - f.t) * cell * 4, 0, 7); ctx.stroke();
  });
  ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  flashes = flashes.filter(f => (f.t -= .06) > 0);
  flashes.forEach(f => block(bx + f.x * cell + cell * (1 - f.t) / 2, by + f.y * cell + cell * (1 - f.t) / 2, cell * f.t, '#fff', f.t));
  particles = particles.filter(p => (p.t -= .02) > 0);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.vy += .012;
    ctx.globalAlpha = p.t; ctx.fillStyle = p.color;
    ctx.save(); ctx.translate(bx + p.x * cell, by + p.y * cell); ctx.rotate(p.a += .2);
    const s = cell * p.size; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
  });
  pops = pops.filter(f => (f.t -= .018) > 0);
  pops.forEach(f => {
    ctx.globalAlpha = Math.min(1, f.t * 2); ctx.font = `900 ${cell * .7}px system-ui`; ctx.textAlign = 'center';
    const x = bx + Math.max(1, Math.min(N - 1, f.x)) * cell, y = by + f.y * cell - (1 - f.t) * cell * 2;
    ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, x, y); ctx.fillStyle = '#fff'; ctx.fillText(f.text, x, y);
  });
  ctx.globalAlpha = 1;
  ctx.restore();
  tray.forEach((p, i) => {
    if (!p || (drag && drag.i === i)) return;
    const s = p.shape, sz = Math.min(cell * .55, (W / 3 - 8) / 5, (trayH - 8) / 5);
    const ox = W / 3 * (i + .5) - s.w * sz / 2, oy = trayY + trayH / 2 - s.h * sz / 2;
    const a = fits(board, s) ? 1 : .3;
    s.cells.forEach(([x, y]) => block(ox + x * sz, oy + y * sz, sz, tint(p.color), a));
  });
  if (t) tray[drag.i].shape.cells.forEach(([x, y]) => block(t.left + x * cell, t.top + y * cell, cell, tint(tray[drag.i].color), .95));
  requestAnimationFrame(frame);
}

const point = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener('pointerdown', e => {
  if (state !== 'play' || drag) return;
  const p = point(e);
  if (p.y < trayY - 10) return;
  const i = Math.max(0, Math.min(2, p.x / (W / 3) | 0));
  if (!tray[i]) return;
  drag = { i, id: e.pointerId, ...p };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) Object.assign(drag, point(e)); });
cv.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const t = target(), i = drag.i;
  drag = null;
  if (t.ok) place(i, t.gx, t.gy);
});
cv.addEventListener('pointercancel', () => drag = null);

$('watch').onclick = watchAd;
$('nothanks').onclick = () => gameOver();
$('again').onclick = newGame;
$('play').onclick = () => { tone(520, 0.12, 0, 'triangle', 0.12); buzz(15); newGame(); };
$('home').onclick = menu;
$('ranksBtn').onclick = ranks;
$('back').onclick = menu;
$('saveName').onclick = () => { Board.setName($('nameInput').value); ranks(); };
function brutalBtn() { $('brutal').textContent = 'Brutal mode: ' + (brutal ? 'ON' : 'OFF'); }
$('brutal').onclick = () => { brutal = !brutal; store.set('brutal', brutal); brutalBtn(); };
$('mute').onclick = () => { muted = !muted; store.set('muted', muted); hud(); };
Ads.onPause = () => { drag = null; if (actx) actx.suspend(); };
Ads.onResume = () => { if (actx) actx.resume(); };
window.addEventListener('resize', resize);

Ads.init();
resize();
newGame();
menu();
frame();

})();
