# Pakhet — 6698 Sayılı KVKK Aydınlatma Metni ve Açık Rıza Beyanı

**Veri Sorumlusu:** Batmaz Labs  
**Web Sitesi:** https://batmazlabs.com  
**İletişim / KVKK Başvuru E-postası:** support@batmazlabs.com  
**Gizlilik ve Veri Silme URL:** https://batmazlabs.com/pakhet-privacy.html (#delete)  
**Yürürlük Tarihi:** 25.12.2026

---

## 1. Aydınlatma Metni (KVKK Madde 10)

### 1.1. Hangi Verileri İşliyoruz?
Pakhet'te üyelik yoktur; **ad-soyad, T.C. kimlik numarası, telefon numarası, e-posta adresi veya rehber verisi istenmez.**

**Yalnızca telefonda kalanlar:** takma ad, avatar, fotoğraflar, arama geçmişi, son ziyaretler, anlık konum ve (onay verilirse) AES-256-GCM ile şifrelenen ziyaret özetleri.

**Buluta (Supabase) rastgele kurulum numarasıyla gönderilenler:** Var/Yok bilgisi, stok, fiyat, not, puan, yorum, hata bildirimi, dükkan girişi işareti; çağrı metni ve yaklaşık 100 metreye yuvarlanmış konumu; eklenen dükkanın adı, türü, adresi ve konumu. Bu kayıtları diğer kullanıcılar görür.

**Gönderilebilecek hata kayıtları:** çökme anında cihaz modeli, işletim sistemi, uygulama sürümü, dil ve hata metni; engellenen yasa dışı aramada yalnızca konunun türü.

Hizmet sağlayıcılar ve saklama süreleri: https://batmazlabs.com/pakhet-privacy.html

### 1.2. Veri Güvenliği Tedbirleri (KVKK Madde 12)
- Tüm ağ trafiği HTTPS / TLS 1.2+ ile şifrelenir.
- Android cihazlarda `android:allowBackup="false"` uygulanarak silinen verilerin geri gelmesi engellenir.
- Bulut veritabanında (Supabase) tüm tablolarda Satır Bazlı Güvenlik (RLS) zorunludur; çökme ve olay tabloları yalnızca yazılabilir. Katkılar herkese açıktır; bir katkıyı yalnızca gönderen telefon silebilir.

### 1.3. KVKK Madde 11 Kapsamındaki Haklarınız
Dilediğiniz zaman **Ayarlar & KVKK** ekranından veya **support@batmazlabs.com** adresine yazarak:
- Verilerinizin işlenip işlenmediğini öğrenme,
- Verilerinizi JSON formatında dışa aktarma,
- Açık rızanızı (arka plan konumu, alışveriş hatırlatması, şifreli yerel kasa) tek dokunuşla geri alma,
- Katkı ve arama geçmişinizi temizleme veya profilinizi ve tüm verilerinizi kalıcı olarak silme
haklarına sahipsiniz. Buluttaki katkıların silinmesi için internet bağlantısı gerekir; eklenen dükkanlar e-postayla bildirilerek kaldırılır.

---

## 2. Açık Rıza Beyanı (İsteğe Bağlı Özellikler İçin)

Aşağıdaki rızalar **uygulamanın temel arama ve harita işlevlerini kullanmak için zorunlu değildir**; kurulum sırasında veya Ayarlar ekranından ayrı ayrı açılıp kapatılabilir:

- [ ] **Arka Plan Konumu & Alışveriş Sonrası Hatırlatma Rızası:** Uygulama kapalıyken hedefe varış AR bildirimi, yakındaki açık avlar ve dükkan bekleme süresine bağlı *"Yakınlarda alışveriş yaptın mı?"* hatırlatmalarını almak için arka plan konum erişimine açık rıza veriyorum.
- [ ] **Şifreli Yerel Alışveriş & Yeme Alışkanlığı Kasası Rızası:** Önerilerin kişiselleştirilmesi amacıyla ziyaret ve kategori özetlerimin cihazımda AES-256-GCM ile şifrelenerek saklanmasına açık rıza veriyorum. (Rızamı geri aldığımda şifreli kasanın anında silineceğini biliyorum.)
