// Pakhet haritası: vektör altlık (mapStyle.js), dükkan noktaları, gerçek kayıtlardan öne çıkanlar ve arama sonuçları
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { App } from '../app.js';
import { S, offerInfo, syncLiveAround, productOf, saveSettings, absentInfo } from '../lib/state.js';
import { catInfo, CATEGORIES } from '../data/catalog.js';
import { chainOf } from '../data/assortment.js';
import { vectorStyle, satelliteStyle } from './mapStyle.js';
import { $, esc, toast, ic, icons } from './dom.js';
import { setSheet } from './sheet.js';
import { fmtNum, norm } from '../lib/text.js';
import { t, getLang } from '../lib/i18n.js';

let resultMarkers = [];
let resultItems = [];
let resultOnClick = null;
let selectedPid = null;
let helpMarkers = [];
let extraMarkers = [];
let ambientMarkers = [];
let meMarker = null;
let styleOk = false;
let currentStyleMode = 'city';
let placesHidden = false;
let lastRouteCoords = null;
let suppressViewportUntil = 0;

const MODES = ['city', 'night', 'satellite'];
const MODE_NAME = { city: 'Gündüz haritası', night: 'Gece haritası', satellite: 'Uydu görünümü' };
const validMode = (m) => (MODES.includes(m) ? m : 'city');

function styleForMode(mode) {
  return mode === 'satellite' ? satelliteStyle() : vectorStyle(mode === 'night');
}

export function getMapStyleMode() {
  return currentStyleMode;
}

export function setMapStyleMode(mode) {
  const next = validMode(mode);
  if (currentStyleMode === next && App.map) return;
  currentStyleMode = next;
  saveSettings({ mapStyle: next }).catch(() => {});
  updateStyleButtons();
  if (!App.map) return;
  styleOk = false;
  // diff kapalı: fark modunda "style.load" gelmez, dükkan ve rota katmanları kaybolurdu
  App.map.setStyle(styleForMode(next), { diff: false });
}

export function toggleMapStyleMode() {
  const next = MODES[(MODES.indexOf(currentStyleMode) + 1) % MODES.length];
  setMapStyleMode(next);
  toast(MODE_NAME[next], '', 1600);
}

function updateStyleButtons() {
  const btn = $('#fabMapStyle');
  if (btn) {
    btn.classList.toggle('active-mode', currentStyleMode !== 'city');
    btn.innerHTML = ic(currentStyleMode === 'city' ? 'layers' : currentStyleMode === 'night' ? 'moon' : 'globe');
    btn.setAttribute('aria-label', `Harita görünümü: ${MODE_NAME[currentStyleMode]}. Değiştirmek için dokun`);
    icons(btn);
  }
}

export function suppressViewportSearch(ms = 900) {
  suppressViewportUntil = Date.now() + ms;
}

export function getMapBoundsArray() {
  const map = App.map;
  if (!map) return null;
  const b = map.getBounds();
  return [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()];
}

