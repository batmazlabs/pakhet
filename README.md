# Pakhet

Dükkanı değil, **ürünü** arayan yerel bulucu. Android uygulaması; web kısmı Vite, kabuk WebView (Gradle yok).

## Nasıl çalışır
- **Dükkanlar:** OpenStreetMap + Overture. `pipeline/` haftada bir Türkiye karelerini üretir, GitHub Pages'ten okunur.
- **Tahmin:** `src/data/assortment.js`. Zincirlerin reyonları kendi sitelerinden, diğer dükkanlar tür listesinden gelir. Rastgelelik yoktur.
- **Gerçek bilgi:** Kullanıcının “Var / Yok”, stok, puan ve çağrıları. Supabase'de `cloud_events` tablosuna yalnızca eklenir.
- **Harita:** OpenFreeMap vektör kareleri, stil `src/ui/mapStyle.js`.
- **Yol tarifi:** OSRM (`src/lib/route.js`, `src/ui/nav.js`), yürürken AR (`src/ui/ar.js`), toplu taşıma için Vibilia.

## Komutlar
```
npm ci && npm run dev
npm run build
node --test tests/pakhet.test.mjs
python3 android/build_apk.py --dist dist --out pakhet.apk
```

## Kurulum notu (bir kez)
`supabase/2026-12-24-cloud-events.sql` dosyası Supabase SQL Editor'de çalıştırılmalı. Çalıştırılmadan katkılar telefonda bekler, başkalarına gitmez.

## Yayına açmadan önce
OSRM ortak sunucusu yalnızca küçük kullanım içindir; kullanıcı artınca kendi rota sunucusu gerekir.
