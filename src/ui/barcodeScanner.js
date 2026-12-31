// Pakhet 1 Saniyede Barkod Okut & Stok / Yeni Ürün Öğret (EAN-8 / EAN-13)
// - Desteklenen cihazlarda yerel BarcodeDetector API + arka kamera ile canlı tarama yapar.
// - Kamera izni olmayan veya masaüstü ortamlarda elle barkod girişi sorunsuz çalışır.
// - Önce yerel öğrenilmiş hafızaya, yoksa OpenFoodFacts / OpenBeautyFacts / OpenProductsFacts'e sorar.
// - İlk kez okutulan barkodda kullanıcı ürün adını girerek Master DB'ye öğretir (+25 XP keşif bonusu).
import { S, addEvent, customProductId, nearestMah, mahName } from '../lib/state.js';
import { lookupBarcodeLocal, recordDiscovery } from '../lib/learningEngine.js';
import { lookupBarcodeOnline } from '../lib/cloudSync.js';
import { catInfo } from '../data/catalog.js';
import { distance } from '../lib/geo.js';
import { esc, fmtDist } from '../lib/text.js';
import { $, $$, ic, openPage, toast, goBack } from './dom.js';
import { celebrate } from './forms.js';
import { placeLabel } from './views.js';

export function openBarcodeScanner(preselectedPlaceId = null) {
  let stream = null;
  let scanning = false;
  let rafId = null;

  const stopCam = () => {
    scanning = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
  };

  const pg = openPage('Barkod Okut · Hızlı Ekle', `
    <div class="card" style="text-align:center;padding:14px">
      <div id="bcCamWrap" style="position:relative;border-radius:14px;overflow:hidden;background:#1a1416;min-height:190px;display:flex;align-items:center;justify-content:center">
        <video id="bcVideo" playsinline muted style="width:100%;max-height:240px;object-fit:cover;display:none"></video>
        <div id="bcCamMsg" style="padding:18px;color:#FCF7F8;font-size:13.5px">
          <div style="font-size:32px;margin-bottom:6px">📷</div>
          Kamerayı barkoda tut veya aşağıdan barkod numarasını yaz.
          <div style="margin-top:10px"><button class="btn small primary" id="bcStartCam">Kamerayı Aç</button></div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:12px">
        <input id="bcManual" class="allow-copy" inputmode="numeric" maxlength="14" placeholder="Barkod no (ör. 8690504012345)" style="flex:1">
        <button class="btn primary" id="bcLookup">Bul</button>
      </div>
      <div class="hint" style="margin-top:6px">Raftaki ürünü 1 saniyede okut; katalogda yoksa ilk keşfeden olarak <b>+25 XP</b> kazan!</div>
    </div>
    <div id="bcResult"></div>
  `, { onClose: stopCam });

  const resBox = $('#bcResult', pg);

  const nearbyPlaces = () => {
    const [lat, lon] = S.pos ? [S.pos.lat, S.pos.lon] : S.center;
    return S.places
      .filter((p) => p.name && !S.closedPlaces.has(p.id))
      .map((p) => ({ p, d: distance(lat, lon, p.lat, p.lon) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 12);
  };

  const renderFound = (ean, item, isBrandNew) => {
    const near = nearbyPlaces();
    const selPlace = (preselectedPlaceId && S.placeById.get(preselectedPlaceId)) || near[0]?.p || null;
    resBox.innerHTML = `<div class="card" style="margin-top:12px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
        <span class="pill ${isBrandNew ? 'savior-pill' : 'lv3'}">${isBrandNew ? '✨ Yeni barkod · +25 XP' : '✓ Barkod tanındı'}</span>
        <small class="muted">#${esc(ean)}</small>
      </div>
      <div class="field">
        <label>Ürün adı</label>
        <input id="bcName" class="allow-copy" value="${esc(item?.name || '')}" placeholder="ör. Eti Cicibebe 400g veya Beko BM 4144">
      </div>
      <div class="field">
        <label>Hangi dükkandasın?</label>
        <select id="bcPlace">
          ${near.map(({ p, d }) => `<option value="${esc(p.id)}" ${selPlace?.id === p.id ? 'selected' : ''}>${esc(placeLabel(p))} (${fmtDist(d)})</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Rafta tahmini kaç adet var?</label>
        <div class="seg" id="bcStkSeg">
          ${[1, 3, 5, 10].map((n) => `<button type="button" data-bcstk="${n}" class="${n === 3 ? 'on' : ''}">${n === 10 ? '10+' : n}</button>`).join('')}
        </div>
      </div>
      <button class="btn primary block" id="bcSave" style="margin-top:12px">${ic('check')} Kaydet ve Pakhet’e Öğret</button>
    </div>`;
    let chosenStock = 3;
    $$('[data-bcstk]', resBox).forEach((b) => (b.onclick = () => {
      chosenStock = Number(b.dataset.bcstk);
      $$('[data-bcstk]', resBox).forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('#bcSave', resBox).onclick = async () => {
      const nm = $('#bcName', resBox).value.trim();
      const pidPlace = $('#bcPlace', resBox).value;
      if (nm.length < 2) return toast('Ürün adını yaz');
      if (!pidPlace) return toast('Yakında kayıtlı dükkan bulunamadı');
      const place = S.placeById.get(pidPlace);
      const productId = item?.id || `ean_${ean}` || customProductId(nm);
      recordDiscovery({ name: nm, productId, place, userId: 'me', barcode: ean });
      const r = await addEvent({
        type: 'confirm',
        placeId: pidPlace,
        productId,
        name: nm,
        stock: chosenStock,
        barcode: ean,
        note: `Barkod #${ean} ile doğrulandı`,
      });
      stopCam();
      goBack();
      celebrate(r);
      toast(`✅ ${nm} kaydedildi ve kütüphaneye öğretildi!`);
    };
  };

  const handleBarcode = async (raw) => {
    const ean = String(raw || '').replace(/\D/g, '');
    if (ean.length < 8) return toast('En az 8 haneli geçerli bir barkod gir');
    stopCam();
    resBox.innerHTML = `<div class="card muted" style="margin-top:12px;text-align:center">Barkod #${esc(ean)} sorgulanıyor…</div>`;
    const local = lookupBarcodeLocal(ean);
    if (local) return renderFound(ean, local, false);
    const online = await lookupBarcodeOnline(ean);
    if (online) return renderFound(ean, online, false);
    renderFound(ean, null, true);
  };

  $('#bcLookup', pg).onclick = () => handleBarcode($('#bcManual', pg).value);
  $('#bcManual', pg).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); handleBarcode($('#bcManual', pg).value); }
  });

  $('#bcStartCam', pg).onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Bu cihazda kamera erişimi yok, barkodu elle yazabilirsin.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = $('#bcVideo', pg);
      video.srcObject = stream;
      video.style.display = 'block';
      $('#bcCamMsg', pg).style.display = 'none';
      await video.play();
      if (!('BarcodeDetector' in window)) {
        toast('Kamera açık — otomatik barkod okuyucu desteklenmiyorsa numarayı aşağıya yazabilirsin.', '', 4000);
        return;
      }
      const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      scanning = true;
      const tick = async () => {
        if (!scanning) return;
        try {
          const codes = await detector.detect(video);
          if (codes?.length && codes[0].rawValue) {
            $('#bcManual', pg).value = codes[0].rawValue;
            handleBarcode(codes[0].rawValue);
            return;
          }
        } catch { /* ignore frame error */ }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      toast('Kamera izni verilmedi — barkodu elle girebilirsin.');
    }
  };
}
