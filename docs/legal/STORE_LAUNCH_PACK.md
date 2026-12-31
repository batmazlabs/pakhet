# Batmaz Labs — Pakhet Küresel Bulut, Mağaza & Monetizasyon Yayın Paketi

> **Önemli Not:** Google Play Console, App Store Connect, AdMob/AdSense, Cloudflare, Supabase ve GitHub hesap girişleri kişisel kimlik doğrulama (2FA / ödeme / vergi) gerektirdiği için yapay zeka tarafından otomatik yapılamaz. Ancak bu paketle birlikte **tüm kod, SQL şemaları, GitHub Actions bulut boru hatları, hukuk sayfaları ve mağaza metinleri %100 hazır** hale getirilmiştir. Aşağıdaki sırayla ilerleyerek 30 dakika içinde yayına geçebilirsiniz.

---

## 1. GitHub + 81 İl & Küresel Bulut Dizinini Yayına Alma (Ücretsiz)

1. GitHub'da `pakhet` reposunu oluşturun (veya `batmazlabs` organizasyonu altında).
2. Bu klasörü (`c:\Users\bbatmaz\Desktop\Pakhet`) ayrı deploy key (`~/.ssh/id_ed25519_pakhet`) ile push edin:
   ```bash
   git init
   git add .
   git commit -m "Pakhet v3.4.0 — Global Sharded Cloud Ready"
   git branch -M main
   git remote add origin git@github.com:<org>/pakhet.git
   git push -u origin main
   ```
3. **GitHub → Settings → Pages → Source: GitHub Actions** açın.
4. **GitHub → Actions → "Build & Publish Pakhet Cloud Directory (81 Provinces TR + Global Shards)"** işini çalıştırın (`scope = tr-all-81`).
   - Bu iş **81 ilin tamamını** OpenStreetMap + Overture Maps (Foursquare Apache 2.0) üzerinden ücretsiz olarak indirir, 2 km'lik karelere (`tr/t/<a>_<b>.json`) böler ve yayınlar.
   - Ardından aynı işi `de`, `gb`, `fr`, `us`, `jp` vb. ülke kodlarıyla çalıştırarak küresel bölge parçacıklarını ekleyebilirsiniz.
5. `batmazlabs.com` Cloudflare / GitHub Pages köküne şu 3 dosyayı kopyalayın:
   - [docs/app-ads.txt](../app-ads.txt) → `https://batmazlabs.com/app-ads.txt`
   - [docs/version.json](../version.json) → `https://batmazlabs.com/version.json`
   - [docs/legal/privacy.html](./privacy.html) → `https://batmazlabs.com/pakhet-privacy.html`

---

## 2. Supabase Canlı Veritabanı & Keep-Alive Kurulumu (Ücretsiz Başlangıç)

1. https://supabase.com → Yeni proje (`pakhet-prod`, bölge: `eu-central-1`).
2. **SQL Editor**'a [supabase/schema.sql](../../supabase/schema.sql) dosyasını yapıştırıp çalıştırın (6 tablo: `crash_reports`, `app_events`, `cloud_places`, `cloud_catalog`, `cloud_offers`, `cloud_help_calls` — tamamı RLS korumalı, 0 PII).
3. **GitHub → Settings → Secrets → Actions** içine `SUPABASE_URL` ve `SUPABASE_ANON_KEY` ekleyin. Böylece `.github/workflows/supabase-keepalive.yml` her 3 günde bir veritabanını uyanık tutar.
4. Uygulamada canlı bağlantıyı açmak için derleme öncesi `window.PAKHET_SUPABASE_URL` ve `window.PAKHET_SUPABASE_ANON_KEY` (yalnızca herkese açık anon key — service_role anahtarı ASLA istemciye konmaz!) tanımlanır.

---

## 3. Google Play Console & App Store Connect Mağaza Metinleri

