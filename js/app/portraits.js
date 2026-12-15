/* Kodla çizilen, tek tip (cel-shaded) portreler. Üretilmiş görsel yok.
 * Kişiler gfx/cast.js'teki SHEET'ten gelir; 3B figürlerle aynı kişi. 144 birimlik tuvale çizilir, her boyutta ölçeklenir. */
import { SHEET } from './gfx/cast.js';

export const CAST = {};
Object.keys(SHEET).forEach((k) => {
  const s = SHEET[k];
  CAST[k] = { ad: s.ad, rol: s.rol, none: !!s.none };
});
CAST.asistan = Object.assign({}, CAST.asistan, { none: false });
// anlatıcı: hikâye sesi, yüz yok (ui.js ad/rol/none alanlarını okur)
CAST.anlatici = { ad: '', rol: '', none: true };

const RIM = '#58d6d0', KEY = '#ffcf9a', INK = '#150d0b';

export function drawPortrait(canvas, id, mood) {
  const S = SHEET[id] || SHEET.anlatici, g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, u = W / 144;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.save(); g.scale(u, u);
  background(g);
  if (S.none || id === 'anlatici') { narrator(g); g.restore(); return; }
  const m = mood === 'endise' || mood === 'sert' || mood === 'kapali' ? mood : 'duz';
  figure(g, S, m, id);
  grade(g);
  g.restore();
}

function background(g) {
  const bg = g.createLinearGradient(0, 0, 0, 144); bg.addColorStop(0, '#17464f'); bg.addColorStop(1, '#081c24');
  g.fillStyle = bg; g.fillRect(0, 0, 144, 144);
  // ameliyathane ışığı: yumuşak ışık hâlesi
  const h = g.createRadialGradient(100, 24, 2, 100, 24, 70); h.addColorStop(0, 'rgba(255,214,160,.30)'); h.addColorStop(1, 'rgba(255,214,160,0)');
  g.fillStyle = h; g.fillRect(0, 0, 144, 144);
  g.fillStyle = 'rgba(88,214,208,.07)'; for (let i = 0; i < 4; i++) g.fillRect(6 + i * 36, 0, 14, 144);
}
function grade(g) {
  const v = g.createRadialGradient(72, 72, 50, 72, 72, 104); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,8,12,.5)');
  g.fillStyle = v; g.fillRect(0, 0, 144, 144);
}

function narrator(g) {
  // gökyüzü, silüet, hilal
  const sk = g.createLinearGradient(0, 0, 0, 144); sk.addColorStop(0, '#0b1f3a'); sk.addColorStop(0.7, '#244763'); sk.addColorStop(1, '#6b5b6e');
  g.fillStyle = sk; g.fillRect(0, 0, 144, 144);
  g.fillStyle = 'rgba(255,255,255,.7)'; [[20, 18], [44, 30], [110, 16], [126, 40], [86, 12], [30, 52]].forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, i % 2 ? 0.9 : 1.3, 0, 7); g.fill(); });
  // hilal
  g.fillStyle = '#f3e2b2'; g.beginPath(); g.arc(78, 48, 22, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(88, 42, 20, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  // yıldız
  star(g, 98, 44, 5, '#f3e2b2');
  // silüet: kule, kubbe, minareler, köprü
  g.fillStyle = '#0a1522';
  g.beginPath(); g.moveTo(0, 144); g.lineTo(0, 108); g.lineTo(14, 108); g.lineTo(14, 96); g.lineTo(18, 70); g.lineTo(22, 96); g.lineTo(22, 108);
  g.lineTo(38, 108); g.quadraticCurveTo(54, 80, 70, 108); g.lineTo(78, 108); g.lineTo(78, 84); g.lineTo(80, 76); g.lineTo(82, 84); g.lineTo(82, 108);
  g.lineTo(100, 108); g.lineTo(100, 90); g.lineTo(102, 80); g.lineTo(104, 90); g.lineTo(104, 108); g.lineTo(144, 104); g.lineTo(144, 144); g.closePath(); g.fill();
  g.fillStyle = '#ffd88a'; [[30, 118], [50, 122], [92, 118], [112, 120], [126, 116]].forEach(([x, y]) => g.fillRect(x, y, 2, 2));
  const w = g.createLinearGradient(0, 118, 0, 144); w.addColorStop(0, 'rgba(255,200,130,.25)'); w.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = w; g.fillRect(0, 118, 144, 26);
  grade(g);
}
function star(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr_ = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); } g.closePath(); g.fill(); }

