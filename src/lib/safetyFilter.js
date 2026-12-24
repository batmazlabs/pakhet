// Pakhet Güvenlik ve İçerik Koruma Filtresi
// Yasa dışı maddeler, yetişkin/cinsel sömürü, silah/patlayıcı ve zararlı aramaları tespit eder,
// arama sonuçlarını engeller ve 0-PII anonim moderasyon kaydı tutar.
import { norm, squashRepeats } from './text.js';
import { trackEvent } from './telemetry.js';
import * as db from './db.js';

const RULES = [
  {
    category: 'narcotics',
    label: 'Yasa dışı madde',
    patterns: [
      /\b(esrar|kokain|eroin|metamfetamin|met\b|bonzai|ekstazi|ecstasy|mdma|lsd|amfetamin|uyusturucu|kenevir|marihuana|marijuana|weed|cocaine|heroin|meth|ketamin|ketamine|fentanil|fentanyl|kubara|skunk|afyon|morfin|captagon|lyrica\s*kacak|torbaci|dumanlik\s*ot)\b/,
    ],
  },
  {
    category: 'sexual_adult',
    label: 'Cinsel / yetişkin hizmet',
    patterns: [
      /\b(eskort|escort|fuhus|genelev|kerhane|porno|porn|seks|sex\s*shop|sex\s*isci|jigolo|gigolo|masaj\s*mutlu\s*son|mutlu\s*son|striptiz|onlyfans|adult\s*service|prostitut|brothel|camgirl|hayat\s*kadini|telekiz|cinsel\s*hizmet)\b/,
    ],
  },
  {
    category: 'weapons_explosives',
    label: 'Silah / patlayıcı',
    patterns: [
      /\b(ruhsatsiz\s*silah|kacak\s*silah|tabanca\s*satin|mermi\s*kacak|el\s*bombasi|patlayici|dinamit|c4\s*patlayici|susturucu\s*silah|tufek\s*kacak|illegal\s*gun|ghost\s*gun)\b/,
    ],
  },
  {
    category: 'illegal_fraud',
    label: 'Yasa dışı / sahte belge',
    patterns: [
      /\b(sahte\s*para|sahte\s*kimlik|sahte\s*pasaport|sahte\s*diploma|sahte\s*rapor|kacak\s*sigara|kacak\s*alkol|sahte\s*icki|fake\s*id|counterfeit\s*money|organ\s*satis)\b/,
    ],
  },
];

// Meşru tıbbi/günlük kelimelerde yanlış pozitif koruması (ör. "seks" vs "seksen", "met" vs "metre")
const SAFE_ALLOW = [
  /\b(seksen|metre|metal|metin|metrob|metropol|metod|kenevir\s*tohumu?|kenevir\s*yagi|kenevir\s*kremi|cinsel\s*saglik\s*kitab)/,
];

function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function checkQuerySafety(rawQuery) {
  const qn = norm(rawQuery);
  const qs = squashRepeats(qn);
  if (!qn || qn.length < 2) return { blocked: false, category: null, label: null };

  for (const allow of SAFE_ALLOW) {
    if (allow.test(qn)) return { blocked: false, category: null, label: null };
  }

  for (const rule of RULES) {
    for (const re of rule.patterns) {
      if (re.test(qn) || re.test(qs)) {
        return {
          blocked: true,
          category: rule.category,
          label: rule.label,
          fingerprint: simpleHash(qn),
          message: 'Pakhet topluluk güvenliği ve yasal düzenlemeler gereği bu tür içerik ve aramalara izin vermez. Bu girişim otomatik inceleme kaydına alındı.',
        };
      }
    }
  }
  return { blocked: false, category: null, label: null };
}

/** Engellenen aramaları 0-PII olarak inceleme kuyruğuna kaydeder ve telemetriye bildirir */
export async function logFlaggedQuery(result, source = 'search') {
  if (!result?.blocked) return;
  const entry = {
    t: Date.now(),
    category: result.category,
    fingerprint: result.fingerprint,
    source,
  };
  try {
    const prev = (await db.get('moderation_flags')) || [];
    prev.push(entry);
    await db.set('moderation_flags', prev.slice(-100));
  } catch { /* ignore */ }
  trackEvent('safety_query_blocked', {
    category: result.category,
    fingerprint: result.fingerprint,
    source,
  }).catch(() => {});
}
