/* NÖBET — etkileşimli rehber.
   Işık oyunu: ekran kararır, dokunulacak tek şey aydınlık kalır; Hasan tek satır söyler. Her adım gerçek durum değişimiyle biter
   (W.view, DOM ya da W.dispatch); ilk vakanın ilk dakikalarından ameliyatın sonuna kadar gerçek işler yapılır.
   Kural: hiçbir adım tanı, ilaç ya da doz söylemez; yalnızca bölümü gösterir. Bu dosya hata verirse oyun etkilenmez. */
import { drawPortrait } from './portraits.js';

const KEY_DONE = 'nobet.rehber2', KEY_OLD = 'nobet.rehber', KEY_TIP = 'nobet.ipucu.', KEY_NEW = 'nobet.yeni.';
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* depolama yok */ } }
};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const vis = e => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
const byText = (sel, re, root) => $$(sel, root).find(e => re.test(e.textContent.trim()) && vis(e)) || null;
const tab = id => $('#stations button[data-id="' + id + '"]');
const stationOn = id => { const b = tab(id), p = $('#panel'); return !!b && b.classList.contains('on') && !!p && !p.hidden; };
/* Panel içi hedefler (data-act) ve panel sekmeleri (data-tab) */
const inPanel = a => { const e = $('#panel [data-act="' + a + '"]'); return vis(e) ? e : null; };
const tabBtn = id => { const e = $('#panel .tab[data-tab="' + id + '"]'); return vis(e) ? e : null; };
const tabOn = id => !$('#panel .tab') || !!$('#panel .tab.on[data-tab="' + id + '"]');
const tiles = () => { const e = $('#panel .tiles'); return vis(e) ? e : null; };
/* O sekmede değilse sekme düğmesi, sekmedeyse find() */
const inTab = (id, find) => (tabOn(id) ? find() : null) || tabBtn(id) || find() || $('#panel .body');
/* İlaç arabası: seç, doz, ver — duruma göre bir sonraki dokunuş */
const drugTarget = () => {
  if (!stationOn('araba')) return { el: tab('araba'), kind: 'tab', n: 0 };
  if (!$('#panel .dose')) return { el: inTab('ilac', tiles), kind: 'item', n: 1 };
  const go = inPanel('ver');
  if (go && go.disabled) return { el: $('#panel .dose .chips') || go, kind: 'item', n: 2 };
  return { el: go || $('#panel .dose'), kind: 'item', n: 3 };
};
/* Belirli bir ilacı gösterir (ör. antibiyotik) */
const drugPick = id => () => {
  if (!stationOn('araba')) return { el: tab('araba'), kind: 'tab', n: 0 };
  if (!$('#panel .dose')) return { el: inTab('ilac', () => inPanel('ilac:' + id) || tiles()), kind: 'item', n: 1 };
  const go = inPanel('ver');
  if (go && go.disabled) return { el: $('#panel .dose .chips') || go, kind: 'item', n: 2 };
  return { el: go || $('#panel .dose'), kind: 'item', n: 3 };
};
const ovOpen = () => !!$('#overlay:not([hidden])') && !$('#overlay .title');
const ovClose = () => $('#overlay:not([hidden]) .bar button') || null;
const reach = (id, find) => !stationOn(id) ? { el: tab(id), kind: 'tab' } : { el: find() || $('#panel .body') || $('#panel'), kind: 'item' };
const pct = x => x == null ? '--' : Math.round(x <= 1.5 ? x * 100 : x);
/* Arayüz, vakanın eklediği düğmelere bir kez <em>yeni</em> koyar (.tile içinde) */
const NEW_SEL = '#panel .tile';
const keyOf = t => t.getAttribute('data-act');
const newTag = seen => $$(NEW_SEL).find(t => t.querySelector('em') && vis(t) && !seen.has(keyOf(t))) || null;

const HAND = '<svg viewBox="0 0 44 52" width="44" height="52" aria-hidden="true"><path d="M8 10a6 6 0 0 1 12 0v16h2v-5a4 4 0 0 1 8 0v5h1v-3a4 4 0 0 1 8 0v12c0 8-5 14-13 14h-6c-6 0-10-3-13-8l-6-9a4 4 0 0 1 6-5l3 3z" fill="#fff6dd" stroke="#1d1a12" stroke-width="2" stroke-linejoin="round"/></svg>';

/* ---------------- Adımlar ---------------- */
/* g: nokta grubu · pause: bekleyen adımda zaman donar · watch: izleme (dokunma yok) · info: kart + Devam
   target(m,v) → Element | {el, kind}; text: dize ya da (hedef,m,v) → dize; done(m,v): gerçek durum; hook/hookDone(c): W.dispatch izleyicisi */
