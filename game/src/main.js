// Kamar Lentera Terakhir / The Lantern Keeper's Room — canvas escape room.
// One storm-locked lighthouse keeper's room, a chain of hidden-in-plain-sight
// clues, an inventory bar, a safe keypad, a gear dial and a five-minute candle.
import { createGame, interact, enterCode, tick, objective, hint, shotState, mulberry32, SAFE_CODE, DIAL_TARGET } from './logic.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');
const rng = mulberry32(seed * 7919 + 13);

let state = shot ? shotState(shot, seed) : createGame(seed);
let started = Boolean(shot);
let keypadOpen = shot === 'keypad';
let keypadEntry = shot === 'keypad' ? '27' : '';
let shake = 0;
let toast = '';
let hover = null;
const keeper = { x: 640, y: 600, tx: 640, ty: 600, face: 1, walk: 0, pending: null };
if (shot === 'play') { keeper.x = keeper.tx = 430; }
if (shot === 'keypad') { keeper.x = keeper.tx = 1010; }
if (shot === 'end') { keeper.x = keeper.tx = 1080; keeper.face = 1; }

// Seeded decoration: dust motes + rain streaks (deterministic per seed).
const dust = Array.from({ length: 70 }, () => ({ x: rng() * W, y: rng() * 560, r: 1 + rng() * 2.2, p: rng() * 6.28 }));
const rain = Array.from({ length: 46 }, () => ({ x: rng(), y: rng(), v: 0.5 + rng() * 0.7 }));
const stars = Array.from({ length: 26 }, () => ({ x: rng(), y: rng() * 0.5 }));

// Hotspots: id, rect, label. The room is one frame; everything is clickable.
const HOTSPOTS = [
  { id: 'window', x: 70, y: 90, w: 190, h: 250, label: 'Jendela badai' },
  { id: 'painting', x: 330, y: 95, w: 230, h: 165, label: 'Lukisan mercusuar' },
  { id: 'clock', x: 610, y: 80, w: 105, h: 130, label: 'Jam dinding 07.41' },
  { id: 'books', x: 745, y: 120, w: 170, h: 265, label: 'Rak buku log' },
  { id: 'door', x: 1055, y: 105, w: 175, h: 430, label: 'Pintu besi (3 pengunci)' },
  { id: 'dial', x: 1092, y: 300, w: 100, h: 100, label: 'Dial roda gigi' },
  { id: 'gearSlot', x: 1092, y: 415, w: 100, h: 62, label: 'Slot roda gigi' },
  { id: 'desk', x: 300, y: 390, w: 300, h: 150, label: 'Meja & laci terkunci' },
  { id: 'lantern', x: 520, y: 315, w: 70, h: 80, label: 'Lentera UV' },
  { id: 'candle', x: 345, y: 320, w: 55, h: 75, label: 'Lilin (timer)' },
  { id: 'safe', x: 930, y: 420, w: 130, h: 125, label: 'Brankas keypad' },
  { id: 'rug', x: 470, y: 565, w: 330, h: 70, label: 'Keset' },
  { id: 'plant', x: 95, y: 445, w: 110, h: 125, label: 'Tanaman layu' },
];
const ITEM_LABEL = { brassKey: 'Kunci kuningan', battery: 'Baterai', note: 'Catatan', silverKey: 'Kunci perak', gear: 'Roda gigi' };

// ---- procedural WebAudio (no external files) ----
let audio = null;
function sfx(kind) {
  if (shot) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { click: [660], key: [880, 1320], unlock: [523, 784, 1046], locked: [180, 150], error: [220, 196], power: [392, 587, 880], reveal: [1046, 1318, 1568], gear: [330, 440], dial: [740], keypad: [990], win: [523, 659, 784, 1046, 1318] }[kind] || [660];
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = kind === 'error' || kind === 'locked' ? 'sawtooth' : 'sine';
      o.frequency.value = f;
      const t = audio.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.25);
    });
  } catch { /* audio is decoration */ }
}

