/* NÖBET — hasta modeli: farmakokinetik, gaz değişimi, dolaşım, nöromüsküler blok, volatil alımı.
   Saf mantık: DOM yok, saat yok, Math.random yok. Durum düz veridir (JSON’a yazılabilir). Klinik sabitler data.js’ten gelir. */
(function (root) {
  'use strict';
  var AN = root.AN = root.AN || {};
  var U = AN.util, D = AN.data, PK = AN.pk;
  var S = AN.sim = {};

  var IV_DRUGS = ['propofol', 'remifentanil', 'fentanyl', 'rocuronium', 'sugammadex', 'succinylcholine', 'ketamine'];
  var DT = 1 / 60; /* bir adım = 1 saniye, dakika cinsinden */

  /* ---------- Hasta oluşturma ---------- */
  /* spec: { sex 'E'|'K', age, kg, cm, hr0, map0, hb, temp, shunt, compliance, resistance, hypovolemiaL, sens:{hyp,opioid,nmb,cv}, betaBlocked, ... } */
  S.createPatient = function (spec) {
    var p = {
      id: spec.id || 'h', sex: spec.sex, age: spec.age, kg: spec.kg, cm: spec.cm, t: 0
    };
    var bmi = spec.kg / Math.pow(spec.cm / 100, 2);
    var pbw = D.body.pbw(spec.sex, spec.cm);
    var metabolicKg = spec.kg > pbw ? pbw + 0.4 * (spec.kg - pbw) : spec.kg; /* obezde VO2 gerçek ağırlıkla doğrusal artmaz */
    var ebv = D.body.bloodVolumePerKg[spec.sex] * Math.min(spec.kg, pbw * 1.3) / 1000;
    p.d = {
      bmi: bmi, pbw: pbw, lbm: D.body.lbmJames(spec.sex, spec.kg, spec.cm),
      ebv: ebv,
      vo2: D.resp.vo2PerKg * metabolicKg,
      frcAwake: D.resp.frcPerKgIbw * pbw / 1000 * D.resp.frcObesity(bmi),
      vd: D.resp.deadSpacePerKg * pbw,
      co0: (spec.co0 != null) ? spec.co0 : 0.075 * Math.min(spec.kg, pbw * 1.25) * (spec.age > 65 ? 0.88 : 1),
      macFactor: D.volatile.ageFactor(spec.age),
      locCe50: D.pd.locCe50.at(spec.age)
    };
    var sens = spec.sens || {};
    p.tr = {
      hr0: spec.hr0 || 72, map0: spec.map0 || 90, temp0: spec.temp || 36.8,
      shunt0: spec.shunt != null ? spec.shunt : D.resp.shuntAwake,
      comp0: spec.compliance || D.resp.complianceNormal, res0: spec.resistance || D.resp.resistanceNormal,
      sensHyp: sens.hyp || 1, sensOpioid: sens.opioid || 1, sensNmb: sens.nmb || 1,
      sensCv: sens.cv != null ? sens.cv : (spec.age >= 75 ? D.hemo.sensCvAge[75] : spec.age >= 65 ? D.hemo.sensCvAge[65] : 1),
      betaBlocked: !!spec.betaBlocked, sympReserve: spec.sympReserve != null ? spec.sympReserve : 1, baro: spec.baro != null ? spec.baro : (spec.age >= 70 ? 0.7 : 1)
    };
    p.pkp = {}; p.pk = {}; p.inf = {};
    IV_DRUGS.forEach(function (k) {
      p.pkp[k] = D.pk[k].params(p); p.pk[k] = PK.newState();
      p.inf[k] = { rate: 0, tci: null, given: 0 };
    });
    p.bolusQ = [];
    p.cont = { noradrenaline: 0 }; p.contEff = { noradrenaline: 0 };
    p.vaso = [];
    p.vol = { agent: 'sevo', dial: 0, fgf: 6, fi: 0, fa: 0, vrg: 0, mus: 0, fat: 0, usedMl: 0 };
    p.resp = {
      airway: 'none', maskSeal: 0, mode: 'spont', oesophageal: false, endobronchial: false,
      vent: { vt: Math.round(7 * pbw / 10) * 10, rr: 12, peep: D.resp.peepDefault, ie: 2 },
      fio2: 0.21, fao2: 0, fetO2: 0, paco2: 40, etco2: 36, sao2: 0.97, spo2: 0.97, pao2: 95,
      va: 0, mv: 0, rrNow: 14, vtNow: 0, apneaSec: 0, breathing: true, anesthetised: false
    };
    p.resp.fao2 = 0.21 - (p.d.vo2 / 1000) / Math.max(3, 0.06 * pbw);   /* oda havasında kararlı alveol O2 kesri */
    p.cv = { hr: p.tr.hr0, map: p.tr.map0, co: p.d.co0, vol: ebv - (spec.hypovolemiaL || 0), hbMass: (spec.hb || (spec.sex === 'K' ? 13 : 14.5)) * ebv * 10, rhythm: 'sinus', arrest: false, cpr: false, lowSec: 0 };
    p.cv.fluidExtra = 0;
    p.resp.sv = Math.max(0.3, 0.97 - (p.d.vo2 / p.d.co0) / (13.4 * S.hb(p)));   /* karışık venöz doygunluk, istirahat kararlı durumu */
    p.nmb = { t1: 1, tofr: 1, count: 4, ptc: 15, neo: null, strength: 1 };
    p.temp = { core: p.tr.temp0, warming: false, anesthMin: 0 };
    p.cns = { bis: 97, conscious: true, hyp: 0, pNoResp: 0, volMac: 0, remiEq: 0 };
    p.stim = 0;          /* 0..1, vaka akışı belirler */
    p.mod = S.neutralMod();
    p.lab = { lactate: 1.0, hco3Base: 24, k: 4.1, glucose: 100 };
    p.metrics = { mapBelow65: 0, mapBelow55: 0, spo2Below90: 0, spo2Below80: 0, minSpo2: 1, minMap: 999, bisOver60Paralysed: 0, moved: 0, hypothermicMin: 0, etco2Over50: 0 };
    p.trend = [];
    return p;
  };

  /* Koşulların (krizlerin) fizyolojiye etkisi bu tek nesne üzerinden gelir; koşul motoru her adımda yeniden hesaplar. */
  S.neutralMod = function () {
    return { svr: 1, ino: 1, hrAdd: 0, shuntAdd: 0, resMul: 1, compMul: 1, vo2Mul: 1, vco2Mul: 1, tempPerMin: 0, bleedMlMin: 0, leakMlMin: 0,
             patency: 1, deadSpaceAdd: 0, etGradAdd: 0, lactatePerMin: 0, kAdd: 0, rhythm: null, preloadMul: 1, frcMul: 1 };
  };

  /* ---------- İlaç verme ---------- */
  /* overSec: şırınga pistonunun itilme süresi. Hız, plazma tepe değerini ve dolayısıyla hemodinamik cevabı model üzerinden değiştirir. */
  S.bolus = function (p, drug, amount, overSec) {
    if (!p.pk[drug]) throw new Error('Bilinmeyen ilaç: ' + drug);
    var sec = Math.max(1, overSec || 5);
    p.bolusQ.push({ drug: drug, left: amount, perSec: amount / sec });
    p.inf[drug].given += amount;
  };
  S.setInfusion = function (p, drug, ratePerMin) { p.inf[drug].tci = null; p.inf[drug].rate = Math.max(0, ratePerMin); };
  S.setTci = function (p, drug, target, mode) {
    p.inf[drug].tci = target > 0 ? { target: target, mode: mode || 'effect', nextAt: 0, maxRate: drug === 'propofol' ? 200 : 300 } : null;
    if (!(target > 0)) p.inf[drug].rate = 0;
  };
  S.vasoBolus = function (p, drug, amount) {
    var same = p.vaso.filter(function (v) { return v.drug === drug; }).length;
    p.vaso.push({ drug: drug, rel: amount / D.vaso[drug].ref, t0: p.t, n: same });
  };
  /* Bolus vazoaktif ilacın o anki toplam etki düzeyi (vasoEffects içindeki size·on·off terimi); ilaç yoksa 0 */
  /* Bolus büyüklüğü: referans dozun 2 katına kadar üs yasası, üstünde logaritmik doygunluk (1 mg adrenalin 50 µg'ın 20 katı etki yapmaz). Kalibrasyon. */
  function doseSize(rel) { return rel <= 2 ? Math.pow(rel, 0.75) : Math.pow(2, 0.75) + 0.25 * Math.log(rel / 2); }
  S.vasoLevel = function (p, drug) {
    var d = D.vaso[drug], sum = 0, i;
    if (!d) return 0;
    for (i = 0; i < p.vaso.length; i++) {
      var v = p.vaso[i];
      if (v.drug !== drug) continue;
      var el = (p.t - v.t0) / 60;
      sum += doseSize(v.rel) * (d.tachyphylaxis ? Math.pow(d.tachyphylaxis, v.n) : 1) * (1 - Math.exp(-el / (d.onsetMin / 2.5))) * Math.pow(0.5, el / d.halfMin);
    }
    return sum;
  };
  S.giveFluid = function (p, ml, kind) {
    if (kind === 'es') { p.cv.vol += 0.30; p.cv.hbMass += 58; }           /* bir ünite eritrosit süspansiyonu: ~300 mL, ~58 g Hb */
    else if (kind === 'tdp') { p.cv.vol += 0.25; }
    else { p.cv.fluidExtra += ml / 1000; }                                 /* kristaloid: damar içinde kalan kısım zamanla azalır */
  };
  S.neostigmine = function (p, mg) {
    var n = p.nmb.neo, add = mg / p.kg;
    /* Etki sürerken ikinci doz: başlangıç saati korunur (tavan etkisi vardır), yoksa blok bir an için yeniden derinleşirdi */
    if (n && (p.t - n.t0) / 60 < D.pd.nmb.neoOnsetMin + 20) { n.mgKg = Math.min(0.07, n.mgKg + add); return; }
    /* Pencere dışı tekrar doz: yeni dozun etkisi sıfırdan kurulur ama önceki dozların seyri korunur; kayma hepsinin en büyüğüdür,
       yani tekrar doz etkiyi hiçbir aralıkta düşüremez. Toplam doz 0,07 mg/kg'ı geçemez. */
    if (n) { var prev = (n.prev || []).concat([{ mgKg: n.mgKg, t0: n.t0 }]); p.nmb.neo = { mgKg: Math.min(0.07, n.mgKg + add), t0: p.t, prev: prev.slice(-3) }; return; }
    p.nmb.neo = { mgKg: add, t0: p.t };
  };
  /* Bir neostigmin dozunun o anki etki oranı (0..1): doz kesri × başlangıç × sönme */
  function neoFrac(nn, t) {
    var n = D.pd.nmb, el = (t - nn.t0) / 60;
    return Math.min(1, nn.mgKg / n.neoFullDoseMgKg) * (1 - Math.exp(-el / (n.neoOnsetMin / 3))) * Math.exp(-Math.max(0, el - n.neoOnsetMin) / (n.neoDurationMin / Math.LN2 / 1.6));
  }

  /* ---------- Bir saniyelik adım ---------- */
  S.step = function (p) {
    p.t += 1;
    stepDrugs(p);
    stepCns(p);
    stepNmb(p);
    stepVentilation(p);
    stepVolatile(p);
    stepGas(p);
    stepCv(p);
    stepSlow(p);
    stepMetrics(p);
    if (p.t % 15 === 0) pushTrend(p);
    return p;
  };

  function stepDrugs(p) {
    var i, k, add = {};
    for (i = p.bolusQ.length - 1; i >= 0; i--) {
      var b = p.bolusQ[i], give = Math.min(b.left, b.perSec);
      add[b.drug] = (add[b.drug] || 0) + give; b.left -= give;
      if (b.left <= 1e-9) p.bolusQ.splice(i, 1);
    }
    for (i = 0; i < IV_DRUGS.length; i++) {
      k = IV_DRUGS[i];
      var inf = p.inf[k], st = p.pk[k], par = p.pkp[k];
      if (inf.tci) {
        if (p.t >= inf.tci.nextAt) {
          var tgt = inf.tci.target;
          inf.rate = PK.tciRate(st, par, tgt, inf.tci.mode, 10 / 60, inf.tci.maxRate);
          inf.tci.nextAt = p.t + 10;
        }
      }
      var rate = inf.rate + (add[k] || 0) * 60;
      if (inf.rate > 0) inf.given += inf.rate * DT;
      if (rate > 0 || st.a1 > 1e-9 || st.a2 > 1e-9 || st.a3 > 1e-9 || st.ce > 1e-9) PK.step(st, par, rate, DT);
    }
    /* Sugammadeks: plazmada serbest roküronyumu 1:1 molar bağlar */
    var roc = p.pk.rocuronium, sug = p.pk.sugammadex, n = D.pd.nmb;
    if (sug.a1 > 1e-9 && roc.a1 > 1e-12) {
      var molRoc = roc.a1 / n.mwRoc, molSug = sug.a1 / n.mwSug, bind = Math.min(molRoc, molSug);
      roc.a1 -= bind * n.mwRoc; sug.a1 -= bind * n.mwSug;
    }
    if (sug.a1 > 1e-6 && roc.ce > roc.a1 / p.pkp.rocuronium.V1) {
      /* Plazmada serbest sugammadeks varken etki yerinden çıkış hızlanır (kalibrasyon: etiket süreleri) */
      roc.ce -= (n.washoutBoost - 1) * p.pkp.rocuronium.ke0 * (roc.ce - roc.a1 / p.pkp.rocuronium.V1) * DT;
      if (roc.ce < 0) roc.ce = 0;
    }
    /* Sürekli vazopresör: doku etkisine birinci derece yaklaşım */
    p.contEff.noradrenaline = U.approach(p.contEff.noradrenaline, p.cont.noradrenaline, DT, D.vaso.noradrenaline.halfMin / Math.LN2);
  }

  function stepCns(p) {
    var c = p.cns, pd = D.pd;
    var remiEq = (p.pk.remifentanil.ce + pd.opioidToRemi.fentanyl * p.pk.fentanyl.ce) * p.tr.sensOpioid;
    var mac = D.volatile.agents[p.vol.agent].mac40 * p.d.macFactor;
    var volMac = p.vol.vrg / mac;
    var prop = p.pk.propofol.ce * p.tr.sensHyp;
    var uB = (prop + volMac * pd.volatileEquiv.bisPropPerMac * p.tr.sensHyp) / pd.bis.c50Prop + remiEq / pd.bis.c50Remi;
    var ug = Math.pow(Math.max(0, uB), pd.bis.gamma);
    c.bis = pd.bis.e0 * (1 - ug / (1 + ug));
    var uT = ((prop + volMac * pd.volatileEquiv.tolPropPerMac) / pd.tol.c50Prop) * (1 + remiEq / pd.tol.c50Remi);
    var tg = Math.pow(Math.max(0, uT), pd.tol.gamma);
    c.pNoResp = tg / (1 + tg);
    /* Bilinç: propofol Ce / yaşa göre Ce50 + volatil / MAC-uyanık; opioid küçük katkı yapar. Histerezisli eşik. */
    c.hyp = prop / p.d.locCe50 + volMac / pd.volatileEquiv.macAwake + 0.04 * remiEq + p.pk.ketamine.ce / pd.ketamine.locCe;   /* ketamin BIS’e girmez */
    if (c.conscious && c.hyp >= 1.0) c.conscious = false;
    else if (!c.conscious && c.hyp < 0.85) c.conscious = true;
    c.volMac = volMac; c.remiEq = remiEq;
    p.resp.anesthetised = !c.conscious;
  }

  function stepNmb(p) {
    var n = D.pd.nmb, m = p.nmb;
    var ce = p.pk.rocuronium.ce * p.tr.sensNmb, shift = 1;
    if (m.neo) {
      var frac = neoFrac(m.neo, p.t), pv = m.neo.prev || [], pi;
      for (pi = 0; pi < pv.length; pi++) frac = Math.max(frac, neoFrac(pv[pi], p.t));
      shift = 1 + (n.neoMaxShift - 1) * frac;
    }
    var t1 = 1 - U.hill(ce, n.ce50T1 * shift, n.gammaT1);
    var tofr = 1 - U.hill(ce, n.ce50Tofr * shift, n.gammaTofr);
    var sux = U.hill(p.pk.succinylcholine.ce, n.sux.ce50, n.sux.gamma);
    t1 *= (1 - sux);                                     /* depolarizan blokta sönme yoktur: TOF oranı korunur */
    m.t1 = t1; m.tofr = t1 < 0.05 ? 0 : Math.min(1, tofr);
    m.count = t1 < 0.05 ? 0 : t1 < 0.12 ? 1 : t1 < 0.19 ? 2 : t1 < 0.26 ? 3 : 4;
    var r = ce / (n.ce50T1 * shift), rAppear = Math.pow(19, 1 / n.gammaT1);   /* T1 %5 olduğu oran */
    var rSpan = Math.pow(66, 1 / n.gammaT1) - rAppear;                         /* PTC 15 → 0: T1 %5’ten %1,5’e (kabul; PTC 1-2, T1 geri dönüşünden ~6-8 dk önce olur — ders kitabı düzeyinde, kaynak açılmadı) */
    m.ptc = m.count > 0 ? 15 : Math.max(0, Math.min(15, Math.round(15 * (1 - (r - rAppear) / rSpan))));
    if (sux > 0.9) m.ptc = 0;
    m.strength = Math.pow(Math.max(0, t1), 0.6);
  }

  function stepVentilation(p) {
    var r = p.resp, c = p.cns, mod = p.mod;
    var vdEff = p.d.vd + mod.deadSpaceAdd + (r.airway === 'ett' ? -40 : r.airway === 'mask' ? 60 : 0);
    var patency = mod.patency;
    /* Kendiliğinden solunum dürtüsü: opioid ve hipnotik baskılar, CO2 uyarır, kas gücü sınırlar */
    var drive = 1 / (1 + Math.pow(c.remiEq / 1.6, 1.8));
    var hypProp = p.pk.propofol.ce * p.tr.sensHyp + c.volMac * 4.0;
    drive *= 1 / (1 + Math.pow(hypProp / 5.2, 3));
    drive *= U.clamp(1 + 0.04 * (r.paco2 - 40), 0.6, 2.2);
    drive *= p.nmb.strength;
    var ketShare = c.hyp > 0 ? Math.min(1, p.pk.ketamine.ce / D.pd.ketamine.locCe / c.hyp) : 0;   /* ketamin havayolu tonusunu ve refleksleri büyük ölçüde korur */
    var natural = !c.conscious && r.airway === 'none' ? 1 - 0.65 * (1 - ketShare) : 1;      /* bilinçsiz ve desteksiz havayolu kısmen tıkanır */
    var mv = 0, vt = 0, rr = 0;
    if (p.cv.arrest) drive = 0;
    if (r.mode === 'vent' && (r.airway === 'ett' || r.airway === 'lma') && !r.oesophageal) {
      vt = r.vent.vt * patency * (r.airway === 'lma' ? 0.93 : 1); rr = r.vent.rr;
    } else if (r.mode === 'manual' && r.airway !== 'none' && !r.oesophageal) {
      var seal = r.airway === 'mask' ? r.maskSeal : 1;
      vt = 450 * seal * patency; rr = 12;
    } else if (drive > 0.12 && !r.oesophageal) {
      rr = U.clamp(14 * Math.pow(drive, 0.45) * (c.remiEq > 1 ? 1 / (1 + 0.18 * c.remiEq) : 1), 3, 30);
      vt = U.clamp(7 * p.d.pbw * Math.pow(drive, 0.55), 0, 9 * p.d.pbw) * patency * natural * (c.remiEq > 1 ? 1 + 0.06 * Math.min(4, c.remiEq) : 1);
    }
    mv = vt * rr / 1000;
    var ppv = (r.mode === 'vent' || r.mode === 'manual') && r.airway !== 'none';
    var va = Math.max(0, (vt * (ppv ? 1 - D.resp.alvDeadSpacePpv : 1) - vdEff)) * rr / 1000;
    r.vtNow = vt; r.rrNow = rr; r.mv = mv; r.va = va;
    r.breathing = va > 0.3;
    r.apneaSec = r.breathing ? 0 : r.apneaSec + 1;
  }

  function stepVolatile(p) {
    var v = p.vol, r = p.resp, ag = D.volatile.agents[v.agent], T = D.volatile.tissues;
    var connected = r.airway !== 'none' && (r.airway !== 'mask' || r.maskSeal > 0.5) && !r.oesophageal;
    var co = p.cv.co, lam = ag.bloodGas;
    var frc = currentFrc(p);
    var pv = T.vrg.flowFrac * v.vrg + T.mus.flowFrac * v.mus + T.fat.flowFrac * v.fat;
    var uptake = lam * co * (v.fa - pv);                      /* L/dk × % */
    if (connected) {
      v.fi += (v.fgf * (v.dial - v.fi) - r.va * (v.fi - v.fa)) / D.volatile.circuitL * DT;
      v.usedMl += v.fgf * (v.dial / 100) * 1000 / ag.vaporPerMl * DT;
    } else {
      v.fi += (v.fgf * (v.dial - v.fi)) / D.volatile.circuitL * DT;
    }
    var insp = connected ? v.fi : 0;
    v.fa += (r.va * (insp - v.fa) - uptake) / frc * DT;
    if (v.fa < 0) v.fa = 0; if (v.fi < 0) v.fi = 0;
    var pa = v.fa;                                            /* arter kısmi basıncı ≈ alveol */
    v.vrg += co * T.vrg.flowFrac * (pa - v.vrg) / (T.vrg.volPerKg * p.kg * ag.brain) * DT;
    v.mus += co * T.mus.flowFrac * (pa - v.mus) / (T.mus.volPerKg * p.kg * ag.muscle) * DT;
    v.fat += co * T.fat.flowFrac * (pa - v.fat) / (T.fat.volPerKg * p.kg * ag.fat) * DT;
  }

  function currentFrc(p) {
    var f = p.d.frcAwake * (p.mod.frcMul || 1);   /* frcMul: karın içi basınç gibi koşullar (FRC azalır) */
    if (p.resp.anesthetised || p.nmb.t1 < 0.5) f *= D.resp.frcAnesthesiaFactor;
    f += 0.012 * Math.max(0, p.resp.vent.peep - 5) * (p.resp.mode === 'vent' ? 1 : 0);
    return Math.max(0.6, f);
  }

  function stepGas(p) {
    var r = p.resp, R = D.resp, mod = p.mod;
    var frc = currentFrc(p);
    var vo2 = p.d.vo2 * mod.vo2Mul * (r.anesthetised ? R.anesthesiaVo2Factor : 1) * (1 - 0.07 * Math.max(0, 37 - p.temp.core)) / 1000; /* L/dk */
    var vco2 = p.d.vo2 * R.rq * mod.vco2Mul * (r.anesthetised ? R.anesthesiaVo2Factor : 1);                                           /* mL/dk */
    /* Solunan gaz: devreye bağlıysa ayarlanan FiO2, değilse oda havası */
    var connected = r.airway === 'ett' || r.airway === 'lma' || (r.airway === 'mask' && r.maskSeal > 0.3);
    var fi = connected ? (r.airway === 'mask' ? 0.21 + (r.fio2 - 0.21) * r.maskSeal : r.fio2) : 0.21;
    var perf = p.cv.arrest ? (p.cv.cpr ? 0.25 : 0) : 1;
    var shunt = U.clamp(p.tr.shunt0 + (r.anesthetised ? (R.shuntAnesthesia - R.shuntAwake) * (1 + Math.max(0, p.d.bmi - 30) * 0.06) : 0)
      - 0.004 * Math.max(0, r.vent.peep - 5) * (r.mode === 'vent' ? 1 : 0) + mod.shuntAdd + (r.endobronchial ? 0.28 : 0), 0.01, 0.75);
    r.shunt = shunt;
    var hb = S.hb(p);
    var cap = 13.4 * hb;                                                      /* mL O2 / L kan / doygunluk birimi */
    var q = p.cv.co;
    /* Alveolden kana O2 geçişi: akciğer kılcalı doygunluğu (sc) ile gelen venöz doygunluk (sv) farkı kadar.
       Apnede alveol boşalırken venöz havuz (sv) gecikmeyle desatüre olur; bu kan O2 deposu doygunluğun ani düşmesini engeller. */
    var sc = R.so2(r.fao2 * (R.patm - R.ph2o));
    var uptake = q * cap * (1 - shunt) * (sc - r.sv);                        /* mL/dk */
    r.fao2 += (r.va * (fi - r.fao2) - uptake / 1000) / frc * DT;
    r.fao2 = U.clamp(r.fao2, 0.02, 0.98);
    r.fetO2 = r.fao2;
    var pao2Alv = r.fao2 * (R.patm - R.ph2o);
    sc = R.so2(pao2Alv);
    var sa = (1 - shunt) * sc + shunt * r.sv;
    var qv = Math.max(0.3, q), svT = U.clamp(sa - (vo2 * 1000) / (qv * cap), 0, 1);   /* dokudan çıkan kanın doygunluğu */
    r.sv += (svT - r.sv) * Math.min(1, qv / (R.venousPoolFrac * p.d.ebv)) * DT;
    r.sao2 = U.clamp(sa, 0.05, 1);
    var wO = U.clamp((r.sao2 - 0.93) / 0.04, 0, 1);                          /* hipoksik bölgede PaO2 gösterilen doygunlukla tutarlı kalır */
    r.pao2 = (1 - wO) * S.po2FromSat(r.sao2, pao2Alv) + (wO > 0 ? wO * S.po2Arterial(hb, sc, pao2Alv, shunt, r.sv) : 0);
    r.spo2 = U.approach(r.spo2, r.sao2, 1, 18);                              /* parmak probu gecikmesi ~18 sn */
    /* CO2 */
    if (r.va < 0.3) {
      r.paco2 += (r.apneaSec <= 60 ? R.apneaCo2FirstMin : R.apneaCo2PerMin) * mod.vco2Mul * DT * (perf > 0 ? 1 : 0.2);
    } else {
      var target = vco2 * 0.863 / r.va;
      var d = (target - r.paco2) / 4.0 * DT;                                 /* vücut CO2 depoları: ~4 dk zaman sabiti */
      r.paco2 += Math.min(d, R.apneaCo2PerMin * mod.vco2Mul * DT * 1.5);
    }
    r.paco2 = U.clamp(r.paco2, 12, 140);
    var coFrac = U.clamp(p.cv.co / p.d.co0, 0, 1.2);
    var grad = 4 + mod.etGradAdd + (coFrac < 0.75 ? (0.75 - coFrac) * 45 : 0);
    r.etco2 = r.breathing ? Math.max(0, r.paco2 - grad) * (p.cv.arrest ? (p.cv.cpr ? 0.35 : 0.05) : 1) : 0;
  }

  /* Doygunluktan PO2 (Severinghaus eğrisinin sayısal tersi) */
  S.po2FromSat = function (sat, cap) {
    var lo = 1, hi = Math.max(60, cap || 600), i, mid;
    if (D.resp.so2(hi) <= sat) return hi;
    for (i = 0; i < 30; i++) { mid = (lo + hi) / 2; if (D.resp.so2(mid) > sat) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  };
  /* Arter PO2: şant karışımı O2 içeriğiyle (çözünmüş O2 dahil) hesaplanır. Yalnız doygunlukla karıştırmak yüksek FiO2'de PaO2'yi
     olduğundan çok düşük gösterir (FiO2 0,5'te ~100 mmHg); doygunluk ve SpO2 hesabı değişmez, bu yalnız kan gazındaki PaO2'dir. */
  S.po2Arterial = function (hb, sc, pA, shunt, sv) {
    var k = 1.34 * hb, pv = S.po2FromSat(Math.min(sv, 0.97), 100);
    var ca = (1 - shunt) * (k * sc + 0.003 * pA) + shunt * (k * sv + 0.003 * pv);
    var lo = 1, hi = Math.max(60, pA), i, mid;
    for (i = 0; i < 30; i++) { mid = (lo + hi) / 2; if (k * D.resp.so2(mid) + 0.003 * mid > ca) hi = mid; else lo = mid; }
    return (lo + hi) / 2;
  };
  S.hb = function (p) { return p.cv.hbMass / ((p.cv.vol + p.cv.fluidExtra * 0.9) * 10); };

  function vasoEffects(p) {
    var svr = 0, hr = 0, ino = 0, i;
    for (i = p.vaso.length - 1; i >= 0; i--) {
      var v = p.vaso[i], d = D.vaso[v.drug], el = (p.t - v.t0) / 60;
      var on = 1 - Math.exp(-el / (d.onsetMin / 2.5)), off = Math.pow(0.5, el / d.halfMin), e = on * off;
      var size = doseSize(v.rel) * (d.tachyphylaxis ? Math.pow(d.tachyphylaxis, v.n) : 1);
      if (el > d.halfMin * 7) { p.vaso.splice(i, 1); continue; }
      svr += d.svr * size * e; hr += d.hr * size * e; ino += d.ino * size * e;
    }
    var na = D.vaso.noradrenaline, x = p.contEff.noradrenaline, f = x / (x + na.c50);
    svr += na.svrMax * f; ino += na.inoMax * f; hr += na.hrMax * f;
    return { svr: svr, hr: hr, ino: ino };
  }

  function stepCv(p) {
    var H = D.hemo, cv = p.cv, c = p.cns, mod = p.mod, tr = p.tr;
    if (cv.arrest) {
      cv.co = cv.cpr ? p.d.co0 * 0.25 : 0; cv.map = U.approach(cv.map, cv.cpr ? 28 : 8, 1, 4); cv.hr = cv.cpr ? 100 : 0;
      return;
    }
    var prop = p.pk.propofol.ce * tr.sensHyp;
    var hillP = U.hill(prop, H.propC50, 2);
    var hillV = U.hill(c.volMac, H.volMac50, 1.6);
    var hillO = U.hill(c.remiEq, H.opioidHrC50, 1.4);
    var k = tr.sensCv;
    var ve = vasoEffects(p);
    /* Ketamin: sempatik rezerv hipovolemiyle tükenir; rezerv varken svr/nabız/kontraktilite artar, yoksa doğrudan depresyon baskın */
    var hillK = U.hill(p.pk.ketamine.ce, H.ketC50, 1.5);
    var defK = Math.max(0, (p.d.ebv - cv.vol - cv.fluidExtra) / p.d.ebv);
    var reserve = U.clamp(1 - defK / H.ketReserveDeficit, 0, 1) * tr.sympReserve;
    var ketSvr = 1 + H.ketSvr * hillK * reserve, ketHr = 1 + H.ketHr * hillK * reserve;
    var ketIno = Math.max(0.3, 1 + H.ketIno * hillK * reserve - H.ketDirectDepression * hillK * (1 - reserve));
    var svr = (1 - Math.min(0.75, H.propEmaxSvr * hillP * k)) * (1 - Math.min(0.7, H.volEmaxSvr * hillV * k)) * (1 - H.opioidSvrEmax * hillO) * mod.svr * (1 + ve.svr) * ketSvr;
    var ino = (1 - Math.min(0.6, H.propEmaxInotropy * hillP * k)) * (1 - 0.18 * hillV * k) * mod.ino * (1 + ve.ino) * ketIno;
    /* Ön yük: dolaşan hacim açığı */
    var volNow = cv.vol + cv.fluidExtra;
    var deficit = (p.d.ebv - volNow) / p.d.ebv;
    var preload = U.clamp(1 - 1.9 * Math.max(0, deficit) + 0.25 * Math.max(0, -deficit), 0.12, 1.12) * mod.preloadMul;
    if (p.resp.mode === 'vent') preload *= 1 - 0.006 * Math.max(0, p.resp.vent.peep - 5);
    /* Cerrahi uyarı: bastırılmamış kısmı sempatik yanıt doğurur */
    var stimEff = p.stim * (1 - c.pNoResp) * (c.conscious ? 1.15 : 1);
    /* Barorefleks: anestezi derinliğiyle körelir */
    var depth = U.clamp(1 - c.bis / 97, 0, 1);
    var baroStrength = H.baroGain * tr.baro * (1 - H.baroAnesthesiaBlunt * depth);
    var mapErr = (tr.map0 - cv.map) / tr.map0;
    var baro = U.clamp(baroStrength * mapErr, -0.25, 0.55);
    var hypoxicDrive = p.resp.sao2 < 0.85 ? (p.resp.sao2 > 0.6 ? 0.25 : -0.4) : 0;       /* önce taşikardi, derin hipokside bradikardi */
    var hrT = tr.hr0 * (1 - H.opioidHrEmax * hillO) * (1 + H.stimHrGain * stimEff) * (1 + (tr.betaBlocked ? 0.35 : 1) * baro) * (1 + ve.hr) * ketHr * (1 + hypoxicDrive) + mod.hrAdd;
    hrT = U.clamp(hrT, 18, 190);
    cv.hr = U.approach(cv.hr, hrT, 1, 9);
    var svTachy = cv.hr > 140 ? 1 - (cv.hr - 140) / 160 : 1;
    var coRel = Math.pow(cv.hr / tr.hr0, 0.55) * preload * ino * svTachy;
    if (cv.hr < 40) coRel *= cv.hr / 40;
    cv.co = Math.max(0.3, p.d.co0 * coRel);
    var veno = 1 + 0.5 * U.clamp(baro, 0, 0.5);                                          /* refleks vazokonstriksiyon */
    var mapT = tr.map0 * coRel * svr * veno * (1 + H.stimMapGain * stimEff);
    mapT = U.clamp(mapT, 12, 220);
    cv.map = U.approach(cv.map, mapT, 1, 14);
    /* Dolaşım durması: uzamış derin hipotansiyon veya derin hipoksi */
    if (cv.map < 28 || p.resp.sao2 < 0.45) cv.lowSec += 1; else cv.lowSec = Math.max(0, cv.lowSec - 2);
    if (cv.lowSec > 75) { cv.arrest = true; cv.rhythm = mod.rhythm || (p.resp.sao2 < 0.5 ? 'asystole' : 'pea'); }
    else cv.rhythm = mod.rhythm || 'sinus';
  }

  function stepSlow(p) {
    var cv = p.cv, mod = p.mod, T = D.temp;
    /* Kan kaybı ve sıvı */
    if (mod.bleedMlMin > 0) {
      var lossL = mod.bleedMlMin / 1000 * DT, frac = lossL / Math.max(0.5, cv.vol + cv.fluidExtra);
      cv.hbMass *= (1 - frac); cv.vol -= lossL * cv.vol / (cv.vol + cv.fluidExtra); cv.fluidExtra -= lossL * cv.fluidExtra / (cv.vol + cv.fluidExtra + 1e-9);
      p.metrics.bloodLossMl = (p.metrics.bloodLossMl || 0) + mod.bleedMlMin * DT;
    }
    cv.fluidExtra -= cv.fluidExtra * (1 / 45 + mod.leakMlMin / 1000) * DT * 0.75;       /* kristaloidin ~3/4’ü ~45 dk’da damar dışına çıkar */
    if (cv.fluidExtra < 0) cv.fluidExtra = 0;
    /* Sıcaklık */
    if (p.resp.anesthetised) {
      p.temp.anesthMin += DT;
      var redis = T.redistributionDrop / T.redistributionTauMin * Math.exp(-p.temp.anesthMin / T.redistributionTauMin);
      var lin = p.temp.warming ? -T.warmingPerHour / 60 : T.linearPerHour / 60;
      p.temp.core -= (redis * (p.temp.warming ? 0.6 : 1) + (p.temp.anesthMin > 20 ? lin : 0)) * DT;
    }
    p.temp.core += mod.tempPerMin * DT;
    p.temp.core = U.clamp(p.temp.core, 30, 43.5);
    /* Laktat: doku hipoperfüzyonu ve hipoksi artırır, düzelince karaciğer temizler */
    var hypo = cv.map < 55 ? (55 - cv.map) / 55 : 0, hypox = p.resp.sao2 < 0.8 ? (0.8 - p.resp.sao2) : 0;
    p.lab.lactate += ((hypo * 0.35 + hypox * 0.8 + mod.lactatePerMin) - (p.lab.lactate - 1) * 0.012) * DT;
    if (p.lab.lactate < 0.6) p.lab.lactate = 0.6;
  }

  function stepMetrics(p) {
    var m = p.metrics, cv = p.cv, r = p.resp;
    if (cv.map < 65) m.mapBelow65++; if (cv.map < 55) m.mapBelow55++;
    if (r.spo2 < 0.90) m.spo2Below90++; if (r.spo2 < 0.80) m.spo2Below80++;
    if (r.spo2 < m.minSpo2) m.minSpo2 = r.spo2; if (cv.map < m.minMap) m.minMap = cv.map;
    if (p.cns.bis > 60 && p.nmb.t1 < 0.25) m.bisOver60Paralysed++;
    if (p.cns.conscious && p.nmb.t1 < 0.25) m.awareParalysed = (m.awareParalysed || 0) + 1;
    if (p.temp.core < D.temp.hypothermia) m.hypothermicMin += DT;
    if (r.etco2 > 50) m.etco2Over50++;
  }

  function pushTrend(p) {
    p.trend.push([p.t, Math.round(p.cv.hr), Math.round(p.cv.map), Math.round(p.resp.spo2 * 100), Math.round(p.resp.etco2), Math.round(p.cns.bis), +p.temp.core.toFixed(1), +p.nmb.tofr.toFixed(2)]);
    if (p.trend.length > 1200) p.trend.shift();
  }

  /* ---------- Türetilmiş değerler ---------- */
  /* Sistolik/diyastolik: nabız basıncı atım hacmi ve damar sertliğiyle (yaş) büyür */
  S.pressures = function (p) {
    var map = p.cv.map, svRel = (p.cv.co / p.d.co0) / Math.max(0.3, p.cv.hr / p.tr.hr0);
    var pp = U.clamp((38 + Math.max(0, p.age - 40) * 0.45) * Math.pow(Math.max(0.1, svRel), 0.8) * (map / p.tr.map0 + 0.25) / 1.25, 4, 110);
    return { sys: map + pp * 2 / 3, dia: map - pp / 3, map: map };
  };
  /* Arter kan gazı: istenince hesaplanır */
  S.abg = function (p) {
    var hco3 = D.acidBase.hco3Normal - Math.max(0, p.lab.lactate - 1) + (p.lab.hco3Base - 24);
    var ph = D.acidBase.ph(hco3, p.resp.paco2);
    return { ph: ph, pco2: p.resp.paco2, po2: p.resp.pao2, hco3: hco3, be: (hco3 - 24.4) + 14.8 * (ph - 7.4) , lactate: p.lab.lactate, sao2: Math.max(p.resp.sao2, D.resp.so2(p.resp.pao2)), hb: S.hb(p), k: p.lab.k + p.mod.kAdd, glucose: p.lab.glucose };
  };
  /* Ventilatör basınçları (hacim kontrollü) */
  S.mechanics = function (p) {
    var r = p.resp, comp = p.tr.comp0 * p.mod.compMul * (r.endobronchial ? 0.6 : 1), res = p.tr.res0 * p.mod.resMul + (r.airway === 'ett' ? 3 : 0);
    var period = 60 / Math.max(1, r.vent.rr), ti = period / (1 + r.vent.ie);
    var flow = (r.vent.vt / 1000) / (ti * 0.85);
    var pplat = r.vent.peep + r.vent.vt / comp;
    return { comp: comp, res: res, pplat: pplat, ppeak: pplat + res * flow, period: period, ti: ti };
  };
  S.macNow = function (p) { return p.vol.fa / (D.volatile.agents[p.vol.agent].mac40 * p.d.macFactor); };

  if (typeof module !== 'undefined' && module.exports) module.exports = AN;
})(typeof window !== 'undefined' ? window : globalThis);
