// Pakhet Akıllı Av Panosu (Smart Hunt Planner)
//
// Bir çağrı açıldığında ("Rossmann Advent Calendar", "Beko BM 4144 bulaşık makinesi", "Klima bakır borusu"):
// 1) Daha önce "Burada yok" denmiş veya çağrı içinde elenmiş tüm dükkanları listeler (❌ Kontrol Edildi — Yok)
//    -> Başka avcılar boşuna aynı 3 dükkana tekrar gitmez!
// 2) Kalan dükkanlar içinden Model/Bayi Çözücü + Öğrenilmiş Ağırlıklar + Kardeş Seri Hafızası ile
//    en olası 6-8 hedef dükkanı olasılık yüzdesiyle sıralar (🎯 Avcı Önerileri — Buralarda Olabilir).
// 3) Yakından geçen avcılara proaktif hedef önerisi ("200m ilerideki şubede olabilir!") üretir.
import { S, absentInfo, customProductId } from './state.js';
import { search } from './search.js';
import { resolveModelQuery, evaluateStoreForModel } from './modelResolver.js';
import { getLearnedWeightBoost, findSeriesConfirmedPlaces, topicKeyFor } from './learningEngine.js';
import { catInfo } from '../data/catalog.js';
import { distance } from './geo.js';

/**
 * Bir çağrı için canlı Av Planı üretir:
 * - eliminated: kontrol edilip "yok" bulunan dükkanlar
 * - candidates: sıradaki en olası dükkanlar (olasılık %, rozet, sebep, mesafe)
 * - modelInfo: varsa çözülen model kodu / seri bilgisi
 */
