// Merkezi Uygulama İçi Sürüm Kontrolü (batmazlabs.com/version.json)
// - 5 sn AbortController zaman aşımı + sessiz çevrimdışı fallback
// - Zorunlu güncelleme (minVersion) + 24 saat "Daha sonra" ertelemesi
// - QUIET_ROUTES (AR, navigasyon, karşılama ve açık formlarda asla bölmez)
import { APP_META, getPlatform, fetchWithTimeout, compareSemver } from './net.js';
import { S, saveSettings } from './state.js';
import { modal } from '../ui/dom.js';
import { t } from './i18n.js';

const SNOOZE_MS = 24 * 3600 * 1000;

export function isQuietRoute(App, pageCountFn) {
  if (App?.arOpen || App?.navActive) return true;
  if (!S.settings?.onboarded) return true;
  if (typeof pageCountFn === 'function' && pageCountFn() > 0) return true;
  return false;
}

export function evaluateVersionPayload(payload, currentVersion = APP_META.version, platform = getPlatform()) {
  const appBlock = payload?.pakhet || payload;
  const platBlock = appBlock?.[platform === 'ios' ? 'ios' : 'android'];
  if (!platBlock || !platBlock.latestVersion) return null;
  const hasUpdate = compareSemver(platBlock.latestVersion, currentVersion) > 0;
  const forced = Boolean(platBlock.minVersion && compareSemver(platBlock.minVersion, currentVersion) > 0);
  if (!hasUpdate && !forced) return null;
  return {
    latestVersion: platBlock.latestVersion,
    minVersion: platBlock.minVersion || currentVersion,
    forced,
    storeUrl: platBlock.storeUrl || (platform === 'ios' ? APP_META.appStoreUrl : APP_META.playStoreUrl),
    notes: platBlock.notes || {},
  };
}

export async function checkAppUpdate(App, pageCountFn) {
  if (isQuietRoute(App, pageCountFn)) return null;
  const snoozeUntil = Number(S.settings?.updateSnoozeUntil || 0);
  try {
    const res = await fetchWithTimeout(APP_META.versionUrl, { cache: 'no-cache' }, 5000);
    if (!res.ok) return null;
    const data = await res.json();
    const info = evaluateVersionPayload(data);
    if (!info) return null;
    if (!info.forced && Date.now() < snoozeUntil) return null;
    if (isQuietRoute(App, pageCountFn)) return null;

    const m = modal(`<div class="big">🚀</div>
      <h3>${info.forced ? t('update_forced_title') : t('update_title')}</h3>
      <p>${t('update_desc', { ver: info.latestVersion })}</p>
      <a class="btn primary block" href="${info.storeUrl}" target="_blank" rel="noopener">${t('update_now')}</a>
      ${info.forced ? '' : `<button type="button" class="btn ghost block" id="updLater" style="margin-top:8px">${t('update_later')}</button>`}`);
    const later = m.el.querySelector('#updLater');
    if (later) {
      later.onclick = async () => {
        await saveSettings({ updateSnoozeUntil: Date.now() + SNOOZE_MS });
        m.close();
      };
    }
    return info;
  } catch {
    return null; // Çevrimdışıysa sessizce geç
  }
}