export function initMap() {
  currentStyleMode = validMode(S.settings.mapStyle);
  const map = new maplibregl.Map({
    container: 'map',
    style: styleForMode(currentStyleMode),
    center: [S.center[1], S.center[0]],
    zoom: 13.8,
    pitch: 0,
    attributionControl: false,
    pitchWithRotate: true,
    dragRotate: true,
    minZoom: 4.2,
    maxZoom: 19,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Dükkanlar: OpenStreetMap · Overture' }), 'bottom-left');
  App.map = map;
  updateStyleButtons();
  // Açılışta internet yoksa altlık boş kalır; bağlantı gelince yeniden yüklenir
  window.addEventListener('online', () => {
    if (!map.isSourceLoaded('omt') || !map.areTilesLoaded()) map.setStyle(styleForMode(currentStyleMode), { diff: false });
  });
  map.on('error', (e) => console.warn('Harita:', e?.error?.message || e));

  // Kaynak yazısı açılışta görünür, sonra ⓘ simgesine küçülür
  setTimeout(() => $('#map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 6000);

  map.on('style.load', () => {
    styleOk = true;
    addLayers();
    applyPlacesVisibility();
    if (lastRouteCoords) setRoute(lastRouteCoords);
    renderAmbientDiscovery();
  });

  for (const layer of ['places-dots', 'places-labels-feat', 'places-labels-all']) {
    map.on('click', layer, (e) => {
      if (placesHidden) return;
      const f = e.features?.[0];
      if (f) App.openPlace(f.properties.id);
    });
  }
  map.on('mouseenter', 'places-dots', () => {
    if (!placesHidden) map.getCanvas().style.cursor = 'pointer';
  });
  map.on('mouseleave', 'places-dots', () => (map.getCanvas().style.cursor = ''));

  let liveTimer = null;
  let searchTimer = null;

  map.on('zoomend', () => {
    if (resultItems.length) renderResultMarkers();
    else renderAmbientDiscovery();
  });

  map.on('moveend', () => {
    if (resultItems.length) {
      renderResultMarkers();
    } else {
      renderAmbientDiscovery();
    }
    const zoom = map.getZoom();
    const bounds = getMapBoundsArray();
    const c = map.getCenter();

    // 1. Arama aktifken harita kaydırılıp/uzaklaştırıldığında ekrandaki alana göre canlı güncelle!
    if (App.query && App.sheetView === 'results' && Date.now() >= suppressViewportUntil) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        if (!App.query || App.sheetView !== 'results') return;
        const bNow = getMapBoundsArray();
        if (bNow && map.getZoom() >= 8.5) {
          const r = await syncLiveAround(c.lat, c.lng, { bounds: bNow, lang: getLang() });
          if (r.added > 0) refreshPlaces();
        }
        App.onViewportSearch?.(bNow);
      }, 240);
    } else if (zoom >= 12.2) {
      // 2. Normal keşif modunda uzak bir semte kaydırıldığında canlı dükkan çek ve vitrini güncelle
      clearTimeout(liveTimer);
      liveTimer = setTimeout(async () => {
        const bNow = getMapBoundsArray();
        const r = await syncLiveAround(c.lat, c.lng, { bounds: bNow, lang: getLang() });
        if (r.added > 0) refreshPlaces();
        else renderAmbientDiscovery();
      }, 520);
    }
  });

  return map;
}

// Haritada dükkan adı + öne çıkan ürünü
function featuredByPlace() {
  const best = new Map();
  for (const o of S.offers.values()) {
    if (o.closed || !o.confirms.length || absentInfo(o.placeId, o.productId)) continue;
    const sc = S.scores?.offer.get(o.key)?.score || 0;
    const recentCount = o.ratings.filter((r) => Date.now() - r.t < 21 * 86400000).length;
    const w = sc * 2 + Math.min(o.confirms.length, 60) / 12 + recentCount * 0.45;
    const cur = best.get(o.placeId);
    if (!cur || w > cur.w) best.set(o.placeId, { w, pid: o.productId, sc, recent: recentCount, offerKey: o.key, count: o.confirms.length });
  }
  return best;
}

function shortName(p) {
  const raw = String(p.name || '').trim();
  const chain = chainOf(p);
  const br = String(p.brand || (chain && !chain.adiyla ? chain.id : '') || '').trim();
  let n = raw || br || catInfo(p.cat).name;
  if (br && raw && norm(br).length >= 2 && !norm(raw).includes(norm(br))) {
    n = `${br} — ${raw}`;
  }
  return n.length > 26 ? `${n.slice(0, 25)}…` : n;
}

function placesGeo() {
  const feat = featuredByPlace();
  return {
    type: 'FeatureCollection',
    features: S.places.filter((p) => !S.closedPlaces.has(p.id)).map((p) => {
      const f = feat.get(p.id);
      const tTxt = f ? `${productOf(f.pid).name}${f.sc ? ` · ${fmtNum(f.sc)}★` : ''}` : '';
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        properties: { id: p.id, f: CATEGORIES[p.cat]?.food ? 1 : 0, n: shortName(p), t: tTxt, r: f ? -Math.round(f.w * 10) : 0 },
      };
    }),
  };
}

function applyPlacesVisibility() {
  const map = App.map;
  if (!map) return;
  const vis = placesHidden ? 'none' : 'visible';
  for (const id of ['places-dots', 'places-labels-feat', 'places-labels-all']) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
  }
}