function act(result) { sfx(result.sfx); if (!result.ok) shake = 8; }
function doInteract(id) {
  if (id === 'safe' && !state.flags.safeOpen && state.phase === 'playing') {
    act(interact(state, 'safe')); keypadOpen = true; keypadEntry = ''; return;
  }
  act(interact(state, id));
}
function restart() {
  state = createGame(seed); keypadOpen = false; keypadEntry = ''; started = true;
  keeper.x = keeper.tx = 640; keeper.y = keeper.ty = 600; keeper.pending = null;
}

// ---- input ----
function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  const p = pos(e);
  hover = HOTSPOTS.find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) || null;
  canvas.style.cursor = hover || keypadOpen ? 'pointer' : 'default';
});
canvas.addEventListener('click', (e) => {
  const p = pos(e);
  if (!started) { started = true; sfx('click'); return; }
  if (keypadOpen) { keypadClick(p); return; }
  if (state.phase !== 'playing') return;
  const hit = [...HOTSPOTS].reverse().find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h);
  // Inventory note is clickable too.
  if (p.y > 648 && state.inventory.includes('note')) {
    const idx = state.inventory.indexOf('note');
    if (p.x > 130 + idx * 118 && p.x < 130 + idx * 118 + 108) { doInteract('note'); return; }
  }
  if (hit) {
    keeper.tx = Math.max(120, Math.min(1160, hit.x + hit.w / 2));
    keeper.ty = Math.max(520, Math.min(625, hit.y + hit.h + 55));
    keeper.pending = hit.id;
  } else { keeper.tx = Math.max(80, Math.min(1200, p.x)); keeper.ty = Math.max(500, Math.min(630, p.y)); keeper.pending = null; }
});
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (!started) { started = true; return; }
  if (k === 'r') restart();
  if (k === 'h') { toast = 'Petunjuk: ' + hint(state); }
  if (k === 'i') { toast = state.inventory.length ? 'Inventaris: ' + state.inventory.map((i) => ITEM_LABEL[i]).join(', ') : 'Inventaris kosong.'; }
  if (keypadOpen) {
    if (/^[0-9]$/.test(k) && keypadEntry.length < 4) keypadEntry += k;
    if (k === 'backspace') keypadEntry = keypadEntry.slice(0, -1);
    if (k === 'enter') submitCode();
    if (k === 'escape') keypadOpen = false;
    return;
  }
  if (k === 'e') {
    const near = HOTSPOTS.map((h) => ({ h, d: Math.hypot(keeper.x - (h.x + h.w / 2), keeper.y - (h.y + h.h / 2)) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 330) doInteract(near.h.id);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function submitCode() {
  const r = enterCode(state, keypadEntry);
  act(r);
  if (r.ok) { keypadOpen = false; keypadEntry = ''; } else { shake = 12; keypadEntry = ''; }
}
const KP = { x: 465, y: 150, w: 350, h: 420 };
function keypadClick(p) {
  const bx = KP.x + 45, by = KP.y + 150, bw = 78, bh = 52, gap = 12;
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
  labels.forEach((lab, i) => {
    const x = bx + (i % 3) * (bw + gap), y = by + Math.floor(i / 3) * (bh + gap);
    if (p.x >= x && p.x <= x + bw && p.y >= y && p.y <= y + bh) {
      sfx('keypad');
      if (lab === 'C') keypadEntry = '';
      else if (lab === 'OK') submitCode();
      else if (keypadEntry.length < 4) keypadEntry += lab;
    }
  });
  if (p.x > KP.x + KP.w - 48 && p.y < KP.y + 48) keypadOpen = false;
}

// ---- drawing helpers ----
function rr(x, y, w, h, r, fill, stroke) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}
function text(str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lh = 24) {
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { text(line, x, yy, size, color); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) text(line.trim(), x, yy, size, color);
  return yy;
}
function drawKey(x, y, color, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(-14, 0, 10, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(26, 0); ctx.moveTo(18, 0); ctx.lineTo(18, 10); ctx.moveTo(26, 0); ctx.lineTo(26, 12); ctx.stroke();
  ctx.restore();
}
function drawGear(x, y, r, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
  for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate((i * Math.PI) / 4); ctx.fillRect(-4, -r - 7, 8, 12); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#1b2436'; ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, 6.29); ctx.fill();
  ctx.restore();
}
function drawPadlock(x, y, open, color = '#c9a227') {
  ctx.strokeStyle = '#d7dde8'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(x, y - 8, 13, Math.PI, open ? Math.PI * 1.7 : 0); ctx.stroke();
  rr(x - 18, y - 8, 36, 32, 6, color, '#7a5c00');
  ctx.fillStyle = '#2a2100'; ctx.beginPath(); ctx.arc(x, y + 5, 5, 0, 6.29); ctx.fill();
  ctx.fillRect(x - 2, y + 5, 4, 9);
}

// ---- room rendering ----
function drawRoom(t) {
  const f = state.flags;
  // Wall + floor
  const wall = ctx.createLinearGradient(0, 0, 0, 545);
  wall.addColorStop(0, '#31405e'); wall.addColorStop(1, '#22304a');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, 545);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;
  for (let y = 60; y < 545; y += 54) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (let x = 40; x < W; x += 150) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 545); ctx.stroke(); }
  const floor = ctx.createLinearGradient(0, 545, 0, 648);
  floor.addColorStop(0, '#5d4230'); floor.addColorStop(1, '#3d2a1e');
  ctx.fillStyle = floor; ctx.fillRect(0, 545, W, 103);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < W; x += 92) { ctx.beginPath(); ctx.moveTo(x, 545); ctx.lineTo(x - 30, 648); ctx.stroke(); }
  ctx.fillStyle = '#16203a'; ctx.fillRect(0, 532, W, 14);

  // Window with storm
  rr(62, 82, 206, 266, 10, '#0d1830', '#6b4f35');
  const sky = ctx.createLinearGradient(0, 90, 0, 340);
  sky.addColorStop(0, '#10264d'); sky.addColorStop(1, '#1d4e6e');
  ctx.fillStyle = sky; ctx.fillRect(74, 94, 182, 242);
  ctx.fillStyle = '#e8eefc'; ctx.beginPath(); ctx.arc(218, 138, 24, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#10264d'; ctx.beginPath(); ctx.arc(206, 130, 21, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const s of stars) ctx.fillRect(80 + s.x * 170, 100 + s.y * 200, 2, 2);
  ctx.strokeStyle = 'rgba(170,210,255,0.65)'; ctx.lineWidth = 2;
  for (const r of rain) {
    const rx = 78 + ((r.x + t * 0.03) % 1) * 174;
    const ry = 96 + ((r.y + t * r.v * 0.55) % 1) * 232;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15); ctx.stroke();
  }
  ctx.strokeStyle = '#39465e'; ctx.lineWidth = 7;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(105 + i * 42, 94); ctx.lineTo(105 + i * 42, 336); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(74, 215); ctx.lineTo(256, 215); ctx.stroke();
  if (Math.sin(t * 0.7) > 0.985) { ctx.fillStyle = 'rgba(220,235,255,0.35)'; ctx.fillRect(74, 94, 182, 242); }

  // Painting (lighthouse; UV reveals the code)
  rr(322, 87, 246, 181, 8, '#8a6a2f', '#5d4517');
  const sea = ctx.createLinearGradient(0, 97, 0, 258);
  sea.addColorStop(0, '#274b73'); sea.addColorStop(0.62, '#1c3a5c'); sea.addColorStop(0.63, '#123a4d'); sea.addColorStop(1, '#0d2c3d');
  ctx.fillStyle = sea; ctx.fillRect(334, 99, 222, 157);
  ctx.fillStyle = 'rgba(255,230,160,0.5)';
  ctx.beginPath(); ctx.moveTo(445, 128); ctx.lineTo(540, 104); ctx.lineTo(540, 150); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(445, 128); ctx.lineTo(352, 106); ctx.lineTo(352, 148); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#c33' : '#e8e2d4'; ctx.fillRect(430, 128 + i * 24, 30, 24); }
  ctx.fillStyle = '#222'; ctx.fillRect(426, 116, 38, 14);
  ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(445, 123, 7, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(370 + i * 48, 238 + (i % 2) * 8, 16, 3.4, 6); ctx.stroke(); }
  if (f.codeRevealed) {
    ctx.save(); ctx.shadowColor = '#b26bff'; ctx.shadowBlur = 16;
    text(SAFE_CODE.split('').join(' '), 445, 240, 40, '#e3b8ff', 'center', '800');
    ctx.restore();
    text('kode di depan mata!', 445, 282, 15, '#cfa8ff', 'center', '700');
  }

  // Clock stopped at 07.41
  ctx.fillStyle = '#6b4f35'; ctx.beginPath(); ctx.arc(662, 145, 58, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#efe6cf'; ctx.beginPath(); ctx.arc(662, 145, 49, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#334';
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; ctx.fillRect(660 + Math.sin(a) * 41, 143 - Math.cos(a) * 41, 4, 4); }
  ctx.strokeStyle = '#223'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(662, 145); ctx.lineTo(662 + 24, 145 + 18); ctx.stroke(); // hour ~7
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(662, 145); ctx.lineTo(662 + 30, 145 - 26); ctx.stroke(); // minute 41
  text('07.41', 662, 222, 16, '#cfe0ff', 'center', '700');

  // Bookshelf
  rr(738, 112, 184, 280, 6, '#4a3524', '#2e2015');
  const bookColors = ['#a33', '#2a6', '#36c', '#c93', '#73c', '#a62', '#268', '#933'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = 132 + shelf * 86;
    for (let i = 0; i < 8; i++) {
      const bw = 15 + ((i * 7 + shelf * 3) % 8);
      ctx.fillStyle = bookColors[(i + shelf * 3) % 8];
      ctx.fillRect(752 + i * 20, y + (i % 3) * 3, bw, 62 - (i % 3) * 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(752 + i * 20 + 3, y + 10, bw - 6, 3);
    }
    ctx.fillStyle = '#33241a'; ctx.fillRect(744, y + 64, 172, 9);
  }
  text('LOG', 830, 382, 14, '#e8d9b0', 'center', '800');

  // Desk + drawer + candle + lantern
  ctx.fillStyle = '#6e4f33'; ctx.fillRect(292, 448, 316, 18);
  ctx.fillStyle = '#543c27'; ctx.fillRect(306, 466, 288, 74);
  rr(430, 478, 150, 48, 5, f.drawerOpen ? '#2e2015' : '#63482e', '#2e2015');
  if (f.drawerOpen) { ctx.fillStyle = '#8a6a45'; ctx.fillRect(438, 492, 134, 26); text('laci terbuka', 505, 505, 14, '#ffe9b8', 'center', '700'); }
  else { ctx.fillStyle = '#c9a227'; ctx.beginPath(); ctx.arc(505, 502, 8, 0, 6.29); ctx.fill(); ctx.fillStyle = '#2a2100'; ctx.fillRect(503, 502, 4, 10); text('laci terkunci', 505, 535, 13, '#d8c9a8', 'center'); }
  // candle (timer visual)
  const candleH = 18 + (state.timeLeft / 300) * 42;
  ctx.fillStyle = '#e8ddc4'; ctx.fillRect(360, 448 - candleH, 22, candleH);
  const flick = Math.sin(t * 13) * 2 + Math.sin(t * 29) * 1.2;
  ctx.save(); ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#ffcf6e'; ctx.beginPath();
  ctx.ellipse(371 + flick, 448 - candleH - 12, 7, 13 + flick, flick * 0.04, 0, 6.29); ctx.fill(); ctx.restore();
  const glow = ctx.createRadialGradient(371, 400, 10, 371, 400, 260);
  glow.addColorStop(0, 'rgba(255,180,80,0.20)'); glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow; ctx.fillRect(80, 140, 600, 500);
  // lantern
  rr(528, 338, 54, 72, 9, f.lanternLit ? '#4b2a72' : '#333c4e', '#141a28');
  ctx.strokeStyle = '#141a28'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(555, 336, 16, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = f.lanternLit ? '#cfa8ff' : '#5a6a84';
  ctx.beginPath(); ctx.arc(555, 374, 17, 0, 6.29); ctx.fill();
  if (f.lanternLit) {
    ctx.save(); ctx.shadowColor = '#a55cff'; ctx.shadowBlur = 30;
    ctx.fillStyle = 'rgba(165,92,255,0.35)';
    ctx.beginPath(); ctx.moveTo(540, 360); ctx.lineTo(360, 130); ctx.lineTo(540, 110); ctx.lineTo(566, 360); ctx.closePath(); ctx.fill();
    ctx.restore();
    text('UV ON', 555, 428, 14, '#cfa8ff', 'center', '800');
  } else text('lentera UV', 555, 428, 13, '#aebdd6', 'center');

  // Plant + rug (brass key hiding place)
  ctx.fillStyle = '#9a5a3a'; ctx.beginPath(); ctx.moveTo(118, 520); ctx.lineTo(188, 520); ctx.lineTo(176, 572); ctx.lineTo(130, 572); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a7a4f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = -0.5 + i * 0.32;
    ctx.beginPath(); ctx.moveTo(153, 522);
    ctx.quadraticCurveTo(153 + Math.sin(a) * 46, 478, 153 + Math.sin(a) * 68, 452 + Math.abs(i - 2.5) * 12); ctx.stroke();
  }
  const rugLift = f.rugLifted ? -16 : 0;
  rr(462, 566 + rugLift, 346, 66, 12, '#7a2e3a', '#4d1a24');
  rr(482, 578 + rugLift, 306, 42, 9, '#93394a');
  ctx.strokeStyle = '#e8c98a'; ctx.lineWidth = 2; ctx.strokeRect(500, 586 + rugLift, 270, 26);
  if (f.rugLifted) text('keset terangkat — kunci ditemukan', 635, 640, 13, '#ffd9a0', 'center', '700');
  else text('keset', 635, 600, 15, '#f3d9c8', 'center', '700');

  // Safe with keypad
  rr(922, 412, 146, 140, 10, '#2c3648', '#121a2a');
  rr(936, 426, 118, 112, 8, f.safeOpen ? '#101623' : '#39465e', '#121a2a');
  if (f.safeOpen) { text('TERBUKA', 995, 468, 17, '#8fe3a8', 'center', '800'); drawKey(985, 502, '#d7dde8', 0.9); drawGear(1022, 502, 15, '#c9a227', t); }
  else {
    rr(962, 438, 66, 30, 4, '#0d2b1d', '#57d98d');
    text('• • • •', 995, 454, 18, '#7dffb0', 'center', '800');
    ctx.fillStyle = '#cfe0ff';
    for (let r2 = 0; r2 < 3; r2++) for (let c = 0; c < 3; c++) { ctx.beginPath(); ctx.arc(972 + c * 23, 488 + r2 * 20, 6, 0, 6.29); ctx.fill(); }
    text('BRANKAS', 995, 402, 14, '#cfe0ff', 'center', '800');
  }

  // Iron door: padlock, gear dial, gear slot — three locks in one frame
  rr(1046, 96, 192, 448, 10, '#20293c', '#0d1322');
  const doorShift = f.doorOpen ? -118 : 0;
  rr(1060 + doorShift, 110, 164, 420, 8, '#3d4c68', '#141c2e');
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(1060 + doorShift + i * 41, 110); ctx.lineTo(1060 + doorShift + i * 41, 530); ctx.stroke(); }
  ctx.fillStyle = '#141c2e';
  for (const [rx, ry] of [[1076, 128], [1208, 128], [1076, 512], [1208, 512]]) { ctx.beginPath(); ctx.arc(rx + doorShift, ry, 6, 0, 6.29); ctx.fill(); }
  if (f.doorOpen) {
    const dawn = ctx.createLinearGradient(1120, 110, 1238, 530);
    dawn.addColorStop(0, '#ffd98a'); dawn.addColorStop(1, '#7fb2d9');
    ctx.fillStyle = dawn; ctx.fillRect(1124, 110, 114, 420);
    text('BEBAS!', 1181, 300, 30, '#5d4517', 'center', '800');
  }
  const sh = shake > 0 ? Math.sin(t * 60) * shake * 0.5 : 0;
  drawPadlock(1142 + doorShift + sh, 218, f.doorOpen, '#c9a227');
  text(f.doorOpen ? 'gembok perak terbuka' : 'gembok perak', 1142 + doorShift, 262, 13, '#e8d9b0', 'center', '700');
  // dial
  ctx.fillStyle = '#141c2e'; ctx.beginPath(); ctx.arc(1142 + doorShift, 350, 52, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8fa3c4'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(1142 + doorShift, 350, 52, 0, 6.29); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const x = 1142 + doorShift + Math.cos(a) * 40, y = 350 + Math.sin(a) * 40;
    ctx.fillStyle = i === DIAL_TARGET ? '#7dffb0' : '#5a6a84';
    ctx.beginPath(); ctx.arc(x, y, i === DIAL_TARGET ? 7 : 4, 0, 6.29); ctx.fill();
  }
  const da = (state.dialPos / 8) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = f.dialAligned ? '#7dffb0' : '#ffd98a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1142 + doorShift, 350);
  ctx.lineTo(1142 + doorShift + Math.cos(da) * 38, 350 + Math.sin(da) * 38); ctx.stroke();
  text(f.dialAligned ? 'dial sejajar rune ✓' : `dial ${state.dialPos}/8 → rune ${DIAL_TARGET}`, 1142 + doorShift, 420, 13, '#cfe0ff', 'center', '700');
  // gear slot
  rr(1098 + doorShift, 438, 88, 52, 8, '#141c2e', '#39465e');
  if (f.gearInstalled) drawGear(1142 + doorShift, 464, 17, '#c9a227', state.dialPos * 0.8);
  else text('slot roda gigi', 1142 + doorShift, 464, 12, '#8fa3c4', 'center');
  text('PINTU BESI', 1142, 80, 16, '#e8eefc', 'center', '800');

  // Dust motes
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  for (const d of dust) { ctx.beginPath(); ctx.arc(d.x + Math.sin(t * 0.4 + d.p) * 9, d.y + Math.cos(t * 0.3 + d.p) * 6, d.r, 0, 6.29); ctx.fill(); }
  if (hover && !keypadOpen && state.phase === 'playing') {
    ctx.strokeStyle = 'rgba(255,217,138,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.strokeRect(hover.x, hover.y, hover.w, hover.h); ctx.setLineDash([]);
    const label = hover.label;
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 22;
    rr(Math.min(hover.x, W - tw - 8), Math.max(52, hover.y - 36), tw, 28, 7, 'rgba(10,16,30,0.88)');
    text(label, Math.min(hover.x, W - tw - 8) + 11, Math.max(52, hover.y - 36) + 14, 16, '#ffd98a');
  }
}

