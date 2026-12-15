/* Arayüz: vaka merdiveni, "sıradaki adım" tezgâhı, istasyon panelleri, metin kutusu, balonlar, evrak masası, defter, döküm.
   Kural: eylem listeleri iş akışına ve vakanın açtığı araç setine bağlıdır; hiçbir şey gizli tanıya göre açılıp kapanmaz. */
import { CAST, drawPortrait } from './portraits.js';

const AN = window.AN, W = AN.world, U = AN.util;
const $ = (s, r = document) => r.querySelector(s);
const tr = n => String(n).replace('.', ',');
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
/* Önemli sayıları kalın yap (birimli sayılar) */
const rich = t => esc(t).replace(/(%?\d+(?:[.,]\d+)*(?:\s?(?:mmHg|g\/dL|mmol\/L|mg\/dL|µg\/L|°C|cmH₂O|mL|sn|dk|cm|%|\/dk))?)/g, '<b>$1</b>');
const noBang = s => String(s).replace(/!/g, '.');
const firstSentence = s => { const m = String(s).match(/^.*?[.?](?=\s|$)/); return m ? m[0] : String(s); };

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'on') for (const ev in v) e.addEventListener(ev, v[ev]);
    else if (k === 'cls') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

/* ---------- Simgeler: tek çizgi stili (24 px, 1,8 çizgi) ---------- */
const IC = {
  ff: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
  warn: 'M12 4l9 16H3zM12 10v4.5M12 17.2v.3',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  mask: 'M4 9c0-2 3-3 8-3s8 1 8 3v3c0 4-3 7-8 7s-8-3-8-7zM9 12h6M2 10h2M20 10h2',
  tube: 'M4 6h7a5 5 0 0 1 5 5v9M16 20h-3M8 6V3',
  lma: 'M4 12c0-4 4-7 8-7s8 3 8 7-4 7-8 7-8-3-8-7zM9 12h6',
  scope: 'M4 19l9-9M13 10l4-5 3 3-5 4z',
  syr: 'M15 4l5 5M17 6l-9 9-3 1 1-3 9-9M4 20l3-3',
  drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  bag: 'M9 3h6M10 3v3M14 3v3M7 6h10v12a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM7 11h10',
  blood: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM12 12v5M9.5 14.5h5',
  steth: 'M6 3v6a4 4 0 0 0 8 0V3M10 13v3a4 4 0 0 0 8 0v-2M18 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  lungs: 'M9 4v9c0 3-2 5-4 5-1 0-2-1-2-3 0-4 2-8 6-11zM15 4v9c0 3 2 5 4 5 1 0 2-1 2-3 0-4-2-8-6-11z',
  hand: 'M7 13V7a1.5 1.5 0 0 1 3 0v5M10 12V5a1.5 1.5 0 0 1 3 0v7M13 12V6a1.5 1.5 0 0 1 3 0v9c0 4-2 6-5 6s-5-2-6-5l-1-3a1.5 1.5 0 0 1 3-.5z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  mouth: 'M3 12c3-4 6-5 9-5s6 1 9 5c-3 4-6 5-9 5s-6-1-9-5zM3 12h18',
  talk: 'M4 5h16v10H9l-5 4z',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  line: 'M3 21l9-9M12 12l3-3 3 3-3 3zM17 7l3-3',
  wave: 'M3 12h4l2-5 3 10 3-8 2 3h4',
  og: 'M4 5c4 0 6 3 6 7s2 7 6 7M16 19h4',
  foley: 'M8 3v4M16 3v4M6 7h12v6a6 6 0 0 1-12 0z',
  flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  bed: 'M3 19V6M3 15h18v4M7 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM11 15v-4h8a2 2 0 0 1 2 2v2',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  knife: 'M4 20L16 8l3 3L7 21zM16 8l2-4',
  phone: 'M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4c0 1-1 2-2 2C10 20 4 14 4 5c0-1 1-2 2-2z',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
  vent: 'M5 4h14v4H5zM7 8v10M17 8v10M5 18h14M9 12h6',
  vap: 'M8 3h8v5H8zM7 8h10v13H7zM12 12v5',
  monitor: 'M3 5h18v11H3zM8 20h8M12 16v4M6 11h3l1-3 2 5 1-2h5',
  help: 'M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM5 20c0-4 3-6 7-6s7 2 7 6',
  balloon: 'M12 3a6 6 0 0 1 6 6c0 4-3 7-6 7s-6-3-6-7a6 6 0 0 1 6-6zM12 16v3M10 21h4',
  out: 'M4 8h8a4 4 0 0 1 4 4v8M17 4l4 4-4 4',
  back: 'M4 12a8 8 0 1 1 3 6M4 12V6M4 12h6',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12l5 5 9-10',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  press: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  chev: 'M6 9l6 6 6-6',
  tick: 'M4 12l5 5L20 6'
};
const svg = n => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (IC[n] || IC.plus) + '"/></svg>';
const ico = n => h('span', { cls: 'ico', html: svg(n) });

/* =====================================================================
   VAKA MERDİVENİ VE ARAÇ SETİ (tek yerde, kolay düzenlenir)
   Her vaka bir öncekinin üstüne ekler. Anahtarlar, arayüzdeki data-act değerleridir;
   "ilac:x", "muayene:x", "tetkik:x" gibi tam anahtar ya da "pozisyon", "kanIste" gibi grup adı yazılabilir.
   Listede olmayan hiçbir şey o vakada görünmez. "yeni" etiketi, vakanın eklediği anahtarlara bir kez konur.
   ===================================================================== */
const LADDER_ALL = ['apandisit', 'lap', 'kalca', 'dalak', 'perforasyon', 'hipermetabolik'];
const ADD = {
  apandisit: ['maske', 'krikoid', 'mod:spont', 'mod:manual', 'mod:vent', 'entube:direkt', 'entube:video', 'lma', 'ekstube',
    'ilac:propofol', 'ilac:ketamine', 'ilac:fentanyl', 'ilac:rocuronium', 'ilac:succinylcholine', 'ilac:ephedrine', 'ilac:atropine', 'ilac:sugammadex', 'ilac:kristaloid',
    'muayene:sor', 'muayene:havayolu', 'muayene:dinle', 'muayene:agiz', 'muayene:tof',
    'cerrah:basla', 'cerrah:sor', 'cihaz:fio2', 'cihaz:vt', 'cihaz:rr', 'cihaz:peep', 'cihaz:gaz', 'dosya', 'bitir',
    'ilac:adrenaline', 'ilac:neoAtropin', 'ilac:sefazolin', 'yardim', 'pozisyon', 'sonda:og'],
  lap: ['muayene:gogus', 'muayene:cilt', 'muayene:pupil', 'muayene:devre', 'muayene:balon', 'muayene:saha', 'entube:buji',
    'tetkik:grafi', 'tetkik:akcigerUsg', 'ilac:salbutamol', 'ilac:remifentanil', 'cihaz:pmax', 'tupCek'],
  kalca: ['ilac:noradrenaline', 'ilac:adrenalinIM', 'ilac:sf', 'ilac:kalsiyum', 'arter', 'bis', 'isit:hava', 'sonda:idrar',
    'tetkik:kanGazi', 'tetkik:hemogram', 'tetkik:biyokimya', 'tetkik:ekg12', 'gorev:arter', 'gorev:kanGazi', 'gorev:hemogram', 'gorev:biyokimya'],
  dalak: ['kanIste', 'ilac:es', 'ilac:tdp', 'ilac:trombosit', 'ilac:fibrinojen', 'ilac:txa', 'ilac:adrenalinInf', 'tetkik:koag', 'tetkik:triptaz',
    'isit:sivi', 'ilac:steroid', 'ilac:feniramin', 'gorev:koag', 'gorev:sivi', 'gorev:kanMerkezi', 'gorev:kpr'],
  perforasyon: ['ilac:pipTaz', 'ilac:propofolInf', 'ilac:bikarbonat', 'ilac:insulinGlukoz', 'ilac:sfSoguk', 'sogut', 'muayene:kas'],
  hipermetabolik: ['ilac:dantrolen', 'cerrah:sonlandir']
};
const ALWAYS = ['kpr', 'ilac:adrenalin1mg'];   /* dolaşım durması her vakada olabilir */
const VAKA_SATIR = { apandisit: 'Temel anestezi', lap: 'Devralınan vaka', kalca: 'Devralınan vaka, yaşlı hasta', dalak: 'Travma, kan, ekip', perforasyon: 'Acil laparotomi, yaşlı', hipermetabolik: 'Açık kırık, genç hasta' };

/* Bu araçlar kitte durur ama "yeni" etiketi almaz: etiket gizli tanıyı ele verirdi */
const NOTAG = new Set(['tetkik:triptaz', 'ilac:steroid', 'ilac:feniramin', 'ilac:adrenalinIM', 'ilac:adrenalinInf', 'ilac:bikarbonat', 'ilac:insulinGlukoz', 'ilac:sfSoguk', 'sogut', 'muayene:kas', 'ilac:dantrolen', 'cerrah:sonlandir', 'tupCek']);
const kitCache = {};
function kitOf(id) {
  if (kitCache[id]) return kitCache[id];
  const i = LADDER_ALL.indexOf(id), set = new Set(ALWAYS), yeni = new Set();
  if (i < 0) LADDER_ALL.forEach(k => ADD[k].forEach(x => set.add(x)));
  else {
    for (let j = 0; j <= i; j++) ADD[LADDER_ALL[j]].forEach(x => set.add(x));
    if (i > 0 && W.scenarios[LADDER_ALL[i - 1]]) ADD[id].forEach(x => { if (!NOTAG.has(x)) yeni.add(x); });
  }
  return (kitCache[id] = { set, yeni });
}
const ladder = () => LADDER_ALL.filter(id => W.scenarios[id]);
/* ---------- Nöbet defteri: biten vakaların yerel kaydı (puan değil, klinik ölçü) ---------- */
const KAYIT = {
  oku() { try { const j = JSON.parse(localStorage.getItem('nobet.kayit') || 'null'); return j && Array.isArray(j.k) ? j.k : []; } catch (e) { return []; } },
  yaz(k) { try { localStorage.setItem('nobet.kayit', JSON.stringify({ v: 1, k: k.slice(-60) })); } catch (e) { /* depolama yok */ } },
  ekle(r) { const k = KAYIT.oku(); k.push(r); KAYIT.yaz(k); },
  son(id, yasayan) { const k = KAYIT.oku(); for (let i = k.length - 1; i >= 0; i--) if ((!id || k[i].id === id) && (!yasayan || k[i].yasiyor)) return k[i]; return null; },
  vaka(id) { return KAYIT.oku().filter(x => x.id === id); },
  sil() { try { localStorage.removeItem('nobet.kayit'); } catch (e) { /* depolama yok */ } }
};
/* "Sorunsuz seyir": dolaşım durması yok, farkındalık yok, hipoksi ve hipotansiyon süreleri eşiğin altında (sn). Eşikler klinik onay bekliyor. */
const MUHUR = true, MUHUR_E = { apandisit: { spo2: 30, map: 120 }, lap: { spo2: 120, map: 120 }, kalca: { spo2: 60, map: 300 }, dalak: { spo2: 180, map: 420 } };
const muhurMu = (id, d, alive) => { const E = MUHUR_E[id]; return MUHUR && !!E && alive && !d.arrestCount && !d.awareSec && d.spo2Below90 <= E.spo2 && d.mapBelow65 <= E.map && (d.moved || 0) <= 2; };
const kayitAcik = () => !navigator.webdriver || !!window.__kayit;   /* otomatik sürüşler defteri kirletmesin */
const progress = () => { try { return Math.max(0, parseInt(localStorage.getItem('nobet.ilerleme') || '0', 10) || 0); } catch (e) { return 0; } };
const setProgress = n => { try { localStorage.setItem('nobet.ilerleme', String(n)); } catch (e) { /* depolama yok */ } };
let gorulen = new Set(); try { gorulen = new Set(JSON.parse(localStorage.getItem('nobet.gorulen') || '[]')); } catch (e) { /* depolama yok */ }

/* Kısa adlar ve simgeler */
const DAD = { propofol: 'Propofol', ketamine: 'Ketamin', fentanyl: 'Fentanil', remifentanil: 'Remifentanil', rocuronium: 'Roküronyum', succinylcholine: 'Süksinilkolin', sugammadex: 'Sugammadeks', neoAtropin: 'Neostigmin', ephedrine: 'Efedrin', adrenaline: 'Adrenalin', adrenalin1mg: 'Adrenalin 1 mg', adrenalinIM: 'Adrenalin kas içi', adrenalinInf: 'Adrenalin pompa', noradrenaline: 'Noradrenalin', atropine: 'Atropin', kristaloid: 'Ringer', sf: 'Serum fizyolojik', es: 'Eritrosit', tdp: 'Plazma', trombosit: 'Trombosit', fibrinojen: 'Fibrinojen', kalsiyum: 'Kalsiyum', kalsiyumKlorur: 'Kalsiyum klorür', txa: 'Traneksamik asit', magnezyum: 'Magnezyum', salbutamol: 'Salbutamol', sefazolin: 'Sefazolin', steroid: 'Steroid', feniramin: 'Feniramin', pipTaz: 'Pip-Taz', propofolInf: 'Propofol pompa', dantrolen: 'Dantrolen', sfSoguk: 'Soğuk serum', insulinGlukoz: 'İnsülin + glukoz', bikarbonat: 'Bikarbonat' };
const DSUB = { 'İndüksiyon': 'İndüksiyon', 'Opioid': 'Opioid', 'Kas gevşetici': 'Gevşetici', 'Geri döndürme': 'Geri döndür', 'Dolaşım': 'Dolaşım', 'Sıvı ve kan': 'Sıvı', 'Diğer': 'Diğer' };
const FLUID = ['kristaloid', 'sf', 'sfSoguk', 'es', 'tdp', 'trombosit'];
const EXL = { sor: 'Konuş', havayolu: 'Havayolu', dinle: 'Dinle', cilt: 'Cilt, yüz', pupil: 'Pupil', agiz: 'Ağız, aspire', devre: 'Tüp, devre', balon: 'Balon', gogus: 'Göğüs', saha: 'Saha', tof: 'TOF', kas: 'Kas tonusu' };
const EXI = { sor: 'talk', havayolu: 'mouth', dinle: 'steth', cilt: 'hand', pupil: 'eye', agiz: 'mouth', devre: 'tube', balon: 'balloon', gogus: 'lungs', saha: 'eye', tof: 'bolt', kas: 'hand' };
const LABL = { hemogram: ['Hemogram', 'drop'], koag: ['Koagülasyon', 'drop'], biyokimya: ['Biyokimya', 'flask'], kanGazi: ['Kan gazı', 'flask'], triptaz: ['Triptaz', 'flask'], grafi: ['Akciğer grafisi', 'lungs'], akcigerUsg: ['Akciğer ultrasonu', 'lungs'], ekg12: ['EKG', 'wave'] };
const GOREV = { arter: ['Arter hattı', 'line'], kanGazi: ['Kan gazı', 'flask'], hemogram: ['Hemogram', 'drop'], koag: ['Koagülasyon', 'drop'], biyokimya: ['Biyokimya', 'flask'], sivi: ['Basınç torbası', 'bag'], kanMerkezi: ['Kan merkezi', 'blood'], kpr: ['Masajı devral', 'heart'] };
/* İlaç sıralaması: iş akışı aşamasına göre; ilk 6 görünür, gerisi "Diğer" */
const DPRI = {
  hazir: ['propofol', 'ketamine', 'fentanyl', 'rocuronium', 'succinylcholine', 'ephedrine'],
  idame: ['fentanyl', 'rocuronium', 'ephedrine', 'noradrenaline', 'txa', 'adrenaline', 'remifentanil', 'atropine'],
  acil: ['adrenaline', 'salbutamol', 'ephedrine', 'atropine', 'noradrenaline', 'steroid', 'feniramin'],
  acilDol: ['ephedrine', 'noradrenaline', 'adrenaline', 'txa', 'atropine', 'kalsiyum'],
  kriz: ['adrenalin1mg', 'adrenaline', 'atropine', 'kalsiyum', 'noradrenaline', 'ephedrine', 'bikarbonat'],
  bitis: ['sugammadex', 'neoAtropin', 'atropine', 'ephedrine', 'fentanyl']
};
const SIVPRI = ['kristaloid', 'sf', 'es', 'tdp', 'trombosit', 'sfSoguk'];

