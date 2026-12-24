// Pakhet harita stili: OpenFreeMap vektör kareleri (OpenStreetMap verisi, haftalık güncellenir, API anahtarı yok).
// Zemin bilerek sakin tutulur; öne çıkan şey dükkan ve ürün işaretleridir.
const SOURCE = { type: 'vector', url: 'https://tiles.openfreemap.org/planet' };
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

const LIGHT = {
  bg: '#F6F2EA', resid: '#F1ECE2', indus: '#EAE6E4', health: '#F9E4E3', school: '#F5EBD0', green: '#D3E8C5', wood: '#BFDDB0', sand: '#F4E8C6', pitch: '#C3E2B4',
  water: '#A5D3EA', waterLine: '#8CC3DE', waterText: '#2F6F93', bld: '#E6DED2', bldLine: '#D6CBBB',
  road: '#FFFFFF', roadCase: '#D9D0C2', second: '#FFF3C9', secondCase: '#E3CF93', prim: '#FFDF8E', primCase: '#DDB75A', mot: '#F7B267', motCase: '#D68A35',
  path: '#C7A98A', rail: '#A9A2A6', bound: '#B49AA0', text: '#3B2A2E', text2: '#6B585C', halo: '#FFFFFF', transit: '#0B6BAF',
};
const NIGHT = {
  bg: '#17161D', resid: '#1B1A22', indus: '#1E1D26', health: '#2A1D25', school: '#26231F', green: '#1B2C22', wood: '#1A3024', sand: '#2A271F', pitch: '#203528',
  water: '#0F2A3D', waterLine: '#1B4560', waterText: '#7FB7D6', bld: '#25242F', bldLine: '#32303D',
  road: '#3B3947', roadCase: '#121118', second: '#4B4555', secondCase: '#121118', prim: '#6A5636', primCase: '#121118', mot: '#8F6126', motCase: '#121118',
  path: '#5F5665', rail: '#4B4856', bound: '#6B5560', text: '#EFE9EC', text2: '#B3A9B1', halo: '#17161D', transit: '#6FB7EE',
};

const NAME = ['coalesce', ['get', 'name:tr'], ['get', 'name']];
const zi = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s];
const cls = (...v) => ['match', ['get', 'class'], v, true, false];
const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel'];

const ROADS = [
  // id, sınıflar, dolgu, kenar, ilk zoom, genişlikler
  ['service', ['service', 'track'], 'road', 'roadCase', 14.5, [15, 1, 17, 5, 19, 12]],
  ['minor', ['minor', 'busway', 'raceway'], 'road', 'roadCase', 12.5, [12.5, 0.6, 14, 2.6, 16, 7.5, 18, 20, 20, 48]],
  ['tertiary', ['tertiary'], 'road', 'roadCase', 11, [11, 0.8, 14, 4, 16, 10, 18, 24, 20, 56]],
  ['secondary', ['secondary'], 'second', 'secondCase', 9, [9, 0.8, 13, 3.2, 16, 12, 18, 27, 20, 60]],
  ['primary', ['primary', 'trunk'], 'prim', 'primCase', 6, [6, 0.7, 10, 2, 13, 4.2, 16, 14, 18, 30, 20, 64]],
  ['motorway', ['motorway'], 'mot', 'motCase', 5, [5, 0.8, 10, 2.6, 13, 5, 16, 15, 18, 32, 20, 66]],
];

