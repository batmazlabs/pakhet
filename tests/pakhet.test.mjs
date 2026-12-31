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

test('bileşimsel Türkçe niyet & gelecek model yönlendiricisi: sıfır boş ekran', async () => {
  const { suggestProducts } = await import('../src/lib/search.js');
  const prevPlaces = S.places;
  const prevById = S.placeById;
  try {
    const extra = [
      ...prevPlaces,
      P('BİM', 'market'),
      P('Meşhur Köfteci Yusuf', 'lokanta'),
      P('Tuzla Kebapçısı', 'kebapci'),
      P('Teknosa', 'elektronik'),
      P('Yıldız Telefon', 'telefoncu'),
      P('D&R', 'kitapci'),
      P('Sahil Büfe', 'bufe'),
      P('Saat&Saat', 'kuyumcu'),
      P('MediaMarkt', 'elektronik'),
    ];
    S.places = extra;
    S.placeById = new Map(extra.map((p) => [p.id, p]));

    // 1) Kaşarlı Köfte -> lokanta / kebapçı (asla fırın/poğaça değil!)
    const rKofte = search('Kaşarlı Köfte', C, { noAutoExpand: true });
    assert.ok(rKofte.results.length > 0, 'Kaşarlı Köfte sonuç döndürmeli');
    assert.ok(rKofte.results.some((x) => x.place.cat === 'lokanta' || x.place.cat === 'kebapci'), 'Kaşarlı Köfte lokanta/kebapçı getirmeli');
    assert.ok(!rKofte.results.some((x) => x.place.cat === 'firin'), 'Kaşarlı Köfte fırına kaymamalı');

    // 2) iPhone 18 Pro Max ve gelecekte çıkacak iPhone 21 Ultra -> Teknosa / MediaMarkt / Telefoncu
    for (const qPhone of ['Iphone 18 Pro Max', 'iPhone 21 Ultra']) {
      const sPhone = suggestProducts(qPhone, 5);
      assert.ok(sPhone.items.length > 0, `${qPhone} canlı öneri üretmeli`);
      assert.ok(/iPhone/i.test(sPhone.items[0].product.name), `Başlık düzgün olmalı: ${sPhone.items[0].product.name}`);
      const rPhone = search(qPhone, C, { noAutoExpand: true });
      assert.ok(rPhone.results.some((x) => x.place.name === 'Teknosa' || x.place.cat === 'telefoncu'), `${qPhone} telefoncu/teknosa getirmeli`);
    }

    // 3) Sabah Gazetesi & yerel Tuzla Gazetesi -> Büfe / D&R / Market
    for (const qNews of ['sabah gazetesi', 'Tuzla Gazetesi']) {
      const rNews = search(qNews, C, { noAutoExpand: true });
      assert.ok(rNews.results.some((x) => x.place.name === 'Sahil Büfe' || x.place.name === 'D&R'), `${qNews} büfe/kitapçı getirmeli`);
    }

    // 4) Çelik Bilek çizgi romanı & Zagor 45. sayı -> D&R / Kitapçı
    for (const qComic of ['Çelik Bilek çizgi romanı', 'Zagor 45. sayı']) {
      const rComic = search(qComic, C, { noAutoExpand: true });
      assert.ok(rComic.results.some((x) => x.place.name === 'D&R'), `${qComic} kitapçı/D&R getirmeli`);
    }

    // 5) Citizen Tsuyosa, Seiko 5, Xbox Series X, Shark süpürge
    assert.ok(search('Citizen Tsuyosa', C, { noAutoExpand: true }).results.some((x) => x.place.name === 'Saat&Saat'), 'Citizen Tsuyosa Saat&Saat getirmeli');
    assert.ok(search('Seiko 5', C, { noAutoExpand: true }).results.some((x) => x.place.name === 'Saat&Saat'), 'Seiko 5 Saat&Saat getirmeli');
    assert.ok(search('Xbox Series X', C, { noAutoExpand: true }).results.some((x) => x.place.name === 'MediaMarkt'), 'Xbox MediaMarkt getirmeli');
    assert.ok(search('Shark süpürge', C, { noAutoExpand: true }).results.some((x) => x.place.name === 'MediaMarkt'), 'Shark süpürge MediaMarkt getirmeli');

    // 6) Özel marka kilidi: Dost süt yalnızca BİM'i getirmeli (A101 / Şok gelmemeli!)
    const rDost = search('Dost süt', C, { noAutoExpand: true });
    assert.ok(rDost.results.some((x) => x.place.name === 'BİM'), 'Dost süt BİM getirmeli');
    assert.ok(!rDost.results.some((x) => x.place.name === 'A101' || x.place.name === 'Şok'), 'Dost süt A101/Şok getirmemeli');
  } finally {
    S.places = prevPlaces;
    S.placeById = prevById;
  }
});

