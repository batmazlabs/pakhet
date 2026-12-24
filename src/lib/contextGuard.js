// Bağlamsal Doğrulama (RoutineLocationGuard / ArrivalGuard) ve Hayalet Tetikleme Koruması
// Birim testleriyle kilitlenen tüm kritik tetikleme ön koşulları buradadır.
import { distance } from './geo.js';
import { isInTurkey } from './tiles.js';

export const REVIEW_COOLDOWN_MS = 90 * 86400000; // 90 günde en fazla 1 kez
export const NEARBY_CALL_COOLDOWN_MS = 30 * 60 * 1000;
export const GLOBAL_NEARBY_COOLDOWN_MS = 8 * 60 * 1000;

/**
 * Varış bildirimi / AR tetiklemesi bağlamsal koruyucu:
 * - GPS doğruluğu çok kötüyse (> 120 m) yanlış varış tetiklemez.
 * - Kullanıcı zaten dükkanın içindeyken (startDist <= radiusM) "Yol tarifi" bastıysa
 *   anında sahte varış bildirimi üretmez.
 */
export function shouldTriggerArrival({ startPos = null, curPos, target, radiusM = 65, maxAccM = 120 } = {}) {
  if (!curPos || !target) return false;
  if (curPos.acc != null && curPos.acc > maxAccM) return false;
  const dNow = distance(curPos.lat, curPos.lon, target[0], target[1]);
  if (dNow > radiusM) return false;
  if (startPos) {
    const dStart = distance(startPos.lat, startPos.lon, target[0], target[1]);
    if (dStart <= radiusM) return false; // Zaten hedefteydi — hayalet varış üretme
  }
  return true;
}

/**
 * Yakındaki açık çağrı bildirimi bağlamsal koruyucu:
 * - GPS doğruluğu <= 80 m olmalı
 * - Mesafe <= 450 m olmalı
 * - Aynı çağrı için 30 dk, genel olarak 8 dk soğuma süresi korunmalı.
 */
export function shouldTriggerNearbyCall({ pos, call, now = Date.now(), lastCallNotifAt = 0, lastGlobalNotifAt = 0, radiusM = 450 } = {}) {
  if (!pos || !call || call.status !== 'open') return false;
  if (pos.acc != null && pos.acc > 80) return false;
  if (lastGlobalNotifAt && now - lastGlobalNotifAt < GLOBAL_NEARBY_COOLDOWN_MS) return false;
  if (lastCallNotifAt && now - lastCallNotifAt < NEARBY_CALL_COOLDOWN_MS) return false;
  const d = distance(pos.lat, pos.lon, call.lat, call.lon);
  return d <= radiusM;
}

/**
 * Sahte İlk Kurulum / Hayalet Tetikleme Koruması (Mağaza Puanlama — 90 Gün Kuralı):
 * - İlk kurulum anında veya gerçek katkı yokken ASLA tetiklenmez.
 * - En az 1 gerçek çağrı çözümü veya >= 3 gerçek kullanıcı katkısı gerektirir.
 * - En fazla 90 günde 1 kez gösterilir.
 */
export function canPromptStoreReview({ installedAt = 0, realEventsCount = 0, solvedCalls = 0, lastReviewPromptAt = 0, now = Date.now() } = {}) {
  if (realEventsCount < 1 && solvedCalls < 1) return false;
  const happyMoment = solvedCalls >= 1 || realEventsCount >= 3;
  if (!happyMoment) return false;
  if (installedAt && now - installedAt < 3 * 60 * 1000 && solvedCalls < 1) return false;
  if (lastReviewPromptAt && now - lastReviewPromptAt < REVIEW_COOLDOWN_MS) return false;
  return true;
}

/**
 * Sahte başarım / ilk kurulum kutlama koruması:
 * Gerçek kullanıcı olayı yoksa plaket/kutlama tetiklenmez.
 */
export function canCelebrateMilestone({ realEventsCount = 0, installedAt = 0, now = Date.now() } = {}) {
  if (realEventsCount < 1) return false;
  if (installedAt && now < installedAt) return false;
  return true;
}

/**
 * Konuma göre yerel para birimi ipucu (Türkiye dışındayken ₺/TL dayatmaz).
 */
export function localPricePlaceholder(lat, lon) {
  if (lat != null && lon != null && !isInTurkey(lat, lon)) return 'e.g. 12.50';
  return 'ör. 185 TL';
}
