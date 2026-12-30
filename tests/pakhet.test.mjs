// Çalıştırma: node --test tests/pakhet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, PRODUCT_BY_ID } from '../src/data/catalog.js';
import { CHAINS, CORE, DEPT, chainOf, expectTier } from '../src/data/assortment.js';
import { S, init, addEvent, absentInfo, refreshCommunity, merchantStatus, myProgress, offerInfo } from '../src/lib/state.js';
import { search } from '../src/lib/search.js';
import { buildCloudEvent, parseCloudEvent } from '../src/lib/cloudSync.js';
import { prepareRoute, progress, instruction, pathAhead } from '../src/lib/route.js';

const C = [40.7735, 29.3955];
let n = 0;
const P = (name, cat, extra = {}) => ({ id: `t${++n}`, name, cat, lat: C[0] + n * 0.0004, lon: C[1], mah: -1, addr: '', hours: '', src: 1, ...extra });
const list = [P('A101', 'market'), P('Şok', 'market'), P('Mavi Balık Restoran', 'restoran'), P('Mavi', 'giyim'), P('Güneş Fırını', 'firin'), P('Şifa Eczanesi', 'eczane'),
  P('Barçın Spor', 'spor'), P('Öz Oto Yedek Parça', 'oto_parca'), P('Lezzet Pizza', 'pizzaci'), P('Karaca Oto Kuaför', 'oto_servis'), P('', 'market'), P('Mado', 'kafe'), P('Skechers', 'ayakkabi'), P('Yıldız Ticaret', 'market', { brand: 'Migros' })];
const by = Object.fromEntries(list.map((p) => [p.name, p]));
await init();
S.places = list;
S.placeById = new Map(list.map((p) => [p.id, p]));
const names = (q) => search(q, C).results.map((r) => r.place.name);

