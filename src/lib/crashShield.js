// Batmaz Labs Çökme Kalkanı (Global ErrorBoundary & Recovery Overlay)
// Beklenmedik hatada bembeyaz ekran yerine "Verileriniz güvende — Yeniden dene" kurtarma katmanı gösterir
// ve anonim 0-PII çökme raporunu arka planda iletir.
import { reportCrash } from './telemetry.js';
import { t } from './i18n.js';

let installed = false;
let shown = false;

export function showCrashOverlay(err, route = '') {
  reportCrash(err, route).catch(() => {});
  if (shown || typeof document === 'undefined') return;
  shown = true;

  let el = document.getElementById('crashShield');
  if (!el) {
    el = document.createElement('div');
    el.id = 'crashShield';
    el.className = 'crash-shield';
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="crash-card">
    <img src="./icons/mascot-pakhet.png" alt="Pakhet" class="crash-masc" />
    <h2>${t('crash_title')}</h2>
    <p>${t('crash_desc')}</p>
    <div style="display:grid;gap:8px;margin-top:14px">
      <button type="button" class="btn primary block" id="csRetry">${t('crash_retry')}</button>
      <button type="button" class="btn ghost block" id="csDismiss">${t('crash_continue')}</button>
    </div>
  </div>`;
  el.querySelector('#csRetry').onclick = () => location.reload();
  el.querySelector('#csDismiss').onclick = () => {
    el.remove();
    shown = false;
  };
}

export function installCrashShield(getRoute = () => '') {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (ev) => {
    const err = ev.error || new Error(ev.message || 'Unhandled error');
    // Üçüncü parti harita karo veya ağ kesintisi uyarılarını fatal çökme sayma
    const msg = String(err?.message || ev.message || '');
    if (/ResizeObserver|Script error|Failed to fetch|NetworkError|AbortError|tile/i.test(msg)) return;
    console.error('[CrashShield]', err);
    showCrashOverlay(err, getRoute());
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const err = ev.reason instanceof Error ? ev.reason : new Error(String(ev.reason || 'Unhandled rejection'));
    const msg = String(err.message || '');
    if (/AbortError|Failed to fetch|NetworkError|NotAllowedError|Geolocation/i.test(msg)) {
      ev.preventDefault();
      return;
    }
    console.error('[CrashShield:promise]', err);
    reportCrash(err, getRoute()).catch(() => {});
  });
}