function drawKeeper(t) {
  const { x, y, face, walk } = keeper;
  const bob = Math.sin(walk * 14) * (Math.abs(keeper.tx - x) > 4 ? 3 : Math.sin(t * 2) * 1.2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y + 6, 30, 8, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#274b73'; rr(x - 17, y - 62 + bob, 34, 52, 10, '#274b73'); // coat
  ctx.fillStyle = '#1d3a5c'; ctx.fillRect(x - 17, y - 26 + bob, 34, 8);
  ctx.fillStyle = '#e8b98a'; ctx.beginPath(); ctx.arc(x, y - 76 + bob, 15, 0, 6.29); ctx.fill(); // head
  ctx.fillStyle = '#c9a227'; ctx.fillRect(x - 19, y - 92 + bob, 38, 7); // hat brim
  rr(x - 12, y - 108 + bob, 24, 18, 5, '#a8841c');
  ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(x + face * 6, y - 76 + bob, 2.4, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#274b73'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const swing = Math.sin(walk * 14) * 8;
  ctx.beginPath(); ctx.moveTo(x - 14, y - 54 + bob); ctx.lineTo(x - 22, y - 28 + bob + swing); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 14, y - 54 + bob); ctx.lineTo(x + 22 + face * 6, y - 30 + bob - swing); ctx.stroke();
  ctx.strokeStyle = '#333c4e'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(x - 8, y - 12 + bob); ctx.lineTo(x - 9 + swing, y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8, y - 12 + bob); ctx.lineTo(x + 9 - swing, y + 2); ctx.stroke();
  if (state.flags.lanternLit) {
    ctx.save(); ctx.shadowColor = '#a55cff'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#cfa8ff'; ctx.beginPath(); ctx.arc(x + 30 + face * 6, y - 24 + bob, 7, 0, 6.29); ctx.fill(); ctx.restore();
  }
}

function drawItemIcon(item, x, y, t) {
  if (item === 'brassKey') drawKey(x, y, '#e3b93c', 1);
  else if (item === 'silverKey') drawKey(x, y, '#d7dde8', 1);
  else if (item === 'gear') drawGear(x, y, 15, '#c9a227', t * 0.6);
  else if (item === 'battery') { rr(x - 10, y - 18, 20, 36, 4, '#2a9d5c', '#14532d'); ctx.fillStyle = '#d7dde8'; ctx.fillRect(x - 5, y - 23, 10, 6); text('+', x, y - 6, 16, '#fff', 'center', '800'); }
  else if (item === 'note') { rr(x - 14, y - 18, 28, 36, 3, '#efe6cf', '#b8a67a'); ctx.strokeStyle = '#8a7a55'; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 9, y - 9 + i * 8); ctx.lineTo(x + 9, y - 9 + i * 8); ctx.stroke(); } }
}

