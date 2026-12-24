# Pakhet — 6698 Sayılı KVKK Aydınlatma Metni ve Açık Rıza Beyanı

**Veri Sorumlusu:** Batmaz Labs  
**Web Sitesi:** https://batmazlabs.com  
**İletişim / KVKK Başvuru E-postası:** support@batmazlabs.com  
**Gizlilik ve Veri Silme URL:** https://batmazlabs.com/privacy.html (#delete)  
**Yürürlük Tarihi:** 24.12.2026

---

## 1. Aydınlatma Metni (KVKK Madde 10)

### 1.1. Hangi Verileri İşliyoruz? (Sıfır Kişisel Kimlik / 0 PII İlkesi)
Pakhet uygulaması sizden **ad-soyad, T.C. kimlik numarası, telefon numarası, kişisel e-posta adresi, açık ev adresi veya rehber verisi talep etmez.** Yalnızca uygulamanın çalışması için zorunlu veya açık rızanıza tabi aşağıdaki veriler işlenir:
1. **Profil Tercihleri:** Seçtiğiniz takma ad (mahlas), avatar tasarımı, dil ve harita görünümü tercihi.
2. **Konum Bilgisi (İsteğe Bağlı):** Çevrenizdeki dükkan ve ürünleri göstermek, 50 m içinde gerçek kontrol doğrulaması yapmak, harici harita yolculuğunda hedefe varışta AR kamerasını önermek ve (onay verirseniz) yakındaki açık çağrılar ile alışveriş sonrası yorum hatırlatmalarını tetiklemek.
3. **Topluluk Katkıları:** Gönüllü olarak girdiğiniz ürün varlık teyitleri, stok adetleri, puanlar, yorumlar, yeni dükkan kayıtları ve raf fotoğrafları.
4. **Şifreli Yerel Alışveriş / Ziyaret Kasası (Açık Rızaya Tabi):** Ziyaret süreleri ve ürün/yemek kategori özetleri, açık rıza verdiğiniz takdirde yalnızca cihazınızda **AES-256-GCM** ile şifrelenerek saklanır.
5. **Anonim Teknik Teşhis & Güvenlik Kayıtları (0 PII):** Uygulama çökmeleri (cihaz modeli, işletim sistemi, uygulama sürümü, hata izi) ve yasa dışı arama engelleme kategori özeti (geri döndürülemez özet/hash) yalnızca hizmet kalitesi ve hukuki güvenlik amacıyla işlenir.

### 1.2. Veri Güvenliği Tedbirleri (KVKK Madde 12)
- Tüm ağ trafiği HTTPS / TLS 1.2+ ile şifrelenir.
- Android cihazlarda `android:allowBackup="false"` uygulanarak silinen verilerin geri gelmesi engellenir.
- Bulut veritabanında (Supabase) tüm tablolarda Satır Bazlı Güvenlik (RLS) zorunludur; çökme ve olay tabloları anonim kullanıcılar için yalnızca yazılabilir (INSERT-only) olup hiçbir kullanıcı başka bir kullanıcının verisini okuyamaz.

### 1.3. KVKK Madde 11 Kapsamındaki Haklarınız
Dilediğiniz zaman **Ayarlar & KVKK** ekranından veya **support@batmazlabs.com** adresine yazarak:
- Verilerinizin işlenip işlenmediğini öğrenme,
- Verilerinizi JSON formatında dışa aktarma,
- Açık rızanızı (arka plan konumu, alışveriş hatırlatması, şifreli yerel kasa) tek dokunuşla geri alma,
- Katkı ve arama geçmişinizi temizleme veya profilinizi ve tüm verilerinizi kalıcı olarak silme
haklarına sahipsiniz.

---

## 2. Açık Rıza Beyanı (İsteğe Bağlı Özellikler İçin)

Aşağıdaki rızalar **uygulamanın temel arama ve harita işlevlerini kullanmak için zorunlu değildir**; kurulum sırasında veya Ayarlar ekranından ayrı ayrı açılıp kapatılabilir:

- [ ] **Arka Plan Konumu & Alışveriş Sonrası Hatırlatma Rızası:** Uygulama kapalıyken hedefe varış AR bildirimi, yakındaki açık avlar ve dükkan bekleme süresine bağlı *"Yakınlarda alışveriş yaptın mı?"* hatırlatmalarını almak için arka plan konum erişimine açık rıza veriyorum.
- [ ] **Şifreli Yerel Alışveriş & Yeme Alışkanlığı Kasası Rızası:** Önerilerin kişiselleştirilmesi amacıyla ziyaret ve kategori özetlerimin cihazımda AES-256-GCM ile şifrelenerek saklanmasına açık rıza veriyorum. (Rızamı geri aldığımda şifreli kasanın anında silineceğini biliyorum.)
