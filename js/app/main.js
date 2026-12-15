/* NÖBET — ana döngü: dünya adımı, monitör, sahne, ses, titreşim. */
import { createUI } from './ui.js';

const AN = window.AN, W = AN.world;
const glCanvas = document.getElementById('gl');

/* Sahne ya da monitör modülü yüklenemezse oyun yine açılır (yedek, sade çizim). */
async function load(path, name, fallback) {
  try { const m = await import(path); return m[name]; } catch (e) { console.warn(path + ' yüklenemedi, yedek kullanılıyor:', e); return fallback; }
}
const stubMonitor = () => {
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720; const g = canvas.getContext('2d');
  return { canvas, tick(v) { g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720); g.font = '700 110px sans-serif';
    [['#3f6', v.hr], ['#4cf', v.spo2 == null ? '---' : v.spo2], ['#f55', v.art ? v.art.sys + '/' + v.art.dia : v.nibp && !v.nibp.fail ? v.nibp.sys + '/' + v.nibp.dia : '--/--'], ['#fd4', v.etco2 == null ? '---' : v.etco2]]
      .forEach(([c, t], i) => { g.fillStyle = c; g.fillText(String(t), 820, 150 + i * 165); }); }, drawTrend() {} };
};
const stubScene = (canvas) => {
  const g = canvas.getContext('2d');
  return { stations: [], resize(w, h) { canvas.width = w; canvas.height = h; }, update() {}, render() { g.fillStyle = '#0a2028'; g.fillRect(0, 0, canvas.width, canvas.height); }, focus() {}, pick() { return null; }, setHighlight() {}, project() { return { x: innerWidth * .4, y: innerHeight * .4, visible: true }; }, setQuality() {} };
};
const stubAudio = () => ({ unlock() {}, setMuted() {}, tick() {} });

const createMonitor = await load('./monitor.js', 'createMonitor', stubMonitor);
const createAudio = await load('./audio.js', 'createAudio', stubAudio);
const createScene = await load('./scene.js', 'createScene', null);

const monitor = createMonitor({ width: 1280, height: 720 });
const audio = createAudio();
let scene;
try { scene = createScene ? createScene(glCanvas, { monitorCanvas: monitor.canvas }) : stubScene(glCanvas); }
catch (e) { console.warn('Sahne kurulamadı:', e); scene = stubScene(glCanvas); }

const SEED = 20260214;
const NIGHTS = { kolay: ['dalak'], orta: ['dalak', 'kalca'], zor: ['dalak', 'kalca', 'lap'] }, STAGGER = [0, 210, 480];
const app = {
  monitor, scene, audio, rooms: [], active: 0, zorluk: 'kolay', shiftT: 0, shared: null, overlayPause: false,
  get world() { return app.rooms[app.active].world; },
  nights() { return Object.keys(NIGHTS).filter(k => NIGHTS[k].every(id => W.scenarios[id])); },
  cases() { return ['apandisit', 'lap', 'kalca', 'dalak', 'perforasyon', 'hipermetabolik'].filter(id => W.scenarios[id]); },
  newNight(z) {
    let ids;
    if (z && W.scenarios[z]) { app.zorluk = z; app.caseId = z; ids = [z]; }
    else { if (z && NIGHTS[z]) app.zorluk = z; app.caseId = null; ids = NIGHTS[app.zorluk].filter(id => W.scenarios[id]); }
    app.shared = W.createShared ? W.createShared(SEED) : null;
    app.rooms = ids.map((id, i) => ({ id, startAt: app.caseId ? 0 : STAGGER[i], world: null, started: false, lastLvl: 0, rang: false }));
    app.shiftT = 0; app.active = 0; app.overlayPause = false;
    app.openRoom(0);
  },
  openRoom(i) {
    const r = app.rooms[i];
    r.world = W.create(r.id, SEED + i, app.shared ? { shared: app.shared, t0: app.shiftT } : undefined);
    r.world.clock0 += Math.round(r.startAt / 60);
    r.started = true;
    if (W.setAttended) W.setAttended(r.world, i === app.active);
  },
  switchRoom(i) {
    const r = app.rooms[i];
    if (!r || !r.started || i === app.active) return false;
    if (W.setAttended) { W.setAttended(app.world, false); W.setAttended(r.world, true); }
    app.active = i; r.rang = false;
    return true;
  },
  speed: 1, userSpeed: 1, dialogPause: false, started: false,
  setSpeed(s) { app.userSpeed = s; app.speed = s; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === s)); },
  autoSlow() { if (app.speed > 1) { app.setSpeed(1); const b = document.querySelector('#speed button[data-s="1"]'); if (b) { b.classList.remove('kick'); void b.offsetWidth; b.classList.add('kick'); } } },   /* hız kendiliğinden düştü: düğme bir kez parlar */
  setDialogPause(b) { app.dialogPause = b; },
  restart(z) { app.newNight(z); ui.reset(); app.setSpeed(1); ui.intro(); }
};
app.newNight('kolay');
const ui = createUI(app);
window.__nobet = app;   /* geliştirme ve test için */

/* Titreşim: yalnızca anlam taşıyan anlarda */
app.buzz = p => buzz(p);
const buzz = p => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* desteklenmiyor */ } };
let muted = false, lastLvl = 0, lastAlarmBuzz = 0;