/* ---------- ana figür ---------- */
function figure(g, S, mood, id) {
  const skin = mood === 'endise' && !S.pale ? S.skin : S.skin;
  const sh = shade(skin, -34), hi = shade(skin, 24);
  const wide = S.w || 1;
  const hw = 31 * (0.95 + 0.1 * wide), hh = 38;           // yüz yarı genişlik / yükseklik
  const cx = 72, cy = 66;
  const top = S.top || '#2c8ea4';
  // omuzlar + önlük
  g.fillStyle = top; rr(g, 16, 112, 112, 60, 30); g.fill();
  g.fillStyle = shade(top, -38); g.beginPath(); g.moveTo(16, 140); g.lineTo(128, 140); g.lineTo(128, 160); g.lineTo(16, 160); g.fill();
  // V yaka
  g.fillStyle = shade(skin, -20); g.beginPath(); g.moveTo(58, 112); g.lineTo(72, 130); g.lineTo(86, 112); g.closePath(); g.fill();
  g.strokeStyle = shade(top, 30); g.lineWidth = 2; g.beginPath(); g.moveTo(56, 112); g.lineTo(72, 132); g.lineTo(88, 112); g.stroke();
  if (S.headset) { /* gülay: önlük beyaz */ g.fillStyle = 'rgba(0,0,0,.08)'; rr(g, 16, 112, 112, 60, 30); g.fill(); }
  // rozet
  if (S.badge) { g.fillStyle = S.badge; rr(g, 98, 120, 14, 9, 1.5); g.fill(); g.fillStyle = '#4a7f9a'; g.fillRect(100, 122, 10, 2); g.fillStyle = '#9aa'; g.fillRect(100, 125.5, 7, 1); }
  // boyun
  g.fillStyle = sh; rr(g, 59, 90, 26, 30, 9); g.fill();
  // saç arkası (kadınlar, kapaksız)
  if (S.female && !S.cap && S.hair) { g.fillStyle = S.hair; g.beginPath(); g.ellipse(cx, cy - 2, hw + 6, hh + 3, 0, 0, 7); g.fill(); g.fillRect(cx - hw - 6, cy - 2, 12, 46); g.fillRect(cx + hw - 6, cy - 2, 12, 46); }
  if (S.ponytail) { g.fillStyle = S.hair; g.beginPath(); g.ellipse(cx + hw + 4, cy + 24, 6, 18, 0.25, 0, 7); g.fill(); }
  // kulaklar
  g.fillStyle = skin; [-1, 1].forEach((d) => { g.beginPath(); g.ellipse(cx + d * (hw + 0.5), cy + 6, 5.5, 8, 0, 0, 7); g.fill(); g.fillStyle = shade(skin, -26); g.beginPath(); g.ellipse(cx + d * (hw + 0.5), cy + 7, 2.4, 4, 0, 0, 7); g.fill(); g.fillStyle = skin; });
  // yüz
  const fc = g.createLinearGradient(cx - hw, 0, cx + hw, 0); fc.addColorStop(0, shade(skin, 6)); fc.addColorStop(0.55, skin); fc.addColorStop(1, sh);
  g.fillStyle = S.pale ? shade(skin, 12) : fc;
  g.beginPath(); g.moveTo(cx - hw, cy - 6); g.bezierCurveTo(cx - hw, cy - hh, cx + hw, cy - hh, cx + hw, cy - 6); g.bezierCurveTo(cx + hw, cy + 22, cx + 22, cy + hh - 2, cx, cy + hh - 1); g.bezierCurveTo(cx - 22, cy + hh - 2, cx - hw, cy + 22, cx - hw, cy - 6); g.closePath(); g.fill();
  // cel gölge: sol aydınlık, sağ gölge bandı
  g.save(); g.clip();
  g.fillStyle = 'rgba(40,10,0,.22)'; g.beginPath(); g.ellipse(cx + hw + 6, cy + 6, 14, 52, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(40,10,0,.18)'; g.beginPath(); g.ellipse(cx, cy + hh + 8, 30, 12, 0, 0, 7); g.fill();
  g.restore();
  // yanak
  if (!S.pale) { g.fillStyle = withA(S.cheek || '#d98f78', 0.38); [-1, 1].forEach((d) => { g.beginPath(); g.ellipse(cx + d * 19, cy + 16, 8, 5, 0, 0, 7); g.fill(); }); }
  // bone / saç
  hairAndCap(g, S, cx, cy, hw, hh, mood);
  // gözler + kaşlar
  eyes(g, S, mood, cx, cy);
  // alt yüz: maske ya da ağız
  if (S.mask) maskDraw(g, S, cx, cy, hw, mood);
  else mouth(g, S, mood, cx, cy);
  if (S.glasses) glasses(g, cx, cy);
  if (S.headset) headset(g, cx, cy, hw);
  if (id === 'hasta') { oxy(g, cx, cy); }
  // sol üstten sıcak anahtar ışık, sağdan turkuaz kenar ışığı
  g.save(); g.globalCompositeOperation = 'screen';
  const key = g.createLinearGradient(0, 0, 90, 90); key.addColorStop(0, 'rgba(255,200,140,.16)'); key.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = key; g.fillRect(0, 0, 144, 144);
  g.restore();
  g.save(); g.strokeStyle = RIM; g.globalAlpha = 0.85; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx + hw + 0.5, cy - 14); g.bezierCurveTo(cx + hw + 4, cy + 8, cx + 26, cy + hh - 6, cx + 8, cy + hh + 1); g.stroke();
  g.beginPath(); g.moveTo(112, 118); g.quadraticCurveTo(122, 122, 126, 134); g.stroke();
  g.restore();
  g.globalAlpha = 1;
}