export function setPlacesVisible(visible) {
  placesHidden = !visible;
  applyPlacesVisibility();
}

function addLayers() {
  const map = App.map;
  const isSat = currentStyleMode !== 'city';
  if (!map.getSource('places')) map.addSource('places', { type: 'geojson', data: placesGeo() });
  if (!map.getLayer('places-dots')) {
    map.addLayer({
      id: 'places-dots',
      type: 'circle',
      source: 'places',
      minzoom: 13,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 1.8, 14.3, 3.6, 15.8, ['case', ['!=', ['get', 't'], ''], 7, 5], 18, ['case', ['!=', ['get', 't'], ''], 10, 7.5]],
        'circle-color': ['case', ['==', ['get', 'f'], 1], '#A31621', '#B47B09'],
        'circle-stroke-color': '#FCF7F8',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 15, 1.8],
        'circle-opacity': 0.94,
      },
    });
  }
  const labelLayout = (extra) => ({
    'text-font': ['Noto Sans Bold'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 15.4, 11.5, 18, 13.5],
    'text-anchor': 'top',
    'text-offset': [0, 0.9],
    'text-max-width': 10,
    'text-optional': true,
    'symbol-sort-key': ['get', 'r'],
    ...extra,
  });
  const labelPaint = isSat
    ? { 'text-color': '#ffffff', 'text-halo-color': '#2A0D12', 'text-halo-width': 2 }
    : { 'text-color': '#2A0D12', 'text-halo-color': '#FCF7F8', 'text-halo-width': 1.9 };
  try {
    if (!map.getLayer('places-labels-feat')) {
      map.addLayer({
        id: 'places-labels-feat',
        type: 'symbol',
        source: 'places',
        minzoom: 15.4,
        filter: ['!=', ['get', 't'], ''],
        layout: labelLayout({
          'text-field': ['format', ['get', 'n'], {}, '\n', {}, ['get', 't'], { 'font-scale': 0.88, 'text-font': ['literal', ['Noto Sans Regular']], 'text-color': isSat ? '#ffd1d6' : '#A31621' }],
        }),
        paint: labelPaint,
      });
    }
    if (!map.getLayer('places-labels-all')) {
      map.addLayer({
        id: 'places-labels-all',
        type: 'symbol',
        source: 'places',
        minzoom: 16.8,
        filter: ['==', ['get', 't'], ''],
        layout: labelLayout({ 'text-field': ['get', 'n'], 'text-size': 11.5 }),
        paint: isSat ? labelPaint : { ...labelPaint, 'text-color': '#6C4A51' },
      });
    }
  } catch (e) {
    console.warn('Etiket katmanı eklenemedi', e);
  }
  if (!map.getSource('route')) map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  if (!map.getLayer('route-casing')) {
    map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 12, 'line-opacity': 0.95 } });
    map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#A31621', 'line-width': 7 } });
    map.addLayer({ id: 'route-end', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 9, 'circle-color': '#A31621', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 4 } });
  }
}

// ---- Arama yokken: yalnızca kullanıcıların gerçekten bildirdiği ürünlerden öne çıkanlar ----
function clearAmbientMarkers() {
  ambientMarkers.forEach((m) => m.remove());
  ambientMarkers = [];
}

function addSpotlightPin(map, { place, badge, badgeCls, productName, score, offerKey }) {
  const c = catInfo(place.cat);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `amb-spot ${badgeCls}`;
  el.innerHTML = `<span class="as-badge">${esc(badge)}</span>
    <span class="as-body">
      <span class="as-ico">${c.icon}</span>
      <span class="as-txt">
        <b>${esc(shortName(place))}</b>
        <small>${esc(productName)}${score ? ` · ${fmtNum(score)}★` : ''}</small>
      </span>
    </span>`;
  el.onclick = (e) => {
    e.stopPropagation();
    if (offerKey && S.offers.has(offerKey)) App.openOffer(offerKey);
    else App.openPlace(place.id);
  };
  ambientMarkers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([place.lon, place.lat]).addTo(map));
}