export function buildHuntPlan(help, hunterFrom = null, { maxCandidates = 8 } = {}) {
  if (!help) return { eliminated: [], candidates: [], modelInfo: null };
  const origin = [help.lat, help.lon];
  const from = hunterFrom || origin;
  const pid = help.productId || customProductId(help.text);
  const modelInfo = resolveModelQuery(help.text);
  const topicKey = topicKeyFor(help.text, help.productId);
  const seriesPlaces = modelInfo?.seriesKey ? findSeriesConfirmedPlaces(modelInfo.seriesKey) : new Set();

  // 1) Elenen dükkanları topla: (a) çağrı içi helpCheckMiss, (b) yanlış çıkan cevaplar, (c) ürün için aktif absent kayıtları
  const elimMap = new Map();
  for (const m of help.misses || []) {
    const pl = S.placeById.get(m.placeId);
    if (!pl) continue;
    const prev = elimMap.get(pl.id);
    if (!prev || m.t > prev.t) {
      elimMap.set(pl.id, { place: pl, t: m.t, u: m.u, note: m.note || 'Kontrol edildi, stokta yok', source: 'hunt' });
    }
  }
  for (const a of help.answers || []) {
    if (a.status !== 'wrong') continue;
    const pl = S.placeById.get(a.placeId);
    if (!pl || elimMap.has(pl.id)) continue;
    elimMap.set(pl.id, { place: pl, t: a.t, u: a.u, note: 'Önerildi ama bulunamadı', source: 'wrong_answer' });
  }
  for (const pl of S.places) {
    if (elimMap.has(pl.id)) continue;
    const abs = (help.productId && absentInfo(pl.id, help.productId)) || absentInfo(pl.id, pid);
    if (abs) {
      elimMap.set(pl.id, { place: pl, t: abs.t, u: abs.mine ? 'me' : 'community', note: 'Daha önce burada yok bildirildi', source: 'absent' });
    }
  }

  // Zaten aktif (pending veya ok) cevap verilmiş dükkanları aday listesinden çıkar
  const answeredIds = new Set((help.answers || []).filter((a) => a.status !== 'wrong').map((a) => a.placeId));

  // 2) Arama motoru + Model/Bayi önceliklendirici ile en olası aday dükkanları çıkar
  const res = search(help.text, origin, { sort: 'onerilen', maxResults: 40 });
  const candMap = new Map();

  for (const r of res.results) {
    const pl = r.place;
    if (!pl || S.closedPlaces.has(pl.id) || elimMap.has(pl.id) || answeredIds.has(pl.id)) continue;
    const dCaller = distance(origin[0], origin[1], pl.lat, pl.lon);
    const dHunter = distance(from[0], from[1], pl.lat, pl.lon);
    const boost = getLearnedWeightBoost(topicKey, pl);
    const mEval = modelInfo
      ? evaluateStoreForModel(pl, modelInfo, { learnedBoost: boost, seriesConfirmed: seriesPlaces.has(pl.id) })
      : null;

    let prob;
    let badge;
    let reason;
    if (r.kind === 'offer') {
      prob = 95;
      badge = 'Teyitli kayıt';
      reason = 'Topluluk tarafından bu dükkanda görüldü';
    } else if (mEval) {
      prob = mEval.prob;
      badge = mEval.badge;
      reason = mEval.reason;
    } else {
      const base = r.tier >= 2.8 ? 86 : r.tier >= 2.5 ? 76 : r.tier >= 2 ? 62 : 48;
      prob = Math.min(92, Math.max(30, Math.round(base * Math.pow(boost, 0.7))));
      badge = r.tier >= 2.5 ? 'Zincir mağaza' : (catInfo(pl.cat)?.name || 'Dükkan');
      reason = r.inferReason || `${catInfo(pl.cat)?.name || 'Dükkan'} · stok kontrolüne değer`;
    }

    // Mesafe cezası hafif tutulur ki Yetkili Bayi / Özel Zincir 2-4 km ötedeyse bile öne çıksın
    const score = prob - Math.log(1 + dCaller / 1200) * 8;
    candMap.set(pl.id, { place: pl, prob, badge, reason, dCaller, dHunter, score });
  }

  // Model/Bayi kuralı olup haritada arama sonucu yakalayamadıysa doğrudan S.places taraması (ör. 25 km içindeki yetkili bayiler)
  if (modelInfo && candMap.size < maxCandidates) {
    for (const pl of S.places) {
      if (!pl.name || S.closedPlaces.has(pl.id) || elimMap.has(pl.id) || answeredIds.has(pl.id) || candMap.has(pl.id)) continue;
      const dCaller = distance(origin[0], origin[1], pl.lat, pl.lon);
      if (dCaller > 35000) continue;
      const boost = getLearnedWeightBoost(topicKey, pl);
      const mEval = evaluateStoreForModel(pl, modelInfo, { learnedBoost: boost, seriesConfirmed: seriesPlaces.has(pl.id) });
      if (!mEval) continue;
      const dHunter = distance(from[0], from[1], pl.lat, pl.lon);
      const score = mEval.prob - Math.log(1 + dCaller / 1200) * 8;
      candMap.set(pl.id, { place: pl, prob: mEval.prob, badge: mEval.badge, reason: mEval.reason, dCaller, dHunter, score });
    }
  }

  const candidates = [...candMap.values()]
    .sort((a, b) => b.score - a.score || a.dCaller - b.dCaller)
    .slice(0, maxCandidates);

  const eliminated = [...elimMap.values()].sort((a, b) => b.t - a.t);
  return { eliminated, candidates, modelInfo };
}

/**
 * Avcının şu an bulunduğu konuma yakın (varsayılan 350m) açık çağrı aday dükkanlarını bulur.
 * Arka plan / canlı avcı bildirimi için kullanılır: "200m ilerideki şubede 4 kişinin aradığı ürün olabilir!"
 */
export function getNearbyHuntTargets(lat, lon, maxDistM = 350) {
  const hits = [];
  for (const h of S.help.values()) {
    if (h.status !== 'open' || h.u === 'me') continue;
    if (distance(lat, lon, h.lat, h.lon) > 25000) continue;
    const plan = buildHuntPlan(h, [lat, lon], { maxCandidates: 6 });
    for (const c of plan.candidates) {
      if (c.dHunter <= maxDistM) {
        hits.push({ help: h, candidate: c });
        break;
      }
    }
  }
  return hits.sort((a, b) => a.candidate.dHunter - b.candidate.dHunter);
}