function hairAndCap(g, S, cx, cy, hw, hh, mood) {
  const c = S.cap;
  if (c) {
    const col = c.color;
    g.fillStyle = col; g.beginPath();
    if (c.type === 'bouffant') { g.ellipse(cx, cy - 16, hw + 5, hh - 6, 0, Math.PI * 0.94, Math.PI * 2.06); g.lineTo(cx + hw + 2, cy - 12); g.quadraticCurveTo(cx, cy - 20, cx - hw - 2, cy - 12); }
    else { g.ellipse(cx, cy - 15, hw + 2, hh - 8, 0, Math.PI * 0.97, Math.PI * 2.03); g.lineTo(cx + hw, cy - 17); g.quadraticCurveTo(cx, cy - 22, cx - hw, cy - 17); }
    g.closePath(); g.fill();
    g.save(); g.clip();
    g.fillStyle = c.color2; g.globalAlpha = 0.85;
    const p = c.pattern;
    if (p === 'stripes') { for (let i = -6; i < 7; i++) { g.fillRect(cx + i * 9 - 1.5, 0, 2.2, 90); } }
    else if (p === 'dots') { for (let y = 0; y < 5; y++) for (let x = -5; x < 6; x++) { g.beginPath(); g.arc(cx + x * 11 + (y % 2) * 5, 22 + y * 8, 1.7, 0, 7); g.fill(); } }
    else if (p === 'flowers') { for (let y = 0; y < 4; y++) for (let x = -4; x < 5; x++) { const X = cx + x * 14 + (y % 2) * 7, Y = 24 + y * 10; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(X + Math.cos(k * 1.256) * 2.2, Y + Math.sin(k * 1.256) * 2.2, 1.5, 0, 7); g.fill(); } } }
    else if (p === 'moons') { for (let y = 0; y < 4; y++) for (let x = -4; x < 5; x++) { const X = cx + x * 14 + (y % 2) * 7, Y = 24 + y * 10; g.beginPath(); g.arc(X, Y, 2.5, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(X + 1.3, Y - 0.6, 2.2, 0, 7); g.fill(); g.fillStyle = c.color2; } }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(cx + hw, cy - 20, 16, 40, 0, 0, 7); g.fill();
    g.restore();
    // bone kenarı
    g.strokeStyle = shade(col, -45); g.lineWidth = 1.8; g.beginPath(); g.moveTo(cx - hw, cy - 16); g.quadraticCurveTo(cx, cy - 22, cx + hw, cy - 16); g.stroke();
    // kenar altından yan saç / favori
    if (S.hair && !S.female) { g.fillStyle = S.hair; [-1, 1].forEach((d) => { g.fillRect(cx + d * (hw - 3) - 2, cy - 16, 4, 14); }); }
    if (S.age > 0.7 && S.hair) { g.fillStyle = S.hair; [-1, 1].forEach((d) => { g.beginPath(); g.ellipse(cx + d * (hw - 2), cy - 6, 3.4, 8, 0, 0, 7); g.fill(); }); }
  } else if (S.hair) {
    g.fillStyle = S.hair; g.beginPath(); g.ellipse(cx, cy - 18, hw + 3, hh - 8, 0, Math.PI * 0.95, Math.PI * 2.05); g.lineTo(cx + hw - 6, cy - 2); g.quadraticCurveTo(cx + 12, cy - 22, cx - 20, cy - 12); g.quadraticCurveTo(cx - hw + 3, cy - 14, cx - hw + 5, cy - 2); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.ellipse(cx - 14, cy - 40, 14, 4, -0.4, 0, 7); g.fill();
  }
}