export function renderAmbientDiscovery() {
  clearAmbientMarkers();
  const map = App.map;
  if (!map || App.query || resultItems.length > 0 || placesHidden) return;

  const zoom = map.getZoom();
  const b = map.getBounds();
  const inView = (lat, lon) => lat >= b.getSouth() && lat <= b.getNorth() && lon >= b.getWest() && lon <= b.getEast();

  if (zoom < 12.8) return;
  const spots = [];
  for (const [pid, f] of featuredByPlace()) {
    const p = S.placeById.get(pid);
    if (!p || S.closedPlaces.has(pid) || !inView(p.lat, p.lon)) continue;
    spots.push({ p, f, sc: f.sc, trendScore: f.recent, rank: f.w });
  }
  spots.sort((a, b) => b.rank - a.rank);

  const maxCards = zoom >= 15.6 ? 3 : 6;
  const minPx = zoom >= 15.6 ? 130 : 112;
  const placed = [];
  for (const s of spots) {
    if (placed.length >= maxCards) break;
    const pt = map.project([s.p.lon, s.p.lat]);
    if (placed.some((q) => (q.x - pt.x) ** 2 + (q.y - pt.y) ** 2 < minPx * minPx)) continue;
    placed.push(pt);

    const star = s.sc >= 4 && s.f.count >= 3;
    const badge = star ? '⭐ Yüksek puanlı' : '👀 Burada görüldü';
    const badgeCls = star ? 'star' : 'trend';
    const pName = productOf(s.f.pid).name;
    addSpotlightPin(map, {
      place: s.p,
      badge,
      badgeCls,
      productName: pName,
      score: s.sc || null,
      offerKey: s.f?.offerKey || null,
    });
  }
}

export function refreshPlaces() {
  App.map?.getSource('places')?.setData(placesGeo());
  renderAmbientDiscovery();
}

export function setRoute(coords) {
  lastRouteCoords = coords || null;
  const src = App.map?.getSource('route');
  if (!src) return;
  const f = (type, coordinates) => ({ type: 'Feature', properties: {}, geometry: { type, coordinates } });
  src.setData({ type: 'FeatureCollection', features: coords ? [f('LineString', coords), f('Point', coords[coords.length - 1])] : [] });
}

function pinEl({ emoji, cls = '', label = '' }) {
  const el = document.createElement('div');
  el.className = `mpin ${cls}`;
  el.innerHTML = `<div class="b"></div><div class="e">${emoji}</div>${label ? `<div class="s">${esc(label)}</div>` : ''}`;
  return el;
}

function removeResultMarkers() {
  resultMarkers.forEach((m) => m.remove());
  resultMarkers = [];
}

function lvRank(r) {
  if (r.kind === 'offer') return r.inf.level.lv;
  if (r.kind === 'place') return 2;
  return 0;
}