function drawHUD(t) {
  // Title + objective + timer
  rr(0, 0, W, 48, 0, 'rgba(10,16,30,0.92)');
  text('🗝 KAMAR LENTERA TERAKHIR', 18, 24, 20, '#ffd98a', 'left', '800');
  text('Tujuan: ' + objective(state), 430, 24, 17, '#e8eefc', 'left', '600');
  const mm = Math.floor(state.timeLeft / 60), ss = String(Math.floor(state.timeLeft % 60)).padStart(2, '0');
  const urgent = state.timeLeft < 60 && state.phase === 'playing';
  rr(1128, 8, 134, 32, 8, urgent ? '#7a1f2b' : '#1d2c47', urgent ? '#ff8fa3' : '#39465e');
  text(`🕯 ${mm}:${ss}`, 1195, 24, 19, urgent ? '#ffd9de' : '#ffd98a', 'center', '800');
  // Narrative box
  rr(18, 556, 400, 84, 10, 'rgba(10,16,30,0.88)', '#39465e');
  wrap(toast || state.message, 34, 578, 368, 16, '#e8eefc', 22);
  // Inventory bar
  rr(0, 648, W, 72, 0, 'rgba(10,16,30,0.95)');
  text('INVENTARIS', 18, 684, 15, '#8fa3c4', 'left', '800');
  const slots = Math.max(5, state.inventory.length);
  for (let i = 0; i < slots; i++) {
    const x = 130 + i * 118;
    rr(x, 656, 108, 56, 9, state.inventory[i] ? '#24344f' : '#16203a', '#39465e');
    if (state.inventory[i]) {
      drawItemIcon(state.inventory[i], x + 54, 676, t);
      text(ITEM_LABEL[state.inventory[i]], x + 54, 700, 12.5, '#e8eefc', 'center', '700');
    } else text('·', x + 54, 684, 20, '#39465e', 'center');
  }
  text('Klik objek / WASD+E · H petunjuk · R ulang', 1262, 684, 15, '#8fa3c4', 'right');
}