test('Faz 1+2+3: Model çözücü (Beko BM 4144), Akıllı Av Panosu (Rossmann Advent Calendar), Kendini Öğrenen DB & 7 acil gam', async () => {
  const { resolveModelQuery } = await import('../src/lib/modelResolver.js');
  const { buildHuntPlan, getNearbyHuntTargets } = await import('../src/lib/huntPlanner.js');
  const { recordDiscovery, lookupBarcodeLocal } = await import('../src/lib/learningEngine.js');
  const { customProductId } = await import('../src/lib/state.js');

  // 1) Model kodu & seri ayrıştırma
  const m = resolveModelQuery('BEKO BM 4144 bulaşık makinesi');
  assert.equal(m.brand, 'Beko');
  assert.equal(m.modelCode, 'BM 4144');
  assert.equal(m.seriesKey, 'beko|bm');

  const prevPlaces = S.places;
  const prevById = S.placeById;
  try {
    const bekoTuzla = P('Beko Tuzla Bayii', 'beyaz_esya', { lat: C[0] + 0.001, lon: C[1] });
    const bekoPendik = P('Beko Pendik Yetkili Bayii', 'beyaz_esya', { lat: C[0] + 0.003, lon: C[1] });
    const mediaMarkt = P('MediaMarkt', 'elektronik', { lat: C[0] + 0.002, lon: C[1] });
    const spotEsnaf = P('Yıldız Beyaz Eşya', 'beyaz_esya', { lat: C[0] + 0.0025, lon: C[1] });
    const ross1 = P('Rossmann Tuzla', 'kozmetik', { lat: C[0] + 0.001, lon: C[1] + 0.001 });
    const ross2 = P('Rossmann Pendik', 'kozmetik', { lat: C[0] + 0.002, lon: C[1] + 0.001 });
    const ross3 = P('Rossmann Viaport', 'kozmetik', { lat: C[0] + 0.003, lon: C[1] + 0.001 });
    const gratis = P('Gratis', 'kozmetik', { lat: C[0] + 0.0015, lon: C[1] + 0.001 });
    const tesisat = P('Öz Klima & Tesisat', 'tesisat', { lat: C[0] + 0.001, lon: C[1] - 0.001 });
    const kirtasiye = P('Bilgi Kitap & Kırtasiye', 'kitapci', { lat: C[0] + 0.0012, lon: C[1] - 0.001 });
    const sarkuteri = P('Kars Mandıra Şarküteri', 'sarkuteri', { lat: C[0] + 0.0014, lon: C[1] - 0.001 });

    const extra = [...prevPlaces, bekoTuzla, bekoPendik, mediaMarkt, spotEsnaf, ross1, ross2, ross3, gratis, tesisat, kirtasiye, sarkuteri];
    S.places = extra;
    S.placeById = new Map(extra.map((p) => [p.id, p]));

    // 2) Beko BM 4144: Yetkili bayi > Zincir > Bağımsız
    const rBeko = search('BEKO BM 4144 bulaşık makinesi', C, { sort: 'onerilen', noAutoExpand: true });
    assert.ok(rBeko.results.length >= 3, 'Beko BM 4144 aday dükkanlar getirmeli');
    assert.equal(rBeko.results[0].place.name, 'Beko Tuzla Bayii', 'Yetkili bayi 1. sırada gelmeli');

    // 3) Kardeş seri öğrenme: Beko BM 4044 Pendik bayisinde doğrulanınca BM 4144 aramasında seri teyitli görünür
    recordDiscovery({ name: 'Beko BM 4044 Bulaşık Makinesi', place: bekoPendik, userId: 'u_avci1' });
    const hBekoId = 'h_test_beko_4144';
    await addEvent({ type: 'help', id: hBekoId, lat: C[0], lon: C[1], text: 'BEKO BM 4144 bulaşık makinesi' });
    const planBeko = buildHuntPlan(S.help.get(hBekoId), C);
    const pendikCand = planBeko.candidates.find((x) => x.place.id === bekoPendik.id);
    assert.ok(pendikCand && pendikCand.badge === 'Kardeş seri teyitli', `Pendik bayisi kardeş seri teyitli olmalı: ${pendikCand?.badge}`);

    // 4) Rossmann Advent Calendar akıllı eleme: 1. şubede yok -> elenir, 2. şubede avcı yok der (+5 XP) -> elenir, 3. şube 1. sıraya çıkar!
    await addEvent({ type: 'absent', placeId: ross1.id, productId: customProductId('Rossmann Advent Calendar'), name: 'Rossmann Advent Calendar' });
    const hRossId = 'h_test_ross_adv';
    await addEvent({ type: 'help', id: hRossId, lat: C[0], lon: C[1], text: 'Rossmann Advent Calendar' });
    const p1 = buildHuntPlan(S.help.get(hRossId), C);
    assert.ok(p1.eliminated.some((e) => e.place.id === ross1.id), 'Rossmann Tuzla elenenlerde olmalı');
    assert.ok(!p1.candidates.some((c) => c.place.id === gratis.id), 'Rossmann özel ürünü için Gratis önerilmemeli');
    assert.ok(p1.candidates.some((c) => c.place.id === ross2.id), 'Rossmann Pendik adaylarda olmalı');

    const missRes = await addEvent({ type: 'helpCheckMiss', helpId: hRossId, placeId: ross2.id, note: 'Stok bitmiş' });
    assert.ok(missRes.xp >= 5, `Avcı yok bildirimiyle +5 Keşif XP kazanmalı (gelen: ${missRes.xp})`);
    const p2 = buildHuntPlan(S.help.get(hRossId), C);
    assert.ok(p2.eliminated.some((e) => e.place.id === ross2.id), 'Rossmann Pendik elenenlere geçmeli');
    assert.equal(p2.candidates[0]?.place.id, ross3.id, 'Rossmann Viaport 1. aday olmalı');

    // Proaktif avcı geofence: başka kullanıcının çağrısında Viaport yakınından geçen avcıyı yakala
    S.help.get(hRossId).u = 'c_baska_kullanici';
    const nearbyHits = getNearbyHuntTargets(ross3.lat, ross3.lon, 200);
    assert.ok(nearbyHits.some((x) => x.help.id === hRossId && x.candidate.place.id === ross3.id), 'Yakından geçen avcıya aday hedef önerilmeli');

    // 5) Barkod hafızası (offline-first)
    recordDiscovery({ name: 'Eti Canga 45g', barcode: '8690526012345', place: by['A101'], userId: 'me' });
    assert.equal(lookupBarcodeLocal('8690526012345')?.name, 'Eti Canga 45g');

    // 6) 7 yüksek aciliyetli gam: klima borusu, CR2032, glutensiz, 3D Yayınları, Kars kaşarı, PLA filament, Catan
    assert.ok(search('klima bakır borusu', C, { noAutoExpand: true }).results.some((x) => x.place.id === tesisat.id), 'klima borusu tesisatçı getirmeli');
    assert.ok(search('CR2032 saat pili', C, { noAutoExpand: true }).results.some((x) => x.place.cat === 'elektronik'), 'CR2032 elektronik/elektrik getirmeli');
    assert.ok(search('3D Yayınları AYT Matematik', C, { noAutoExpand: true }).results.some((x) => x.place.id === kirtasiye.id), '3D Yayınları kitapçı getirmeli');
    assert.ok(search('Kars eski kaşarı', C, { noAutoExpand: true }).results.some((x) => x.place.id === sarkuteri.id), 'Kars kaşarı şarküteri getirmeli');
    assert.ok(search('PLA 3D yazıcı filamenti', C, { noAutoExpand: true }).results.some((x) => x.place.cat === 'elektronik'), 'PLA filament elektronik getirmeli');
    assert.ok(search('Catan kutu oyunu', C, { noAutoExpand: true }).results.some((x) => x.place.id === kirtasiye.id), 'Catan kitapçı getirmeli');
  } finally {
    S.places = prevPlaces;
    S.placeById = prevById;
  }
});