function eyes(g, S, mood, cx, cy) {
  const ey = cy + 1, ex = 14.5, big = mood === 'endise' ? 1.18 : mood === 'sert' ? 0.82 : 1;
  const iris = S.iris || '#3a2616', brow = S.brow || '#2a1d14', th = (S.browThick || 1);
  const fem = !!S.female;
  [-1, 1].forEach((d) => {
    const x = cx + d * ex;
    if (mood === 'kapali') {
      g.strokeStyle = INK; g.lineWidth = 2.1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 6.5, ey); g.quadraticCurveTo(x, ey + 4, x + 6.5, ey); g.stroke();
      if (fem) { g.lineWidth = 1.2; [-1.5, 2.5, 5.5].forEach((o) => { g.beginPath(); g.moveTo(x + d * 0 + o - 2, ey + 2.5); g.lineTo(x + o - 2.6, ey + 5); g.stroke(); }); }
    } else {
      const ew = 7, eh = 4.6 * big;
      g.fillStyle = '#f7f6f0'; g.beginPath(); g.ellipse(x, ey, ew, eh, 0, 0, 7); g.fill();
      g.save(); g.beginPath(); g.ellipse(x, ey, ew, eh, 0, 0, 7); g.clip();
      const gx = mood === 'sert' ? 0 : -d * 0.0, ir = 3.6 * (mood === 'endise' ? 0.95 : 1);
      g.fillStyle = iris; g.beginPath(); g.arc(x + gx, ey + (mood === 'endise' ? -0.2 : 0.4), ir, 0, 7); g.fill();
      g.fillStyle = shade(iris, -50); g.beginPath(); g.arc(x + gx, ey + 0.2, 1.8, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + gx - 1.3, ey - 1.2, 1.15, 0, 7); g.fill();
      // üst göz kapağı gölgesi
      const lid = mood === 'sert' ? 0.45 : mood === 'endise' ? 0.1 : 0.22;
      g.fillStyle = shade(S.skin, -26); g.fillRect(x - ew - 1, ey - eh - 1, ew * 2 + 2, eh * lid * 2 + 1.5);
      g.restore();
      g.strokeStyle = INK; g.lineWidth = fem ? 1.9 : 1.5; g.lineCap = 'round';
      g.beginPath(); g.ellipse(x, ey, ew, eh, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      if (fem) { g.beginPath(); g.moveTo(x + d * ew, ey - 0.6); g.lineTo(x + d * (ew + 2.4), ey - 2.4); g.stroke(); }
    }
    // kaş
    const bx = cx + d * ex, by = ey - 10.5;
    let inner = 0, outer = 0;
    if (mood === 'endise') { inner = -5.2; outer = 1.5; } else if (mood === 'sert') { inner = 3.6; outer = -1.8; } else if (mood === 'kapali') { inner = -0.5; outer = 1.8; }
    g.strokeStyle = brow; g.lineCap = 'round'; g.lineWidth = (2.3 + th * 1.25) * (S.older ? 1.12 : 1);
    g.beginPath(); g.moveTo(bx - d * 8.5, by + outer); g.quadraticCurveTo(bx - d * 0.5, by - 2.6 + inner * 0.4, bx + d * 7.6, by + 1.5 + inner); g.stroke();
    if (S.age > 0.7) { g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(bx - 8, by - 7); g.lineTo(bx + 8, by - 6.4); g.stroke(); }
  });
  // burun
  g.strokeStyle = shade(S.skin, -50); g.globalAlpha = 0.65; g.lineWidth = 1.6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - 1, cy + 6); g.quadraticCurveTo(cx - 4.2, cy + 17, cx - 1.5, cy + 19.5); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = shade(S.skin, -20); g.beginPath(); g.ellipse(cx + 2, cy + 19.5, 3.8, 1.9, 0, 0, 7); g.fill();
}