document.querySelectorAll('#speed button').forEach(b => b.addEventListener('click', () => app.setSpeed(+b.dataset.s)));
const btnSes = document.getElementById('btnSes');
btnSes.addEventListener('click', () => { muted = !muted; audio.setMuted(muted); btnSes.setAttribute('aria-pressed', String(!muted)); });
document.addEventListener('pointerdown', e => { audio.unlock(); if (e.target.closest('button')) { buzz(10); if (audio.fx) audio.fx('tap'); } }, true);

/* Sahnede dokunma: istasyona git */
let down = null;
glCanvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; scene.setHighlight(scene.pick(e.clientX, e.clientY)); });
glCanvas.addEventListener('pointerup', e => {
  scene.setHighlight(null);
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 14) return;
  const id = scene.pick(e.clientX, e.clientY);
  if (id) { buzz(8); ui.go(id); }
});

function resize() { scene.resize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { last = performance.now(); });

let last = performance.now(), acc = 0, view = W.view(app.world), slow = 0.016, lowQ = false;
/* Gecenin bir saniyesi: bütün açık odalar birlikte ilerler; sırası gelen oda telefonla haber verir. */
/* p60: tam ekran + yatay kilit. Android'de otomatik döndürme kapalıyken de oyunu yatay açar; dik ekranda oyun bekler. */
const dikMi = matchMedia('(orientation: portrait) and (max-width: 700px)');
const tamEkran = () => { const de = document.documentElement, fs = de.requestFullscreen || de.webkitRequestFullscreen; if (!fs) return Promise.reject(new Error('tam ekran yok')); return Promise.resolve(fs.call(de)).then(() => (screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape').catch(() => {}) : null)); };
app.tamEkran = tamEkran;
{ const b = document.getElementById('rotateGo'), n = document.getElementById('rotateNot'); if (b) { b.addEventListener('click', () => { tamEkran().then(() => { setTimeout(() => { if (n) n.hidden = !dikMi.matches; }, 900); }, () => { if (n) n.hidden = false; }); });
  const ad = () => { b.textContent = app.started ? 'Oyuna dön' : 'Oyuna başla'; }; if (dikMi.addEventListener) dikMi.addEventListener('change', ad); } }
function tickNight() {
  app.shiftT++;
  const live = app.rooms.some(r => r.started && !r.world.ended);
  app.rooms.forEach((r, i) => {
    if (!r.started) { if (app.shiftT >= r.startAt || !live) { app.openRoom(i); r.rang = true; ui.roomCall(i); } }
    else if (!r.world.ended) W.step(r.world);
  });
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(0.1, raw), simDt = Math.min(1, raw);
  slow = slow * 0.95 + raw * 0.05; if (!lowQ && now > 6000 && slow > 0.045 && scene.setQuality) { lowQ = true; scene.setQuality('low'); resize(); }
  const running = app.started && !app.dialogPause && !app.overlayPause && !document.hidden && !dikMi.matches && !app.rooms.every(r => r.world && r.world.ended);
  const speed = running ? app.speed : 0;
  acc += simDt * speed;
  let steps = 0;
  while (acc >= 1 && steps < 12) { tickNight(); acc -= 1; steps++; }
  if (acc > 2) acc = 0;
  app.rooms.forEach((r, i) => {
    const w = r.world; if (!w) return;
    while (w.events.length) {
      const e = w.events.shift();
      if (i === app.active) {
        ui.onEvent(e);
        if (e.type === 'arrest') buzz([120, 60, 120, 60, 400]); else if (e.type === 'bulgu') buzz(12); else if (e.type === 'rosc') buzz([40, 80, 40]);
      } else ui.onRoomEvent(i, e);
    }
    const lvl = w.obs.alarmLvl || 0;
    if (i !== app.active && !w.ended && lvl >= 3 && r.lastLvl < 3 && !W.setAttended) ui.onRoomEvent(i, { type: 'alarm3' });
    r.lastLvl = lvl;
  });
  view = W.view(app.world);
  if (view.alarmLvl >= 3 && (lastLvl < 3 || now - lastAlarmBuzz > 4000) && running) { buzz([70, 50, 70]); lastAlarmBuzz = now; }
  lastLvl = view.alarmLvl;
  monitor.tick(view, dt * speed);
  const mc = document.getElementById('miniCanvas'); mc.getContext('2d').drawImage(monitor.canvas, 0, 0, mc.width, mc.height);
  audio.tick(view, dt, speed);
  scene.update(view, dt); scene.render();
  ui.frame(view, now);
}
requestAnimationFrame(frame);

ui.openTitle((zorluk, rehber) => {
  app.newNight(zorluk); ui.reset(false); app.setSpeed(1);
  app.started = true; audio.unlock();
  if (matchMedia('(pointer: coarse)').matches) tamEkran().catch(() => {});
  ui.intro();
  startTutorial(zorluk, rehber);
});

/* Etkileşimli rehber: yalnızca istenirse yüklenir; hata oyunu bozmaz. */
let tut = null;
async function startTutorial(caseId, rehber) {
  try {
    if (!tut) { const m = await import('./tutorial.js'); tut = m.createTutorial(app); }
    tut.start({ walk: !!rehber, caseId });
  } catch (e) { console.warn('Rehber yüklenemedi:', e); }
}
