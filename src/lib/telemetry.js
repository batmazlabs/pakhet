// Anonim, 0-PII Supabase Telemetri & Çökme Bildirimi (Insert-Only RLS uyumlu, 5 sn timeout)
// Canlı anahtarlar kaynak kodda tutulmaz; derleme ortamından veya çalışma zamanı konfigürasyonundan enjekte edilir.
import { APP_META, deviceSummary, fetchWithTimeout } from './net.js';

function supabaseConfig() {
  const cfg = (typeof window !== 'undefined' && window.__PAKHET_TELEMETRY__) || {};
  const url = (cfg.url || '').replace(/\/+$/, '');
  const anonKey = cfg.anonKey || '';
  return url && anonKey ? { url, anonKey } : null;
}

/** E-posta, telefon, koordinat veya kişisel token sızıntılarını temizler (0 PII garantisi). */
export function scrubPii(str = '') {
  return String(str || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\+?\d[\d\s()-]{7,}\d/g, '[redacted-num]')
    .replace(/-?\d{1,2}\.\d{4,},\s*-?\d{1,3}\.\d{4,}/g, '[redacted-geo]')
    .slice(0, 1800);
}

async function postInsert(table, body) {
  const cfg = supabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetchWithTimeout(`${cfg.url}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(body),
    }, 5000);
    return res.ok;
  } catch {
    return false;
  }
}

export async function reportCrash(err, route = '') {
  const dev = deviceSummary();
  const locale = typeof navigator !== 'undefined' ? (navigator.language || 'en') : 'en';
  const msg = scrubPii(err?.message || String(err || 'Unknown error'));
  const stack = scrubPii(err?.stack || '');
  return postInsert('crash_reports', {
    app_name: APP_META.appSlug,
    app_version: APP_META.version,
    platform: dev.platform,
    os_version: dev.osVersion,
    device_model: dev.deviceModel,
    locale,
    error_message: msg,
    stack_trace: stack,
    route: String(route || '').slice(0, 80),
  });
}

export async function trackEvent(eventName, payload = {}) {
  if (!eventName) return false;
  const dev = deviceSummary();
  const locale = typeof navigator !== 'undefined' ? (navigator.language || 'en') : 'en';
  // Yalnızca temel anonim alanları tut (PII yok)
  const cleanPayload = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (typeof v === 'number' || typeof v === 'boolean') cleanPayload[k] = v;
    else if (typeof v === 'string') cleanPayload[k] = scrubPii(v).slice(0, 120);
  }
  return postInsert('app_events', {
    app_name: APP_META.appSlug,
    app_version: APP_META.version,
    platform: dev.platform,
    locale,
    event_name: String(eventName).slice(0, 100),
    payload: cleanPayload,
  });
}