function renderResultMarkers() {
  removeResultMarkers();
  const map = App.map;
  if (!map || !resultItems.length) return;
  const zoom = map.getZoom();
  const clusterRadius = zoom >= 17.5 ? 0 : zoom >= 15.5 ? 34 : 44;

  const makeSingle = (r) => {
    const c = catInfo(r.place.cat);
    let cls = 'lv0';
    let label = '';
    if (r.kind === 'offer') {
      cls = `${r.inf.level.cls} ${r.inf.fresh.cls === 'stale' ? 'stale' : ''}`;
      if (r.score) label = `${fmtNum(r.score)}★`;
    } else if (r.kind === 'place') {
      cls = 'lv2';
      if (r.score) label = `${fmtNum(r.score)}★`;
    } else if (r.brandMatch) {
      cls = 'lv1';
    }
    if (r.place.id === selectedPid) cls += ' sel';
    const el = pinEl({ emoji: c.icon, cls, label });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmPinSelection(r, resultOnClick);
    });
    const m = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([r.place.lon, r.place.lat]).addTo(map);
    m._pid = r.place.id;
    resultMarkers.push(m);
  };

  if (!clusterRadius) {
    resultItems.forEach(makeSingle);
    return;
  }

  const clusters = [];
  let selectedItem = null;
  for (const r of resultItems) {
    if (r.place.id === selectedPid) {
      selectedItem = r;
      continue;
    }
    const pt = map.project([r.place.lon, r.place.lat]);
    let hit = null;
    for (const cl of clusters) {
      const dx = pt.x - cl.x;
      const dy = pt.y - cl.y;
      if (dx * dx + dy * dy <= clusterRadius * clusterRadius) {
        hit = cl;
        break;
      }
    }
    if (hit) hit.items.push(r);
    else clusters.push({ x: pt.x, y: pt.y, items: [r] });
  }

  for (const cl of clusters) {
    if (cl.items.length === 1) {
      makeSingle(cl.items[0]);
      continue;
    }
    const lat = cl.items.reduce((a, r) => a + r.place.lat, 0) / cl.items.length;
    const lon = cl.items.reduce((a, r) => a + r.place.lon, 0) / cl.items.length;
    const maxLv = Math.max(...cl.items.map(lvRank));
    const topScore = Math.max(...cl.items.map((r) => r.score || 0));
    const el = document.createElement('div');
    el.className = `mcluster lv${maxLv}`;
    el.textContent = topScore > 0 ? `${cl.items.length} · ${fmtNum(topScore)}★` : String(cl.items.length);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const lats = cl.items.map((r) => r.place.lat);
      const lons = cl.items.map((r) => r.place.lon);
      if (Math.max(...lats) - Math.min(...lats) < 0.0001 && Math.max(...lons) - Math.min(...lons) < 0.0001) {
        map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom() + 2, 18), duration: 450 });
      } else {
        map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: mapPadding(), maxZoom: 18, duration: 450 });
      }
    });
    resultMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map));
  }
  if (selectedItem) makeSingle(selectedItem);
}

function hidePinConfirm() {
  const bar = $('#pinConfirmBar');
  if (bar) {
    bar.hidden = true;
    bar.innerHTML = '';
  }
}

function confirmPinSelection(r, onConfirm) {
  if (!r?.place) return;
  highlightPlace(r.place.id);
  flyTo(r.place.lat, r.place.lon, Math.max(App.map?.getZoom() || 15, 16.5));
  const bar = $('#pinConfirmBar');
  if (!bar) {
    onConfirm?.(r);
    return;
  }
  const c = catInfo(r.place.cat);
  const name = r.place.name || c.name;
  bar.innerHTML = `<div class="pcb-main">
      <span class="pcb-ico">${c.icon}</span>
      <div class="pcb-txt"><small>${esc(t('confirm_here_q'))}</small><b>${esc(name)}</b></div>
    </div>
    <div class="pcb-acts">
      <button type="button" class="btn small ghost" data-pc-no>${esc(t('confirm_here_no'))}</button>
      <button type="button" class="btn small primary" data-pc-yes>${esc(t('confirm_here_yes'))}</button>
    </div>`;
  bar.hidden = false;
  bar.querySelector('[data-pc-no]').onclick = () => hidePinConfirm();
  bar.querySelector('[data-pc-yes]').onclick = () => {
    hidePinConfirm();
    onConfirm?.(r);
  };
}

export function zoomIn() {
  const map = App.map;
  if (!map) return;
  map.zoomTo(Math.min(19, map.getZoom() + 1), { duration: 240 });
}

export function zoomOut() {
  const map = App.map;
  if (!map) return;
  map.zoomTo(Math.max(4.5, map.getZoom() - 1), { duration: 240 });
}

export function fitToResults() {
  const pts = resultItems.slice(0, 20).map((r) => [r.place.lat, r.place.lon]);
  if (S.pos) pts.push([S.pos.lat, S.pos.lon]);
  if (pts.length) fitTo(pts);
  else if (S.pos) flyTo(S.pos.lat, S.pos.lon, 15.5);
}

export function setResultMarkers(results, onClick) {
  resultItems = [];
  resultOnClick = onClick;
  hidePinConfirm();
  clearAmbientMarkers();
  setPlacesVisible(false);
  const seen = new Set();
  let inferN = 0;
  for (const r of results) {
    if (seen.has(r.place.id) || resultItems.length >= 80) continue;
    if (r.kind === 'infer' && inferN++ >= 28) continue;
    seen.add(r.place.id);
    resultItems.push(r);
  }
  const fitBtn = $('#fabFit');
  if (fitBtn) fitBtn.hidden = resultItems.length === 0;
  renderResultMarkers();
}