test('ürün tablolarında tanımsız ürün yok, her türün listesi var', () => {
  for (const l of [...Object.values(CORE), ...Object.values(DEPT), ...CHAINS.map((c) => c.urun)]) for (const id of l) assert.ok(PRODUCT_BY_ID[id], id);
  for (const k of Object.keys(CATEGORIES)) assert.ok(CORE[k], k);
});
test('uydurma kullanıcı, kayıt veya çağrı üretilmez', () => {
  assert.equal(S.offers.size, 0);
  assert.equal(S.help.size, 0);
  assert.deepEqual([...S.users.keys()], ['me']);
});
test('zincir eşleşmesi: Şok tanınır, Mavi Balık giyim mağazası sayılmaz', () => {
  assert.equal(chainOf(by['Şok']).id, 'Şok');
  assert.equal(chainOf(by.Mavi).id, 'Mavi');
  assert.equal(chainOf(by['Mavi Balık Restoran']), null);
  assert.equal(chainOf(by['Karaca Oto Kuaför']), null);
  assert.equal(chainOf(by['Yıldız Ticaret']).id, 'Migros');
});
test('her marka kendi listesini kullanır; gündelik kelimeli dükkanlar zincir sayılmaz', () => {
  const t = (name, cat, id) => expectTier(P(name, cat), id);
  assert.equal(chainOf(P('Mavi Butik', 'giyim')), null);
  assert.equal(chainOf(P('Vatan Elektrik', 'elektronik')), null);
  assert.equal(chainOf(P('Karaca Halı', 'mobilya')), null);
  assert.equal(chainOf(P('Migros Eczanesi', 'market')), null);
  assert.equal(chainOf(P('Madame Coco', 'hirdavat')).tur, 'zuccaciye');
  assert.equal(chainOf(P('Popeyes Forum AVM', 'restoran')).id, 'Popeyes');
  assert.equal(chainOf(P('Migros Jet Darıca', 'market')).id, 'Migros Jet');
  assert.ok(t('Penti', 'giyim', 'corap') && !t('Penti', 'giyim', 'elbise_takim'));
  assert.ok(t('Kiğılı', 'giyim', 'elbise_takim') && !t('Kiğılı', 'giyim', 'elbise_etek'));
  assert.ok(t('Atasay', 'kuyumcu', 'pirlanta') && !t('Bosch', 'beyaz_esya', 'televizyon'));
  assert.equal(t('LC Waikiki', 'giyim', 'cocuk_giyim'), 3);
  for (const c of CHAINS) if (c.kaynak === 'site') assert.ok(c.url && c.tarih, c.id);
  assert.equal(new Set(CHAINS.map((c) => c.id)).size, CHAINS.length);
});
test('N95 maske A101 ve Şok\'ta tahmin edilmez, eczanede edilir', () => {
  assert.equal(expectTier(by.A101, 'maske'), 0);
  assert.equal(expectTier(by['Şok'], 'maske'), 0);
  assert.deepEqual(names('n95 maske'), ['Şifa Eczanesi']);
});
test('ürün → dükkan eşleşmeleri', () => {
  assert.deepEqual(names('kaşarlı poğaça'), ['Güneş Fırını']);
  assert.ok(names('sneakers').includes('Barçın Spor'));
  assert.deepEqual(names('havai pizza'), ['Lezzet Pizza']);
  assert.equal(search('sandavic', C).products[0].name, 'Sandviç');
  assert.equal(names('mado')[0], 'Mado');
  assert.equal(search('zxqwvb', C).results.length, 0);
});
test('Yok → tahminden çıkar; Var → gerçek kayıt olur', async () => {
  const id = by['Güneş Fırını'].id;
  let now = Date.now() - 60000;
  await addEvent({ type: 'absent', placeId: id, productId: 'kasarli_pogaca', name: 'Kaşarlı poğaça', t: now });
  assert.ok(absentInfo(id, 'kasarli_pogaca'));
  assert.deepEqual(names('kaşarlı poğaça'), []);
  await addEvent({ type: 'confirm', placeId: id, productId: 'kasarli_pogaca', name: 'Kaşarlı poğaça', t: now + 1000 });
  assert.equal(absentInfo(id, 'kasarli_pogaca'), null);
  assert.equal(search('kaşarlı poğaça', C).results[0].kind, 'offer');
});
test('buluta giden kayıt: ad yok, çağrı konumu yuvarlanır, geri okunur', () => {
  const row = buildCloudEvent({ eid: 'e12345678', type: 'help', id: 'h1', text: 'fermuar', lat: 40.773512, lon: 29.395543 });
  assert.equal(row.body.lat, 40.774);
  const ev = parseCloudEvent({ ...row, device: '0123456789abcdef', created_at: '2026-12-24T10:00:00Z' });
  assert.equal(ev.text, 'fermuar');
  assert.equal(ev.id, 'h1');
  assert.equal(parseCloudEvent({ id: 'x', device: 'a', type: 'rate', created_at: '2026-12-24T10:00:00Z', place_id: 'p', product_id: 'q', body: { r: 'kötü' } }), null);
});
test('esnaf bonusu: müşteri "yok" deyince durur, 3 doğru güncellemeyle döner', async () => {
  const pid = by['Lezzet Pizza'].id;
  let t = Date.now() - 50000;
  const ev = (e) => addEvent({ ...e, t: (t += 1000) });
  await ev({ type: 'merchantClaim', placeId: pid, role: 'owner', placeName: 'Test' });
  await ev({ type: 'stock', placeId: pid, productId: 'pizza', name: 'Pizza', count: 4 });
  assert.equal(merchantStatus(pid).active, true);
  await ev({ type: 'absent', u: 'c_baska', placeId: pid, productId: 'pizza' });
  assert.equal(merchantStatus(pid).active, false);
  for (const c of [3, 2, 5]) await ev({ type: 'stock', placeId: pid, productId: 'pizza', name: 'Pizza', count: c });
  assert.equal(merchantStatus(pid).active, true);
  assert.equal(offerInfo(S.offers.get(`${pid}|pizza`)).stock.count, 5);
  assert.ok(myProgress().xp > 0);
  assert.equal(await refreshCommunity(C[0], C[1]), 0);
});
test('rota: dönüş, kalan yol ve ileri noktalar', () => {
  const co = [[29.0, 41.0], [29.001, 41.0], [29.002, 41.0], [29.002, 41.001], [29.002, 41.002]];
  const st = (type, location, modifier) => ({ name: 'Atatürk Caddesi', maneuver: { type, modifier, location } });
  const r = prepareRoute({ geometry: { coordinates: co }, distance: 390, duration: 300, legs: [{ steps: [st('depart', co[0]), st('turn', co[2], 'left'), st('arrive', co[4], 'right')] }] });
  const p = progress(r, 41.0, 29.001);
  assert.equal(instruction(p.next).text, 'Sola dön');
  assert.ok(Math.abs(p.toNext - 84) < 3 && Math.abs(p.remaining - 306) < 4, `${p.toNext} ${p.remaining}`);
  const a = pathAhead(r, p, 120, 10);
  assert.equal(a.length, 12);
  assert.ok(a.at(-1).lat > 41.0002 && Math.abs(a[0].brg - 90) < 1);
});

test('marka + model yazarken canlı öneri boş kalmaz (Merrell Moab 3)', async () => {
  const { suggestProducts } = await import('../src/lib/search.js');
  const s = suggestProducts('merrell moab 3', 5);
  assert.equal(s.blocked, false);
  assert.ok(s.items.length >= 1, 'Merrell Moab 3 için öneri gelmeli');
  assert.ok(/merrell/i.test(s.items[0].product.name), `İlk öneri markayı içermeli: ${s.items[0].product.name}`);
});