const hizBtn = s => () => $('#speed [data-s="' + s + '"]');
const FULL = [
  { g: 0, id: 'selam', info: true, pause: true, text: 'Hocam, ben Hasan. İlk vakada yanınızdayım.' },
  { g: 1, id: 'monitor', pause: true, ov: true,
    done: m => { if (ovOpen()) m.opened = true; return !!m.opened && !ovOpen(); },
    target: () => ovOpen() ? ovClose() : $('#mini'),
    text: () => ovOpen() ? 'Nabız, SpO₂, tansiyon burada. Kapatın.' : 'Bu monitör. Dokunun.' },
  { g: 2, id: 'dosya', pause: true, ov: true,
    done: m => { if (ovOpen()) m.opened = true; return !!m.opened && !ovOpen(); },
    target: () => ovOpen() ? ovClose() : { el: $('#dock [data-act="open:dosya"]'), kind: 'item' },
    text: () => ovOpen() ? 'Hastanın dosyası. Okuyup kapatın.' : 'Önce dosya. Dokunun.' },
  { g: 2, id: 'hasta', pause: true, target: () => tab('hasta'), text: 'Şimdi hasta. Dokunun.', done: () => stationOn('hasta') },
  { g: 2, id: 'muayene', pause: true, hookDone: c => c.type === 'muayene', done: (m, v) => v.airway !== 'none',
    target: () => reach('hasta', () => inTab('muayene', () => inPanel('muayene:sor'))),
    text: t => t.kind === 'tab' ? 'Hasta paneline geçin.' : 'Hastayla konuşun.' },
  { g: 3, id: 'oksijen', pause: true, done: (m, v) => v.airway !== 'none',
    target: () => reach('hasta', () => inTab('hav', () => inPanel('maske'))),
    text: t => t.kind === 'tab' ? 'Hasta paneline geçin.' : 'Önce maske ve oksijen.' },
  { g: 3, id: 'oksIzle', watch: true, noNext: true, boost: 4, maxMs: 120000, target: () => $('#mini'), text: 'Oksijen yükseliyor. Monitöre bakın.',
    done: (m, v) => v.etO2 != null && v.etO2 >= 0.8, live: v => 'EtO₂ %' + pct(v.etO2) + '  ·  SpO₂ %' + pct(v.spo2) },
  { g: 4, id: 'ilac', pause: true, hookDone: c => c.type === 'ilac',
    done: (m, v) => !v.conscious || m.gave,
    target: drugTarget,
    text: t => ['İlaç arabasını açın.', 'İndüksiyon ilacını seçin.', 'Dozu seçin.', 'Şimdi “Ver”e dokunun.'][t.n] },
  /* İlk ilaçtan sonra oyuncu serbest: istediği kadar ilaç verir, hazır olunca kendisi geçer (rehber ilaç seçimine karışmaz) */
  { g: 4, id: 'etki', watch: true, noTimeout: true, nextAfter: 70000, target: () => app0().gevVar && app0().gevVar() ? $('#mini') : $('#panel .dose') || $('#panel .tiles') || tab('araba'),
    text: () => app0().gevVar && app0().gevVar() ? 'Gevşetici bir dakikada etki eder. Bekleyin.' : 'Etki gecikir. Gereken diğer ilaçları verin.',
    done: (m, v) => v.airway === 'ett' || v.airway === 'lma' || (!v.conscious && !!app0().gevHazir && app0().gevHazir(v)), live: v => 'Bilinç: ' + (v.conscious ? 'açık' : 'kapalı') + '  ·  SpO₂ %' + pct(v.spo2) },
  { g: 5, id: 'havayolu', pause: true, hook: c => c.type === 'entube' || c.type === 'lma', work: 'Hasan yapıyor…',
    done: (m, v) => v.airway === 'ett' || v.airway === 'lma',
    target: () => reach('hasta', () => inTab('hav', () => inPanel('entube:video') || tiles())),
    text: t => t.kind === 'tab' ? 'Hasta paneline dönün.' : 'Havayolunu güvenceye alın.' },
  { g: 5, id: 'dinle', pause: true, hookDone: c => c.type === 'muayene' && c.kind === 'dinle', done: (m, v) => v.airway === 'none' || v.mode === 'vent',
    target: () => { const d = $('#dock [data-act="muayene:dinle"]'); return vis(d) ? { el: d, kind: 'item' } : reach('hasta', () => inTab('muayene', () => inPanel('muayene:dinle'))); },
    text: t => t.kind === 'tab' ? 'Hasta paneline dönün.' : 'Tüp yerinde mi? Dinleyin.' },
  { g: 6, id: 'vent', pause: true, done: (m, v) => v.mode === 'vent' || v.airway === 'none',
    target: () => reach('cihaz', () => inTab('solunum', () => inPanel('mod:vent'))),
    text: t => t.kind === 'tab' ? 'Şimdi anestezi cihazı.' : 'Ventilatörü açın.' },
  { g: 6, id: 'gaz', pause: true, done: (m, v) => v.dial > 0,
    target: () => reach('cihaz', () => inTab('gaz', dialRow)),
    text: t => t.kind === 'tab' ? 'Anestezi cihazına dönün.' : 'Anestezik gazı açın.' },
  { g: 7, id: 'abx', pause: true, hookDone: c => c.type === 'ilac' && c.id === 'sefazolin',
    done: (m, v) => { const w = app0().world; return !!m.gave || v.phase !== 'bekliyor' || (w && w.flags.sefT != null); },
    target: drugPick('sefazolin'),
    text: t => ['Kesiden önce antibiyotik. İlaç arabası.', 'Sefazolini seçin.', 'Dozu seçin.', 'Şimdi “Ver”e dokunun.'][t.n] },
  { g: 7, id: 'cerrah', pause: true, hookDone: c => c.type === 'cerrah' && c.soz === 'basla',
    done: (m, v) => v.phase !== 'bekliyor',
    target: () => reach('ekip', () => inTab('cerrah', () => inPanel('cerrah:basla'))),
    text: t => t.kind === 'tab' ? 'Ekip: cerrahla konuşun.' : 'Cerraha “Başlayın” deyin.' },
  { g: 7, id: 'izle', watch: true, boost: 4, maxMs: 15000, target: () => $('#mini'), text: 'Ameliyat başladı. Monitörü izleyin.',
    done: (m, v) => v.phase === 'bitti', live: v => 'Nabız ' + (v.hr == null ? '--' : v.hr) + '  ·  SpO₂ %' + pct(v.spo2) },
  { g: 8, id: 'hizli', target: hizBtn(4), text: 'Zamanı buradan hızlandırın.', done: () => app0().userSpeed === 4, live: v => 'Saat ' + v.clock },
  /* Ameliyatın sonu: her adım yalnızca geçerliyse görünür */
  { g: 9, id: 'bekle', watch: true, noTimeout: true, noNext: true, quietAfter: 9000, target: hizBtn(10), text: 'Ameliyat bitene dek izleyin. Hızlandırabilirsiniz.',
    done: (m, v) => v.phase === 'bitti' || !!v.ended, live: v => 'Saat ' + v.clock },
  { g: 9, id: 'gazKapat', pause: true, done: (m, v) => !(v.dial > 0) || v.airway === 'none',
    target: () => reach('cihaz', () => inTab('gaz', () => inPanel('dial:0'))),
    text: t => t.kind === 'tab' ? 'Ameliyat bitti. Anestezi cihazı.' : 'Anestezik gazı kapatın.' },
  { g: 9, id: 'tof', pause: true, hookDone: c => c.type === 'muayene' && c.kind === 'tof',
    done: (m, v) => { const w = app0().world, n = w && w.p && w.p.nmb; return !!v.conscious || v.airway === 'none' || !!(n && n.t1 > 0.9); },
    target: () => { const d = $('#dock [data-act="muayene:tof"]'); return vis(d) ? { el: d, kind: 'item' } : reach('hasta', () => inTab('muayene', () => inPanel('muayene:tof'))); },
    text: t => t.kind === 'tab' ? 'Hasta paneline geçin.' : 'Kas gücü döndü mü? TOF ile bakın.' },
  { g: 9, id: 'geri', pause: true, hookDone: c => c.type === 'ilac' && inGroup(c.id, 'Geri döndürme'),
    done: (m, v) => { const w = app0().world, n = w && w.p && w.p.nmb; return !!v.conscious || (n && n.t1 > 0.9); },
    target: drugPick('sugammadex'),
    text: t => ['Gevşemeyi geri döndürün. İlaç arabası.', 'Gevşemeyi geri döndürün.', 'Dozu seçin.', 'Şimdi “Ver”e dokunun.'][t.n] },
  { g: 9, id: 'uyan', watch: true, noTimeout: true, noNext: true, boost: 10, done: (m, v) => !!v.conscious || v.airway === 'none', target: () => $('#mini'),
    text: 'Uyanması birkaç dakika sürer. İzleyin.', live: v => 'Bilinç: ' + (v.conscious ? 'açık' : 'kapalı') },
  { g: 9, id: 'ekstube', pause: true, hook: c => c.type === 'ekstube', work: 'Hasan yapıyor…', done: (m, v) => v.airway === 'none',
    target: () => reach('hasta', () => inTab('hav', () => inPanel('ekstube'))),
    text: t => t.kind === 'tab' ? 'Hasta paneline geçin.' : 'Hasta uyandı. Aracı çıkarın.' },
  { g: 9, id: 'kapat', pause: true, hookDone: c => c.type === 'bitir', done: (m, v) => !!v.ended,
    target: () => reach('evrak', () => inTab('bitir', tiles)),
    text: t => t.kind === 'tab' ? 'Vakayı kapatın. Evrak masası.' : 'Hastanın yerini seçin; vaka kapanır.' }
];
/* Sonraki vakalar: yalnızca yeni olan şeyler (arayüz "yeni" etiketi koyar) */
const NEWSTEP = {
  g: 1, id: 'yeni', watch: true, noBlock: true, maxMs: 60000, label: 'Tamam',
  /* yeni etiketli bir düğme görünene dek yalnızca bekler; görününce halka ve el onu gösterir */
  done: (m, S) => !!m.key && S.seenNew.has(m.key),
  target: (m, v, S) => { const t = newTag(S.seenNew); if (t) m.key = keyOf(t); return t; },
  text: t => t && t.el ? 'Bu vakada yeni: dokunun.' : 'Panellerde “yeni” etiketlilere bakın.'
};
const MINI = [
  { g: 0, id: 'yeniKart', info: true, pause: true, text: 'Bu vakada yeni araçlar var.', label: 'Tamam' },
  NEWSTEP, NEWSTEP
];
const dialRow = () => { const e = $('#panel [data-act^="dial:"]'); return e && vis(e.parentElement) ? e.parentElement : null; };
function inGroup(id, grup) { try { const d = window.AN.world.catalog.find(x => x.id === id); return !!d && d.grup === grup; } catch (e) { return false; } }
let APP = null; const app0 = () => APP;