function drawKeypad() {
  ctx.fillStyle = 'rgba(5,8,16,0.72)'; ctx.fillRect(0, 0, W, H);
  const sh = shake > 0 ? Math.sin(performance.now() / 18) * shake * 0.6 : 0;
  rr(KP.x + sh, KP.y, KP.w, KP.h, 16, '#1d2c47', '#57d98d');
  text('BRANKAS — KEYPAD', KP.x + sh + KP.w / 2, KP.y + 34, 22, '#e8eefc', 'center', '800');
  text('✕', KP.x + sh + KP.w - 26, KP.y + 26, 20, '#ff8fa3', 'center', '800');
  rr(KP.x + sh + 45, KP.y + 62, KP.w - 90, 56, 8, '#0d2b1d', '#57d98d');
  const shown = (keypadEntry + '····').slice(0, 4).split('').join('  ');
  text(shown, KP.x + sh + KP.w / 2, KP.y + 90, 34, '#7dffb0', 'center', '800');
  text(state.flags.codeRevealed ? 'Kode dari lukisan UV…' : 'Kau belum tahu kodenya. Cari petunjuk!', KP.x + sh + KP.w / 2, KP.y + 136, 15, '#aebdd6', 'center');
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
  labels.forEach((lab, i) => {
    const x = KP.x + sh + 45 + (i % 3) * 90, y = KP.y + 150 + Math.floor(i / 3) * 64;
    rr(x, y, 78, 52, 10, lab === 'OK' ? '#2a9d5c' : lab === 'C' ? '#7a2e3a' : '#2c3e5e', '#4a5f86');
    text(lab, x + 39, y + 26, 22, '#fff', 'center', '800');
  });
}