function maskDraw(g, S, cx, cy, hw, mood) {
  const m = S.mask;
  g.fillStyle = m; g.beginPath(); g.moveTo(cx - hw - 1, cy + 6); g.quadraticCurveTo(cx - 14, cy + 2, cx, cy + 7); g.quadraticCurveTo(cx + 14, cy + 2, cx + hw + 1, cy + 6);
  g.lineTo(cx + hw - 3, cy + 26); g.quadraticCurveTo(cx + 18, cy + 46, cx, cy + 47); g.quadraticCurveTo(cx - 18, cy + 46, cx - hw + 3, cy + 26); g.closePath(); g.fill();
  g.save(); g.clip();
  g.fillStyle = 'rgba(0,30,40,.2)'; g.beginPath(); g.ellipse(cx + hw, cy + 22, 16, 30, 0, 0, 7); g.fill();
  g.strokeStyle = shade(m, -26); g.lineWidth = 1.1; [16, 24, 32].forEach((o) => { g.beginPath(); g.moveTo(cx - hw, cy + o - 8); g.quadraticCurveTo(cx, cy + o + 2, cx + hw, cy + o - 8); g.stroke(); });
  if (S.stache) { g.fillStyle = 'rgba(30,20,12,.16)'; g.beginPath(); g.ellipse(cx, cy + 26, 11, 3.2, 0, 0, 7); g.fill(); }
  g.restore();
  // burun teli
  g.strokeStyle = shade(m, -34); g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - hw + 2, cy + 8); g.quadraticCurveTo(cx, cy + 3, cx + hw - 2, cy + 8); g.stroke();
  // kulak bağları
  g.strokeStyle = shade(m, -14); g.lineWidth = 1.2; [-1, 1].forEach((d) => { g.beginPath(); g.moveTo(cx + d * (hw - 1), cy + 9); g.lineTo(cx + d * (hw + 3), cy + 5); g.stroke(); });
  // ifade: kaşların yanında maske altı gerilimi
  if (mood === 'sert') { g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 10, cy + 12); g.quadraticCurveTo(cx, cy + 15, cx + 10, cy + 12); g.stroke(); }
  if (S.kind && mood === 'duz') { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 22, cy + 10); g.quadraticCurveTo(cx - 24, cy + 16, cx - 20, cy + 18); g.moveTo(cx + 22, cy + 10); g.quadraticCurveTo(cx + 24, cy + 16, cx + 20, cy + 18); g.stroke(); }
}