/* ---------------- İpuçları (tek seferlik) ---------------- */
const TIPS = [
  { id: 'alarm', when: v => (APP.uiAlarm ? APP.uiAlarm(v) : v.alarmLvl) >= 2, text: 'Alarm. Öneri burada.', target: () => $('#dock .d.pri') || $('#dock [data-act="open:muayene"]') || $('#mini') },
  { id: 'oda', when: () => APP.rooms.some((r, i) => i !== APP.active && r.started && r.rang), text: 'Yeni çağrı. Oda sekmesine dokunun.',
    target: () => $('#rooms:not([hidden]) button.ring') || $('#rooms:not([hidden]) button') },
  { id: 'lab', when: (v, S) => ((APP.world.results || []).length > S.labBase), text: 'Sonuç geldi. Evrak’a bakın.', target: () => tab('evrak') }
];

export function createTutorial(app) {
  APP = app;
  const W = window.AN.world;
  const S = { on: false, walk: false, steps: [], i: -1, step: null, m: null, err: 0, lock: false, paused: false, working: false, relaxed: false, suppressed: false,
    enterAt: 0, lastProg: 0, textSig: '', missingAt: 0, hookHit: false, workAt: 0, boost: null, tip: null, tipAt: 0, labBase: 0, rooms: null, seenNew: new Set(),
    confirm: 0, caseId: null, el: null, sig: '' };
  let root = null, E = {}, timer = 0, wrapped = null, orig = null, styled = false;

  /* ----- DOM ----- */
  function ensureStyle() {
    if (styled) return; styled = true;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/tutorial.css', import.meta.url).href; document.head.append(l);
  }
  function ensureDom() {
    if (root) return;
    ensureStyle();
    root = document.createElement('div'); root.id = 'tut'; root.hidden = true;
    root.innerHTML =
      '<svg class="tut-dim" width="100%" height="100%" aria-hidden="true"><defs><filter id="tutBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<mask id="tutMask"><rect width="100%" height="100%" fill="#fff"/><rect class="tut-hole" fill="#000" rx="16" filter="url(#tutBlur)"/></mask></defs>' +
      '<rect width="100%" height="100%" fill="rgba(2,9,13,.36)" mask="url(#tutMask)"/></svg>' +
      '<i class="tut-bl t"></i><i class="tut-bl b"></i><i class="tut-bl l"></i><i class="tut-bl r"></i>' +
      '<div class="tut-ring"><u></u></div>' +
      '<div class="tut-hand"><div class="tut-bob"><span class="tut-tap"></span><div class="tut-fing">' + HAND + '</div></div></div>' +
      '<div class="tut-card" role="status" aria-live="polite"><canvas class="tut-port" width="96" height="96"></canvas>' +
      '<div class="tut-main"><b class="tut-who">Hasan</b><p class="tut-line"></p><div class="tut-live" hidden></div>' +
      '<div class="tut-acts"><button class="tut-next" hidden>Devam</button><button class="tut-atla" hidden>Atla</button><button class="tut-skip">Geç</button></div></div>' +
      '<div class="tut-dots"></div></div>';
    document.body.append(root);
    const q = s => $(s, root);
    E = { dim: q('.tut-dim'), hole: q('.tut-hole'), bl: $$('.tut-bl', root), ring: q('.tut-ring'), hand: q('.tut-hand'), card: q('.tut-card'),
      line: q('.tut-line'), live: q('.tut-live'), next: q('.tut-next'), atla: q('.tut-atla'), skip: q('.tut-skip'), dots: q('.tut-dots'), port: q('.tut-port') };
    try { drawPortrait(E.port, 'hasan'); } catch (e) { /* portre yoksa boş kalır */ }
    E.bl.forEach(b => b.addEventListener('pointerdown', () => { nudge(); if (app.buzz) app.buzz(10); }));
    document.addEventListener('pointerdown', e => {   /* p53: oyuncu hedef dışına dokundu: adım gevşer (zaman akar, karartma kalkar), halka yerinde kalır */
      if (!S.on || !S.walk || !S.step || S.relaxed || !S.el || root.hidden) return;
      if (E.card.contains(e.target) || S.el.contains(e.target)) return;
      S.relaxed = true; S.sig = '';
    }, true);
    E.next.addEventListener('click', () => { if (S.step) { S.nextHit = true; } });
    E.atla.addEventListener('click', () => advance(false));
    E.skip.addEventListener('click', () => {
      if (S.tip) { endTip(); return; }
      if (S.confirm > performance.now()) { endWalk(true); return; }
      S.confirm = performance.now() + 3000; E.skip.textContent = 'Rehberi bitir?'; E.skip.classList.add('ask');
      setTimeout(() => { E.skip.textContent = 'Geç'; E.skip.classList.remove('ask'); }, 3000);
    });
    E.card.addEventListener('pointerdown', () => { if (S.tip) endTip(); });
  }
  function nudge() { E.ring.classList.remove('nudge'); void E.ring.offsetWidth; E.ring.classList.add('nudge'); }
  function popCard() { E.card.classList.remove('pop'); void E.card.offsetWidth; E.card.classList.add('pop'); }

  /* ----- Işık ve kart yerleşimi ----- */
  const ov = (a, b, m) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;
  function placeCard(r) {   /* kart küçük ve kenarda durur: sahnenin ortası (hasta, uçan yazılar, konuşmalar) açık kalır */
    const c = E.card, Wd = innerWidth, Ht = innerHeight;
    const p = $('#panel'), pr = p && !p.hidden ? p.getBoundingClientRect() : null, dk = $('#dock'), dr = dk && !dk.hidden ? dk.getBoundingClientRect() : null, tp = $('#topRight'), tr = tp ? tp.getBoundingClientRect() : null;
    const vt = $('#vit'), vr = vt && vt.offsetWidth ? vt.getBoundingClientRect() : null;
    const kac = ['#vit', '#mini', '#now .nc.stage', '#alert'].map(q => { const e = $(q); return e && !e.hidden && e.offsetWidth ? e.getBoundingClientRect() : null; }).filter(Boolean);   /* değerler, rehber satırı ve acil bandı örtülmez */
    let sol = (vr ? vr.right : 240) + 10; if (r && r.top < 90 && r.left < sol && r.right > sol - 30) sol = r.right + 12;   /* hedef monitörse kart halkanın sağından başlar */
    const kab = [...document.querySelectorAll('.bubble')].map(e => e.getBoundingClientRect()).filter(b => b.width > 2);   /* konuşma balonları örtülmez */
    const sag = Math.min(tr ? tr.left : Wd, pr ? pr.left : Wd) - 10;   /* üst orta boşluk: monitör ile saat arasında */
    const olc = wd => { c.style.width = wd + 'px'; return c.offsetHeight; };
    const bos = sag - sol, wU = bos >= 190 ? Math.round(Math.min(300, bos)) : 0, cw = Math.round(Math.min(280, Wd - 16)), ch = olc(cw), hU = wU ? olc(wU) : 0;   /* p61: üst boşluk 190 pikselden darsa orası aday değil */
    const dt = dr ? dr.top : Ht - 60, ortaX = Math.max(sol, Math.min(sag - cw, (sol + sag - cw) / 2));
    const cands = [[Wd - cw - 8, 58, cw, ch], [ortaX, dt - ch - 8, cw, ch], [Math.max(8, sag - cw), dt - ch - 8, cw, ch], [8, dt - ch - 8, cw, ch], [(Wd - cw) / 2, Ht - ch - 6, cw, ch], [8, 6, cw, ch]];
    if (wU) cands.unshift([sol + (bos - wU) / 2, 6, wU, hU]);
    let best = null;
    for (let lvl = 0; lvl < 3 && !best; lvl++) {
      for (const [x, y, kw, kh] of cands) {
        const cr = { left: x, top: y, right: x + kw, bottom: y + kh };
        if (x < 0 || y < 0 || cr.right > Wd || cr.bottom > Ht) continue;
        if (ovOpen() && y < Ht / 2) continue;
        if (r && ov(cr, r, 10)) continue;
        if (pr && lvl === 0 && ov(cr, pr, 0)) continue;
        if (dr && lvl < 2 && ov(cr, dr, 4)) continue;
        if (lvl < 2 && kac.some(k => !(r && ov(r, k, 0)) && ov(cr, k, 2))) continue;
        if (tr && lvl < 2 && ov(cr, tr, 4)) continue;
        if (lvl < 2 && kab.some(k => ov(cr, k, 4))) continue;
        best = [x, y, kw, kh]; break;
      }
    }
    if (!best) best = cands.find(([x, y, kw, kh]) => !r || !ov({ left: x, top: y, right: x + kw, bottom: y + kh }, r, 8)) || cands[cands.length > 6 ? 1 : 0];
    const sicra = S.cardW !== best[2]; S.cardW = best[2];   /* genişlik değişiyorsa kart kayarak değil doğrudan yerine geçer: geniş hâliyle eski yerinde görünmez */
    if (sicra) c.style.transition = 'none';
    c.style.width = best[2] + 'px';
    c.style.transform = 'translate(' + Math.round(best[0]) + 'px,' + Math.round(best[1]) + 'px)';
    if (sicra) { void c.offsetWidth; c.style.transition = ''; }
    const ts = $('#toasts'), tb = ts ? ts.getBoundingClientRect() : null, dogal = tb ? tb.top - (S.push || 0) : 0;   /* kart üstteyse bulgu kartları onun altından başlar */
    setPush(tb && best[1] < 20 && best[0] < tb.right && best[0] + best[2] > tb.left ? Math.max(0, Math.round(best[1] + best[3] + 6 - dogal)) : 0);
  }
  function setPush(px) { if (S.push === px) return; S.push = px; document.documentElement.style.setProperty('--tut-push', px + 'px'); }
  function setHole(x, y, w, h, dimOpacity) {
    E.hole.setAttribute('x', x); E.hole.setAttribute('y', y); E.hole.setAttribute('width', w); E.hole.setAttribute('height', h);
    E.dim.style.opacity = dimOpacity;
  }
  function blockers(on, x, y, w, h) {
    const Wd = innerWidth, Ht = innerHeight, set = (e, l, t, ww, hh) => { e.style.cssText = on ? 'left:' + l + 'px;top:' + t + 'px;width:' + Math.max(0, ww) + 'px;height:' + Math.max(0, hh) + 'px' : 'display:none'; };
    set(E.bl[0], 0, 0, Wd, y); set(E.bl[1], 0, y + h, Wd, Ht - y - h); set(E.bl[2], 0, y, x, h); set(E.bl[3], x + w, y, Wd - x - w, h);
  }
  /* t: {el, block, dimAll} */
  function aim(t) {
    const el = t.el, ok = vis(el);
    root.classList.toggle('noel', !ok);
    if (!ok) {
      setHole(0, 0, 0, 0, t.dimAll ? 0.6 : 0); blockers(!!t.dimAll, 0, 0, 0, 0);
      if (t.dimAll) { E.bl.forEach(b => { b.style.cssText = 'left:0;top:0;width:100%;height:100%'; }); }
      placeCard(null); S.el = null; S.sig = ''; return;
    }
    const r = el.getBoundingClientRect(), pad = 7;
    const x = Math.max(2, r.left - pad), y = Math.max(2, r.top - pad), w = Math.min(innerWidth - 2, r.right + pad) - x, h = Math.min(innerHeight - 2, r.bottom + pad) - y;
    const blk = t.block && !S.relaxed;
    const sig = [x, y, w, h, blk, S.relaxed, E.card.offsetHeight, Math.round(($('#topRight') || E.card).getBoundingClientRect().left), [...document.querySelectorAll('.bubble')].map(e => { const b = e.getBoundingClientRect(); return Math.round(b.left / 24) + ':' + Math.round(b.top / 24) + ':' + Math.round(b.width / 24); }).join('/')].map(v => typeof v === 'number' ? Math.round(v) : v).join();
    if (el !== S.el) {
      S.el = el; S.sig = '';
      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* eski tarayıcı */ }
      E.ring.classList.remove('in'); void E.ring.offsetWidth; E.ring.classList.add('in');
    }
    if (sig === S.sig) return;
    S.sig = sig;
    setHole(x, y, w, h, blk ? 1 : 0); blockers(false, x, y, w, h);   /* p53: hedef dışına dokunmak serbest; engel yalnız bilgi adımlarında */
    E.ring.style.cssText = 'width:' + w + 'px;height:' + h + 'px;transform:translate(' + x + 'px,' + y + 'px)';
    const big = r.height > 110 || r.width > 280; E.hand.classList.toggle('nohand', big);
    const asagi = r.top + r.height / 2 > innerHeight * 0.6, kenar = Math.min(10, r.height * 0.22);   /* parmak ucu hedefin kenarında: etiketi örtmez */
    const tx = r.left + r.width / 2, ty = big ? r.top + Math.min(r.height * 0.35, 70) : asagi ? r.top + kenar : r.bottom - kenar;
    E.hand.classList.toggle('dn', asagi);
    E.hand.style.transform = 'translate(' + Math.round(tx) + 'px,' + Math.round(ty) + 'px)';
    placeCard({ left: x, top: y, right: x + w, bottom: y + h });
  }

  /* ----- Adım yönetimi ----- */
  const view = () => W.view(app.world);
  function setDots() {
    const gs = [...new Set(S.steps.map(s => s.g))];
    E.dots.innerHTML = ''; E.dots.hidden = !S.walk || !!S.tip;
    gs.forEach(g => { const d = document.createElement('i'); d.dataset.g = g; E.dots.append(d); });
  }
  function paintDots() {
    if (!S.step) return;
    $$('i', E.dots).forEach(d => { const g = +d.dataset.g; d.className = g < S.step.g ? 'done' : g === S.step.g ? 'on' : ''; });
  }
  function setPause(b) {
    if (b === S.paused) return;
    S.paused = b; app.overlayPause = b;
  }
  function restoreSpeed() {
    if (S.boost != null) { if (app.userSpeed === S.boostTo && S.boost !== S.boostTo) app.setSpeed(S.boost); S.boost = null; }
  }
  function enter(i) {
    restoreSpeed();
    S.working = false; S.relaxed = false; S.hookHit = false; S.nextHit = false; S.missingAt = 0; S.textSig = ''; S.lock = false;
    for (; i < S.steps.length; i++) {
      const st = S.steps[i], m = {}, v = view();
      try { if (st.enter) st.enter(m, S); if (st.done && st.done(m, st.id === 'yeni' || st.id === 'yeniKart' ? S : v, v)) continue; } catch (e) { console.warn('rehber adımı', st.id, e); continue; }
      S.i = i; S.step = st; S.m = m; S.enterAt = S.lastProg = performance.now();
      if (st.boost && app.userSpeed < st.boost) { S.boost = app.userSpeed; S.boostTo = st.boost; app.setSpeed(st.boost); }
      E.next.textContent = st.label || 'Devam';
      paintDots(); popCard(); return;
    }
    endWalk(true);
  }
  function advance(flash) {
    if (S.lock) return;
    if (!flash) { enter(S.i + 1); return; }
    S.lock = true; setPause(false);
    root.classList.add('ok'); try { if (app.audio && app.audio.fx) app.audio.fx('ok'); } catch (e) { /* ses yok */ }
    setTimeout(() => { root.classList.remove('ok'); if (S.on && S.walk) enter(S.i + 1); }, 450);
  }
  function endWalk(markDone) {
    restoreSpeed(); setPause(false);
    S.walk = false; S.step = null; S.lock = false; root.classList.remove('ok');
    if (markDone) { ls.set(KEY_DONE, '1'); ls.set(KEY_OLD, 'bitti'); }
    if (S.caseId) ls.set(KEY_NEW + S.caseId, '1');
    unhook(); hideAll();
  }
  function hideAll() { if (root) { root.hidden = true; root.classList.remove('tip'); } setPush(0); }

  /* ----- W.dispatch izleyicisi ----- */
  function hook() {
    if (wrapped) return;
    orig = W.dispatch;
    wrapped = function (w, c) {
      const r = orig.apply(this, arguments);
      try { if (r && r.ok) onCmd(c); } catch (e) { /* izleyici asla oyunu bozmaz */ }
      return r;
    };
    W.dispatch = wrapped;
  }
  function unhook() { if (wrapped && W.dispatch === wrapped) W.dispatch = orig; wrapped = null; }
  function onCmd(c) {
    const st = S.step; if (!st || !S.walk || S.lock) return;
    S.lastProg = performance.now();
    if (st.hookDone && st.hookDone(c)) S.hookHit = true;
    else if (st.hook && st.hook(c)) { S.working = true; S.workAt = performance.now(); }
    if (st.id === 'ilac' && c.type === 'ilac') S.m.gave = true;
  }
  document.addEventListener('pointerdown', e => {
    if (!S.on) return;
    const tl = e.target.closest && e.target.closest(NEW_SEL); if (tl && keyOf(tl)) S.seenNew.add(keyOf(tl));
    if (S.tip && S.tip.el && S.tip.el.contains && S.tip.el.contains(e.target)) endTip();
  }, true);

  /* ----- İpucu ----- */
  function endTip() { S.tip = null; S.tipAt = performance.now(); if (!S.walk) hideAll(); else root.classList.remove('tip'); }
  function showTip(tp, t) {
    ls.set(KEY_TIP + tp.id, '1');
    S.tip = { id: tp.id, until: performance.now() + 7500, tp, el: t.el };
    root.hidden = false; root.classList.add('tip'); setDots(); E.line.textContent = tp.text; E.live.hidden = true; E.next.hidden = true; E.atla.hidden = true;
    S.el = null; aim({ el: t.el, block: false }); popCard();
  }
  function tipTick(v) {
    if (S.tip) {
      const t = S.tip.tp.target();
      if (performance.now() > S.tip.until || !vis(t)) { endTip(); return; }
      S.tip.el = t; aim({ el: t, block: false }); return;
    }
    if (S.walk || ovOpen() || performance.now() - S.tipAt < 4000) return;
    for (const tp of TIPS) {
      if (ls.get(KEY_TIP + tp.id)) continue;
      let hit = false; try { hit = tp.when(v, S); } catch (e) { /* koşul hatası */ }
      if (!hit) continue;
      const t = tp.target(); if (!vis(t)) continue;
      showTip(tp, { el: t }); return;
    }
  }

  /* ----- Ana döngü ----- */
  function tick() {
    if (!S.on) return;
    try { step(); S.err = 0; } catch (e) { console.warn('rehber', e); if (++S.err > 3) stop(); }
  }
  function step() {
    if (app.rooms !== S.rooms) { stop(); return; }
    if ($('#overlay .title')) { stop(); return; }
    const v = view(), now = performance.now();
    const dlg = $('#dialog'), say = dlg && !dlg.hidden;
    const crisis = (app.uiAlarm ? app.uiAlarm(v) : v.alarmLvl) >= 3 || v.arrest;
    S.suppressed = say || crisis;
    if (!S.walk && !S.tip) {
      if (!S.suppressed) tipTick(v);
      else if (root && !root.hidden) hideAll();
      return;
    }
    if (S.tip && !S.walk) { if (S.suppressed) { endTip(); return; } tipTick(v); return; }
    if (S.tip) endTip();
    if (!app.started) return;
    if (S.suppressed) { setPause(false); root.hidden = true; return; }
    if (!S.step) { enter(0); if (!S.step) return; }
    const st = S.step, m = S.m;
    root.hidden = false; root.classList.remove('tip');
    if (S.lock) return;
    /* tamamlandı mı */
    const dn = S.hookHit || (st.done && st.done(m, st.id === 'yeni' || st.id === 'yeniKart' ? S : v, v));
    if (dn) { if (st.info || st.watch) { advance(false); } else advance(true); return; }
    if (S.nextHit && (st.info || st.watch)) { advance(false); return; }
    /* uzun bekleyişte kart çekilir; adım bitince rehber geri gelir */
    if (st.quietAfter && now - S.enterAt > st.quietAfter) { setPause(false); root.hidden = true; return; }
    /* hedef ve metin */
    let t = st.target ? st.target(m, v, S) : null;
    if (t && t.nodeType) t = { el: t, kind: 'item' };
    let blockedByOverlay = false;
    if (ovOpen() && !st.ov) { const c = ovClose(); if (!c) { root.hidden = true; return; } t = { el: c, kind: 'item', over: true }; blockedByOverlay = true; }
    let text = blockedByOverlay ? 'Önce bunu kapatın.' : typeof st.text === 'function' ? st.text(t || {}, m, v) : st.text;
    if (!blockedByOverlay && t && t.el && t.el.classList && t.el.classList.contains('tab')) text = 'Önce “' + t.el.textContent.trim() + '” sekmesi.';
    if (S.working) {
      if (!v.busy && now - S.workAt > 2500) S.working = false; else text = st.work || '…';
    }
    if (text !== S.textSig) { S.textSig = text; S.lastProg = now; E.line.textContent = text; popCard(); }   /* p53: gevşeme adım boyunca sürer; yeni adımda enter() sıfırlar */
    const idle = now - S.lastProg;
    /* zorunlu bekleme ve gevşeme */
    const needsTap = !st.info && !st.watch;
    if (needsTap && idle > 20000 && !S.relaxed) { S.relaxed = true; S.sig = ''; }
    if (needsTap && idle > 60000) { advance(false); return; }
    if (st.info && idle > 45000) { advance(false); return; }
    if (st.watch && !st.noTimeout && now - S.enterAt > (st.maxMs || 30000)) { advance(false); return; }
    if (needsTap && t && !vis(t.el)) { if (!S.missingAt) S.missingAt = now; else if (now - S.missingAt > 4000) { advance(false); return; } } else S.missingAt = 0;
    /* zaman: yalnızca ilk dokunuşu bekleyen adımda donar */
    setPause(!!st.pause && !S.working && !S.relaxed && !blockedByOverlay && !st.watch);
    /* görünüm */
    const block = needsTap || st.info;
    if (t && t.el) aim({ el: t.el, block: needsTap && !st.noBlock && !S.working });
    else aim({ el: null, dimAll: !!st.info });
    root.classList.toggle('watch', !!st.watch); root.classList.toggle('working', S.working);
    E.next.hidden = !(st.info || (st.watch && !st.noNext && now - S.enterAt > (st.nextAfter || 3000)));
    E.atla.hidden = !(needsTap && idle > 12000);
    if (st.live) { const lv = st.live(v); if (lv !== E.live.textContent) { E.live.textContent = lv; E.live.classList.remove('flick'); void E.live.offsetWidth; E.live.classList.add('flick'); } E.live.hidden = false; } else E.live.hidden = true;
    if (!t || !t.el) placeCard(null);
  }

  /* ----- Dış API ----- */
  function stop() {
    if (timer) { clearInterval(timer); timer = 0; }
    if (S.walk) { restoreSpeed(); } else restoreSpeed();
    setPause(false); unhook(); S.on = false; S.walk = false; S.step = null; S.tip = null; hideAll();
  }
  function start(opts) {
    opts = opts || {};
    try {
      stop();
      const cases = app.cases ? app.cases() : [], id = opts.caseId || app.caseId || null;
      const first = !id || cases.indexOf(id) <= 0;
      const tipsLeft = TIPS.some(tp => !ls.get(KEY_TIP + tp.id));
      const walk = !!opts.walk && (first || !ls.get(KEY_NEW + id));
      if (!walk && !tipsLeft) return;
      ensureDom();
      S.on = true; S.walk = walk; S.caseId = first ? null : id; S.rooms = app.rooms; S.err = 0; S.lock = false; S.tip = null; S.tipAt = performance.now();
      S.seenNew = new Set(); S.labBase = (app.world.results || []).length; S.i = -1; S.step = null;
      S.steps = walk ? (first ? FULL : MINI) : [];
      setDots(); S.confirm = 0;
      if (walk) hook();
      timer = setInterval(tick, 120);
    } catch (e) { console.warn('Rehber başlatılamadı:', e); stop(); }
  }
  return { start, stop, get active() { return S.on; } };
}