function drawOverlay(t) {
  if (!started) {
    ctx.fillStyle = 'rgba(5,8,16,0.55)'; ctx.fillRect(0, 48, W, 600);
    rr(290, 190, 700, 300, 18, 'rgba(13,22,42,0.95)', '#c9a227');
    text('KAMAR LENTERA TERAKHIR', 640, 248, 42, '#ffd98a', 'center', '800');
    text("The Lantern Keeper's Room", 640, 288, 20, '#aebdd6', 'center');
    wrap('Badai mengunci pintu besi. Lilin bertahan 5 menit. Rantai petunjuk tersembunyi di depan matamu: kunci, laci, lentera UV, lukisan, brankas, roda gigi, dial, pintu.', 380, 332, 520, 18, '#e8eefc', 26);
    rr(490, 416, 300, 48, 12, '#c9a227');
    text('▶  KLIK UNTUK MULAI', 640, 440, 20, '#2a2100', 'center', '800');
    return;
  }
  if (state.phase === 'won' || state.phase === 'lost') {
    const won = state.phase === 'won';
    ctx.fillStyle = won ? 'rgba(40,30,5,0.45)' : 'rgba(2,4,10,0.78)';
    ctx.fillRect(0, 48, W, 600);
    rr(340, 210, 600, 250, 18, 'rgba(13,22,42,0.96)', won ? '#7dffb0' : '#ff8fa3');
    text(won ? '🔓 KAU KABUR!' : '🕯 LILIN PADAM…', 640, 272, 42, won ? '#7dffb0' : '#ff8fa3', 'center', '800');
    wrap(state.message, 400, 326, 480, 18, '#e8eefc', 26);
    const mm = Math.floor(state.timeLeft / 60), ss = String(Math.floor(state.timeLeft % 60)).padStart(2, '0');
    text(won ? `Sisa lilin ${mm}:${ss} · langkah ${state.moves} · petunjuk ${state.hintsUsed}` : 'Rantai petunjuknya tetap di sana, menunggu.', 640, 392, 17, '#aebdd6', 'center');
    rr(515, 408, 250, 42, 11, '#c9a227');
    text('R — MAIN LAGI', 640, 429, 18, '#2a2100', 'center', '800');
  }
}