function mouth(g, S, mood, cx, cy) {
  const y = cy + 31, lc = S.pale ? '#b78078' : shade(S.skin, -44);
  g.strokeStyle = lc; g.lineWidth = 2.3; g.lineCap = 'round'; g.fillStyle = S.pale ? '#c48d86' : shade(S.skin, -28);
  g.beginPath();
  if (mood === 'endise') { g.moveTo(cx - 8, y + 2); g.quadraticCurveTo(cx, y - 3, cx + 8, y + 2); }
  else if (mood === 'sert') { g.moveTo(cx - 8, y); g.lineTo(cx + 8, y + 0.5); }
  else if (mood === 'kapali') { g.moveTo(cx - 8, y); g.quadraticCurveTo(cx, y + 2.5, cx + 8, y); }
  else { g.moveTo(cx - 8, y); g.quadraticCurveTo(cx, y + 4.2, cx + 8, y); }
  g.stroke();
  g.fillStyle = 'rgba(40,10,0,.14)'; g.beginPath(); g.ellipse(cx, y + 6, 6, 2, 0, 0, 7); g.fill();
}

function glasses(g, cx, cy) {
  g.strokeStyle = '#1c2227'; g.lineWidth = 2; [-1, 1].forEach((d) => { rr(g, cx + d * 15 - 11, cy - 7, 22, 17, 5.5); g.stroke(); });
  g.beginPath(); g.moveTo(cx - 4, cy - 1); g.quadraticCurveTo(cx, cy - 3, cx + 4, cy - 1); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.14)'; [-1, 1].forEach((d) => { g.beginPath(); g.moveTo(cx + d * 15 - 8, cy + 6); g.lineTo(cx + d * 15 - 2, cy - 4); g.lineTo(cx + d * 15 + 1, cy - 4); g.lineTo(cx + d * 15 - 5, cy + 6); g.fill(); });
}

function headset(g, cx, cy, hw) {
  g.strokeStyle = '#272d33'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.ellipse(cx, cy - 8, hw + 4, 38, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
  g.fillStyle = '#2f373e'; [-1, 1].forEach((d) => { rr(g, cx + d * (hw + 4) - 4, cy - 2, 8, 16, 3); g.fill(); });
  g.strokeStyle = '#2f373e'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - hw - 2, cy + 12); g.quadraticCurveTo(cx - hw + 4, cy + 34, cx - 10, cy + 36); g.stroke();
  g.fillStyle = '#1b2025'; g.beginPath(); g.ellipse(cx - 9, cy + 36, 3.2, 2.4, 0, 0, 7); g.fill();
  g.fillStyle = '#5af0a2'; g.beginPath(); g.arc(cx - hw - 1, cy + 3, 1.2, 0, 7); g.fill();
  // telefon: ekranı parlayan ahize, omuz hizası
  g.fillStyle = '#1a2026'; rr(g, 112, 108, 18, 28, 4); g.fill(); g.fillStyle = '#8ee8ff'; rr(g, 114, 111, 14, 17, 2); g.fill();
  g.fillStyle = '#d34a4a'; g.beginPath(); g.arc(121, 120, 3.4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(119.8, 118, 2.4, 4.4); g.fillRect(118.5, 119.3, 5, 1.6);
}

function oxy(g, cx, cy) {
  // oksijen maskesi izi: kırmızı çizgiler + elastik
  g.strokeStyle = 'rgba(190,90,90,.55)'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(cx - 20, cy + 12); g.quadraticCurveTo(cx - 14, cy + 28, cx, cy + 34); g.quadraticCurveTo(cx + 14, cy + 28, cx + 20, cy + 12); g.stroke();
  g.strokeStyle = 'rgba(170,200,205,.5)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx - 20, cy + 12); g.lineTo(cx - 36, cy + 4); g.moveTo(cx + 20, cy + 12); g.lineTo(cx + 36, cy + 4); g.stroke();
  g.fillStyle = 'rgba(30,60,70,.16)'; g.beginPath(); g.ellipse(cx, cy + 4, 34, 9, 0, 0, 7); g.fill();
}

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function parse(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function shade(hex, d) { const [r, gg, b] = parse(hex); const f = (v) => Math.max(0, Math.min(255, v + d)); return `rgb(${f(r)},${f(gg)},${f(b)})`; }
function withA(hex, a) { const [r, gg, b] = parse(hex); return `rgba(${r},${gg},${b},${a})`; }