export function clearResultMarkers() {
  resultItems = [];
  resultOnClick = null;
  selectedPid = null;
  hidePinConfirm();
  removeResultMarkers();
  const fitBtn = $('#fabFit');
  if (fitBtn) fitBtn.hidden = true;
  setPlacesVisible(true);
  renderAmbientDiscovery();
}

export function highlightPlace(pid) {
  selectedPid = pid;
  if (resultItems.length) renderResultMarkers();
  else for (const m of resultMarkers) m.getElement().classList.toggle('sel', m._pid === pid);
}

export function setHelpMarkers(list, onClick) {
  helpMarkers.forEach((m) => m.remove());
  helpMarkers = [];
  for (const h of list) {
    const el = document.createElement('div');
    el.className = `hpin ${h.u === 'me' ? 'mine' : ''} ${h.status === 'solved' ? 'solved' : ''}`;
    el.textContent = h.status === 'solved' ? '✓' : '?';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(h);
    });
    helpMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([h.lon, h.lat]).addTo(App.map));
  }
}

export function setExtraMarkers(items) {
  extraMarkers.forEach((m) => m.remove());
  extraMarkers = items.map(({ lat, lon, html: h, cls = 'spin', onClick }) => {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = h;
    if (onClick) el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(App.map);
  });
}

export function updateMe() {
  if (!S.pos || !App.map) return;
  if (!meMarker) {
    const el = document.createElement('div');
    el.className = 'me-dot';
    el.innerHTML = '<div class="cone" hidden></div>';
    meMarker = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'viewport' }).setLngLat([S.pos.lon, S.pos.lat]).addTo(App.map);
  }
  meMarker.setLngLat([S.pos.lon, S.pos.lat]);
  const cone = meMarker.getElement().querySelector('.cone');
  if (App.heading != null) {
    cone.hidden = false;
    meMarker.setRotation(App.heading);
  }
}

export function flyTo(lat, lon, zoom = 15.5) {
  suppressViewportSearch(850);
  App.map?.flyTo({ center: [lon, lat], zoom, duration: 650, padding: mapPadding() });
}

export function mapPadding() {
  const sheet = $('#sheet');
  const st = sheet?.dataset.state;
  const h = window.innerHeight;
  const bottom = st === 'half' ? h * 0.46 - 62 : st === 'peek' ? 150 : 40;
  return { top: 110, bottom: Math.max(40, bottom), left: 30, right: 30 };
}

export function fitTo(points, customPadding) {
  if (!points.length || !App.map) return;
  suppressViewportSearch(850);
  if (points.length === 1) return flyTo(points[0][0], points[0][1], 16);
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  App.map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: customPadding || mapPadding(), maxZoom: 16.2, duration: 650 });
}

export function pickLocation(prompt, okText = 'Burayı seç') {
  return new Promise((resolve) => {
    const cross = document.createElement('div');
    cross.className = 'crosshair';
    cross.textContent = '📍';
    const bar = document.createElement('div');
    bar.className = 'pickbar';
    bar.innerHTML = `<p>${esc(prompt)}</p><div class="btns"><button class="btn" data-x>Vazgeç</button><button class="btn primary" data-ok>${esc(okText)}</button></div>`;
    $('#app').append(cross, bar);
    setSheet('hidden');
    const fabs = $('#fabs');
    if (fabs) fabs.hidden = true;
    const done = (v) => {
      cross.remove();
      bar.remove();
      if (fabs) fabs.hidden = false;
      resolve(v);
    };
    bar.querySelector('[data-x]').onclick = () => done(null);
    bar.querySelector('[data-ok]').onclick = () => {
      const r = $('#map').getBoundingClientRect();
      const c = cross.getBoundingClientRect();
      const pt = App.map.unproject([c.left + c.width / 2 - r.left, c.bottom - r.top - 2]);
      done({ lat: pt.lat, lon: pt.lng });
    };
  });
}

export function noteNoStyle() {
  if (!styleOk) toast('Harita altlığı yüklenemedi, internet bağlantını kontrol et');
}

export { offerInfo };