// ---- main loop (fixed time in shot mode for deterministic screenshots) ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = shot ? 3.25 : now / 1000;
  if (!shot && started && state.phase === 'playing' && !keypadOpen) {
    tick(state, dt);
    const sp = 260 * dt;
    if (keys.has('a') || keys.has('arrowleft')) { keeper.tx = keeper.x - sp * 4; keeper.face = -1; }
    if (keys.has('d') || keys.has('arrowright')) { keeper.tx = keeper.x + sp * 4; keeper.face = 1; }
    if (keys.has('w') || keys.has('arrowup')) keeper.ty = Math.max(505, keeper.y - sp * 4);
    if (keys.has('s') || keys.has('arrowdown')) keeper.ty = Math.min(630, keeper.y + sp * 4);
  }
  const dx = keeper.tx - keeper.x, dy = keeper.ty - keeper.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 4 && !shot) {
    const step = Math.min(dist, 300 * dt);
    keeper.x += (dx / dist) * step; keeper.y += (dy / dist) * step;
    keeper.face = dx >= 0 ? 1 : -1; keeper.walk += dt;
  } else if (keeper.pending && !shot) {
    const id = keeper.pending; keeper.pending = null; doInteract(id);
  }
  if (shake > 0) shake = Math.max(0, shake - dt * 26);
  ctx.save();
  drawRoom(t); drawKeeper(t); drawHUD(t);
  if (keypadOpen) drawKeypad();
  drawOverlay(t);
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