### Primary Language: **English (U.S.)** *(Zorunlu Birincil Dil)*
- **App Name:** `Pakhet — Local Product & Food Finder`
- **Short Description:** `Find any product or dish nearby, check live stock, and hunt local favorites.`
- **Full Description:**
  > Looking for a specific item, brand, or local dish nearby? **Pakhet** turns your city into a live, community-powered product and food radar.
  >
  > - **Search products, not just store names:** Typo-tolerant search understands brands, model codes (`Beko BM 4144`, `iPhone 18 Pro Max`, `Seiko 5`), and everyday items (`lahmacun`, `deodorant`, `bolt`, `air-conditioner copper pipe`).
  > - **Smart Hunt Board & Live Stock:** Start a hunt when an item is sold out online; checked shops are eliminated automatically and hunters are guided to the highest-probability remaining branches for multiplied XP.
  > - **In-App Navigation & Live View AR:** Turn-by-turn walking & driving guidance, live compass tape, mini-radar, and 3D AR ground arrows guide you right to the shop door.
  > - **Explorer & Merchant Modes:** Join as an Explorer or verify your store via tax ID to manage live stock and view read-only customer dish/product ratings.
  > - **Privacy-First (0 PII):** No real name, phone number, or ad-tracking IDs required.
  >
  > Privacy Policy: https://batmazlabs.com/pakhet-privacy.html
  > Account & Data Deletion: https://batmazlabs.com/pakhet-privacy.html#delete
  > Terms of Use (Apple Standard EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/

### Google Play & App Store Subscriptions (4 SKUs — `en-US` & `tr-TR`)
| Product ID (SKU) | `en-US` Title | `tr-TR` Başlık |
|---|---|---|
| `pakhet_premium_monthly` | Pakhet Full Access — Monthly | Pakhet Tam Sürüm — Aylık |
| `pakhet_premium_yearly` | Pakhet Full Access — Yearly | Pakhet Tam Sürüm — Yıllık |
| `pakhet_merchant_monthly` | Pakhet Merchant Pro — Monthly | Pakhet Esnaf Pro — Aylık |
| `pakhet_merchant_yearly` | Pakhet Merchant Pro — Yearly | Pakhet Esnaf Pro — Yıllık |

### v3.9.0 Release Notes ("What's New")
- **`en-US`:** Smart Hunt Board with checked-shop elimination, model-code dealer routing, upgraded Live View AR (compass tape, mini-radar & 3D ground beacon), 1-second barcode scanner, Explorer/Merchant account modes with tax verification, and ad-free Monthly/Yearly subscriptions.
- **`tr-TR`:** Akıllı Av Panosu (elenen dükkanlar + sıradaki hedefler), model kodu ve bayi önceliklendirme, yenilenen AR Live View (pusula şeridi, mini-radar ve 3B zemin halkası), 1 saniyede barkod okuyucu, Kaşif/Esnaf hesap sistemi ve reklamsız Aylık/Yıllık Tam Sürüm & Esnaf Pro abonelikleri.
- **Marketing URL (App Store — ZORUNLU):** `https://batmazlabs.com`
- **Support URL:** `https://batmazlabs.com`
- **Privacy Policy URL:** `https://batmazlabs.com/pakhet-privacy.html`

### Secondary Localization: **Turkish (`tr-TR`)**
- **Uygulama Adı:** `Pakhet — Ürün, Stok & Lezzet Avı`
- **Kısa Açıklama:** `Aradığın ürün veya lezzeti çevrende bul, canlı stoğu gör, avcı ol XP kazan.`
- **Marketing URL (App Store — ZORUNLU):** `https://batmazlabs.com`
- **Alt Bilgi Linkleri:**
  - Gizlilik Politikası & KVKK: `https://batmazlabs.com/pakhet-privacy.html`
  - Hesap ve Veri Silme: `https://batmazlabs.com/pakhet-privacy.html#delete`
  - Kullanım Koşulları (EULA): `https://www.apple.com/legal/internet-services/itunes/dev/stdeula/`

---

## 4. AdMob / AdSense Başvuru & Marka Güvenliği Kontrol Listesi

1. **Google AdMob** (mobil uygulama reklamları için AdSense yerine AdMob kullanılır; aynı Google yayıncı hesabına `pub-5132681986707730` bağlanır):
   - Android uygulaması (`com.pakhet.app`) ve iOS uygulaması ekleyin.
   - `https://batmazlabs.com/app-ads.txt` yayında olduğu için doğrulama otomatik geçer.
   - **Hassas Kategoriler KAPALI:** Alkol, Kumar ve Bahis (18+), Sosyal Kumar, Flört, Siyaset, Din, Kilo Verme, Cinsel Sağlık.
   - **İçerik Derecelendirmesi:** Maksimum **G (Genel Kitleler)**.
2. **Google Play Data Safety & Arka Plan Konum Beyanı:**
   - **Arka plan konum kullanım amacı videosu (30–60 sn gerçek cihaz):**
     1. Kullanıcı bir dükkan seçip *Yol tarifi* başlatır → harici harita açılır → varınca *Gideceğin yere yakınsın! AR ile bul* bildirimi gelir.
     2. Kullanıcı Ayarlar'da isteğe bağlı *Alışveriş sonrası hatırlatma* iznini gösterir → 1 dk bekleme sonrası bildirim gelir.
   - **Kişisel Veri Toplama:** 0 PII, şifreli iletim, uygulama içi + web veri silme linki aktif.
   - **Kapalı Test (Android):** En az **25–30 `@gmail.com`** adresini BCC ile davet edin (12 aktif testçi × 14 gün barajı).
3. **App Store Connect (iOS):**
   - `Pricing & Availability` → **China mainland hariç 174 ülke**.
   - `ITSAppUsesNonExemptEncryption: false`, 20 dil `CFBundleLocalizations` ([docs/ios-Info-Localizations.plist](../ios-Info-Localizations.plist)), [docs/ios-PrivacyInfo.xcprivacy](../ios-PrivacyInfo.xcprivacy).
   - Harici promo kod alanı iOS'ta otomatik gizli (`!isIOS()` — Apple Guideline 3.1.1 uyumlu).