test('AR pusula & 3B zemin projeksiyonu: sıfıra bölme/NaN yok, 4 kadran kararlı', async () => {
  const { compassHeading, projectGround } = await import('../src/lib/geo.js');

  // 0..360 her açıda ve dik tutuşta (beta=90, gamma=0) asla NaN veya geçersiz derece üretmemeli
  for (const a of [0, 45, 90, 135, 180, 225, 270, 315]) {
    for (const b of [0, 45, 85, 90, 95]) {
      const h = compassHeading(a, b, 0);
      assert.ok(Number.isFinite(h) && h >= 0 && h < 360, `Geçersiz pusula açısı: a=${a} b=${b} -> ${h}`);
    }
  }
  // 3B zemin projeksiyonu: öndeki nokta ekran içinde, arkadaki nokta null
  const cam = { W: 400, H: 800, f: 420, heading: 0, horizonY: 400 };
  const front = projectGround(0, 10, cam);
  assert.ok(front && Math.abs(front.x - 200) < 0.1 && front.y > 400 && front.y < 800, 'Ön nokta ufuk altında ortalanmalı');
  assert.equal(projectGround(150, 10, cam), null, 'Arkada kalan nokta çizilmemeli');
});

test('v3.9.0 Gelir (1 dk reklam + Tam Sürüm/Esnaf Pro) & Esnaf VKN doğrulama + kendi dükkanına puan engeli', async () => {
  const { MONETIZE_CONFIG, needsInterstitialAd, markAdWatched, isPremium } = await import('../src/lib/monetize.js');
  const { validateTurkishVkn, validateTurkishTckn, validateTaxNumber, isOwnShop } = await import('../src/lib/merchantAuth.js');
  const { saveSettings } = await import('../src/lib/state.js');

  // 1) 1 dakika (60 sn) reklam soğuma kuralı
  assert.equal(MONETIZE_CONFIG.adCooldownMs, 60000);
  await saveSettings({ premium: false, merchantPro: false, promoCode: '', isAdmin: false, lastAdAt: 0 });
  assert.equal(needsInterstitialAd(100000), true, 'İlk aksiyonda reklam gerekli');
  await markAdWatched(100000);
  assert.equal(needsInterstitialAd(130000), false, '30 sn sonra soğuma devam etmeli');
  assert.equal(needsInterstitialAd(161000), true, '61 sn sonra tekrar reklam gösterilmeli');

  // Esnaf Pro veya Tam Sürüm -> 0 reklam
  await saveSettings({ merchantPro: true });
  assert.equal(isPremium(), true);
  assert.equal(needsInterstitialAd(999999), false, 'Esnaf Pro tamamen reklamsız olmalı');
  await saveSettings({ merchantPro: false, premium: false });

  // 2) Resmi GİB 10 haneli VKN & 11 haneli TCKN doğrulaması
  // Geçerli VKN üret (algoritmik kontrol): ilk 9 hane '123456789' için doğru kontrol basamağı hesapla
  assert.equal(validateTurkishVkn('1234567890'), true, '1234567890 resmi GİB VKN kuralına uymalı');
  assert.equal(validateTurkishVkn('1234567891'), false, 'Hatalı kontrol basamaklı VKN reddedilmeli');
  assert.equal(validateTurkishTckn('10000000146'), true, 'Geçerli 11 haneli TCKN kabul edilmeli');
  assert.equal(validateTurkishTckn('10000000145'), false, 'Hatalı TCKN reddedilmeli');
  assert.equal(validateTaxNumber('12345').ok, false, 'Eksik haneli vergi no reddedilmeli');

  // 3) Kendi onaylı dükkanına puan verme / yorum yapma YASAĞI
  const ownId = by['Güneş Fırını'].id;
  await saveSettings({ merchantAccount: { appId: 'ma_test', placeId: ownId, placeName: 'Güneş Fırını', status: 'approved' } });
  assert.equal(isOwnShop(ownId), true);
  const blockedRate = await addEvent({ type: 'rate', placeId: ownId, productId: 'simit', name: 'Simit', r: 5, text: 'Harika' });
  assert.equal(blockedRate.blockedOwnRating, true, 'Esnaf kendi dükkanına puan verememeli!');
  await saveSettings({ merchantAccount: null });
});