export function createUI(app) {
  const el = { ui: $('#ui'), panel: $('#panel'), body: $('#panel .body'), title: $('#panel h2'), stations: $('#stations'), dialog: $('#dialog'), overlay: $('#overlay'),
    now: $('#now'), toasts: $('#toasts'), bubbles: $('#bubbles'), busy: $('#busy'), mini: $('#mini'), clock: $('#clock'), defterN: $('#defterN'), dock: $('#dock'), vit: $('#vit') };
  let station = 'genel', sel = null, overlayKind = null;
  let panelSig = '', pressing = false, dockSig = '', hl = new Set(), all = false, moreAc = false;
  const tabSel = {}, openMore = new Set();
  const dq = []; let cur = null; const bubbles = [];
  const w = () => app.world;
  /* Oda başına arayüz durumu */
  const RS = new WeakMap();
  const R = () => { const k = w(); let s = RS.get(k); if (!s) { s = { recent: [], sozQ: [], pawSaid: false, seenFindings: 0, introDone: false, debriefSeen: false, seen: {}, given: {}, vh: [] }; RS.set(k, s); } return s; };
  const SC = () => W.scenarios[w().scenario];
  const kit = () => kitOf(w().scenario);
  const K = key => { const k = kit().set; return k.has(key) || k.has(key.split(':')[0]); };
  const isNew = key => kit().yeni.has(key) && !gorulen.has(key);
  const seenKey = key => { if (!kit().yeni.has(key) || gorulen.has(key)) return; gorulen.add(key); try { localStorage.setItem('nobet.gorulen', JSON.stringify([...gorulen])); } catch (e) { /* depolama yok */ } };

  const sfx = k => { try { app.audio && app.audio.fx && app.audio.fx(k); } catch (e) { /* ses yok */ } };
  let tapX = innerWidth * 0.7, tapY = innerHeight * 0.5;
  document.addEventListener('pointerdown', e => { tapX = e.clientX; tapY = e.clientY; }, true);
  const tapped = b => { b.classList.remove('tp'); void b.offsetWidth; b.classList.add('tp'); };

  function cmd(c) {
    if (c.type === 'ekstube') R().eksGT = performance.now();
    if (c.type === 'maske') { const S0 = R(); if (c.on === false && S0.maskeGT != null && performance.now() - S0.maskeGT < 1200) return false; if (c.on && S0.eksGT != null && performance.now() - S0.eksGT < 1500) return false; if (c.on) S0.maskeGT = performance.now(); }   /* çift dokunuş maskeyi geri kaldırmasın */
    const r = W.dispatch(w(), c);
    if (!r.ok) { if (c.type === 'bitir') { R().bitirRed = w().t; dockSig = ''; } if (c.type === 'kanIste') { R().kanRed = w().t; dockSig = ''; } toast(String(r.msg).length <= 110 ? r.msg : firstSentence(r.msg), 'sys'); sfx('fail'); if (app.buzz) app.buzz([30, 40, 30]); }
    else {
      hl = new Set();
      try { app.scene.act && app.scene.act(c); } catch (e) { console.warn('sahne eylemi', e); }
      acted(c);
    }
    renderPanel();
    if (r.ok) { renderNow(W.view(w())); renderDock(W.view(w())); }
    return r.ok;
  }

  /* ---------- Anında geri bildirim: uçan etiket + "şu an" şeridi ---------- */
  const KIND_AD = { k: 'Ringer', sf: 'Serum', es: 'Eritrosit', tdp: 'Plazma', plt: 'Trombosit' };
  const KIND_RENK = { k: '#cfe8ff', sf: '#cfe8ff', es: '#c0392b', tdp: '#e8c860', plt: '#f0dc9a' };
  const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function acted(c) {
    const S = R();
    if (c.type === 'ilac') {
      const d = W.catalog.find(x => x.id === c.id) || { ad: c.id, birim: '', renk: '#fff', tur: 'iv' };
      const txt = (DAD[d.id] || d.ad) + ' ' + fmtNum(c.doz);
      S.given[c.id] = true; if (c.id === 'es' || c.id === 'tdp' || c.id === 'trombosit') S.kanT = w().t; if (c.id === 'adrenalin1mg') S.adrT = w().t; if (c.id === 'rocuronium' || c.id === 'succinylcholine') S.relT = w().t; if (c.id === 'dantrolen') { S.dantT = w().t; dockSig = ''; } if (d.grup === 'Dolaşım' || d.grup === 'Sıvı ve kan') { S.vazoT = w().t; dockSig = ''; }
      fly(txt + ' ' + d.birim, d.renk);
      if (app.buzz) app.buzz(d.id === 'es' || d.id === 'tdp' || d.id === 'trombosit' ? [20, 40, 20, 40, 20] : [12, 30, 12]);
      if (d.tur === 'inf') sfx('pump');
      else { sfx(d.grup === 'Sıvı ve kan' ? 'fluid' : 'drug'); if (d.id !== 'adrenalin1mg' && (d.tur === 'iv' || d.tur === 'vazo' || (d.grup !== 'Sıvı ve kan'))) S.recent.unshift({ txt, renk: d.renk, t: w().t }); S.recent.length = Math.min(S.recent.length, 4); }
    } else if (c.type === 'vent' || c.type === 'volatil') sfx('dial');
    else if (c.type === 'tetkik' || c.type === 'kanIste') sfx('paper');
    else sfx('ok');
    const ft = FLYT[c.type] && FLYT[c.type](c); if (ft) fly(ft, '#cfd8e3');
    if (c.type === 'tupCek') bark('hasan', 'tekniker', 'Tüpü iki santim çektim hocam.');
    if (c.type === 'ekstube') bark('hasan', 'tekniker', 'Tüp çıktı hocam.');
    if (c.type === 'vent' && (c.rr != null || c.vt != null) && S.kotuCo2) { if (S.solT == null) { S.solT = w().t; S.solCo2 = W.view(w()).etco2; } S.solSon = w().t; }
    if (['ilac', 'vent', 'mod', 'tupCek', 'maske', 'volatil', 'entube', 'lma', 'sogut'].indexOf(c.type) >= 0) S.sonIsT = w().t;
    if (c.type === 'ilac' && (c.id === 'propofol' || c.id === 'ketamine')) S.indT = w().t;
    if (c.type === 'kanIste') { S.kanIstendi = true; dockSig = ''; }
    if (c.type === 'muayene') { if (c.kind !== 'tof' && !(c.kind === 'saha' && S.kotuSol)) S.muaT = w().t; dockSig = ''; if (S.solT != null && w().t - S.solT > 90) S.co2Bak = true; S.seen.muayene = true; if (c.kind === 'dinle') S.seen.dinle2 = true; if (c.kind === 'tof' && w().surgery.phase === 'bitti') S.seen.tofBitis = true; }
    if (c.type === 'entube' || c.type === 'lma') S.seen.dinle2 = false;
  }
  const FLYT = {
    maske: c => (c.on ? 'Maske, %100 oksijen' : 'Maske çıkarıldı'), krikoid: c => (c.on ? 'Krikoid bası' : 'Bası bırakıldı'), tupCek: () => 'Tüp 2 cm geri', ekstube: () => 'Tüp çıkarıldı',
    mod: c => ({ spont: 'Spontan solunum', manual: 'Balonla', vent: 'Ventilatör' }[c.mode] || null), vent: c => (c.fio2 != null ? 'O₂ %' + Math.round(c.fio2 * 100) : null),
    volatil: c => (c.dial != null ? (c.dial === 0 ? 'Gaz kapalı' : 'Gaz %' + fmtNum(c.dial)) : null), yardim: () => 'Yardım çağrıldı', kpr: c => (c.on ? 'Masaj başladı' : 'Masaj durdu'),
    pozisyon: c => ({ duz: 'Düz', basYukari: 'Baş yukarı', trendelenburg: 'Trendelenburg' }[c.kind] || null), kanIste: () => 'Kan istendi', tetkik: () => 'Tetkik istendi', cerrah: c => (c.soz === 'basla' ? 'Cerraha: başlayın' : null)
  };
  function fmtNum(x) { return (Math.round(x * 100) / 100).toString().replace('.', ','); }
  function fly(text, renk) {
    const f = h('div', { cls: 'fly' }, h('i', { style: 'background:' + renk }), text);
    f.style.left = tapX + 'px'; f.style.top = tapY + 'px';
    el.ui.append(f);
    const r = el.now.getBoundingClientRect();
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.left = (r.left + 70) + 'px'; f.style.top = (r.top + Math.min(r.height, 60) + 10) + 'px'; f.classList.add('go'); }));
    setTimeout(() => f.remove(), 900);
  }
  const btnAlarm = $('#btnAlarm');
  if (btnAlarm) btnAlarm.addEventListener('click', () => { const a = app.audio; if (!a || !a.pauseAlarms) return; a.pauseAlarms(a.alarmPauseLeft() > 0 ? 0 : 120); alarmBtn(W.view(w())); });
  function alarmBtn(v) {
    if (!btnAlarm) return;
    const a = app.audio, left = a && a.alarmPauseLeft ? a.alarmPauseLeft() : 0;
    btnAlarm.hidden = !(v.alarmLvl > 0 || left > 0);
    btnAlarm.textContent = left > 0 ? 'Sessiz ' + mmss(left) : 'Sustur';
    btnAlarm.classList.toggle('on', left > 0);
  }

  /* "Şu an" şeridi: küçük simgeli çipler */
  const nowState = new Map();
  function renderNow(v) {
    const rows = [], add = (key, text, o) => rows.push(Object.assign({ key, text }, o || {}));
    { const st = stageOf(v), bad = st === 'kriz' || kotuSoz(v) || regurMu() || anestezisiz(v) || (st === 'bitis' && engelMi()) || (st === 'bitis' && v.airway === 'none' && !v.conscious), bb = bekleBar(v) != null ? bekleBar(v) : onBar(v); add('stage', hintOf(v), { cls: 'stage' + (st === 'kriz' || v.arrest || (bad && uiAlarm(v).lvl >= 3) ? ' alarm' : bad ? ' warn' : ''), ico: bad ? 'warn' : undefined, bar: bb == null ? undefined : bb, stable: 'stage' + hintOf(v) }); }
    const S = R();
    S.recent.forEach(x => { if (x.dur && v.t - x.t < x.dur) add('r' + x.t + x.txt, x.txt, { renk: x.renk, ico: 'syr', cls: 'me', bar: (v.t - x.t) / x.dur, stable: x.txt + 'v' }); });
    if (v.airway !== 'none') {
      add('aw', { mask: 'Maske', ett: 'Tüp', lma: 'LMA' }[v.airway] || v.airway, { ico: { mask: 'mask', ett: 'tube', lma: 'lma' }[v.airway] });
      add('o2', 'O₂ ' + Math.round(v.fio2 * 100), { ico: 'drop', stable: 'o2' });
      if (v.mode !== 'spont') add('mod', v.mode === 'vent' ? v.vent.vt + '×' + v.vent.rr : 'Balon', { ico: v.mode === 'vent' ? 'vent' : 'balloon', cls: v.mode === 'vent' ? 'run' : '', stable: 'mod' + v.mode });
    }
    if (v.dial > 0) add('vol', ({ sevo: 'Sevo', des: 'Des', iso: 'İzo' }[v.agent] || v.agent) + ' ' + fmtNum(v.dial), { renk: '#f2c94c', ico: 'vap', cls: 'run', stable: 'vol' });
    if (v.inf.remi > 0) add('remi', 'Remi ' + fmtNum(v.inf.remi), { renk: '#5aa9e6', cls: 'run', stable: 'remi' });
    if (w().flags.propInf > 0) add('prop', 'Propofol ' + fmtNum(w().flags.propInf), { renk: '#e8eef2', cls: 'run', stable: 'prop' });
    if (v.inf.nor > 0) add('nor', 'Nor ' + fmtNum(v.inf.nor), { renk: '#a78bfa', cls: 'run', stable: 'nor' });
    if (v.inf.adr > 0) add('adr', 'Adr ' + fmtNum(v.inf.adr), { renk: '#c084fc', cls: 'run', stable: 'adr' });
    const run = v.running || { fluids: [], orders: [], labs: [] };
    run.fluids.slice(0, 2).forEach((f, i) => add('f' + i + f.kind, (KIND_AD[f.kind] || f.kind) + ' ' + (f.kind === 'k' || f.kind === 'sf' ? Math.round(f.left) : fmtNum(Math.ceil(f.left * 10) / 10)), { renk: KIND_RENK[f.kind], ico: 'bag', bar: 1 - f.frac, cls: 'run', stable: 'f' + f.kind }));
    if (run.fluids.length > 2) add('fx', '+' + (run.fluids.length - 2));
    if (v.helper && v.helper.coming) { const hc = (w().helper || {}).comingAt; add('hc', hc != null ? 'Elif ' + mmss(Math.max(0, hc - v.t)) : 'Elif yolda', { ico: 'help', cls: 'wait' }); }
    if (v.helper && v.helper.busy) add('hb', 'Elif', { ico: 'help', bar: v.helper.busy.frac, cls: 'wait', stable: 'hb' + v.helper.busy.label });
    run.labs.slice(0, 2).forEach((l, i) => add('l' + i + l.label, l.label + ' ' + mmss(l.sec), { ico: 'flask', cls: 'wait' }));
    { const dy = dantYol(v), dh = dantHaz(v); if (dh != null) add('dhaz', 'Dantrolen hazırlanıyor ' + mmss(dh), { ico: 'syr', cls: 'wait' }); else if (dy != null) add('dyol', 'Dantrolen yolda ' + mmss(dy), { ico: 'syr', cls: 'wait' }); }
    run.orders.slice(0, 1).forEach((o, i) => add('o' + i + o.label, 'Kan ' + mmss(o.sec), { ico: 'blood', cls: 'wait' }));
    if (v.cpr) add('cpr', 'Masaj ' + mmss(Math.max(0, v.t - (S.cprT0 == null ? v.t : S.cprT0))), { ico: 'heart', cls: 'alarm', stable: 'cpr' });
    if (S.adrT != null) add('adrT', 'Adrenalin ' + mmss(Math.max(0, v.t - S.adrT)) + ' önce', { ico: 'syr', renk: '#a78bfa', stable: 'adrT' });
    if (v.krikoid) add('kri', 'Krikoid', { ico: 'press' });
    if (v.poz && v.poz !== 'duz') add('poz', v.poz === 'basYukari' ? 'Baş yukarı' : 'Trendelenburg', { ico: 'bed' });
    if (v.warmer && (v.warmer.hava || v.warmer.sivi)) add('isi', 'Isıtma', { ico: 'flame' });
    for (let i = S.recent.length - 1; i >= 0; i--) if (v.t - S.recent[i].t > 180) S.recent.splice(i, 1);
    S.recent.forEach(x => { if (!(x.dur && v.t - x.t < x.dur)) add('r' + x.t + x.txt, x.txt + ' · ' + mmss(Math.max(0, v.t - x.t - (x.dur || 0))), { renk: x.renk, ico: 'syr', cls: 'past', stable: x.txt }); });
    if (app.started && !v.ended) { const fz = ((SC() || {}).fazlar || {})[v.phase];   /* p58: ameliyatın neresindeyiz */
      if (v.phase === 'bekliyor') add('faz', 'Ameliyat başlamadı', { ico: 'knife', cls: 'faz', stable: 'fazbek' });
      else if (fz) add('faz', fz.ad, { ico: 'knife', cls: 'faz', bar: Math.min(1, ((w().surgery || {}).phaseT || 0) / Math.max(1, fz.sure || 1)), stable: 'faz' + v.phase });
      else if (v.phase === 'bitti') add('faz', 'Ameliyat bitti', { ico: 'knife', cls: 'faz', stable: 'fazbitti' }); }
    { const pr = r => r.key === 'stage' ? 0 : /alarm/.test(r.cls || '') ? 1 : /wait/.test(r.cls || '') ? 2 : r.cls === 'me' ? 3 : r.key === 'faz' ? 4 : 5; rows.forEach((r, i) => { r.sira = i; }); rows.sort((a, b) => pr(a) - pr(b) || a.sira - b.sira); }   /* alarm, bekleyen ve faz öne */
    const seen = new Set();
    rows.slice(0, 10).forEach((r, idx) => {
      seen.add(r.key);
      let st = nowState.get(r.key);
      if (!st) {
        st = { el: h('div', { cls: 'nc' }, h('i'), h('span'), h('b')), sig: null };
        nowState.set(r.key, st); st.el.classList.add('pop');
      }
      const sig = r.stable || r.text.replace(/\d+:\d\d/g, '');
      if (st.sig !== null && st.sig !== sig) { st.el.classList.remove('pop'); void st.el.offsetWidth; st.el.classList.add('pop'); }
      st.sig = sig;
      st.el.className = 'nc ' + (r.cls || '') + (st.el.classList.contains('pop') ? ' pop' : '');
      const i0 = st.el.children[0];
      i0.hidden = !(r.ico || r.renk); i0.style.color = r.renk || ''; i0.innerHTML = r.ico ? svg(r.ico) : '';
      st.el.children[1].textContent = r.text;
      st.el.children[2].hidden = r.bar == null; if (r.bar != null) st.el.children[2].style.setProperty('--f', Math.round(U.clamp(r.bar, 0, 1) * 100) + '%');
      if (el.now.children[idx] !== st.el) el.now.insertBefore(st.el, el.now.children[idx] || null);
    });
    for (const [k, st] of nowState) if (!seen.has(k)) { st.el.remove(); nowState.delete(k); }
  }

  /* Monitör altı: sayı, renk ve eğilim oku */
  const VIT = [['spo2', 'SpO₂', 1], ['map', 'OAB', 1], ['hr', 'Nabız', 1], ['co2', 'EtCO₂', 1]];
  const vitEls = {};
  if (el.vit) VIT.forEach(([k, lab]) => { const c = h('div', { cls: 'vc' }, h('small', null, lab), h('b', null, '–'), h('i')); el.vit.append(c); vitEls[k] = c; });
  function lvlOf(k, x) {
    if (x == null) return 0;
    if (k === 'spo2') return x < 90 ? 2 : x < 94 ? 1 : 0;
    if (k === 'map') return x < 55 || x > 130 ? 2 : x < 65 || x > 110 ? 1 : 0;
    if (k === 'hr') return x < 40 || x > 130 ? 2 : x < 50 || x > 110 ? 1 : 0;
    return x < 25 || x > 55 ? 2 : x < 30 || x > 48 ? 1 : 0;
  }
  const THR = { spo2: 2, map: 8, hr: 12, co2: 5 };
  function vitals(v) {
    if (!el.vit) return;
    const S = R(), map = v.art ? v.art.map : (!v.arrest && v.nibp && v.nibp.map != null ? v.nibp.map : null);
    const nowV = { spo2: v.spo2, map, hr: v.hr || (v.arrest ? 0 : null), co2: v.etco2 };
    const pco2 = S.vh.length ? S.vh[S.vh.length - 1].co2 : null;
    if (nowV.co2 > 0 && !(pco2 > 0) && S.vh.length && (v.airway === 'ett' || v.airway === 'lma')) { (S.iyi || (S.iyi = {})).co2 = v.t + 2; if (app.buzz) app.buzz(18); }   /* kapnografide ilk dalga */
    S.vh.push(Object.assign({ t: v.t }, nowV)); if (S.vh.length > 80) S.vh.shift();
    const base = S.vh.find(x => v.t - x.t <= 45 && v.t - x.t >= 15) || null;
    VIT.forEach(([k]) => {
      const c = vitEls[k], x = nowV[k], lv = lvlOf(k, x);
      const pl = (S.vl || (S.vl = {}))[k]; S.vl[k] = lv;
      const vm = S.vlMax || (S.vlMax = {}); if (lv >= 1) vm[k] = Math.max(vm[k] || 0, lv);
      if (pl != null && pl >= 1 && lv === 0 && vm[k] >= 2 && x != null && !v.arrest && !v.ended) { (S.iyi || (S.iyi = {}))[k] = v.t + 2; }   /* kırmızıya girip tümüyle düzelen değer */
      if (lv === 0) vm[k] = 0;   /* değer toparladı */
      c.className = 'vc l' + lv + (S.iyi && S.iyi[k] > v.t ? ' iyi' : '');
      c.children[1].textContent = x == null ? '–' : x;
      let ar = '', worse = false;
      if (base && x != null && base[k] != null) {
        const d = x - base[k];
        if (Math.abs(d) >= THR[k]) { ar = d > 0 ? '↑' : '↓'; worse = lvlOf(k, x) > lvlOf(k, base[k]) || (lvlOf(k, x) === lvlOf(k, base[k]) && lvlOf(k, x) > 0); if (lvlOf(k, x) === 0 && lvlOf(k, base[k]) === 0) worse = false; }
      }
      c.children[2].textContent = ar; c.children[2].className = worse ? 'w' : '';
    });
  }

  /* ---------- İstasyonlar ---------- */
  const STN = { hasta: ['Hasta', 'bed'], araba: ['İlaç', 'syr'], cihaz: ['Cihaz', 'vent'], ekip: ['Ekip', 'help'], evrak: ['Evrak', 'doc'] };
  Object.keys(STN).forEach(id => el.stations.append(h('button', { 'data-id': id, on: { click: () => go(id) } }, ico(STN[id][1]), h('span', null, STN[id][0]))));
  function go(id) {
    if (id === 'monitor') { openMonitor(); return; }
    let camId = id;
    if (id === 'saha') { id = 'ekip'; camId = 'saha'; tabSel.ekip = { id: 'cerrah', stage: curStage }; }
    if (!STN[id]) id = 'genel';
    station = id; sel = null; hl = new Set();
    if (camId === 'ekip') camId = 'genel';
    app.scene.focus(camId);
    [...el.stations.children].forEach(b => b.classList.toggle('on', b.dataset.id === id));
    renderPanel(true);
  }
  $('#panel .x').addEventListener('click', () => go('genel'));
  const allBtn = $('#panel .all');
  if (allBtn) allBtn.addEventListener('click', () => { all = !all; allBtn.classList.toggle('on', all); renderPanel(true); });
  el.mini.addEventListener('click', openMonitor);
  function openAt(st, tab, keys) { go(st); tabSel[st] = { id: tab, stage: curStage }; hl = new Set(keys || []); renderPanel(true); }

  /* ---------- Aşama = iş akışındaki yer (tanı değil) ---------- */
  let curStage = 'degerlendir';
  function stageOf(v) {
    if (v.arrest) return 'kriz';
    if (v.phase === 'bitti') return 'bitis';
    if (v.phase && v.phase !== 'bekliyor') return 'cerrahi';
    if (v.airway === 'ett' || v.airway === 'lma') return 'idame';
    if (!v.conscious) return 'induksiyon';
    if (v.airway === 'mask') return 'hazirla';
    return 'degerlendir';
  }
  const STAGE = {
    degerlendir: ['Değerlendirme', 'Hastayı görün, dosyaya bakın'],
    hazirla: ['Hazırlık', 'Oksijen veriliyor, indüksiyon sırada'],
    induksiyon: ['İndüksiyon', 'Hasta uyudu: havayolunu güvenceye alın'],
    idame: ['İdame', 'Ventilatör, gaz, sonra cerraha haber'],
    cerrahi: ['Cerrahi', 'Monitörü ve sahayı izleyin'],
    kriz: ['Dolaşım durdu', 'Masaj ve yardım'],
    bitis: ['Bitiş', 'Uyandırın ya da devredin']
  };

  const icuVar = () => !['apandisit', 'lap'].includes(w().scenario);
  const yalnizDevir = () => ['perforasyon', 'hipermetabolik'].includes(w().scenario);   /* bu vakalarda uyandırma seçeneği yok */
  const kanli = () => ((SC() || {}).conds || []).indexOf('dalakKanamasi') >= 0;
  const bisYuksek = v => { const S = R(), st = stageOf(v), yuk = (st === 'idame' || st === 'cerrahi') && v.bis != null && v.bis > 62 && (v.airway === 'ett' || v.airway === 'lma'); if (!yuk) { S.bisT = null; return false; } if (S.bisT == null) S.bisT = v.t; return v.t - S.bisT > 45; };   /* BIS 45 sn'dir 62'nin üstünde */
  /* Sarı ya da kırmızı alarm çaldıysa 20 sn boyunca "bozuluyor" sayılır (düğmeler titremesin) */
  const ALAD = { arrest: 'Nabız yok', spo2: 'SpO₂ düşüyor', map: 'Tansiyon düşük', apne: 'Solunum yok', paw: 'Havayolu basıncı', nibp: 'Tansiyon ölçülemedi' };   /* ad + ek 40 karakteri aşmaz; aşarsa ek kısalır (aşağıda) */
  const ALSIRA = ['arrest', 'spo2', 'apne', 'map', 'paw', 'nibp', 'etco2', 'hr'];   /* aynı düzeyde hangisi öne yazılır */
  /* Arayüzün saydığı alarm: planlı laringoskopi apnesi (gevşetici verildi, SpO₂ iyi) ve tüp takılıp ventilatöre bağlanana kadarki kısa apne acil değildir */
  function uiAlarm(v) {
    const S = R(), sec = v.airway === 'ett' || v.airway === 'lma';
    const planli = !v.arrest && (v.spo2 == null || v.spo2 >= 94) && ((!sec && v.phase === 'bekliyor' && (S.given.rocuronium || S.given.succinylcholine)) || (sec && v.mode !== 'vent' && S.tupT != null && v.t - S.tupT < 45));
    const al = planli ? v.alarms.filter(a => a.id !== 'apne') : v.alarms, sira = a => { const i = ALSIRA.indexOf(a.id); return i < 0 ? 9 : i; }, top = al.slice().sort((x, y) => y.lvl - x.lvl || sira(x) - sira(y))[0] || null;
    return { lvl: v.arrest ? 3 : top ? top.lvl : 0, top, al };
  }
  function kotuMu(v) {
    const S = R(), u = uiAlarm(v);
    if (S.solT != null && v.etco2 != null && v.etco2 > 0 && v.etco2 < 45 && v.t - S.solT > 90) { S.solT = null; S.co2Bak = false; }   /* EtCO₂ düzeldi: sonraki yükseklik baştan ele alınır */
    if (u.lvl >= 2) { const sg = u.al.filter(a => a.lvl >= 2).map(a => a.id).sort().join(); if (S.kotuT == null || v.t - S.kotuT > 20 || sg !== S.kotuSig) { S.kotuBas = v.t; if (S.co2Bak && (S.kotuT == null || v.t - S.kotuT > 20)) { S.solT = null; S.co2Bak = false; } } S.kotuSig = sg; S.kotuT = v.t; const a2 = u.al.filter(a => a.lvl >= 2), var_ = ids => a2.some(a => ids.indexOf(a.id) >= 0); S.kotuDol = var_(['map', 'nibp']); S.kotuSol = var_(['spo2', 'apne', 'paw']); S.kotuCo2 = a2.some(a => a.id === 'etco2' && /yüksek/.test(a.text)); if (u.top) { S.kotuAd = u.top.id === 'spo2' && u.top.lvl >= 3 ? 'SpO₂ kritik' : ALAD[u.top.id] || String(u.top.text).replace('EtCO2', 'EtCO₂').replace('SpO2', 'SpO₂'); S.kotuId = u.top.id; } }
    else if (S.kotuId === 'apne') { S.kotuT = null; S.kotuId = null; }
    if (u.lvl === 2 && !v.arrest && !S.kotuDol && !S.kotuSol && !S.kotuCo2 && S.muaT != null && S.muaT >= (S.kotuBas || 0) && v.t - S.muaT > 60 && !asiriVent(v)) return false;   /* nabız, düşük EtCO₂ gibi tek sarı bulgu: görüldü, izleniyor */
    return S.kotuT != null && v.t - S.kotuT < 10;
  }
  /* EtCO₂ düşük, ventilatörde solunum sayısı yüksek, tansiyon biliniyor ve düşük değil: oyuncunun kendi ayarı */
  function asiriVent(v) { return v.mode === 'vent' && !!v.vent && v.vent.rr > 14 && v.etco2 > 0 && v.alarms.some(a => a.id === 'etco2' && /düşük/.test(a.text)) && !v.alarms.some(a => a.id === 'map' || a.id === 'nibp') && (!!v.art || (!!v.nibp && v.t - v.nibp.at < 200)); }
  /* solunum sorunu: bakıldı, 75 sn'dir yeni girişim yok ve düzelmedi; yardım çağırmak öne çıkar */
  function yardimVakti(v) { const S = R(), hp = w().helper || {}; return K('yardim') && !hp.present && hp.comingAt == null && S.muaT != null && S.muaT >= (S.kotuBas || 0) && v.t - Math.max(S.muaT, S.sonIsT || 0) > 75; }
  const balonGerek = v => v.airway === 'mask' && v.mode !== 'manual' && K('mod:manual') && !v.conscious && (v.apneaSec > 8 || v.alarms.some(a => a.id === 'apne'));   /* maskeli, solumayan hasta */
  const izleMi = v => { const S = R(); return S.sonIsT != null && S.muaT != null && S.sonIsT >= S.muaT && S.muaT >= (S.kotuBas || 0) && v.t - S.sonIsT < 60; };   /* muayeneden sonra girişim yapıldı: yanıt bekleniyor */
  /* tansiyon ve SpO₂ birlikte kötü, tedavi verildi, 2,5 dk'dır kırmızı: yardım çağırmak öne çıkar */
  const yardimGec = v => { const S = R(), hp = w().helper || {}; return !!S.kotuDol && !!S.kotuSol && !v.arrest && K('yardim') && !hp.present && hp.comingAt == null && S.vazoT != null && S.kotuBas != null && v.t - S.kotuBas > 150 && uiAlarm(v).lvl >= 3 && (v.airway === 'ett' || v.airway === 'lma'); };
  const ventGec = v => { const S = R(); return !!S.kotuDol && !S.kotuSol && S.kotuBas != null && v.t - S.kotuBas > 90; };   /* dolaşım 90 sn'dir kötü: ventilatör önerisi öne geçmez */
  const tupBak = v => { const S = R(); return !S.kotuDol && !!S.kotuSol && v.airway === 'ett' && K('tupCek') && ((SC() || {}).conds || []).indexOf('lapPnomo') >= 0 && S.muaT != null && S.muaT >= (S.kotuBas || 0) && v.t - S.muaT > 120 && uiAlarm(v).lvl >= 3 && !izleMi(v) && !yardimVakti(v); };   /* ikinci vaka: bakıldı, iki dakikadır kırmızı */
  const vazoIzle = v => { const S = R(); return !!S.kotuDol && !S.kotuSol && !v.arrest && !dolBekle(v) && S.vazoT != null && v.t - S.vazoT < 45; };   /* bolus verildi: 45 sn yanıt beklenir, düğme yanmaz */
  const kanUrun = () => ['es', 'tdp'].filter(k => (w().stok[k] || 0) > 0).map(k => 'ilac:' + k);   /* yalnız dolapta olan ürün vurgulanır */
  const kanKrizIste = v => { const S = R(), W0 = w(), hp = W0.helper || {}; return kanli() && K('kanIste') && (W0.stok.es || 0) + (W0.stok.tdp || 0) === 0 && !(W0.orders || []).length && !(S.kanRed != null && W0.t - S.kanRed < 240) && !!v.cpr && S.adrT != null && v.t - S.adrT < 180 && !(K('yardim') && !hp.present && hp.comingAt == null); };   /* masaj sürüyor, kan bitti, yolda istek yok */
  const kanKriz = v => { const S = R(), W0 = w(), hp = W0.helper || {}; return kanli() && K('kanIste') && (W0.stok.es || 0) + (W0.stok.tdp || 0) > 0 && !!v.cpr && S.adrT != null && v.t - S.adrT < 180 && (S.kanT == null || v.t - S.kanT > 45) && !(K('yardim') && !hp.present && hp.comingAt == null); };   /* masaj sürüyor, adrenalin verildi, kan elde */
  const gazDus = v => { const S = R(); return stageOf(v) === 'bitis' && !!S.kotuDol && !S.kotuSol && !v.arrest && v.dial > 0 && K('cihaz:gaz') && (v.airway === 'ett' || v.airway === 'lma') && S.vazoT != null && !dolBekle(v); };   /* ameliyat bitti, tansiyon düşük, gaz hâlâ açık */
  const derinOnce = v => { const S = R(); return !S.kotuDol && !S.kotuSol && !v.arrest && stageOf(v) === 'cerrahi' && (v.airway === 'ett' || v.airway === 'lma') && (!!v.conscious || anestezisiz(v)); };   /* ameliyat sürüyor, hasta uyanık ya da anestezi verilmiyor: CO₂/sarı alarm satırlarının önünde */
  const dantBekle = v => { const S = R(); return !!S.kotuCo2 && !S.kotuSol && !S.kotuDol && (v.airway === 'ett' || v.airway === 'lma') && S.dantT != null && v.t - S.dantT < 300; };   /* dantrolen verildi: beş dakika etkisi beklenir, düğme yanmaz */
  const pompaSec = d => { if (d.id !== 'noradrenaline' && d.id !== 'adrenalinInf') return null; const vv = W.view(w()), cur = d.id === 'noradrenaline' ? vv.inf.nor : vv.inf.adr; let on; if (pompaOner(vv)) on = d.dozlar.find(x => x > cur + 1e-9); else if (yuksekMi(vv) && cur > 0) on = d.dozlar.slice().reverse().find(x => x < cur - 1e-9); return on == null ? null : on; };   /* satır 'artırın' ya da 'kısın' derken sıradaki basamak hazır seçili gelir */
  const derinBekle = v => { const S = R(); return !!v.conscious && S.indT != null && v.t - S.indT < 40 && (v.airway === 'ett' || v.airway === 'lma'); };   /* bolus verildi: 40 sn etkisi beklenir, yeniden doz önerilmez */
  const maskeAl = v => v.airway === 'mask' && !!v.conscious && !v.arrest && gucVar() && v.spo2 != null && v.spo2 >= 94;   /* uyanık, gücü dönmüş hasta hâlâ maskede */
  const GEV_SN = 50;   /* gevşetici verildikten sonra laringoskopi için beklenen süre (sn) */
  const gevBekle = v => { const S = R(); return S.relT != null && v.t - S.relT < GEV_SN && v.airway !== 'ett' && v.airway !== 'lma' && !(v.spo2 != null && v.spo2 < 94); };
  const preoks = v => v.airway === 'mask' && !!v.conscious && v.etO2 != null && v.etO2 < 0.8 && !(R().given.propofol || R().given.ketamine);
  const onBar = v => { const S = R(), st = stageOf(v); if (st === 'hazirla' && preoks(v)) return v.etO2 / 0.8; if ((st === 'hazirla' || st === 'induksiyon') && gevBekle(v)) return (v.t - S.relT) / GEV_SN; return null; };
  const anestezisiz = v => { const S = R(), sec = v.airway === 'ett' || v.airway === 'lma', st = stageOf(v); const yok = sec && (st === 'idame' || st === 'cerrahi') && v.dial === 0 && !(w().flags.propInf > 0) && !(v.inf.remi > 0); if (!yok) { S.anT = null; return false; } if (S.anT == null) S.anT = v.t; return v.t - S.anT > 75; };
  app.uiAlarm = v => uiAlarm(v).lvl;
  app.gevVar = () => R().relT != null; app.sabah = () => openSabah();
  app.gevHazir = v => R().relT != null && !gevBekle(v);
  const kotuSoz = v => kotuMu(v);   /* sorunun adı, alarm sustuktan birkaç saniye sonra satırdan düşer */
  const dantBek = tip => { const x = (w().pending || []).filter(q => q.type === tip).map(q => q.at); return x.length ? Math.min.apply(null, x) : null; };
  const dantYol = v => { const a = dantBek('dantrolenGeldi'); return a != null && (w().stok.dantrolen || 0) < 5 && !((w().flags.dantMg || 0) > 0) ? Math.max(0, a - v.t) : null; };   /* p56: istenen ilaç yolda, kalan saniye */
  const dantHaz = v => { const a = dantBek('dantrolenVer'); return a != null ? Math.max(0, a - v.t) : null; };   /* verildi, flakonlar karıştırılıyor */
  const dantKriz = v => { const S = R(); return !!v.arrest && !!v.cpr && K('ilac:dantrolen') && !!w().flags.dantAsked && (w().stok.dantrolen || 0) >= 5 && engelMi() && !(S.dantT != null && v.t - S.dantT < 600); };   /* p55: kalp durmuş, istenen ilaç geldi: tanısı konmuş krizde dolaşımın dönmesi buna bağlı */
  const dantVar = v => { const S = R(); return !v.arrest && K('ilac:dantrolen') && !!w().flags.dantAsked && (w().stok.dantrolen || 0) >= 5 && engelMi() && !(S.dantT != null && v.t - S.dantT < 600); };   /* istenen ilaç geldi, henüz verilmedi */
  const co2Sur = v => { const S = R(); return S.solT != null && !S.co2Bak && v.t - S.solT > 90 && v.mode === 'vent' && v.etco2 != null && v.etco2 >= 50; };   /* alarm sustu ama artırılmış ventilasyona rağmen EtCO₂ yüksek */
  const co2Inat = v => { const S = R(); return !!S.kotuCo2 && S.solT != null && v.t - S.solT > 90 && (S.solCo2 == null || v.etco2 == null || v.etco2 > S.solCo2 - 3 || v.t - S.solT > 240); };
  const co2Izle = v => { const S = R(); return !!S.kotuCo2 && S.solSon != null && v.t - S.solSon < 60 && !co2Inat(v); };   /* ventilasyon az önce artırıldı */   /* ventilasyon artırıldı, EtCO₂ hâlâ yüksek */
  const dolBekle = v => { const S = R(); return !v.art && S.vazoT != null && v.t - S.vazoT < 200 && (!v.nibp || v.nibp.at <= S.vazoT + 15) && !(v.nibp && v.nibp.map != null && v.nibp.map < 50); };   /* manşonla izlenen hastada tedaviden sonra yeni ölçüm gelmedi */
  const solTaEski = v => (v.airway === 'ett' || v.airway === 'lma') && !v.art && !v.nibpBusy && (!v.nibp || (v.t - v.nibp.at > 45 && v.nibp.at < (R().kotuBas || 0)));   /* SpO₂ düşerken manşon bu kötüleşmeden önce ölçülmüş */
  const kanAdim = () => { if (!kanli() || !K('kanIste')) return null; const W0 = w(); if ((W0.stok.es || 0) + (W0.stok.tdp || 0) > 0) return 'tak'; return (W0.orders || []).length || (R().kanRed != null && W0.t - R().kanRed < 240) ? null : 'iste'; };   /* kan merkezi geri çevirdiyse dört dakika yeniden istenmez */   /* kanamalı vakada sıradaki kan adımı */
  const kanSira = v => { const S = R(); if (S.kotuSol && v.alarms.some(a => a.lvl >= 3 && (a.id === 'spo2' || a.id === 'apne' || a.id === 'paw')) && !(S.kotuDol && S.kotuBas != null && v.t - S.kotuBas > 90)) return null; if ((stageOf(v) !== 'cerrahi' && !(stageOf(v) === 'idame' && kanAdim() === 'iste' && (v.airway === 'ett' || v.airway === 'lma'))) || (!S.kotuSol && dolBekle(v)) || (S.kanT != null && v.t - S.kanT < 45)) return null; const a = kanAdim(); return a; };   /* kan elde: hemen; yoksa önce destek, sonra istek */
  const cerrahHazir = v => kanli() && K('cerrah:basla') && v.phase === 'bekliyor' && stageOf(v) === 'idame' && (v.airway === 'ett' || v.airway === 'lma') && !v.conscious && !v.arrest && (v.mode === 'vent' || !K('mod:vent'));   /* kanamalı vaka, hasta uyuyor ve ventilatörde: kesi başlayabilir */
  const cerrahGec = v => { const S = R(); return cerrahHazir(v) && !!S.kotuDol && S.kotuBas != null && v.t - S.kotuBas > 90 && kanAdim() !== 'iste' && !(S.kotuSol && v.fio2 < 0.95 && K('cihaz:fio2')); };   /* tansiyon kanamadan düşük: kaynak kontrolü beklemez; önce kan isteği, sonra cerrah */
  const taEski = v => !v.art && !v.nibpBusy && (!v.nibp || (v.t - v.nibp.at > 90 && v.nibp.at < (R().kotuBas || 0)));   /* arter hattı yok, son manşon ölçümü eski */
  const regurMu = () => !!w().flags.regurg && !w().flags.suctioned;
  const engelMi = () => { try { return !!(SC().devirEngel && SC().devirEngel(w())); } catch (e) { return false; } };   /* kapanışta: hasta devre hazır değil */
  /* Bitişte bekleme çubuğu: önce kas gücü (geri döndürme verildiyse), sonra uyanma */
  function bekleBar(v) {
    const S = R(), sec = v.airway === 'ett' || v.airway === 'lma';
    if (v.phase !== 'bitti' || !sec || icuVar() || v.dial > 0 || v.arrest) return null;
    if (!gucVar()) { if (!(S.given.sugammadex || S.given.neoAtropin)) return null; const t1 = w().p.nmb.t1; if (S.guc0 == null) S.guc0 = Math.min(t1, 0.8); return (t1 - S.guc0) / (0.9 - S.guc0); }
    if (!v.conscious) { const hy = w().p.cns.hyp; if (S.hyp0 == null) S.hyp0 = Math.max(hy, 0.95); return (S.hyp0 - hy) / (S.hyp0 - 0.85); }
    return null;
  }
  const bekliyorMu = v => bekleBar(v) != null;
  const abxGerek = stg => K('ilac:sefazolin') && w().flags.sefT == null && !kotuMu(W.view(w())) && (stg === 'idame' || (R().abxAsked != null && w().t - R().abxAsked < 90));
  const gucVar = () => w().p.nmb.t1 > 0.9;   /* kas gücü döndü mü (rehberdeki eşikle aynı) */
  const ikinMi = () => R().hareketT != null && w().t - R().hareketT < 30 && w().p.nmb.t1 > 0.3 && !(R().sonIsT != null && R().sonIsT > R().hareketT);   /* hareketten sonra bir şey yapıldıysa yeniden istenmez */   /* cerrah "ıkınıyor" dedi, blok hâlâ yetersiz */
  const pompaVar = v => v.inf.nor > 0 || v.inf.adr > 0;
  const yuksekMi = v => R().hiT != null && v.t - R().hiT < 30 && pompaVar(v);   /* pompa açıkken tansiyon yüksek kaldı */
  const ikinDock = () => { const vv0 = W.view(w()), tiva = K('ilac:propofolInf') && vv0.dial === 0, bolus = !tiva && vv0.dial > 0 && !!vv0.conscious, gaz = K('cihaz:gaz') && !w().flags.dantAsked ? [{ act: 'open:gaz', ico: 'vap', label: 'Gaz', run: () => openAt('cihaz', 'gaz', []) }] : [], ilac = [{ act: 'open:derin', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', tiva ? (anestezisiz(W.view(w())) ? ['ilac:propofolInf'] : ['ilac:propofolInf', 'ilac:propofol', 'ilac:fentanyl']) : bolus ? ['ilac:propofol', 'ilac:ketamine', 'ilac:fentanyl'] : []) }]; return tiva || bolus ? ilac.concat(gaz) : gaz.concat(ilac); };   /* gaz açıkken hasta uyanıksa önce bolus */
  /* tansiyon dört dakikadır düşük, bolus verilmiş, pompa kapalı: sürekli destek önerilir */
  const solDol = v => { const S = R(); return !!S.kotuSol && !!S.kotuDol && (v.airway === 'ett' || v.airway === 'lma') && v.fio2 >= 0.95 && v.mode === 'vent' && !engelMi(); };   /* p57: oksijen tarafında yapılacak kalmadı; SpO₂ düşüklüğü dolaşımı izliyor */
  const devirGec = v => { const S = R(); return stageOf(v) === 'bitis' && !!S.kotuDol && (!S.kotuSol || solDol(v)) && (v.airway === 'ett' || v.airway === 'lma') && !v.arrest && !engelMi() && icuVar() && v.inf.nor >= 0.2 && S.kotuBas != null && v.t - S.kotuBas > 300 && !dolBekle(v) && !gazDus(v); };   /* p54: ameliyat bitti, tansiyon pompaya rağmen beş dakikadır düşük: hasta pompayla yoğun bakıma devredilir */
  const pompaOner = v => { const S = R(); return !gazDus(v) && !devirGec(v) && !!S.kotuDol && (!S.kotuSol || solDol(v)) && !v.arrest && !(S.vazoT != null && v.t - S.vazoT < 45) && (K('ilac:noradrenaline') || K('ilac:adrenalinInf')) && !(v.inf.nor >= 0.4 && (v.inf.adr > 0 || !K('ilac:adrenalinInf'))) && S.vazoT != null && S.kotuBas != null && v.t - S.kotuBas > 240 && !dolBekle(v) && !kanSira(v) && uiAlarm(v).lvl >= 2 && (v.airway === 'ett' || v.airway === 'lma'); };
  const pompaDock = v => ({ act: 'open:pompa', ico: 'syr', label: 'Pompa', run: () => openAt('araba', 'ilac', [v.inf.nor > 0 ? 'ilac:noradrenaline' : 'ilac:adrenalinInf']), pri: true });
  function hintOf(v) {
    const stg = stageOf(v), S = R(), sec = v.airway === 'ett' || v.airway === 'lma';
    if (v.ended) return 'Vaka sona erdi';
    if (stg === 'kriz') { const hp = w().helper || {}; return !v.cpr ? 'Nabız yok: masaj başlatın' : dantKriz(v) ? 'Masaj sürüyor: dantroleni verin' : K('yardim') && !hp.present && hp.comingAt == null ? 'Masaj sürüyor: yardım çağırın' : S.adrT == null ? 'Masaj sürüyor: adrenalin verin' : v.t - S.adrT >= 180 ? 'Masaj sürüyor: adrenalini yineleyin' : kanKriz(v) ? 'Masaj sürüyor: kanı takın' : kanKrizIste(v) ? 'Masaj sürüyor: kan isteyin' : dantHaz(v) != null ? 'Masaj sürüyor: dantrolen hazırlanıyor' : dantYol(v) != null ? 'Masaj sürüyor: dantrolen yolda' : 'Masaj sürüyor: nedeni arayın, düzeltin'; }
    if (stg !== 'kriz' && regurMu()) return 'Mide içeriği geldi: aspire edin';
    if (stg !== 'kriz' && dantVar(v) && !(kotuMu(v) && (S.kotuSol || S.kotuDol))) return 'Dantrolen geldi: verin';
    if (stg === 'bitis' && maskeAl(v)) return 'Uyandı: maskeyi alın';
    if (stg !== 'kriz' && derinOnce(v)) return v.conscious ? (derinBekle(v) ? 'İlaç verildi: etkisini bekleyin' : 'Hasta uyanık: anesteziyi derinleştirin') : K('ilac:propofolInf') ? (w().flags.dantAsked ? 'Anestezi verilmiyor: propofol pompası' : 'Anestezi verilmiyor: derinliği sağlayın') : 'Anestezi verilmiyor: gaz ya da ilaç';
    if (stg !== 'kriz' && kotuSoz(v) && !(stg === 'bitis' && v.conscious && v.airway === 'none' && uiAlarm(v).lvl < 2)) {
      if (S.kotuId === 'apne' && sec && v.mode !== 'vent') return 'Solunum yok: ventilatöre bağlayın';
      if (stg === 'bitis' && balonGerek(v)) return 'Solunum yok: balonla solutun';
      if (stg === 'bitis' && !sec && !v.conscious && v.airway !== 'none' && v.dial > 0) return 'Hasta uyanmadı: gazı kapatın';
      if (uiAlarm(v).lvl < 2 && !v.arrest && !balonGerek(v)) return 'Alarm sustu: izlemeyi sürdürün';   /* alarm sustu; birkaç saniyelik kuyruk */
      if ((S.kotuDol || (!S.kotuSol && !S.kotuCo2)) && stg === 'idame' && sec && v.mode !== 'vent' && K('mod:vent') && !ventGec(v)) return 'Önce ventilatöre bağlayın';
      if (cerrahGec(v)) return 'Kanama sürüyor: cerraha haber verin';
      if (yardimGec(v)) return 'Yanıt yetersiz: yardım çağırın';
      if (solDol(v)) { if (devirGec(v)) return 'Pompayla yoğun bakıma devredin'; if (pompaOner(v)) return v.inf.nor >= 0.4 ? 'Tansiyon düşük sürüyor: ikinci pompa' : pompaVar(v) ? 'Tansiyon düşük sürüyor: pompayı artırın' : 'Tansiyon düşük sürüyor: pompa başlatın'; }
      if (S.kotuDol && S.kotuSol && sec) return v.fio2 < 0.95 && K('cihaz:fio2') ? 'Tansiyon ve SpO₂ düşük: destekleyin' : dolBekle(v) ? (v.nibpBusy ? (v.spo2 == null ? 'Tansiyon ölçülüyor: bekleyin' : 'Tansiyon ölçülüyor: SpO₂’yi izleyin') : 'Tedavi verildi: tansiyonu ölçün') : kanSira(v) === 'tak' ? 'Kan hazır: takın' : kanSira(v) === 'iste' ? 'Kanama sürüyor: kan isteyin' : 'Tansiyon ve SpO₂ düşük: destekleyin';
      if (gazDus(v)) return 'Tansiyon düşük: gazı kapatın';
      if (devirGec(v)) return 'Pompayla yoğun bakıma devredin';
      if (vazoIzle(v) && !kanSira(v)) return 'Tedavi verildi: yanıtı izleyin';
      if (pompaOner(v)) return v.inf.nor >= 0.4 ? 'Tansiyon düşük sürüyor: ikinci pompa' : pompaVar(v) ? 'Tansiyon düşük sürüyor: pompayı artırın' : 'Tansiyon düşük sürüyor: pompa başlatın';
      if (S.kotuDol && !S.kotuSol) return dolBekle(v) ? (v.nibpBusy ? 'Tansiyon ölçülüyor: bekleyin' : 'Tedavi verildi: tansiyonu ölçün') : kanSira(v) === 'tak' ? 'Kan hazır: takın' : kanSira(v) === 'iste' ? 'Kanama sürüyor: kan isteyin' : (S.kotuAd || 'Tansiyon düşük') + ': destekleyin';
      if (!S.kotuDol && !S.kotuSol && !S.kotuCo2 && asiriVent(v)) return 'EtCO₂ düşük: solunum sayısını azaltın';
      if (!S.kotuDol && !S.kotuSol && !S.kotuCo2) return (S.kotuAd || 'Değerler bozuluyor') + (taEski(v) ? ': tansiyonu ölçün' : S.muaT != null && S.muaT >= (S.kotuBas || 0) ? ' sürüyor' : ': hastaya bakın');
      if (S.kotuCo2 && !S.kotuSol && sec && S.dantT != null && v.t - S.dantT < 300) return dantHaz(v) != null ? 'Dantrolen hazırlanıyor: bekleyin' : 'Dantrolen verildi: etkisini bekleyin';
      if (S.kotuCo2 && !S.kotuSol && sec && stg === 'idame' && v.mode !== 'vent' && K('mod:vent')) return 'EtCO₂ yüksek: ventilatöre bağlayın';
      if (S.kotuCo2 && !S.kotuSol && sec) return co2Inat(v) ? 'EtCO₂ düşmüyor: nedenini arayın' : co2Izle(v) ? 'Ventilasyon arttı: EtCO₂’yi izleyin' : 'EtCO₂ yüksek: ventilasyonu artırın';
      const kAd = S.kotuAd || 'Değerler kötü';
      return kAd + (stg === 'induksiyon' ? (kAd.length > 13 ? ': havayolunu sağlayın' : ': havayolunu güvenceye alın') : stg === 'idame' && sec && v.mode !== 'vent' && K('mod:vent') ? (kAd.length > 17 ? ': ventilatöre alın' : ': ventilatöre bağlayın') : solTaEski(v) && !(v.fio2 < 0.95 && K('cihaz:fio2')) ? ': tansiyona da bakın' : sec && S.muaT != null && S.muaT >= (S.kotuBas || 0) ? (izleMi(v) ? ': yanıtı izleyin' : yardimVakti(v) ? ': yardım çağırın' : tupBak(v) ? ': havayoluna bakın' : kAd.length > 17 ? ': nedenini arayın' : ': bulguya göre davranın') : ': hastaya bakın');
    }
    if (stg === 'bitis' && engelMi()) return 'Hasta stabil değil: tedaviyi sürdürün';
    if (stg === 'bitis' && v.airway === 'none' && !v.conscious) return 'Hasta uyanmadı: havayolunu destekleyin';
    if (stg === 'bitis' && v.airway === 'mask' && !v.conscious) return balonGerek(v) ? 'Solunum yok: balonla solutun' : v.airway !== 'none' && v.dial > 0 ? 'Hasta uyanmadı: gazı kapatın' : !gucVar() && !(S.given.sugammadex || S.given.neoAtropin) && (K('ilac:sugammadex') || K('ilac:neoAtropin')) ? 'Kas gücü dönmedi: geri döndürün' : 'Hasta uyanmadı: solunumu izleyin';
    if (stg === 'induksiyon' && v.busy) return v.busy.label + '…';
    if (stg === 'induksiyon' && v.airway !== 'none' && !(S.given.rocuronium || S.given.succinylcholine) && (K('ilac:rocuronium') || K('ilac:succinylcholine')) && !(v.spo2 != null && v.spo2 < 94)) return 'Hasta uyudu: gevşetici verin';
    if ((stg === 'hazirla' || stg === 'induksiyon') && gevBekle(v)) return 'Gevşetici etki ediyor: bekleyin';
    if (stg === 'cerrahi' && sec && derinBekle(v)) return 'İlaç verildi: etkisini bekleyin';
    if (anestezisiz(v)) return K('ilac:propofolInf') ? (w().flags.dantAsked ? 'Anestezi verilmiyor: propofol pompası' : 'Anestezi verilmiyor: derinliği sağlayın') : 'Anestezi verilmiyor: gaz ya da ilaç';
    if (stg === 'cerrahi' && sec && v.conscious) return 'Hasta uyanık: anesteziyi derinleştirin';
    if ((stg === 'cerrahi' || stg === 'idame') && ikinMi()) return 'Hasta ıkınıyor: anestezi yüzeyel';
    if ((stg === 'cerrahi' || stg === 'idame') && bisYuksek(v)) return 'BIS yüksek: anestezi yüzeyel';
    if ((stg === 'idame' || stg === 'cerrahi' || stg === 'bitis') && yuksekMi(v)) return 'Tansiyon yüksek: pompayı kısın';
    if (stg === 'bitis') {
      if (icuVar()) return S.bitirRed != null && v.t - S.bitirRed < 180 ? 'Devir için erken: hasta stabil değil' : yalnizDevir() ? 'Yoğun bakıma devredin' : 'Yoğun bakıma devredin ya da uyandırın';
      if (sec && v.dial > 0) return 'Ameliyat bitti: gazı kapatın';
      if (sec && !gucVar()) return (S.given.sugammadex || S.given.neoAtropin) ? 'Kas gücü dönüyor; bekleyin' : !S.seen.tofBitis && K('muayene:tof') ? 'Kas gücü: önce TOF ile bakın' : 'Gevşemeyi geri döndürün';
      if (sec && !v.conscious) return 'Gaz atılıyor; uyanması bekleniyor';
      if (sec) return 'Uyandı: tüpü çıkarın';
      return 'Vakayı kapatın';
    }
    if (stg === 'degerlendir') return K('dosya') && !S.seen.dosya ? 'Önce dosyaya bakın' : !S.seen.muayene ? 'Hastayı muayene edin' : 'Maske ile oksijen verin';
    if (stg === 'hazirla') { if ((S.given.propofol || S.given.ketamine) && v.conscious && S.indT != null && v.t - S.indT > 120) return 'Hasta uyanık: yeniden indüksiyon'; if (S.given.propofol || S.given.ketamine) return S.relT != null ? 'İlaçlar etki ediyor: bekleyin' : 'İndüksiyon verildi: gevşetici sırada'; return v.etO2 != null && v.etO2 < 0.8 ? 'Ön oksijenasyon: EtO₂ %' + Math.round(v.etO2 * 100) : v.etO2 != null && v.etO2 < 0.895 ? 'EtO₂ %' + Math.round(v.etO2 * 100) + ': geçilebilir (ideal %90)' : 'Oksijen doldu: indüksiyon sırada'; }
    if (stg === 'idame') return !S.seen.dinle2 && K('muayene:dinle') ? 'Tüp yerinde mi: dinleyin' : v.mode !== 'vent' && K('mod:vent') ? 'Ventilatöre bağlayın' : v.dial === 0 && K('cihaz:gaz') && !(w().flags.propInf > 0) ? 'Anestezi gazını açın' : v.conscious ? 'Hasta uyanık: anesteziyi derinleştirin' : kanAdim() === 'iste' && !S.kanIstendi ? 'Kesiden önce kan isteyin' : abxGerek(stg) ? 'Antibiyotik zamanı' : 'Hazır: cerraha haber verin';
    if (stg === 'cerrahi' && co2Sur(v)) return 'EtCO₂ düşmüyor: nedenini arayın';
    if (stg === 'cerrahi' && SC().baslangic && !S.seen.dosya && v.t < 150) return 'Devraldınız: kayda bakın';
    if (stg === 'cerrahi' && abxGerek(stg)) return 'Antibiyotik verilmedi';
    return STAGE[stg][1];
  }

  /* ---------- Karolar ---------- */
  const T = (key, icon, label, sub, fn, o) => K(key) ? Object.assign({ key, icon, label, sub, fn }, o) : null;
  function tileEl(t) {
    const nw = isNew(t.key);
    const b = h('button', { cls: 'tile' + (t.on ? ' on' : '') + (t.warn ? ' warn' : '') + (t.go ? ' go' : '') + (hl.has(t.key) ? ' hl' : ''), 'data-act': t.key, disabled: t.off, style: t.c ? '--c:' + t.c : null,
      on: { click: () => { tapped(b); seenKey(t.key); sfx('tap'); t.fn(); } } },
    ico(t.icon), h('b', null, t.label), t.sub ? h('small', null, t.sub) : null, nw ? h('em', null, 'yeni') : null);
    if (t.c) b.classList.add('drug');
    return b;
  }
  const chips = (values, current, fmt, fn, act) => h('div', { cls: 'chips' + (values.length > 3 && values.reduce((n, v) => n + String(fmt(v)).length, 0) <= 34 ? ' tek' : '') + (act && (hl.has(act) || (act === 'dial' && hl.has('volatil'))) ? ' hl' : '') }, values.map(v => h('button', { cls: 'chip' + (v === current ? ' on' : ''), 'data-act': act ? act + ':' + v : null, on: { click: e => { tapped(e.currentTarget); fn(v); } } }, fmt ? fmt(v) : tr(v))));
  function stepper(label, val, unit, dec, inc, act) {
    return h('div', { cls: 'row' }, h('span', { cls: 'lbl' }, label), h('div', { cls: 'step' }, h('button', { 'data-act': act + ':-', on: { click: dec } }, '−'), h('output', null, val + (unit ? ' ' + unit : '')), h('button', { 'data-act': act + ':+', on: { click: inc } }, '+')));
  }
  const exTile = k => W.exams[k] && T('muayene:' + k, EXI[k] || 'eye', EXL[k] || W.exams[k].ad, W.exams[k].sure + ' sn', () => cmd({ type: 'muayene', kind: k }));

  /* ---------- Paneller: sekmeler; her sekme en çok ~6 ana karo + "Diğer" ---------- */
  const PANELS = {
    genel: null,
    hasta: v => {
      const r = w().p.resp, cv = w().p.cv, wm = v.warmer || {}, mask = r.airway === 'mask', sec = r.airway === 'ett' || r.airway === 'lma', pre = v.conscious;
      const ex = list => list.map(exTile);
      const exams = pre ? { main: ex(['sor', 'havayolu', 'dinle', 'cilt', 'pupil', 'agiz']), more: ex(['gogus', 'tof', 'devre', 'balon', 'kas']) }
        : sec ? { main: ex(['dinle', 'gogus', 'devre', 'tof', 'cilt', 'pupil']), more: ex(['balon', 'kas', 'agiz', 'havayolu', 'sor']) }
          : { main: ex(['dinle', 'gogus', 'tof', 'cilt', 'pupil', 'agiz']), more: ex(['devre', 'balon', 'kas', 'havayolu', 'sor']) };
      const tMaske = T('maske', 'mask', 'Maske', mask ? 'çıkar' : '%100 oksijen', () => cmd({ type: 'maske', on: !mask, fio2: 1 }), { on: mask });
      const tKri = T('krikoid', 'press', 'Krikoid', v.krikoid ? 'bırak' : 'bası', () => cmd({ type: 'krikoid', on: !v.krikoid }), { on: v.krikoid });
      const tEnt = [T('entube:video', 'scope', 'Entübe et', 'video', () => cmd({ type: 'entube', device: 'video' })), T('entube:direkt', 'tube', 'Entübe et', 'direkt', () => cmd({ type: 'entube', device: 'direkt' })),
        T('entube:buji', 'scope', 'Entübe et', 'video + buji', () => cmd({ type: 'entube', device: 'video', bougie: true }))];
      const tLma = T('lma', 'lma', 'LMA', 'supraglottik', () => cmd({ type: 'lma' }));
      const tCek = T('tupCek', 'tube', 'Tüpü çek', '2 cm geri', () => cmd({ type: 'tupCek' }));
      const tCik = T('ekstube', 'out', 'Tüpü çıkar', 'ekstübasyon', () => cmd({ type: 'ekstube' }), { warn: stageOf(v) !== 'bitis' });
      const ett = r.airway === 'ett';
      const hav = sec ? (stageOf(v) === 'bitis' ? { main: [tCik, ett ? tCek : null], more: [] } : { main: [ett ? tCek : null], more: [tCik] })
        : { main: [tMaske, tEnt[0], tEnt[1], tLma, tKri], more: [tEnt[2]] };
      const poz = k => v.poz === k || (!v.poz && k === 'duz');
      const kprT = T('kpr', 'heart', 'Masaj', cv.cpr ? 'durdur' : 'başlat', () => cmd({ type: 'kpr', on: !cv.cpr }), { warn: true, on: cv.cpr });
      const gir = { main: [cv.arrest ? kprT : null, T('arter', 'line', 'Arter hattı', '90 sn', () => cmd({ type: 'arter' }), { on: !!w().obs.art }), T('bis', 'wave', 'BIS', 'derinlik', () => cmd({ type: 'bis' }), { on: !!w().obs.bis }),
        T('sonda:og', 'og', 'Orogastrik sonda', '20 sn', () => cmd({ type: 'sonda', kind: 'og' }), { on: !!v.og }), T('sonda:idrar', 'foley', 'İdrar sondası', '20 sn', () => cmd({ type: 'sonda', kind: 'idrar' }), { on: !!v.foley }),
        T('isit:hava', 'flame', 'Isıtıcı', 'sıcak hava', () => cmd({ type: 'isit', on: !wm.hava, kind: 'hava' }), { on: !!wm.hava })],
      more: [T('sogut', 'snow', 'Soğut', w().flags.sogut ? 'bırak' : 'buz, fan', () => cmd({ type: 'sogut', on: !w().flags.sogut }), { on: !!w().flags.sogut }), T('isit:sivi', 'flame', 'Sıvı ısıtıcı', '', () => cmd({ type: 'isit', on: !wm.sivi, kind: 'sivi' }), { on: !!wm.sivi }),
        T('pozisyon:duz', 'bed', 'Düz', '', () => cmd({ type: 'pozisyon', kind: 'duz' }), { on: poz('duz') }), T('pozisyon:basYukari', 'bed', 'Baş yukarı', '25°', () => cmd({ type: 'pozisyon', kind: 'basYukari' }), { on: poz('basYukari') }),
        T('pozisyon:trendelenburg', 'bed', 'Trendelenburg', '', () => cmd({ type: 'pozisyon', kind: 'trendelenburg' }), { on: poz('trendelenburg') }), cv.arrest ? null : kprT] };
      return [{ id: 'muayene', ad: 'Muayene', icon: 'steth', main: exams.main, more: exams.more }, { id: 'hav', ad: 'Havayolu', icon: 'mask', main: hav.main, more: hav.more }, { id: 'gir', ad: 'Girişim', icon: 'line', main: gir.main, more: gir.more }];
    },
    araba: v => {
      const stg = stageOf(v); let order = stg === 'kriz' ? DPRI.kriz : stg === 'bitis' ? DPRI.bitis : (stg === 'idame' || stg === 'cerrahi') ? DPRI.idame : DPRI.hazir;
      if ((stg === 'idame' || stg === 'cerrahi' || stg === 'bitis') && kotuMu(v)) order = R().kotuDol ? DPRI.acilDol : DPRI.acil;
      else if ((stg === 'idame' || stg === 'cerrahi') && ikinMi()) order = ['fentanyl', 'remifentanil', 'rocuronium'].concat(order.filter(x => x !== 'rocuronium' && x !== 'fentanyl' && x !== 'remifentanil'));
      else if (abxGerek(stg)) order = (K('ilac:pipTaz') ? ['pipTaz', 'sefazolin'] : ['sefazolin']).concat(order.filter(x => x !== 'rocuronium' || w().p.nmb.t1 > 0.3));   /* blok yerindeyse gevşetici geri çekilir, adrenalin altı karoda kalır */
      const rank = id => { const i = order.indexOf(id); return i < 0 ? 99 : i; };
      const mk = d => {
        const stok = d.stok ? (w().stok[d.stok] || 0) + ' hazır' : (DSUB[d.grup] || '');
        return T('ilac:' + d.id, FLUID.includes(d.id) ? (d.id === 'es' || d.id === 'tdp' || d.id === 'trombosit' ? 'blood' : 'bag') : 'syr', DAD[d.id] || d.ad, stok, () => { const sd = R().sonDoz && R().sonDoz[d.id]; sel = { id: d.id, doz: sd != null && d.dozlar.includes(sd) && d.tur !== 'inf' ? sd : pompaSec(d), hiz: 'normal' }; renderPanel(true); }, { c: d.renk });
      };
      const items = W.catalog.filter(d => d.id !== 'kalsiyumKlorur');
      const ilac = items.filter(d => !FLUID.includes(d.id)).sort((a, b) => rank(a.id) - rank(b.id)).map(mk).filter(Boolean);
      const siv = items.filter(d => FLUID.includes(d.id)).sort((a, b) => SIVPRI.indexOf(a.id) - SIVPRI.indexOf(b.id)).map(mk).filter(Boolean);
      return [{ id: 'ilac', ad: 'İlaç', icon: 'syr', main: ilac, more: [] }, { id: 'sivi', ad: 'Sıvı', icon: 'bag', main: siv, more: [] }];
    },
    cihaz: v => {
      const p = w().p, r = p.resp, vn = r.vent, vol = p.vol, sec = r.airway === 'ett' || r.airway === 'lma';
      const set = (k, d, lo, hi) => () => cmd({ type: 'vent', [k]: U.clamp(vn[k] + d, lo, hi) });
      const mod = (m, ic, lab) => T('mod:' + m, ic, lab, '', () => cmd({ type: 'mod', mode: m }), { on: r.mode === m });
      const sol = [h('div', { cls: 'tiles' }, [mod('spont', 'lungs', 'Spontan'), mod('manual', 'balloon', 'Balon'), mod('vent', 'vent', 'Ventilatör')].filter(Boolean).map(tileEl))];
      if (K('cihaz:fio2')) sol.push(h('div', { cls: 'sub' }, 'Oksijen'), chips([0.3, 0.4, 0.5, 0.8, 1], U.round(r.fio2, 2), f => '%' + Math.round(f * 100), f => cmd({ type: 'vent', fio2: f }), 'fio2'));
      if (sec && r.mode === 'vent') {
        sol.push(h('div', { cls: 'sub' }, 'Ventilatör'));
        if (K('cihaz:vt')) sol.push(stepper('Tidal hacim', vn.vt, 'mL', set('vt', -20, 200, 900), set('vt', 20, 200, 900), 'vent:vt'));
        if (K('cihaz:rr')) sol.push(stepper('Solunum sayısı', vn.rr, '/dk', set('rr', -1, 6, 30), set('rr', 1, 6, 30), 'vent:rr'));
        if (K('cihaz:peep')) sol.push(stepper('PEEP', vn.peep, '', set('peep', -1, 0, 18), set('peep', 1, 0, 18), 'vent:peep'));
        if (K('cihaz:pmax')) sol.push(stepper('Basınç sınırı', vn.pmax || 40, '', set('pmax', -5, 20, 60), set('pmax', 5, 20, 60), 'vent:pmax'));
      }
      const gaz = [];
      if (!sec) gaz.push(h('p', { cls: 'empty' }, 'Gaz için önce havayolu: maske, LMA ya da tüp'));
      else {
        gaz.push(chips(['sevo', 'des'], vol.agent, a => (a === 'sevo' ? 'Sevofluran' : 'Desfluran'), a => cmd({ type: 'volatil', agent: a }), 'volatil'));
        gaz.push(h('div', { cls: 'sub' }, 'Konsantrasyon'));
        gaz.push(chips(vol.agent === 'sevo' ? [0, 1, 1.5, 2, 3, 4] : [0, 3, 4, 6, 8, 10], vol.dial, d => (d === 0 ? 'Kapalı' : '%' + tr(d)), d => cmd({ type: 'volatil', dial: d }), 'dial'));
        gaz.push(h('div', { cls: 'sub' }, 'Taze gaz akışı'));
        gaz.push(chips([1, 2, 4, 6, 10, 15].indexOf(vol.fgf) < 0 ? [1, 2, 4, 6, 10, 15].concat(vol.fgf).sort((a, b) => a - b) : [1, 2, 4, 6, 10, 15], vol.fgf, f => tr(f) + ' L/dk', f => cmd({ type: 'volatil', fgf: f }), 'fgf'));
      }
      return [{ id: 'solunum', ad: 'Solunum', icon: 'vent', body: sol, main: [], more: [] }, K('cihaz:gaz') ? { id: 'gaz', ad: 'Gaz', icon: 'vap', body: gaz, main: [], more: [] } : null];
    },
    ekip: v => {
      const hp = w().helper || {}, busy = hp.busy, done = w().surgery.phase === 'bitti';
      const cerrah = { id: 'cerrah', ad: 'Cerrah', icon: 'knife', main: [v.phase === 'bekliyor' ? T('cerrah:basla', 'knife', 'Başlayın', 'cerraha söyle', () => cmd({ type: 'cerrah', soz: 'basla' }), { go: stageOf(v) === 'idame' }) : null, T('cerrah:sor', 'talk', 'Durum?', '', () => cmd({ type: 'cerrah', soz: 'sor' })), exTile('saha'), v.phase !== 'bekliyor' && v.phase !== 'bitti' && v.phase !== 'kapama' ? T('cerrah:sonlandir', 'knife', 'Ameliyatı kısalt', 'cerraha söyle', () => cmd({ type: 'cerrah', soz: 'sonlandir' })) : null], more: [] };
      const gor = k => T('gorev:' + k, GOREV[k][1], GOREV[k][0], 'Dr. Elif', () => cmd({ type: 'gorev', kind: k === 'kanGazi' || k === 'hemogram' || k === 'koag' || k === 'biyokimya' ? 'ornek' : k, id: k === 'koag' || k === 'kanGazi' || k === 'hemogram' || k === 'biyokimya' ? k : undefined }), { off: !hp.present || !!busy });
      const asistan = K('yardim') ? { id: 'asistan', ad: 'Asistan', icon: 'help', pre: [h('p', { cls: 'empty' }, hp.present ? (busy ? 'Dr. Elif: ' + busy.label : 'Dr. Elif hazır') : hp.comingAt ? 'Dr. Elif yolda' : 'Dr. Elif odada değil')],
        main: [T('yardim', 'phone', 'Çağır', '~2 dk', () => cmd({ type: 'yardim' }), { off: !!hp.present || hp.comingAt != null }), ...['arter', 'kanGazi', 'hemogram', 'biyokimya', 'koag'].map(gor)],
        more: ['sivi', 'kanMerkezi', 'kpr'].map(gor) } : null;
      void done;
      return [cerrah, asistan];
    },
    evrak: v => {
      const s = w().stok;
      const dosya = { id: 'dosya', ad: 'Dosya', icon: 'doc', main: docs().map((d, i) => T('dosya:' + i, 'doc', d.baslik || d.ad, d.tarih, () => openDesk(i))), more: [] };
      const labs = Object.keys(W.labs || {}).filter(id => LABL[id]).map(id => T('tetkik:' + id, LABL[id][1], LABL[id][0], W.labs[id].sure >= 90 ? '~' + Math.round(W.labs[id].sure / 60) + ' dk' : W.labs[id].sure + ' sn', () => cmd({ type: 'tetkik', id })));
      const tetkik = { id: 'tetkik', ad: 'Tetkik', icon: 'flask', main: labs, more: [] };
      const kb = (k, ic, lab, sub, o) => T('kanIste:' + k, ic, lab, sub, () => cmd({ type: 'kanIste', kind: k }), o);
      const kan = { id: 'kan', ad: 'Kan', icon: 'blood',
        pre: [h('div', { cls: 'stock' }, [['ES', s.es || 0], ['Plazma', s.tdp || 0], ['Trombosit', s.trombosit || 0]].map(([a, n]) => h('span', null, a + ' ', h('b', null, n))))],
        main: [kb('oneg', 'blood', 'Acil kan', '2 ü · 3 dk'), kb('grup', 'blood', 'Grup uyumlu', '4 ü · 10 dk'), kb('es', 'blood', 'Eritrosit', '4 ü · 14 dk'), kb('tdp', 'drop', 'Plazma', '4 ü · 20 dk'), kb('trombosit', 'drop', 'Trombosit', '2 ü · 25 dk'), kb('mtp', 'blood', 'Masif protokol', '1:1:1', { warn: true })], more: [] };
      const icuOk = icuVar(), tuplu = w().p.resp.airway === 'ett' || w().p.resp.airway === 'lma';
      const bitir = { id: 'bitir', ad: 'Bitir', icon: 'check', main: [icuOk ? T('bitir:devir', 'tube', 'Yoğun bakım', tuplu ? 'entübe devir' : 'devir', () => cmd({ type: 'bitir', plan: tuplu ? 'Entübe olarak yoğun bakıma devredildi' : 'Yoğun bakıma devredildi' })) : null,
        T('bitir:uyanik', 'check', 'Uyandır, devret', 'ekstübe, derlenme', () => cmd({ type: 'bitir', uyandir: true, plan: 'Uyandırılıp derlenmeye alındı' }))], more: [] };
      return [dosya, labs.some(Boolean) ? tetkik : null, K('kanIste') ? kan : null, bitir];
    }
  };
  const DEFTAB = { hasta: { induksiyon: 'hav', hazirla: 'hav', kriz: 'gir' }, evrak: { bitis: 'bitir' } };

  /* ---------- Doz kâğıdı ---------- */
  function doseSheet(d) {
    const kg = w().p.kg, inf = d.tur === 'inf';
    let calc = '';
    if (sel.doz != null && !inf && (d.birim === 'mg' || d.birim === 'µg')) calc = '= ' + tr(U.round(sel.doz / kg, sel.doz / kg < 1 ? 2 : 1)) + ' ' + d.birim + '/kg';
    if (sel.doz != null && (d.id === 'kristaloid' || d.id === 'sf')) calc = '= ' + tr(U.round(sel.doz / kg, 1)) + ' mL/kg';
    if (calc) calc += ' · hasta ' + Math.round(kg) + ' kg';
    const canSpeed = d.tur === 'iv' || FLUID.includes(d.id);
    return h('div', { cls: 'dose', style: '--c:' + d.renk },
      h('div', { cls: 'dhead' }, h('button', { cls: 'back', 'aria-label': 'Geri', on: { click: () => { sel = null; renderPanel(true); } } }, '‹'), h('h4', null, DAD[d.id] || d.ad), h('span', { cls: 'sub' }, d.etiket)),
      chips(d.dozlar, sel.doz, v => (inf && v === 0 ? 'Kapat' : tr(v) + ' ' + d.birim), v => { sel.doz = v; renderPanel(true); }, 'doz'),
      h('div', { cls: 'calc' }, calc),
      canSpeed && chips(d.tur === 'iv' ? ['yavas', 'normal', 'hizli'] : ['normal', 'hizli'], sel.hiz, s => ({ yavas: 'Yavaş', normal: d.tur === 'iv' ? 'Normal' : 'Serbest', hizli: d.tur === 'iv' ? 'Hızlı' : 'Basınç' }[s]), s => { sel.hiz = s; renderPanel(true); }, 'hiz'),
      d.id === 'dantrolen' ? h('div', { cls: 'stokrow' }, h('span', null, 'Hazır: ' + (w().stok.dantrolen || 0) + ' flakon'), w().flags.dantAsked ? h('span', { cls: 'yolda' }, 'istendi') : h('button', { cls: 'chip', 'data-act': 'dantrolenIste', on: { click: () => { cmd({ type: 'dantrolenIste' }); renderPanel(true); } } }, 'İste · 6 dk')) : null,
      h('div', { cls: 'giveRow' },
        h('button', { cls: 'tile go give', 'data-act': 'ver', disabled: sel.doz == null, on: { click: e => { tapped(e.currentTarget); if (cmd({ type: 'ilac', id: d.id, doz: sel.doz, hiz: sel.hiz })) { (R().sonDoz || (R().sonDoz = {}))[d.id] = sel.doz; ilacSoz(d, sel.doz, inf, sel.hiz); sel = null; renderPanel(true); } } } }, ico(sel.doz == null ? 'syr' : 'check'), h('b', null, sel.doz == null ? 'Doz seçin' : inf ? (sel.doz === 0 ? 'Kapat' : 'Ayarla · ' + tr(sel.doz) + ' ' + d.birim) : 'Ver · ' + tr(sel.doz) + ' ' + d.birim))));
  }
  const TAKILAN = FLUID;
  const kisaAd = d => DAD[d.id] || d.ad.replace(/\s*\(.*\)/, '').replace(' infüzyonu', '');
  const SURE = { yavas: 60, normal: 20, hizli: 5 };
  function ilacSoz(d, doz, inf, hiz) {
    if (d.tur !== 'iv') { bark('hasan', 'tekniker', sozIlac(d, doz, inf)); return; }
    const ad = kisaAd(d) + ' ' + tr(doz) + ' ' + d.birim, sure = SURE[hiz] || 20;
    bark('hasan', 'tekniker', ad + (hiz === 'yavas' ? ', yavaş yapıyorum hocam.' : ', yapıyorum hocam.'));
    R().sozQ.push({ at: w().t + sure, text: kisaAd(d) + ' bitti hocam.' });
    if (R().recent[0] && R().recent[0].t === w().t) R().recent[0].dur = sure;
  }
  const sozIlac = (d, doz, inf) => (inf ? (doz === 0 ? kisaAd(d) + ' kapalı hocam.' : kisaAd(d) + ' ' + tr(doz) + ' ' + d.birim + ', başladı hocam.') : TAKILAN.includes(d.id) ? tr(doz) + ' ' + d.birim + ' ' + kisaAd(d).toLocaleLowerCase('tr') + ' takıldı hocam.' : kisaAd(d) + ' ' + tr(doz) + ' ' + d.birim + ', yaptım hocam.');

  function renderPanel(force) {
    const f = PANELS[station];
    if (!f) { el.panel.hidden = true; el.ui.classList.remove('pan'); panelSig = ''; return; }
    const top = el.body.scrollTop;
    el.panel.hidden = false; el.ui.classList.add('pan');
    const v = W.view(w());
    const stg = stageOf(v); if (stg !== curStage) { curStage = stg; hl = new Set(); }
    el.title.textContent = STN[station][0];
    const kids = [];
    if (station === 'araba' && sel) kids.push(doseSheet(W.drug(sel.id)));
    else {
      const tabs = f(v).filter(t => t && (t.body || t.pre || t.main.some(Boolean) || t.more.some(Boolean)));
      const ts = tabSel[station], want = ts && ts.stage === curStage ? ts.id : (DEFTAB[station] && DEFTAB[station][curStage]) || (tabs[0] && tabs[0].id);
      const tab = tabs.find(t => t.id === want) || tabs[0];
      if (tabs.length > 1) kids.push(h('div', { cls: 'tabs' }, tabs.map(t => h('button', { cls: 'tab' + (t === tab ? ' on' : ''), 'data-tab': t.id, on: { click: () => { tabSel[station] = { id: t.id, stage: curStage }; sfx('tap'); renderPanel(true); } } }, ico(t.icon), t.ad))));
      if (tab) {
        if (tab.pre) kids.push(...tab.pre);
        if (tab.body) kids.push(...tab.body);
        let main = tab.main.filter(Boolean), more = tab.more.filter(Boolean);
        if (all) { main = main.concat(more); more = []; }
        else if (main.length > 6) { more = main.slice(6).concat(more); main = main.slice(0, 6); }
        if (main.length) kids.push(h('div', { cls: 'tiles' }, main.map(tileEl)));
        if (more.length) {
          const mk = station + '|' + tab.id, open = openMore.has(mk) || more.some(t => hl.has(t.key));
          kids.push(h('button', { cls: 'moreBtn' + (open ? ' open' : ''), 'data-act': 'diger', on: { click: () => { if (openMore.has(mk)) openMore.delete(mk); else { openMore.add(mk); moreAc = true; } sfx('tap'); renderPanel(true); } } }, ico('chev'), 'Diğer', h('em', null, more.length), more.some(t => isNew(t.key)) ? h('i', { cls: 'dot' }) : null));
          if (open) kids.push(h('div', { cls: 'tiles' }, more.map(tileEl)));
        }
        if (!main.length && !more.length && !tab.body) kids.push(h('p', { cls: 'empty' }, 'Bu vakada yok'));
      }
    }
    const tmp = document.createElement('div'); tmp.append(...kids.flat(Infinity).filter(Boolean));
    const sig = station + '|' + tmp.innerHTML;
    if (sig === panelSig && !force) return;
    panelSig = sig;
    el.body.replaceChildren(...tmp.childNodes);
    el.body.scrollTop = force ? 0 : top;
    if (hl.size) { const t = el.body.querySelector('.tile.hl'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' }); }
    if (moreAc) { moreAc = false; const ts = el.body.querySelectorAll('.tile'), t = ts[ts.length - 1]; if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }   /* "Diğer" açılınca alttaki karolar görünsün */
  }
  el.body.addEventListener('pointerdown', () => { pressing = true; });
  addEventListener('pointerup', () => { pressing = false; }); addEventListener('pointercancel', () => { pressing = false; });

  /* ---------- "Sıradaki adım" tezgâhı: iş akışına göre 2–4 büyük düğme ---------- */
  function dockItems(v) {
    const S = R(), it = [], sec = v.airway === 'ett' || v.airway === 'lma';
    const add = (cond, o) => { if (cond) it.push(o); };
    const anyEx = ['sor', 'havayolu', 'dinle', 'cilt', 'tof', 'gogus'].some(k => K('muayene:' + k));
    const labAny = Object.keys(LABL).some(id => K('tetkik:' + id) && W.labs && W.labs[id]);
    const stg = stageOf(v);
    if (stg === 'bitis') {
      const gaz = sec && v.dial > 0 && K('cihaz:gaz'), rev = S.given.sugammadex || S.given.neoAtropin, icu = icuVar(), guc = gucVar();
      const kapat = { act: 'open:bitir', ico: 'check', label: 'Vakayı kapat', run: () => openAt('evrak', 'bitir', [icu && sec ? 'bitir:devir' : 'bitir:uyanik']), pri: (!sec || icu) && !(S.bitirRed != null && v.t - S.bitirRed < 180) };
      if (engelMi() && !kotuMu(v) && !(v.airway === 'none' && !v.conscious)) {
        add(anyEx, { act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', []) });
        it.push({ act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', []) }, { act: 'open:solunum', ico: 'vent', label: 'Solunum', run: () => openAt('cihaz', 'solunum', []) });
        add(labAny, { act: 'open:tetkik', ico: 'flask', label: 'Tetkik', run: () => openAt('evrak', 'tetkik', []) });
        return dantEk(it, v).slice(0, 4);
      }
      if (((!sec && !v.conscious) || kotuMu(v)) && !maskeAl(v) && !(v.conscious && v.airway === 'none' && uiAlarm(v).lvl < 2)) {
        const kd = kotuDock(v, anyEx, { act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', []) }, null, w().helper || {});
        if (balonGerek(v)) { kd.forEach(x => { x.pri = false; }); it.push({ act: 'mod:manual', ico: 'balloon', label: 'Balonla', run: () => cmd({ type: 'mod', mode: 'manual' }), pri: true }); }
        if (v.airway === 'none' && !v.conscious && K('maske')) { kd.forEach(x => { x.pri = false; }); it.push({ act: 'maske', ico: 'mask', label: 'Maske', run: () => cmd({ type: 'maske', on: true, fio2: 1 }), pri: true }); }
        if (!sec && !v.conscious && v.airway !== 'none' && !guc && !rev && (K('ilac:sugammadex') || K('ilac:neoAtropin'))) it.push({ act: 'open:geri', ico: 'back', label: 'Geri döndür', run: () => openAt('araba', 'ilac', ['ilac:sugammadex', 'ilac:neoAtropin']), pri: !balonGerek(v) && !kotuMu(v) });
        if (!sec && !v.conscious && v.airway !== 'none' && v.dial > 0 && !balonGerek(v)) { kd.forEach(x => { x.pri = false; }); it.forEach(x => { x.pri = false; }); it.unshift({ act: 'dial:0', ico: 'vap', label: 'Gazı kapat', run: () => cmd({ type: 'volatil', dial: 0 }), pri: true }); }
        it.push(...kd); if (!S.kotuDol && !S.kotuSol && v.airway !== 'none' && !v.arrest && !engelMi()) { it.splice(3); kapat.pri = false; it.push(kapat); }
        if (S.kotuDol && (!S.kotuSol || solDol(v)) && sec && icu && !v.arrest && !engelMi()) { if (devirGec(v)) { it.forEach(x => { x.pri = false; }); kapat.pri = true; it.unshift(kapat); } else { it.splice(3); kapat.pri = false; it.push(kapat); } }   /* p54: tansiyon düşükken de devir tezgâhta */
        if (regurMu() && K('muayene:agiz')) { it.forEach(x => { x.pri = false; }); it.unshift({ act: 'muayene:agiz', ico: 'mouth', label: 'Aspire et', run: () => cmd({ type: 'muayene', kind: 'agiz' }), pri: true }); }
        return dantEk(it, v).slice(0, 4);
      }
      if (yuksekMi(v)) it.push(pompaDock(v));   /* satır "pompayı kısın" derken düğmesi de burada */
      if (icu) it.push(kapat);
      add(gaz, { act: 'dial:0', ico: 'vap', label: 'Gazı kapat', run: () => cmd({ type: 'volatil', dial: 0 }), pri: !icu });
      add(sec && !guc && !rev && !yalnizDevir() && (K('ilac:sugammadex') || K('ilac:neoAtropin')), { act: 'open:geri', ico: 'back', label: 'Geri döndür', run: () => openAt('araba', 'ilac', ['ilac:sugammadex', 'ilac:neoAtropin']), pri: !icu && !gaz && (!!S.seen.tofBitis || !K('muayene:tof')) });
      add(bekliyorMu(v), { act: 'hizli', ico: 'ff', label: app.speed > 10 ? 'Hızlı akıyor' : 'Hızlandır', run: () => app.setSpeed(app.speed > 10 ? 1 : 30), pri: app.speed <= 10, on: app.speed > 10 });
      add(sec && !guc && !yalnizDevir() && K('muayene:tof'), { act: 'muayene:tof', ico: 'bolt', label: 'TOF', run: () => cmd({ type: 'muayene', kind: 'tof' }), pri: !rev && !icu && !gaz && !S.seen.tofBitis });
      add(sec && K('ekstube') && !yalnizDevir() && guc && !!v.conscious, { act: 'ekstube', ico: 'out', label: 'Ekstübe', run: () => cmd({ type: 'ekstube' }), pri: !icu && !gaz && guc && !!v.conscious });
      if (!icu) it.push(kapat);
    } else if (stg === 'kriz') {
      add(true, { act: 'kpr', ico: 'heart', label: v.cpr ? 'Masajı durdur' : 'Masaj', run: () => cmd({ type: 'kpr', on: !v.cpr }), pri: !v.cpr, on: v.cpr });
      const hpK = w().helper || {}, yrdG = K('yardim') && !hpK.present && hpK.comingAt == null;
      add(yrdG, { act: 'yardim', ico: 'phone', label: 'Yardım', run: () => cmd({ type: 'yardim' }), pri: !!v.cpr });
      { const az = S.adrT != null && v.t - S.adrT < 6;
        add(true, { act: 'ilac:adrenalin1mg', ico: 'syr', label: az ? 'Verildi' : 'Adrenalin 1 mg', on: az, pri: !!v.cpr && !yrdG && !az && (S.adrT == null || v.t - S.adrT >= 180), run: () => { if (!az && cmd({ type: 'ilac', id: 'adrenalin1mg', doz: 1, hiz: 'normal' })) bark('hasan', 'tekniker', 'Adrenalin 1 mg yapıldı hocam.'); } }); }
      add(v.airway !== 'none' && v.fio2 < 0.95 && K('cihaz:fio2'), { act: 'fio2:1', ico: 'drop', label: 'O₂ %100', run: () => cmd({ type: 'vent', fio2: 1 }) });
      if (kanli() && K('kanIste')) it.push((w().stok.es || 0) + (w().stok.tdp || 0) > 0 ? { act: 'open:kanTak', ico: 'blood', label: 'Kanı tak', run: () => openAt('araba', 'sivi', kanUrun()), go: true, pri: kanKriz(v) } : { act: 'open:kan', ico: 'blood', label: 'Kan iste', run: () => openAt('evrak', 'kan', []), pri: kanKrizIste(v) });
      it.push({ act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', []) });
      if (dantKriz(v)) { it.forEach(x => { x.pri = false; }); it.splice(1, 0, { act: 'open:dantrolen', ico: 'syr', label: 'Dantrolen', run: () => openAt('araba', 'ilac', ['ilac:dantrolen']), go: true, pri: true }); }
    } else if (stg === 'cerrahi') {
      const hp = w().helper || {}, ilac = { act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', []) };
      const kan = (w().stok.es || 0) + (w().stok.tdp || 0) > 0 ? { act: 'open:kanTak', ico: 'blood', label: 'Kanı tak', run: () => openAt('araba', 'sivi', kanUrun()), go: true } : { act: 'open:kan', ico: 'blood', label: 'Kan iste', run: () => openAt('evrak', 'kan', []) }, kanVar = K('kanIste') && kanli();
      const mon = { act: 'open:monitor', ico: 'monitor', label: 'Monitör', run: openMonitor }, saha = K('muayene:saha') ? { act: 'muayene:saha', ico: 'eye', label: 'Saha', run: () => cmd({ type: 'muayene', kind: 'saha' }) } : null;
      if (kotuMu(v) && !derinOnce(v)) it.push(...kotuDock(v, anyEx, ilac, kanVar ? kan : null, hp, mon));
      else {
        if (SC().baslangic && !S.seen.dosya && v.t < 150 && K('dosya')) it.push({ act: 'open:dosya', ico: 'doc', label: 'Kayıt', run: () => openDesk(Math.max(0, docs().findIndex(d => /anestezi/i.test(d.baslik || d.ad || '')))), pri: true });
        const derin = ikinMi() || anestezisiz(v) || bisYuksek(v) || (sec && !!v.conscious);
        if (co2Sur(v) && anyEx && !derin) it.push({ act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', ['muayene:devre', 'muayene:cilt', 'muayene:kas']), pri: !yuksekMi(v) });
        if (derin) { const dd = ikinDock(); if (dd[0]) dd[0].pri = !derinBekle(v); it.push(...dd); } else if (yuksekMi(v)) it.push(pompaDock(v));
        add(abxGerek(stg) && !derin, { act: 'open:abx', ico: 'syr', label: 'Antibiyotik', run: () => openAt('araba', 'ilac', K('ilac:pipTaz') ? ['ilac:sefazolin', 'ilac:pipTaz'] : ['ilac:sefazolin']), pri: true });
        const tetkikOnce = kanVar && !kanli() && labAny && !derin;   /* kanamasız vakada tetkik, saha ve kandan önce */
        if (derin) { it.push(mon); if (kanVar) it.push(kan); } else if (tetkikOnce) it.push(mon, ilac, { act: 'open:tetkik', ico: 'flask', label: 'Tetkik', run: () => openAt('evrak', 'tetkik', []) }, kan); else if (kanVar) it.push(mon, ilac, kan); else { it.push(mon); if (saha) it.push(saha); it.push(ilac); }
        if (kanVar && saha) it.push(saha);
        add(labAny && !tetkikOnce, { act: 'open:tetkik', ico: 'flask', label: 'Tetkik', run: () => openAt('evrak', 'tetkik', []) });
        add(!labAny, { act: 'cerrah:sor', ico: 'talk', label: 'Durum?', run: () => cmd({ type: 'cerrah', soz: 'sor' }) });
      }
    } else if (stg === 'idame' && kotuMu(v)) {
      add(v.mode !== 'vent' && K('mod:vent'), { act: 'mod:vent', ico: 'vent', label: 'Ventilatör', run: () => cmd({ type: 'mod', mode: 'vent' }), pri: !ventGec(v) });
      it.push(...kotuDock(v, anyEx, { act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', []) }, K('kanIste') && kanli() ? { act: 'open:kan', ico: 'blood', label: 'Kan iste', run: () => openAt('evrak', 'kan', []) } : null, w().helper || {}, { act: 'open:monitor', ico: 'monitor', label: 'Monitör', run: openMonitor }));
      if (cerrahHazir(v)) { const bas = { act: 'cerrah:basla', ico: 'knife', label: 'Başlayın', run: () => cmd({ type: 'cerrah', soz: 'basla' }), go: true }; if (cerrahGec(v)) { it.forEach(x => { x.pri = false; }); bas.pri = true; it.unshift(bas); } else it.splice(Math.min(2, it.length), 0, bas); }   /* alarm tezgâhında da cerrah başlatılabilsin */
    } else if (stg === 'idame') {
      const o = [];
      const idDerin = anestezisiz(v) || ikinMi() || bisYuksek(v);
      if (idDerin) { const dd = ikinDock(); if (dd[0]) dd[0].pri = true; it.push(...dd); }
      if (yuksekMi(v)) it.push(pompaDock(v));
      add(!S.seen.dinle2 && K('muayene:dinle'), { act: 'muayene:dinle', ico: 'steth', label: 'Dinle', run: () => cmd({ type: 'muayene', kind: 'dinle' }) });
      add(v.mode !== 'vent' && K('mod:vent'), { act: 'mod:vent', ico: 'vent', label: 'Ventilatör', run: () => cmd({ type: 'mod', mode: 'vent' }) });
      add(!idDerin && v.dial === 0 && K('cihaz:gaz') && !(w().flags.propInf > 0), { act: 'open:gaz', ico: 'vap', label: 'Gaz', run: () => openAt('cihaz', 'gaz', ['volatil']) });
      add(v.conscious && !(v.dial === 0 && K('cihaz:gaz') && !(w().flags.propInf > 0)), { act: 'open:induksiyon', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', ['ilac:propofol', 'ilac:ketamine']) });   /* tüp var, hasta uyanık: cerrah başlayamaz */
      add(!v.conscious && kanAdim() === 'iste' && !S.kanIstendi, { act: 'open:kan', ico: 'blood', label: 'Kan iste', run: () => openAt('evrak', 'kan', []) });   /* kanamalı vaka: kesiden önce kan istenmiş olsun */
      add(abxGerek(stg), { act: 'open:abx', ico: 'syr', label: 'Antibiyotik', run: () => openAt('araba', 'ilac', K('ilac:pipTaz') ? ['ilac:sefazolin', 'ilac:pipTaz'] : ['ilac:sefazolin']) });
      add(K('cerrah:basla'), { act: 'cerrah:basla', ico: 'knife', label: 'Başlayın', run: () => cmd({ type: 'cerrah', soz: 'basla' }), go: !v.conscious && (v.mode === 'vent' || !K('mod:vent')) && !(v.dial === 0 && K('cihaz:gaz') && !(w().flags.propInf > 0)) });
      void o;
    } else if (stg === 'induksiyon') {
      const given = S.given.rocuronium || S.given.succinylcholine, needMask = v.airway === 'none', needBag = v.airway === 'mask' && v.mode !== 'manual' && K('mod:manual'), dusuk = v.spo2 != null && v.spo2 < 94;
      add(needMask && K('maske'), { act: 'maske', ico: 'mask', label: 'Maske', run: () => cmd({ type: 'maske', on: true, fio2: 1 }), pri: true });
      add(!given, { act: 'open:gevsetici', ico: 'syr', label: 'Gevşetici', run: () => openAt('araba', 'ilac', ['ilac:rocuronium', 'ilac:succinylcholine']), pri: !needMask && !(needBag && dusuk) });
      add(true, { act: 'open:entube', ico: 'tube', label: 'Entübe et', run: () => openAt('hasta', 'hav', ['entube:video', 'entube:direkt']), pri: !!given && !needMask && !(needBag && dusuk) && !gevBekle(v) });
      add(needBag, { act: 'mod:manual', ico: 'balloon', label: 'Balonla', run: () => cmd({ type: 'mod', mode: 'manual' }), pri: dusuk && !needMask });
      add(K('lma'), { act: 'lma', ico: 'lma', label: 'LMA', run: () => cmd({ type: 'lma' }) });
    } else if (stg === 'hazirla') {
      { const ind = S.given.propofol || S.given.ketamine, rel = S.given.rocuronium || S.given.succinylcholine;
        const yeniden = ind && !!v.conscious && S.indT != null && v.t - S.indT > 120;
        add(!ind || yeniden, { act: 'open:induksiyon', ico: 'syr', label: 'İndüksiyon', run: () => openAt('araba', 'ilac', ['ilac:propofol', 'ilac:ketamine']), pri: yeniden || !preoks(v) });
        add(ind && !rel, { act: 'open:gevsetici', ico: 'syr', label: 'Gevşetici', run: () => openAt('araba', 'ilac', ['ilac:rocuronium', 'ilac:succinylcholine']), pri: !yeniden });
        add(ind && rel && !v.conscious, { act: 'open:entube', ico: 'tube', label: 'Entübe et', run: () => openAt('hasta', 'hav', ['entube:video', 'entube:direkt']) }); }
      add(anyEx && !S.seen.muayene, { act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', []) });
      add(labAny, { act: 'open:tetkik', ico: 'flask', label: 'Tetkik', run: () => openAt('evrak', 'tetkik', []) });
      add(K('krikoid'), { act: 'krikoid', ico: 'press', label: v.krikoid ? 'Krikoid bırak' : 'Krikoid', run: () => cmd({ type: 'krikoid', on: !v.krikoid }), on: v.krikoid });
    } else {
      add(K('dosya'), { act: 'open:dosya', ico: 'doc', label: 'Dosya', run: () => openDesk(0), pri: !S.seen.dosya });
      add(anyEx, { act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', ['muayene:sor', 'muayene:havayolu']), pri: !!S.seen.dosya && !S.seen.muayene });
      add(K('maske'), { act: 'maske', ico: 'mask', label: 'Maske', run: () => cmd({ type: 'maske', on: true, fio2: 1 }), pri: !!S.seen.dosya && !!S.seen.muayene });
    }
    if (S.yeniSonuc != null && stg !== 'kriz') it.splice(Math.min(1, it.length), 0, { act: 'open:sonuc', ico: 'flask', label: 'Sonuç', run: () => { const i = S.yeniSonuc; S.yeniSonuc = null; dockSig = ''; openDesk(i); }, go: true });
    if (stg !== 'kriz' && regurMu() && K('muayene:agiz')) { it.forEach(x => { x.pri = false; }); it.unshift({ act: 'muayene:agiz', ico: 'mouth', label: 'Aspire et', run: () => cmd({ type: 'muayene', kind: 'agiz' }), pri: true }); }
    if (stg === 'bitis' && maskeAl(v)) { it.forEach(x => { x.pri = false; }); it.unshift({ act: 'maske:al', ico: 'mask', label: 'Maskeyi al', run: () => cmd({ type: 'maske', on: false }), pri: true }); }
    if ((stg === 'degerlendir' || stg === 'hazirla' || stg === 'induksiyon') && kotuMu(v) && S.kotuDol && !(regurMu() && K('muayene:agiz'))) {   /* tüpten önce tansiyon düşerse dolaşım araçları tezgâha gelir */
      const yalniz = !S.kotuSol, bek = dolBekle(v), ek = (bek ? [{ act: 'nibp', ico: 'press', label: v.nibpBusy ? 'Ölçülüyor' : 'Tansiyon ölç', run: () => cmd({ type: 'nibp', now: true }), pri: yalniz && !v.nibpBusy, on: !!v.nibpBusy }] : []).concat([{ act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', ['ilac:ephedrine', 'ilac:noradrenaline', 'ilac:adrenaline']), pri: yalniz && !bek && !vazoIzle(v) }, { act: 'open:sivi', ico: 'bag', label: 'Sıvı', run: () => openAt('araba', 'sivi', ['ilac:kristaloid']) }]);
      if (yalniz) { it.forEach(x => { x.pri = false; }); it.unshift(...ek); } else it.splice(1, 0, ...ek);
    }
    dantEk(it, v);
    const mesgul = stg === 'induksiyon' && (!!v.busy || gevBekle(v)), oto = !mesgul && stg !== 'hazirla';
    if (mesgul) it.forEach(x => { x.pri = false; });
    if (oto && !it.some(x => x.pri) && it.length) { const f = it.find(x => !x.on && x.act !== 'open:monitor' && x.act !== 'open:sonuc'); if (f && stg !== 'cerrahi' && stg !== 'bitis' && stg !== 'kriz' && !(kotuMu(v) && (dolBekle(v) || vazoIzle(v) || co2Izle(v) || dantBekle(v) || uiAlarm(v).lvl < 2)) && !(kotuMu(v) && (v.airway === 'ett' || v.airway === 'lma') && R().muaT != null && R().muaT >= (R().kotuBas || 0))) f.pri = true; }   /* kötüleşmede muayeneden sonra öneri yanmaz: karar oyuncunun */
    { let bir = false; it.forEach(x => { if (x.pri) { if (bir) x.pri = false; bir = true; } }); }   /* tek öneri */
    { const pi = it.findIndex(x => x.pri); if (pi > 2) it.splice(2, 0, it.splice(pi, 1)[0]); }   /* öneri ilk üçte: panel açıkken dördüncü düğme gizli */
    return it.slice(0, 4);
  }
  /* İstenen dantrolen gelince tezgâha düşer (yalnızca oyuncu istediyse ve tablo sürüyorsa) */
  function dantEk(it, v) {
    const S = R();
    if (dantVar(v) && !it.some(x => x.act === 'open:dantrolen')) {
      const tek = !(kotuMu(v) && (S.kotuSol || S.kotuDol));   /* oyuncunun istediği ilaç geldi: oksijen ya da tansiyon acili yoksa öne çıkar */
      if (tek) it.forEach(x => { x.pri = false; });
      it.splice(tek ? 0 : Math.min(1, it.length), 0, { act: 'open:dantrolen', ico: 'syr', label: 'Dantrolen', run: () => openAt('araba', 'ilac', ['ilac:dantrolen']), go: true, pri: tek });
    }
    return it;
  }
  /* Acil durum bandı: alarm yükseldiği anda ekranın ortasında birkaç saniye; sonra rehber çipi taşır */
  const bandEl = h('div', { id: 'alert', role: 'alert', hidden: true }, h('b'), h('span')); el.ui.append(bandEl);
  let bandT = 0;
  function calm(sessiz) { el.ui.classList.remove('calm'); void el.ui.offsetWidth; el.ui.classList.add('calm'); if (!sessiz) { sfx('clear'); if (app.buzz) app.buzz([25, 70, 25]); } setTimeout(() => el.ui.classList.remove('calm'), 1300); }   /* alarm sustu, hasta toparladı */
  function uyariBandi(v, stg) {
    const S = R(), u = uiAlarm(v), lv = !app.started || v.ended ? 0 : v.arrest ? 4 : u.lvl >= 3 ? 3 : u.lvl === 2 ? 2 : 0;
    if (lv < 2) { if (!kotuMu(v)) { if (S.bandLv >= 2 && S.bandLv < 4 && app.started && !v.ended && !v.arrest && v.t - (S.bandT0 || 0) > 8 && v.t - (S.calmT == null ? -99 : S.calmT) > 60) { S.calmT = v.t; calm(); } S.bandLv = 0; } return; }
    if (lv <= (S.bandLv || 0)) return;
    if (!S.bandLv) S.bandT0 = v.t;
    S.bandLv = lv;
    const top = u.top, sec = v.airway === 'ett' || v.airway === 'lma';
    bandEl.children[0].textContent = lv === 4 ? 'Nabız yok' : top && top.id === 'spo2' && top.lvl >= 3 ? 'SpO₂ kritik' : (top && ALAD[top.id]) || (top && String(top.text).replace('EtCO2', 'EtCO₂').replace('SpO2', 'SpO₂')) || 'Değerler bozuluyor';
    bandEl.children[1].textContent = lv === 4 ? 'Masaj başlatın, yardım çağırın' : top && top.id === 'apne' && sec && v.mode !== 'vent' ? 'Ventilatöre bağlayın' : top && (top.id === 'map' || top.id === 'nibp') ? 'Dolaşımı destekleyin' : top && top.id === 'etco2' && sec && R().kotuCo2 ? (co2Inat(v) ? 'Nedenini arayın' : 'Ventilasyonu artırın') : top && top.id === 'hr' ? 'Tansiyona ve hastaya bakın' : stg === 'induksiyon' ? 'Havayolunu güvenceye alın' : 'Önce hastaya bakın';
    bandEl.className = lv >= 3 ? 'l3' : 'l2'; bandEl.hidden = false; void bandEl.offsetWidth; bandEl.classList.add('in');
    sfx('warn'); if (app.buzz) app.buzz(lv >= 3 ? [60, 60, 60, 60, 120] : [40, 60, 40]);
    clearTimeout(bandT); bandT = setTimeout(() => { bandEl.classList.remove('in'); setTimeout(() => { if (!bandEl.classList.contains('in')) bandEl.hidden = true; }, 350); }, lv >= 3 ? 5200 : 3800);
  }
  /* Değerler bozulurken: tanı değil, ilk bakış sırası */
  function kotuDock(v, anyEx, ilac, kan, hp, mon) {
    const o = [], KS = R(), bakildi = KS.muaT != null && KS.muaT >= (KS.kotuBas || 0),   /* bu kötüleşmede hastaya bakıldı */ dol = !!KS.kotuDol, sol = !!KS.kotuSol, sec = v.airway === 'ett' || v.airway === 'lma';
    const o2 = v.airway !== 'none' && v.fio2 < 0.95 && K('cihaz:fio2') ? { act: 'fio2:1', ico: 'drop', label: 'O₂ %100', run: () => cmd({ type: 'vent', fio2: 1 }) } : null;
    const mua = anyEx ? { act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', dol ? [] : ['muayene:dinle', 'muayene:gogus', 'muayene:devre']) } : null;
    const yrd = K('yardim') && !hp.present && hp.comingAt == null ? { act: 'yardim', ico: 'phone', label: 'Yardım', run: () => cmd({ type: 'yardim' }) } : null;
    if (KS.kotuId === 'apne' && sec && v.mode !== 'vent' && K('mod:vent') && stageOf(v) !== 'idame') {   /* solunum yok: önce ventilatör */
      o.push({ act: 'mod:vent', ico: 'vent', label: 'Ventilatör', run: () => cmd({ type: 'mod', mode: 'vent' }), pri: true });
      if (mua) o.push(mua); o.push(ilac); if (yrd) o.push(yrd);
      return o;
    }
    if (dol && sol) {   /* ikisi birden: oksijen ve dolaşım yan yana */
      if (o2) { o2.pri = true; o.push(o2); }
      const bek2 = !o2 && dolBekle(v);
      if (bek2) o.push({ act: 'nibp', ico: 'press', label: v.nibpBusy ? 'Ölçülüyor' : 'Tansiyon ölç', run: () => cmd({ type: 'nibp', now: true }), pri: !v.nibpBusy, on: !!v.nibpBusy });
      const ks2 = kan && !o2 && !bek2 ? kanSira(v) : null;
      if (ks2) { kan.pri = true; o.push(kan); }
      o.push({ act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', ['ilac:ephedrine', 'ilac:noradrenaline', 'ilac:adrenaline']), pri: !o2 && !ks2 && !bek2 });
      if (mua) o.push(mua);
      if (kan && !ks2) o.push(kan); else if (!kan) o.push({ act: 'open:sivi', ico: 'bag', label: 'Sıvı', run: () => openAt('araba', 'sivi', ['ilac:kristaloid']) });
      if (yrd) o.push(yrd);
    } else if (!dol && !sol && KS.kotuCo2 && sec) {   /* EtCO₂ yüksek: önce ventilasyon */
      const inat = co2Inat(v), solu = { act: 'open:solunum', ico: 'vent', label: 'Solunum', run: () => openAt('cihaz', 'solunum', []), pri: !inat && !co2Izle(v) };
      const bak = anyEx ? { act: 'open:muayene', ico: 'steth', label: 'Muayene', run: () => openAt('hasta', 'muayene', ['muayene:devre', 'muayene:cilt', 'muayene:kas']), pri: inat && !bakildi } : null;
      if (inat && bak) o.push(bak, solu); else { o.push(solu); if (bak) o.push(bak); }
      o.push(ilac); if (inat && yrd) o.push(yrd); if (o2) o.push(o2); if (!inat && yrd) o.push(yrd);
    } else if (dol) {   /* tansiyon: dolaşım desteği öne; manşonda tedaviden sonra önce yeni ölçüm */
      const bek = dolBekle(v);
      if (bek) o.push({ act: 'nibp', ico: 'press', label: v.nibpBusy ? 'Ölçülüyor' : 'Tansiyon ölç', run: () => cmd({ type: 'nibp', now: true }), pri: !v.nibpBusy, on: !!v.nibpBusy });
      const ks = kan ? kanSira(v) : null;
      if (ks) { kan.pri = true; o.push(kan); }
      o.push({ act: 'open:ilac', ico: 'syr', label: 'İlaç', run: () => openAt('araba', 'ilac', ['ilac:ephedrine', 'ilac:noradrenaline', 'ilac:adrenaline']), pri: !bek && !ks });
      if (kan && kan.go && !ks) o.push(kan);
      o.push({ act: 'open:sivi', ico: 'bag', label: 'Sıvı', run: () => openAt('araba', 'sivi', ['ilac:kristaloid']) });
      if (kan && !kan.go && !ks) o.push(kan);
      if (mua) o.push(mua); if (o2) o.push(o2); if (yrd) o.push(yrd);
    } else if (!sol) {   /* nabız ya da başka tek bulgu: önce güncel tansiyon, sonra hasta */
      if (asiriVent(v)) o.push({ act: 'open:solunum', ico: 'vent', label: 'Solunum', run: () => openAt('cihaz', 'solunum', []), pri: true });
      const olc = !asiriVent(v) && taEski(v), olcu = !v.art ? { act: 'nibp', ico: 'press', label: v.nibpBusy ? 'Ölçülüyor' : 'Tansiyon ölç', run: () => cmd({ type: 'nibp', now: true }), pri: olc, on: !!v.nibpBusy } : null;
      if (olcu && (olc || v.nibpBusy)) o.push(olcu);
      if (mua) { mua.pri = !olc && !bakildi && !asiriVent(v); o.push(mua); }
      o.push(ilac); if (o2) o.push(o2); if (yrd) o.push(yrd); if (kan && kanli()) { if (kan.go) o.splice(Math.min(1, o.length), 0, kan); else o.push(kan); }
    } else {     /* oksijen, solunum: önce oksijen ve hasta */
      const esk = solTaEski(v);   /* manşon bu kötüleşmeden önce ölçülmüş: SpO₂ düşerken dolaşım da görülmeli */
      if (o2) { o2.pri = true; o.push(o2); }
      if (!v.art && (esk || (v.nibpBusy && sec))) o.push({ act: 'nibp', ico: 'press', label: v.nibpBusy ? 'Ölçülüyor' : 'Tansiyon ölç', run: () => cmd({ type: 'nibp', now: true }), pri: !o2 && esk, on: !!v.nibpBusy });
      if (mua) { mua.pri = !o2 && !esk && !bakildi; o.push(mua); }
      o.push(ilac);
      if (yrd && !o2 && !esk && yardimVakti(v) && !izleMi(v)) { yrd.pri = true; }
      if (bakildi && v.airway === 'ett' && K('tupCek')) o.push({ act: 'open:hav', ico: 'tube', label: 'Havayolu', run: () => openAt('hasta', 'hav', []), pri: tupBak(v) && !o.some(x => x.pri) });   /* muayeneden sonra: havayolu girişimleri bir dokunuş uzakta, seçim oyuncunun */ if (kan) o.push(kan); if (yrd) o.push(yrd);
    }
    if (uiAlarm(v).lvl < 2 && !v.arrest) o.forEach(x => { x.pri = false; });   /* alarm sustu: öneri yok */
    if (vazoIzle(v) && !kanSira(v)) o.forEach(x => { x.pri = false; });
    if (dantBekle(v)) o.forEach(x => { x.pri = false; });
    if (gazDus(v)) { o.forEach(x => { x.pri = false; }); o.unshift({ act: 'dial:0', ico: 'vap', label: 'Gazı kapat', run: () => cmd({ type: 'volatil', dial: 0 }), pri: true }); }
    if (yardimGec(v)) { o.forEach(x => { x.pri = false; }); const y = o.find(x => x.act === 'yardim'); if (y) { o.splice(o.indexOf(y), 1); y.pri = true; o.unshift(y); } else o.unshift({ act: 'yardim', ico: 'phone', label: 'Yardım', run: () => cmd({ type: 'yardim' }), pri: true }); }
    if (pompaOner(v)) { o.forEach(x => { x.pri = false; }); o.unshift({ act: 'open:pompa', ico: 'syr', label: 'Pompa', run: () => openAt('araba', 'ilac', [v.inf.adr > 0 || v.inf.nor >= 0.4 || !K('ilac:noradrenaline') ? 'ilac:adrenalinInf' : 'ilac:noradrenaline']), pri: true }); }
    return o;
  }
  /* p58: alarm sürerken 15 sn dokunulmadıysa önerilen düğme daha güçlü atar, telefon kısa titrer (dikkati geri çağırır) */
  let sonDokunus = performance.now(), durtT = 0;
  document.addEventListener('pointerdown', () => { sonDokunus = performance.now(); if (el.dock) el.dock.classList.remove('nudge'); }, true);
  function durt(v) {
    if (!el.dock) return;
    const tut = document.getElementById('tut'), simdi = performance.now();
    const acil = app.started && !v.ended && app.speed > 0 && !app.dialogPause && !app.overlayPause && !(tut && !tut.hidden) && (!!v.arrest || uiAlarm(v).lvl >= 2) && !!el.dock.querySelector('.d.pri');
    const on = acil && simdi - sonDokunus > 15000;
    if (on !== el.dock.classList.contains('nudge')) el.dock.classList.toggle('nudge', on);
    if (on && simdi - durtT > 15000) { durtT = simdi; if (app.buzz) app.buzz([30, 50, 30]); }
  }
  function renderDock(v) {
    if (!el.dock) return;
    if (cur || overlayKind === 'title' || !app.started) { el.dock.hidden = true; return; }
    const items = dockItems(v), sig = items.map(x => x.act + x.label + (x.pri ? 'P' : '') + (x.alarm ? 'A' : '') + (x.on ? 'O' : '') + (x.go ? 'G' : '')).join('|');
    el.dock.hidden = false;
    if (sig === dockSig) return;
    dockSig = sig;
    el.dock.replaceChildren(...items.map(x => {
      const b = h('button', { cls: 'd' + (x.pri ? ' pri' : '') + (x.alarm ? ' alarm' : '') + (x.on ? ' on' : '') + (x.go ? ' go' : ''), 'data-act': x.act, 'data-dock': '1', on: { click: () => { tapped(b); sfx('tap'); x.run(); } } }, ico(x.ico), h('span', null, x.label));
      return b;
    }));
  }

  /* ---------- Bildirimler, balonlar, metin kutusu ---------- */
  function toast(text, cls, title, rows) {
    text = noBang(text);
    const t = h('div', { cls: 'toast ' + (cls || '') }, title && h('b', null, title), rows ? rows : text);
    el.toasts.append(t);
    while (el.toasts.querySelectorAll('.toast').length > 3) el.toasts.querySelector('.toast').remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, cls === 'sys' ? 2600 + Math.max(0, text.length - 40) * 35 : Math.min(12000, 3800 + text.length * 40));
  }
  function bulguToast(kaynak, text) {
    const parts = noBang(text).split(/(?<=[.?])\s+/).filter(Boolean);
    toast(text, 'bulgu', kaynak, h('div', { cls: 'rows' }, parts.map(p => h('p', { html: rich(p) }))));
  }
  /* Vaka kendi kadrosunu tanımlayabilir (ör. kalçada cerrah ortopedist) */
  const castOf = who => { const k = app.world && SC().kadro && SC().kadro[who]; return k ? Object.assign({}, CAST[who], k) : CAST[who]; };
  function bark(who, anchor, text) {
    const c = castOf(who); text = noBang(text);
    try { if (app.scene && app.scene.speak) app.scene.speak(who); } catch (e) { /* sahne desteklemiyor */ }
    const b = { el: h('div', { cls: 'bubble' }, h('small', null, c.ad), text), anchor, until: performance.now() + Math.min(7000, 2400 + text.length * 55) };
    bubbles.filter(x => x.anchor === anchor).forEach(x => { x.until = 0; });
    el.bubbles.append(b.el); bubbles.push(b);
  }
  function say(who, text, mood) { dq.push({ who, text: noBang(text), mood }); if (!cur) nextLine(); }
  function nextLine() {
    cur = dq.shift() || null;
    el.dialog.hidden = !cur;
    app.setDialogPause(!!cur);
    if (!cur) { renderDock(W.view(w())); return; }
    const c = castOf(cur.who);
    drawPortrait($('.portrait', el.dialog), cur.who, cur.mood);
    const who = $('.who', el.dialog); who.replaceChildren(c.ad || '…', c.rol ? h('small', null, c.rol) : ''); who.style.visibility = c.none ? 'hidden' : '';
    cur.shown = 0; cur.t0 = performance.now(); $('.text', el.dialog).textContent = '';
    el.dock && (el.dock.hidden = true);
  }
  el.dialog.addEventListener('click', () => {
    if (!cur) return;
    if (cur.shown < cur.text.length && performance.now() - cur.t0 < cur.text.length * 22) { cur.t0 = -1e9; cur.shown = cur.text.length; $('.text', el.dialog).textContent = cur.text; $('.next', el.dialog).style.visibility = ''; }
    else { sfx('tap'); nextLine(); }
  });

  /* ---------- Tam ekran katmanlar ---------- */
  function overlay(kind, title, content, extra) {
    overlayKind = kind;
    el.overlay.hidden = false;
    el.overlay.replaceChildren(
      h('div', { cls: 'bar' }, h('h2', null, title), ...(extra || []), kind !== 'title' && kind !== 'debrief' && kind !== 'kayitlar' && h('button', { cls: 'pill', on: { click: closeOverlay } }, 'Kapat')),
      h('div', { cls: 'content' }, content));
  }
  function closeOverlay() { if (overlayKind === 'debrief') app.overlayPause = false; overlayKind = null; el.overlay.hidden = true; el.overlay.replaceChildren(); dockSig = ''; }

  function openMonitor() {
    const cv = h('canvas', { width: 1280, height: 720 }), tc = h('canvas', { cls: 'trend', width: 1200, height: 400 });
    let trend = false;
    const big = h('div', { cls: 'bigmon' }, cv);
    const o = w().obs;
    const side = h('div', { cls: 'side scroll' },
      h('button', { cls: 'tile', 'data-act': 'trend', on: { click: () => { trend = !trend; big.replaceChildren(trend ? tc : cv); } } }, ico('wave'), h('b', null, 'Trend')),
      h('button', { cls: 'tile', 'data-act': 'nibp', on: { click: () => cmd({ type: 'nibp', now: true }) } }, ico('press'), h('b', null, 'Tansiyon'), h('small', null, 'şimdi ölç')),
      h('div', { cls: 'sub' }, 'Ölçüm aralığı'), chips([60, 150, 300], o.nibpInterval, s => (s === 60 ? '1 dk' : s === 150 ? '2,5 dk' : '5 dk'), s => { cmd({ type: 'nibp', interval: s }); openMonitor(); }));
    overlay('monitor', 'Monitör', [big, side]);
    el.overlay._draw = () => { if (trend) app.monitor.drawTrend(tc, w().p.trend, w().log); else cv.getContext('2d').drawImage(app.monitor.canvas, 0, 0, cv.width, cv.height); };
  }

  const docs = () => W.scenarios[w().scenario].evrak.concat((w().results || []).slice().reverse());
  /* Değer satırı: önemli değer kalın, referans soluk */
  function dd(val) {
    const m = String(val).match(/^(.*?)(\s{2,}|\s(?=\())(\(.*\)|.*)$/);
    if (m && m[1]) return h('dd', { html: '<b>' + esc(m[1]) + '</b> <span class="ref">' + esc(m[3]) + '</span>' });
    return h('dd', { html: String(val).length < 60 ? '<b>' + esc(val) + '</b>' : rich(val) });
  }
  function openDesk(i) {
    R().seen.dosya = true;
    const sc = W.scenarios[w().scenario];
    const desk = h('div', { cls: 'desk' }, docs().map(d => h('article', { cls: 'paper' },
      h('h3', null, d.baslik || d.ad), h('div', { cls: 'meta' }, h('span', null, sc.kimlik.ad + ' · ' + (sc.kimlik.cins || 'E') + ' · ' + (sc.kimlik.yas || 36) + ' yaş'), h('span', null, d.tarih)),
      h('dl', null, d.satirlar.map(([k, v]) => [h('dt', null, k), dd(v)])))));
    overlay('desk', 'Hasta dosyası', desk);
    requestAnimationFrame(() => desk.children[i] && desk.children[i].scrollIntoView({ inline: 'center', behavior: 'instant' }));
  }

  const clockAt = t => U.fmtClock(w().clock0 + t / 60);
  function openDefter() {
    R().seenFindings = w().findings.length; el.defterN.textContent = '0';
    const f = w().findings.slice().reverse(), l = w().log.filter(x => x.k !== 'bulgu').slice().reverse();
    overlay('defter', 'Defter', [
      h('div', { cls: 'sheet scroll' }, h('h3', null, 'Bulgular'), f.length ? f.map(x => h('div', { cls: 'find' }, h('b', null, x.kaynak), h('time', null, clockAt(x.t)), h('div', { cls: 'rows' }, noBang(x.text).split(/(?<=[.?])\s+/).filter(Boolean).map(p => h('p', { html: rich(p) }))))) : h('p', { cls: 'empty' }, 'Henüz bulgu yok')),
      h('div', { cls: 'sheet scroll', style: 'flex:.8' }, h('h3', null, 'Kayıt'), l.length ? l.map(x => h('div', { cls: 'logl ' + x.k }, h('time', null, clockAt(x.t)), x.text)) : h('p', { cls: 'empty' }, 'Kayıt henüz boş'))
    ]);
  }
  $('#btnDefter').addEventListener('click', openDefter);

  function openDebrief() {
    const d = W.debrief(w()), tc = h('canvas', { cls: 'trend', width: 1200, height: 400 });
    const mmss = s => Math.floor(s / 60) + ' dk ' + (s % 60) + ' sn';
    const st = (v, l) => h('div', { cls: 'stat' }, h('b', null, v), h('span', null, l));
    const son = (d.sonuc || d.outcome) === 'ex' ? 'Dolaşım geri döndürülemedi.' : 'Hasta yaşıyor.' + (d.plan ? ' ' + d.plan : '');
    R().debriefSeen = true; app.overlayPause = true; sfx((d.sonuc || d.outcome) === 'ex' ? 'lost' : 'success');
    const lad = ladder(), id = w().scenario, idx = lad.indexOf(id), alive = (d.sonuc || d.outcome) !== 'ex' && d.sonuc !== 'ex';
    if (alive && idx >= 0) setProgress(Math.max(progress(), idx + 1));
    const next = idx >= 0 && idx + 1 < lad.length && progress() >= idx + 1 ? lad[idx + 1] : null;
    const bulgular = w().findings;
    const onceki = KAYIT.son(id, true), muhur = muhurMu(id, d, alive);
    if (muhur) setTimeout(() => { if (overlayKind === 'debrief') { sfx('stamp'); if (app.buzz) app.buzz(18); } }, 760);
    if (kayitAcik()) KAYIT.ekle({ id, t: Date.now(), yasiyor: alive, sure: d.sure, minSpo2: d.minSpo2, spo2Below90: d.spo2Below90, minMap: d.minMap, mapBelow65: d.mapBelow65, kanKaybi: d.kanKaybi, muhur });
    /* kayıpta tek satır: ölçülen seyir, yorum yok */
    const neOldu = alive ? null : d.spo2Below90 >= 60 && d.minSpo2 < 85 ? 'SpO₂ ' + mmss(d.spo2Below90) + ' boyunca %90’ın altında kaldı; dolaşım bunun ardından durdu.'
      : d.kanKaybi >= 1500 ? 'Kan kaybı ' + d.kanKaybi + ' mL; ortalama basınç ' + mmss(d.mapBelow65) + ' boyunca 65 mmHg’nin altında kaldı.'
      : d.mapBelow65 >= 120 ? 'Ortalama basınç ' + mmss(d.mapBelow65) + ' boyunca 65 mmHg’nin altında kaldı; dolaşım bunun ardından durdu.' : null;
    const kr = (v, l, o) => h('div', { cls: 'stat big' }, h('b', null, v), h('span', null, l), o != null ? h('em', null, 'önceki: ' + o) : null);
    overlay('debrief', 'Vaka özeti · ' + W.scenarios[id].ad, h('div', { cls: 'sheet scroll' },
      h('p', { cls: 'sonuc ' + (alive ? 'ok' : 'ex') }, son, muhur ? h('span', { cls: 'muhur', 'data-act': 'muhur' }, 'Sorunsuz seyir') : null),
      neOldu ? h('p', { cls: 'neoldu' }, neOldu) : null,
      h('div', { cls: 'stats karne' },
        kr('%' + d.minSpo2, 'en düşük SpO₂', onceki && '%' + onceki.minSpo2), kr(mmss(d.spo2Below90), 'SpO₂ < %90', onceki && mmss(onceki.spo2Below90)),
        kr(d.minMap + ' mmHg', 'en düşük OAB', onceki && onceki.minMap + ' mmHg'), kr(mmss(d.mapBelow65), 'OAB < 65 mmHg', onceki && mmss(onceki.mapBelow65)),
        kr(d.kanKaybi + ' mL', 'kan kaybı', onceki && onceki.kanKaybi + ' mL'), kr(mmss(d.sure), 'süre', onceki && mmss(onceki.sure))),
      alive && idx === lad.length - 1 && progress() >= lad.length ? h('button', { cls: 'final', 'data-act': 'sabah', on: { click: openSabah } }, h('b', null, 'Nöbet bitti.'), h('span', null, 'Gün ağarıyor'), ico('check')) : null,
      h('div', { cls: 'grid2' },
        next && alive ? h('button', { cls: 'tile go wide', 'data-act': 'siradaki', on: { click: () => { closeOverlay(); lastStart(next, false); } } }, ico('check'), h('b', null, 'Sıradaki vaka'), h('small', null, U.fmtClock(W.scenarios[next].saat) + ' · ' + W.scenarios[next].ad)) : null,
        h('button', { cls: 'tile wide' + (alive ? '' : ' go'), 'data-act': 'tekrar', on: { click: () => { closeOverlay(); lastStart(id, false); } } }, ico('back'), h('b', null, 'Tekrar oyna')),
        h('button', { cls: 'tile wide', 'data-act': 'baslik', on: { click: () => { closeOverlay(); openTitle(lastStart); } } }, ico('doc'), h('b', null, 'Vaka listesi'))),
      d.ozel && d.ozel.length ? h('dl', { cls: 'ozel' }, d.ozel.map(([k, x]) => [h('dt', null, k), h('dd', null, x)])) : null,
      h('div', { cls: 'notes' }, notlar(d, alive).map(t => h('p', { cls: /verilmedi/.test(t) ? 'miss' : null }, t))),
      h('div', { cls: 'stats' },
        st(tr(d.hbSon.toFixed(1)) + ' g/dL', 'son hemoglobin'), st(tr(d.laktat.toFixed(1)), 'son laktat (mmol/L)'), st(tr(d.temp.toFixed(1)) + ' °C', 'son sıcaklık'),
        st(d.attempts, 'entübasyon denemesi'), d.arrestCount ? st(mmss(d.arrestSec), 'dolaşım durması' + (d.arrestCount > 1 ? ' (' + d.arrestCount + ' kez)' : '')) : null,
        d.awareSec ? st(mmss(d.awareSec), 'gevşeticiyle bilinç açık') : null, d.moved ? st(d.moved, 'cerrahi sırasında hareket') : null),
      h('h3', null, 'Trend'), tc,
      h('h3', null, 'Defterinize düşenler (' + bulgular.length + ')'),
      bulgular.length ? h('div', { cls: 'truth' }, bulgular.map(b => h('p', null, h('b', null, clockAt(b.t) + ' · ' + b.kaynak + ': '), b.text))) : h('p', { cls: 'src' }, 'Kayıtlı bulgu yok.'),
      h('h3', null, 'Bu hastanın gerçeği'),
      h('div', { cls: 'truth' }, h('p', null, d.metin.gercek),
        d.tryptase ? h('p', null, 'Triptaz (' + clockAt(d.tryptase.t) + '): ' + d.tryptase.v + ' µg/L (referans < 11,4).') : null,
        h('p', { cls: 'src' }, d.metin.kaynak), d.metin.notlar.map(n => h('p', { cls: 'src' }, n))),
      h('h3', null, 'Anestezi kaydı'), d.log.map(x => h('div', { cls: 'logl ' + x.k }, h('time', null, clockAt(x.t)), x.text))));
    app.monitor.drawTrend(tc, d.trend, d.log);
  }

  /* Döküm notları: her biri tek kısa satır, yargısız */
  function notlar(d, alive) {
    const o = [], dk = x => Math.floor(x / 60) + ' dk', k = d.kapanis, a = d.antibiyotik, kb = d.kanArta, ib = d.ikinciBasamak;
    if (!alive) return o;
    if (k) o.push('Kapanış: ' + (k.tup ? 'entübe' : k.lma ? 'supraglottik araçla' : 'havayolu aracı yok') + ', ' + (k.uyanik ? 'uyanık' : 'sedatize') + ', Hb ' + tr(k.hb.toFixed(1)) + ', ' + tr(k.temp.toFixed(1)) + ' °C');
    if (a && !SC().baslangic) o.push('Antibiyotik: ' + (a.durum === 'verilmedi' ? 'verilmedi' : a.durum === 'once' ? 'insizyondan önce, ' + dk(a.sn) : 'insizyondan sonra, ' + dk(a.sn)));
    if (kb && (kb.es || kb.tdp || kb.trombosit)) o.push('Kullanılmayan kan: ' + kb.es + ' ES, ' + kb.tdp + ' plazma, ' + kb.trombosit + ' trombosit');
    if (ib && (ib.steroidSn != null || ib.feniraminSn != null)) o.push('Steroid ve antihistaminik: ' + [ib.steroidSn != null ? 'steroid ' + dk(ib.steroidSn) : '', ib.feniraminSn != null ? 'feniramin ' + dk(ib.feniraminSn) : ''].filter(Boolean).join(', '));
    return o;
  }

  /* ---------- Başlangıç: vaka merdiveni ---------- */
  let lastStart = null;
  function gecmis(id) {
    const k = KAYIT.vaka(id); if (!k.length) return null;
    const y = k.filter(x => x.yasiyor), iyi = y.length ? Math.max(...y.map(x => x.minSpo2)) : null;
    return h('small', { cls: 'gec' }, k.length + ' deneme' + (iyi != null ? ' · en düşük SpO₂ %' + iyi : '') + (y.some(x => x.muhur) ? ' · sorunsuz' : ''));
  }
  function openSabah() {   /* son vakadan sonra: şafak, kısa döküm, tek cümle; puan yok */
    const lad = ladder(), k = KAYIT.oku(), son = lad.map(id => k.filter(x => x.id === id && x.yasiyor).pop()).filter(Boolean);
    const dk = Math.round(son.reduce((a, x) => a + (x.sure || 0), 0) / 60), muh = son.filter(x => x.muhur).length, sayi = ['', 'Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz'][lad.length] || lad.length;
    sfx('dawn'); app.overlayPause = true; overlayKind = 'sabah'; el.overlay.hidden = false;
    el.overlay.replaceChildren(h('div', { cls: 'sabah' },
      h('i', { cls: 'gunes' }),
      h('time', null, '07:52'),
      h('h1', null, 'Gün ağardı'),
      h('p', { cls: 's1' }, sayi + ' vaka. Hepsi yaşıyor.'),
      son.length ? h('p', { cls: 's2' }, 'Masa başında ' + (dk >= 60 ? Math.floor(dk / 60) + ' sa ' : '') + (dk % 60) + ' dk' + (muh ? ' · ' + muh + ' sorunsuz seyir' : '')) : null,
      h('p', { cls: 's3' }, h('b', null, 'Hasan'), 'Devir saati hocam. Elinize sağlık.'),
      h('p', { cls: 's4' }, 'Nöbet bitti.'),
      h('button', { cls: 'pill', 'data-act': 'sabahKapat', on: { click: () => { app.overlayPause = false; openTitle(lastStart); } } }, 'Vaka listesi')));
  }
  function openKayitlar() {
    const k = KAYIT.oku().slice().reverse(), gun = t => { const d = new Date(t); return d.getDate() + ' ' + ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'][d.getMonth()]; };
    let onay = false;
    const sil = h('button', { cls: 'chip plain', 'data-act': 'kayitSil', on: { click: () => { if (!onay) { onay = true; sil.textContent = 'Emin misiniz? Tekrar dokunun'; return; } KAYIT.sil(); openTitle(lastStart); } } }, 'Defteri sıfırla');
    const kay = k.filter(x => !x.yasiyor).length, topDk = Math.round(k.reduce((a, x) => a + (x.sure || 0), 0) / 60), enDus = k.reduce((a, x) => Math.min(a, x.minSpo2 == null ? 100 : x.minSpo2), 100);
    overlay('kayitlar', 'Nöbet defteri', h('div', { cls: 'sheet scroll' },
      k.length >= 3 ? h('p', { cls: 'gece' }, k.length + ' kayıt · masa başında ' + (topDk >= 60 ? Math.floor(topDk / 60) + ' sa ' : '') + (topDk % 60) + ' dk · ' + (kay ? (k.length - kay) + ' hasta yaşıyor · dolaşım geri döndürülemedi: ' + kay : 'hepsi yaşıyor') + ' · en düşük SpO₂ %' + enDus) : null,
      k.length ? k.map(x => h('div', { cls: 'logl kayit' }, h('time', null, gun(x.t)), h('span', null, h('b', null, (W.scenarios[x.id] || {}).ad || x.id), ' · ' + Math.round(x.sure / 60) + ' dk · ' + (x.yasiyor ? 'Hasta yaşıyor' : 'Dolaşım geri döndürülemedi') + ' · en düşük SpO₂ %' + x.minSpo2 + (x.muhur ? ' · sorunsuz seyir' : '')))) : h('p', { cls: 'empty' }, 'Henüz kayıt yok'),
      h('div', { style: 'margin-top:14px' }, sil)),
      [h('button', { cls: 'pill', 'data-act': 'geri', on: { click: () => openTitle(lastStart) } }, 'Geri')]);
  }
  function openTitle(onStart) {
    lastStart = onStart;
    let rehber = true; try { rehber = localStorage.getItem('nobet.rehber') !== 'bitti'; } catch (e) { /* depolama yok */ }
    const rb = h('button', { cls: 'chip' + (rehber ? ' on' : ''), on: { click: () => { rehber = !rehber; rb.classList.toggle('on', rehber); rb.textContent = rehber ? 'Rehber: açık' : 'Rehber: kapalı'; try { if (rehber) localStorage.removeItem('nobet.rehber'); else localStorage.setItem('nobet.rehber', 'bitti'); } catch (e) { /* depolama yok */ } } } }, rehber ? 'Rehber: açık' : 'Rehber: kapalı');
    const lad = ladder(), pr = progress();
    const cards = lad.map((id, i) => {
      const sc = W.scenarios[id], locked = i > pr, done = i < pr;
      const c = h('button', { cls: 'case' + (locked ? ' lock' : '') + (done ? ' done' : '') + (i === pr && pr < lad.length ? ' next' : '') + (KAYIT.vaka(id).some(x => x.yasiyor && x.muhur) ? ' sealed' : ''), 'data-case': id, 'aria-disabled': locked ? 'true' : null,
        on: { click: () => { if (locked) { tapped(c); sfx('fail'); toast('Önce önceki vakayı bitirin', 'sys'); return; } closeOverlay(); onStart(id, rehber); } } },
      h('i', null, locked ? ico('lock') : done ? ico('tick') : String(i + 1)), h('span', null, h('b', null, sc.ad), h('small', null, VAKA_SATIR[id] || ''), gecmis(id)));
      return c;
    });
    overlay('title', '', h('div', { cls: 'title' },
      h('h1', null, W.TITLE.toLocaleUpperCase('tr')),
      h('p', null, 'Saat ' + U.fmtClock(W.scenarios[lad[Math.min(pr, lad.length - 1)]].saat) + '. Nöbetçi sizsiniz.'),
      h('div', { cls: 'ladder' }, cards),
      h('div', { cls: 'altsira' }, rb, KAYIT.oku().length ? h('button', { cls: 'chip plain', 'data-act': 'kayitlar', on: { click: openKayitlar } }, 'Nöbet defteri') : null),
      h('p', { cls: 'note', style: 'margin-top:12px' }, 'Bu bir oyundur; klinik karar aracı değildir.')));
  }

  /* ---------- Olaylar ---------- */
  const DURUM = { bekliyor: 'Sizi bekliyoruz hocam.', insizyon: 'Giriyoruz.', acik: 'Karın kan dolu, dalağa ulaşmaya çalışıyorum. Tansiyonu tutun.', kontrol: 'Pedikül klempte. Şimdilik kuru.',
    splenektomi: 'Dalağı çıkarıyorum. Yirmi dakika.', kapama: 'Kapatıyoruz. On dakika.', bitti: 'Bitti hocam.' };
  const FAZ = { acik: ['mustafa', 'cerrah', 'Karın kan dolu. Aspiratör. Kompres verin.'], kontrol: ['mustafa', 'cerrah', 'Pedikülü tuttum. Bir nefes alalım.'], kapama: ['mustafa', 'cerrah', 'Kapatıyoruz hocam.'] };
  let hudC = null, hudT = 0;
  function hudBox() { const n = performance.now(); if (!hudC || n - hudT > 1000) { hudT = n; const a = el.now ? el.now.getBoundingClientRect() : { right: 0, bottom: 0 }; hudC = { right: a.right, bottom: a.bottom }; } return hudC; }
  /* Bu fazlarda cerrah zaten kendi cümlesini söylüyor; ikinci balon çıkmasın */
  const FAZ_SUS = { apandisit: ['kapama'], lap: ['kapama'], dalak: ['kontrol', 'kapama'], perforasyon: ['kapama'], hipermetabolik: ['kapama'] };
  const ANCHOR = { hasan: 'tekniker', elif: 'asistan', mustafa: 'cerrah', sevgi: 'hemsire', gulay: 'telefon' };
  function onEvent(e) {
    switch (e.type) {
      case 'bulgu': bulguToast(e.data.kaynak, e.data.text); if (overlayKind !== 'defter') { el.defterN.textContent = w().findings.length - R().seenFindings; const b = $('#btnDefter'); if (b) { b.classList.remove('yeni'); void b.offsetWidth; b.classList.add('yeni'); } } break;
      case 'cerrahBasladi': toast('İnsizyon · ' + W.clockText(w()), 'sys'); bark('mustafa', 'cerrah', 'Bıçak.'); break;
      case 'cerrahDurum': bark('mustafa', 'cerrah', (SC().cerrahDurum || DURUM)[w().surgery.phase] || 'Devam ediyoruz hocam.'); break;
      case 'cagri': bark(e.data.who || 'hasan', ANCHOR[e.data.who] || 'tekniker', e.data.text); break;
      case 'cerrahSabirsiz': bark('mustafa', 'cerrah', 'Hocam, başlayabilir miyiz?'); break;
      case 'faz': if (app.buzz) app.buzz(25); if (FAZ[e.data] && !(FAZ_SUS[w().scenario] || []).includes(e.data)) bark(...FAZ[e.data]); break;
      case 'ameliyatBitti': toast('Ameliyat bitti · ' + W.clockText(w()), 'sys'); bark('mustafa', 'cerrah', 'Bitti. Elinize sağlık.'); say('hasan', 'Ameliyat bitti hocam. Hastayı nereye alıyoruz?'); break;
      case 'hareket': { const S = R(), t = w().t; S.hareketT = t; dockSig = ''; if (S.hareketSoz == null || t - S.hareketSoz > 45) { S.hareketSoz = t; bark('mustafa', 'cerrah', 'Hocam, hasta ıkınıyor.'); } break; }
      case 'entube':
        if (app.buzz) app.buzz(e.data.ok ? 40 : [60, 40, 60]);
        if (e.data.ok) bark('hasan', 'tekniker', 'Kafı şişirdim, devreyi bağladım.');
        else bark('hasan', 'tekniker', e.data.good ? 'Olmadı hocam.' : 'Hasta kasılıyor, olmadı hocam.');
        break;
      case 'lma': bark('hasan', 'tekniker', 'Yerleşti, devreyi bağladım.'); break;
      case 'arter': bark('hasan', 'tekniker', 'Arter hattı monitörde.'); break;
      case 'regurjitasyon': bark('hasan', 'tekniker', 'Hocam, ağzından mide içeriği geliyor.'); sfx('warn'); dockSig = ''; break;
      case 'kanGeldi': bark('hasan', 'tekniker', 'Kan merkezinden geldi: ' + e.data + '.'); dockSig = ''; break;
      case 'arrest': app.setSpeed(1); bark('hasan', 'tekniker', 'Hocam, nabız alamıyorum.'); break;
      case 'rosc': calm(true); sfx('rosc'); bark('hasan', 'tekniker', 'Nabız geldi hocam.'); break;
      case 'tetkik': R().yeniSonuc = SC().evrak.length; dockSig = ''; toast((e.data.baslik || e.data.ad) + ' hazır', 'sys'); bark('sevgi', 'hemsire', (e.data.baslik || e.data.ad) + ' sonucu çıktı hocam.'); break;
      case 'katki': case 'sohbet': if (/antibiyotik/i.test(e.data.text)) { R().abxAsked = w().t; dockSig = ''; } bark(e.data.who, ANCHOR[e.data.who] || 'tekniker', e.data.text); break;
      case 'yardimGeldi': say('elif', 'Hocam, çağırmışsınız. Ne yapayım?'); break;
      case 'sondaTakildi': bark('hasan', 'tekniker', 'Sonda yerinde hocam.'); break;
      case 'gorevBitti': bark('elif', 'asistan', 'Tamam hocam, bitti.'); break;
      case 'uyari': toast(firstSentence(e.data), 'sys'); break;
      case 'ex': say('anlatici', 'Saat ' + W.clockText(w()) + '. Resüsitasyon sonlandırıldı.'); break;
    }
  }

    function intro() {
    if (R().introDone) return;
    R().introDone = true;
    const id = w().scenario;
    const lines = SC().intro || [];
    { const pv = KAYIT.son(null);   /* son iki saat içinde biten vaka */
      if (pv && Date.now() - pv.t < 7200000) say('hasan', !pv.yasiyor ? 'Zor bir vakaydı hocam. Hazır olduğunuzda başlayalım.' : pv.id === id ? 'Bu vakayı bir daha mı alıyoruz hocam? Hazırım.' : pv.muhur ? 'Önceki dosya temiz kapandı hocam. Yenisi masada.' : 'Önceki hastayı devrettik hocam. Yenisi masada.'); }
    lines.forEach(l => say(CAST[l.who] ? l.who : 'hasan', l.text, l.mood));
  }

  /* ---------- Odalar (çok odalı gece kodu duruyor; girişi yok) ---------- */
  const elRooms = $('#rooms'), elFade = $('#fade');
  const roomName = i => { const r = app.rooms[i], sc = r && W.scenarios[r.id]; return (sc && sc.oda) || ('Acil Salon ' + (i + 1)); };
  const roomShort = i => roomName(i).replace('Acil ', '');
  function roomTabs() {
    if (!elRooms) return;
    const rs = app.rooms;
    elRooms.hidden = rs.length < 2;
    if (rs.length < 2) return;
    while (elRooms.children.length > rs.length) elRooms.lastChild.remove();
    rs.forEach((r, i) => {
      let b = elRooms.children[i];
      if (!b) { b = h('button', { on: { click: () => switchRoom(i) } }, h('i'), h('span')); elRooms.append(b); }
      const wd = r.world, lvl = wd && !wd.ended ? (wd.obs.alarmLvl || 0) : 0;
      b.className = (i === app.active ? 'on ' : '') + (!r.started ? 'bos ' : wd.ended ? (wd.outcome === 'ex' ? 'ex ' : 'bitti ') : lvl >= 3 ? 'a3 ' : lvl === 2 ? 'a2 ' : 'ok ') + (r.rang && i !== app.active ? 'ring' : '');
      b.disabled = !r.started;
      b.lastChild.textContent = roomShort(i);
    });
  }
  function switchRoom(i) {
    if (cur) return;
    if (!app.switchRoom(i)) return;
    sfx('paper'); if (app.buzz) app.buzz(14);
    if (elFade) { elFade.textContent = roomName(i); elFade.classList.remove('go'); void elFade.offsetWidth; elFade.classList.add('go'); }
    bubbles.forEach(b => b.el.remove()); bubbles.length = 0;
    sel = null; panelSig = ''; dockSig = ''; lastSec = -1; lastLvl = -1;
    el.defterN.textContent = Math.max(0, w().findings.length - R().seenFindings);
    go('genel'); roomTabs(); renderNow(W.view(w()));
    if (!R().introDone) intro();
    else if (w().ended) openDebrief();
  }
  function roomCall(i) {
    const sc = W.scenarios[app.rooms[i].id];
    sfx('pump'); if (app.buzz) app.buzz([60, 80, 60, 80, 60]);
    toast(sc.ad, 'call', 'Yeni hasta · ' + roomName(i));
    roomTabs();
  }
  function onRoomEvent(i, e) {
    const ad = roomName(i);
    switch (e.type) {
      case 'cagri': toast(firstSentence(e.data.text), 'call' + (e.data.lvl >= 3 ? ' acil' : ''), 'Telefon · ' + ad); sfx('pump'); if (app.buzz) app.buzz(e.data.lvl >= 3 ? [90, 60, 90, 60, 90] : [40, 60, 40]); app.rooms[i].rang = true; if (e.data.lvl >= 3) app.autoSlow(); break;
      case 'alarm3': toast('Kırmızı alarm var', 'call acil', 'Telefon · ' + ad); sfx('pump'); if (app.buzz) app.buzz([90, 60, 90]); app.rooms[i].rang = true; app.autoSlow(); break;
      case 'arrest': toast('Nabız yok, hemen gelin', 'call acil', 'Telefon · ' + ad); sfx('fail'); if (app.buzz) app.buzz([120, 60, 120, 60, 400]); app.rooms[i].rang = true; app.autoSlow(); break;
      case 'ex': toast('Resüsitasyon sonlandırıldı', 'call acil', ad); break;
      case 'ameliyatBitti': toast('Ameliyat bitti', 'call', 'Telefon · ' + ad); app.rooms[i].rang = true; break;
      case 'tetkik': toast((e.data.baslik || e.data.ad) + ' hazır', 'sys', ad); break;
      case 'kanGeldi': toast('Kan geldi', 'sys', ad); break;
    }
    roomTabs();
  }

  /* ---------- Rehber (eski): tutorial.js yerine geçene kadar çalışır, genişletilmez ---------- */
  const coach = { on: false, said: false, done: new Set(), el: null, shownAt: 0, key: '' };
  function coachSeen() { /* yeni rehber ayrı modülde */ }
  function coachStart(on) {
    coach.on = !!on; coach.pref = !!on; coach.done.clear(); coach.key = '';
    if (coach.el) { coach.el.remove(); coach.el = null; }
    document.querySelectorAll('.hint').forEach(x => x.classList.remove('hint'));
  }
  void coachSeen;

  /* ---------- Her karede ---------- */
  let lastSec = -1, lastLvl = 0;
  function frame(view, now) {
    if (cur) {
      const n = Math.min(cur.text.length, Math.floor((now - cur.t0) / 22));
      if (n !== cur.shown) { cur.shown = n; $('.text', el.dialog).textContent = cur.text.slice(0, n); }
      $('.next', el.dialog).style.visibility = n >= cur.text.length ? '' : 'hidden';
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (now > b.until) { b.el.remove(); bubbles.splice(i, 1); continue; }
      const p = app.scene.project(b.anchor);
      b.el.style.display = p && p.visible !== false ? '' : 'none';
      if (p) {
        const hud = hudBox(), y = Math.max(70, p.y), bh = b.el.offsetHeight || 60;
        const minX = (y - bh < hud.bottom + 6) ? hud.right + 140 : 130;   /* sol üst: monitör, değerler ve yönlendirme satırı */
        const bx = U.clamp(p.x, Math.min(minX, innerWidth - 130), innerWidth - 130), tr = document.getElementById('topRight'), trr = tr && tr.offsetWidth ? tr.getBoundingClientRect() : null;
        const by = trr && bx + 125 > trr.left && y - bh < trr.bottom + 4 ? trr.bottom + 4 + bh : y;   /* p59: üst çubuğun altına in */
        b.el.style.left = bx + 'px'; b.el.style.top = by + 'px';
      }
    }
    if (el.overlay._draw && overlayKind === 'monitor') el.overlay._draw();
    if (view.alarmLvl !== lastLvl) {
      el.mini.className = view.alarmLvl >= 3 ? 'a3' : view.alarmLvl === 2 ? 'a2' : '';
      if (view.alarmLvl >= 3 && lastLvl < 3) app.autoSlow();
      if (app.speed > 10 && (view.alarmLvl >= 2 || !bekliyorMu(view))) app.autoSlow();
      lastLvl = view.alarmLvl;
    }
    if (view.t !== lastSec) {
      lastSec = view.t;
      el.clock.textContent = view.clock;
      { const S = R(), sc2 = view.airway === 'ett' || view.airway === 'lma'; if (sc2) { if (S.tupT == null) S.tupT = view.t; } else S.tupT = null; }
      { const lv = view.arrest ? 3 : (!view.ended && app.started ? uiAlarm(view).lvl : 0); el.ui.classList.toggle('al3', lv >= 3); el.ui.classList.toggle('al2', lv === 2); }
      const stg = stageOf(view); if (stg !== curStage) { curStage = stg; hl = new Set(); dockSig = ''; }
      { const S = R(); if (view.cpr) { if (S.cprT0 == null) S.cprT0 = view.t; } else S.cprT0 = null; if (!view.arrest && S.adrT != null && view.t - S.adrT > 600) S.adrT = null; }
      renderNow(view); vitals(view); renderDock(view); durt(view);
      uyariBandi(view, stg);
      el.defterN.hidden = el.defterN.textContent === '0';
      if (app.speed > 10 && (view.alarmLvl >= 2 || !bekliyorMu(view))) app.autoSlow();
      for (let i = R().sozQ.length - 1; i >= 0; i--) if (view.t >= R().sozQ[i].at) { bark('hasan', 'tekniker', R().sozQ.splice(i, 1)[0].text); sfx('ok'); if (app.buzz) app.buzz(10); }
      alarmBtn(view);
      el.busy.hidden = !view.busy;
      if (view.busy) { el.busy.lastElementChild.textContent = view.busy.label; el.busy.firstElementChild.style.setProperty('--f', Math.round(view.busy.frac * 100) + '%'); }
      { const S = R(); if (!view.conscious) S.uyudu = true; else if (S.uyudu && !S.uyandiSoz && stg === 'bitis' && gucVar() && (view.airway === 'ett' || view.airway === 'lma')) { S.uyandiSoz = true; app.autoSlow(); bark('hasan', 'tekniker', 'Gözünü açtı hocam, söyleneni yapıyor.'); sfx('ok'); if (app.buzz) app.buzz(20); } }
      { const S = R(), mp = view.art ? view.art.map : (view.nibp ? view.nibp.map : null);
        if (pompaVar(view) && !view.arrest && mp != null && mp > 120) { if (S.hiFrom == null) S.hiFrom = view.t; if (view.t - S.hiFrom >= 15) { S.hiT = view.t; if (S.hiSoz == null || view.t - S.hiSoz > 120) { S.hiSoz = view.t; dockSig = ''; bark('hasan', 'tekniker', 'Hocam, tansiyon yüksek, ' + (view.inf.nor > 0 ? 'noradrenalin' : 'adrenalin') + ' pompası hâlâ açık.'); } } } else S.hiFrom = null; }
      if (!R().pawSaid && view.alarms.some(a => a.id === 'paw')) { R().pawSaid = true; bark('hasan', 'tekniker', 'Hocam, ventilatör basınç alarmı veriyor.'); }
      if (view.t % 3 === 0 && !el.panel.hidden && !pressing && !(sel && station === 'araba')) renderPanel();
      roomTabs();
    }
    if (view.ended && overlayKind !== 'debrief' && !cur && !R().debriefSeen) {
      const S2 = R();
      if (S2.sonT == null) {   /* devir anı: tek cümle, kısa bir nefes; kayıpta beklenmez */
        const d = W.debrief(w()); S2.sonEx = (d.sonuc || d.outcome) === 'ex'; S2.sonT = performance.now();
        if (!S2.sonEx) { go('genel'); sfx('ok'); bark('hasan', 'tekniker', /yoğun bakım/i.test(d.plan || '') ? 'Yoğun bakıma götürüyoruz hocam.' : 'Derlenmeye alıyoruz hocam.'); }
      }
      if (S2.sonEx || performance.now() - S2.sonT > 2600) openDebrief();
    }
  }

  return { frame, onEvent, onRoomEvent, roomCall, go, intro, openTitle, closeOverlay, reset(rehber) { el.defterN.textContent = '0'; lastSec = -1; lastLvl = -1; panelSig = ''; dockSig = ''; hl = new Set(); all = false; if (allBtn) allBtn.classList.remove('on'); if (rehber !== undefined) coachStart(rehber); el.toasts.querySelectorAll('.toast').forEach(t => t.remove()); bubbles.forEach(b => b.el.remove()); bubbles.length = 0; go('genel'); roomTabs(); } };
}