test('i18n: İngilizce ve Türkçe çekirdek anahtarlar eksiksiz', async () => {
  const { t, setLang } = await import('../src/lib/i18n.js');
  setLang('en');
  assert.equal(t('directions_btn'), 'Directions');
  assert.equal(t('board_title'), 'Pakhet Leaderboard');
  setLang('tr');
  assert.equal(t('directions_btn'), 'Yol tarifi');
  assert.equal(t('board_title'), 'Pakhet Liderlik Panosu');
});

test('SKU aile & varyant motoru: indomi nudıl, körili indomi nudle ve yanlış paketleme düzeltmeleri', async () => {
  const { resolveSkuQuery } = await import('../src/lib/skuEngine.js');
  const s1 = resolveSkuQuery('indomi nudıl');
  assert.ok(s1, 'indomi nudıl çözülmeli');
  assert.equal(s1.productId, 'hazir_noodle');
  assert.equal(s1.skuCode, '843532');
  assert.equal(s1.brand, 'Indomie');
  assert.equal(s1.displayTitle, 'Indomie Hazır Noodle');

  const s2 = resolveSkuQuery('körili indomi nudle');
  assert.ok(s2, 'körili indomi nudle çözülmeli');
  assert.equal(s2.productId, 'hazir_noodle');
  assert.equal(s2.skuCode, '843532c');
  assert.equal(s2.variant.label, 'Körili');
  assert.equal(s2.displayTitle, 'Indomie Hazır Noodle · Körili');

  // Ayrıştırılan market ürünleri asla yanlış gruba düşmemeli
  assert.equal(resolveSkuQuery('knorr mercimek çorba').productId, 'hazir_corba');
  assert.equal(resolveSkuQuery('redbull').productId, 'enerji_soguk_cay');
  assert.equal(resolveSkuQuery('ketçap').productId, 'ketcap_mayonez');
  assert.equal(resolveSkuQuery('karton bardak').productId, 'karton_bardak');
  assert.equal(resolveSkuQuery('streç film').productId, 'strec_folyo');

  // Arama sonucu "Ton balığı" değil "Indomie Hazır Noodle" getirmeli
  const r = search('Indomi noodle', C, { noAutoExpand: true });
  assert.equal(r.products[0]?.id, 'hazir_noodle');
  assert.equal(r.sku?.displayTitle, 'Indomie Hazır Noodle');
  assert.ok(r.results.some((x) => x.place.id === by['A101'].id), 'A101 hazır noodle tahmininde gelmeli');
});

test('kardeş varyant teyidi: 843532b Sebzeli teyitliyse 843532c Körili yüksek olasılıkla gelir', async () => {
  const a101 = by['A101'].id;
  const sok = by['Şok'].id;
  // A101'de 843532b (Sebzeli) teyitli, Şok'ta 843532c (Körili) teyitli olsun
  await addEvent({ type: 'confirm', placeId: a101, productId: 'hazir_noodle', name: 'Hazır noodle', variantCode: '843532b', note: 'Sebzeli' });
  await addEvent({ type: 'confirm', placeId: sok, productId: 'hazir_noodle', name: 'Hazır noodle', variantCode: '843532c', note: 'Körili' });

  const r = search('körili indomi nudle', C, { noAutoExpand: true });
  const hitSok = r.results.find((x) => x.place.id === sok);
  const hitA101 = r.results.find((x) => x.place.id === a101);
  assert.equal(hitSok?.kind, 'offer', 'Körili doğrudan teyitli dükkan offer olmalı');
  assert.equal(hitA101?.kind, 'infer', 'Yalnızca Sebzeli teyitli dükkan Körili için tahmin olmalı');
  assert.equal(hitA101?.siblingMatch?.confirmedCode, '843532b');
  assert.ok(hitA101?.tier >= 2.8, 'Kardeş varyant teyitli dükkan yüksek olasılık (tier>=2.8) almalı');
  assert.ok(/Sebzeli/i.test(hitA101?.inferReason || ''), 'Açıklamada Sebzeli teyitli bilgisi yazmalı');
});

test('dükkan marka öneki: Balçık Gebze Kocaeli + brand A101 -> A101 — Balçık Gebze Kocaeli', async () => {
  const { chainOf } = await import('../src/data/assortment.js');
  const { norm } = await import('../src/lib/text.js');
  const label = (p) => {
    const raw = String(p.name || '').trim();
    const ch = chainOf(p);
    const br = String(p.brand || (ch && !ch.adiyla ? ch.id : '') || '').trim();
    if (br && raw && !norm(raw).includes(norm(br))) return `${br} — ${raw}`;
    return raw || br;
  };
  assert.equal(label({ name: 'Balçık Gebze Kocaeli', brand: 'A101', cat: 'market' }), 'A101 — Balçık Gebze Kocaeli');
  assert.equal(label({ name: 'Migros Jet', brand: 'Migros Jet', cat: 'market' }), 'Migros Jet');
});