function roadLayers(c) {
  const out = [];
  const f = (k) => ['all', cls(...k), notTunnel];
  const line = { 'line-cap': 'round', 'line-join': 'round' };
  out.push({ id: 'yol-tunel', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: ['all', ['==', ['get', 'brunnel'], 'tunnel'], cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor')],
    layout: { 'line-join': 'round' }, paint: { 'line-color': c.roadCase, 'line-width': zi(11, 1, 16, 9, 19, 26), 'line-dasharray': [1.5, 1], 'line-opacity': 0.6 } });
  out.push({ id: 'yol-patika', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 14.5, filter: cls('path'),
    layout: line, paint: { 'line-color': c.path, 'line-width': zi(14.5, 0.8, 18, 3), 'line-dasharray': [1.6, 1.6] } });
  for (const [id, k, , kc, mz, w] of ROADS) {
    const wc = w.map((v, i) => (i % 2 ? +(v + Math.min(3, 1 + v * 0.12)).toFixed(2) : v));
    out.push({ id: `yol-${id}-kenar`, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: Math.max(mz, 11.5), filter: f(k), layout: line, paint: { 'line-color': c[kc], 'line-width': zi(...wc) } });
  }
  for (const [id, k, kf, , mz, w] of ROADS) {
    out.push({ id: `yol-${id}`, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: mz, filter: f(k), layout: line, paint: { 'line-color': c[kf], 'line-width': zi(...w) } });
  }
  out.push({ id: 'ray', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: ['all', cls('rail', 'transit'), notTunnel],
    paint: { 'line-color': c.rail, 'line-width': zi(11, 0.8, 16, 2.4), 'line-dasharray': [4, 1.2] } });
  return out;
}

function labelLayers(c, { sat = false } = {}) {
  const halo = (w = 1.6) => ({ 'text-halo-color': c.halo, 'text-halo-width': w, 'text-halo-blur': 0.3 });
  const place = (id, k, minzoom, maxzoom, size, extra = {}, paint = {}) => ({
    id: `yer-${id}`, type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom, maxzoom, filter: cls(...k),
    layout: { 'text-field': NAME, 'text-font': ['Noto Sans Bold'], 'text-size': size, 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'], ...extra },
    paint: { 'text-color': c.text, ...halo(1.8), ...paint },
  });
  return [
    { id: 'su-adi', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 5, layout: { 'text-field': NAME, 'text-font': ['Noto Sans Italic'], 'text-size': 12.5, 'text-max-width': 8 }, paint: { 'text-color': c.waterText, 'text-halo-color': c.halo, 'text-halo-width': sat ? 1.4 : 0.6 } },
    { id: 'sokak-adi', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14, filter: ['!', cls('motorway', 'trunk', 'ferry', 'rail')],
      layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': zi(14, 10.5, 17, 12.5, 19, 15), 'text-rotation-alignment': 'map', 'symbol-spacing': 280, 'text-padding': 2 },
      paint: { 'text-color': c.text2, ...halo(1.5) } },
    { id: 'anayol-adi', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 12, filter: cls('motorway', 'trunk', 'primary', 'secondary'),
      layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:tr'], ['get', 'name'], ['get', 'ref']], 'text-font': ['Noto Sans Bold'], 'text-size': zi(12, 10.5, 17, 13), 'symbol-spacing': 340 },
      paint: { 'text-color': c.text, ...halo(1.6) } },
    { id: 'kapi-no', type: 'symbol', source: 'omt', 'source-layer': 'housenumber', minzoom: 17.4, layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5 }, paint: { 'text-color': c.text2, 'text-opacity': 0.8, ...halo(1) } },
    { id: 'durak', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 15, filter: ['any', cls('railway'), ['match', ['get', 'subclass'], ['station', 'subway', 'halt', 'tram_stop'], true, false]],
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-max-width': 8 }, paint: { 'text-color': c.transit, ...halo(1.6) } },
    { id: 'alan-adi', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 15.6, filter: cls('park', 'school', 'college', 'hospital', 'town_hall', 'place_of_worship', 'stadium', 'cemetery'),
      layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 8, 'text-optional': true }, paint: { 'text-color': c.text2, ...halo(1.4) } },
    place('mahalle', ['neighbourhood', 'quarter', 'suburb', 'hamlet'], 12.2, 16.5, zi(12, 10.5, 15, 13), {}, { 'text-color': c.text2 }),
    place('koy', ['village'], 11, 16, zi(11, 11, 15, 14)),
    place('ilce', ['town'], 8, 15, zi(8, 11, 13, 16)),
    place('il', ['city'], 4.5, 14, zi(5, 11.5, 8, 14, 12, 20)),
    place('ulke', ['country'], 2, 6, 13),
  ];
}

export function vectorStyle(night = false) {
  const c = night ? NIGHT : LIGHT;
  const fill = (id, layer, filter, color, extra = {}) => ({ id, type: 'fill', source: 'omt', 'source-layer': layer, filter, paint: { 'fill-color': color, ...extra } });
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: { omt: SOURCE },
    layers: [
      { id: 'zemin', type: 'background', paint: { 'background-color': c.bg } },
      fill('yerlesim', 'landuse', cls('residential', 'suburb', 'neighbourhood'), c.resid),
      fill('sanayi', 'landuse', cls('industrial', 'commercial', 'retail', 'railway', 'military'), c.indus),
      fill('hastane', 'landuse', cls('hospital'), c.health),
      fill('okul', 'landuse', cls('school', 'university', 'college', 'kindergarten'), c.school),
      fill('cimen', 'landcover', cls('grass', 'farmland', 'wetland'), c.green, { 'fill-opacity': ['match', ['get', 'class'], 'farmland', 0.35, 0.85] }),
      fill('orman', 'landcover', cls('wood'), c.wood, { 'fill-opacity': 0.8 }),
      fill('kum', 'landcover', cls('sand', 'rock'), c.sand),
      fill('park', 'park', ['==', ['geometry-type'], 'Polygon'], c.green, { 'fill-opacity': 0.8 }),
      fill('saha', 'landuse', cls('pitch', 'playground', 'stadium', 'cemetery'), c.pitch),
      { id: 'dere', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': c.waterLine, 'line-width': zi(9, 0.6, 14, 1.6, 18, 6) } },
      fill('su', 'water', notTunnel, c.water),
      { id: 'bina', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 13.8, paint: { 'fill-color': c.bld, 'fill-outline-color': c.bldLine, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.8, 0, 15, 1] } },
      ...roadLayers(c),
      { id: 'sinir', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.bound, 'line-width': zi(4, 0.6, 10, 1.6), 'line-dasharray': [3, 2] } },
      ...labelLayers(c),
    ],
  };
}

/** Uydu: Esri görüntüsü + aynı güncel sokak adları ve ince yol çizgileri */
export function satelliteStyle() {
  const c = { ...NIGHT, text: '#FFFFFF', text2: '#FFFFFF', halo: '#1A0D10', waterText: '#CBE8F7', transit: '#BFE1FF' };
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      omt: SOURCE,
      sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Uydu © Esri, Maxar, Earthstar Geographics' },
    },
    layers: [
      { id: 'zemin', type: 'background', paint: { 'background-color': '#1D2320' } },
      { id: 'uydu', type: 'raster', source: 'sat' },
      { id: 'yol-uydu', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['all', notTunnel, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor')],
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-opacity': 0.34, 'line-width': zi(13, 0.8, 16, 4, 19, 14) } },
      ...labelLayers(c, { sat: true }),
    ],
  };
}
