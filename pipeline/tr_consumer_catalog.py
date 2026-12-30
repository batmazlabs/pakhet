"""Pakhet Master Data — 14 Gerçek İnsan Tüketim Dikeyine Göre Türkiye Tüketici SKU Kataloğu.

TÜİK COICOP-2018 hanehalkı harcama grupları + ETBİS Türkiye e-ticaret arama hacmi +
günlük sokak/acil ihtiyaç haritası temel alınarak hazırlanmıştır.
Sıfır B2B/endüstriyel çöp (balya makinesi, at nalı çivisi vb. YOKTUR).
"""
import hashlib

DOMAINS = [
    ("D01_SUPERMARKET", "Süpermarket & Hızlı Tüketim (FMCG)", "Gıda, içecek, atıştırmalık, süt, kahvaltılık, makarna, noodle, soslar", "market,bakkal,tekel_bufe"),
    ("D02_YEME_ICME", "Dışarıda Yeme-İçme & Lokal Lezzetler", "Lahmacun, kebap, döner, çorba, fırın/börek, kahve, tatlı, sokak lezzetleri, manav/kasap/aktar", "restoran,kebapci,donerci,corbaci,firin,pastane,kafe,tatlici,sokak_lezzeti,manav,kasap,balikci,kuruyemis,aktar"),
    ("D03_KOZMETIK", "Kişisel Bakım, Kozmetik & Dermokozmetik", "Deodorant, güneş kremi, cilt bakımı, şampuan, makyaj, parfüm, ağız/tıraş bakımı", "kozmetik,eczane,market"),
    ("D04_EV_TEMIZLIK", "Ev Temizlik, Mutfak & Züccaciye", "Deterjan, bulaşık/çamaşır kapsülü, kağıt ürünleri, termos, kahve ekipmanı, küçük ev aletleri", "market,zuccaciye,ev_dekor,elektronik"),
    ("D05_GIYIM_AYAKKABI", "Giyim, Ayakkabı & Aksesuar (Marka + Model)", "Sneaker, outdoor ayakkabı, bot, günlük/spor giyim, iç giyim, çanta, valiz, gözlük", "ayakkabi,giyim,spor,avm"),
    ("D06_ELEKTRONIK", "Elektronik, Telefon & Bilgisayar Aksesuarları", "Telefon, kulaklık, şarj adaptörü/kablo, powerbank, kılıf, pil, bilgisayar/oyun aksesuarı", "elektronik,telefoncu,bilgisayar"),
    ("D07_ECZANE_SAGLIK", "Eczane (OTC) & Sağlık Takviyesi", "Vitamin, mineral, omega-3, kolajen, lens solüsyonu, yara bandı, ateş ölçer, ortopedi", "eczane,medikal"),
    ("D08_YAPI_OTO", "Yapı Market, Hırdavat & Oto Bakım", "WD-40, yapıştırıcı, silikon, matkap, LED ampul, priz, kilit, motor yağı, silecek, akü", "yapi_market,hirdavat,oto_parca,oto_bakim"),
    ("D09_KITAP_KIRTASIYE", "Kitap, Dergi, Kırtasiye & Hobi", "Dergiler (Yacht Türkiye vb.), kitap, sınav kaynağı, kalem/defter, Lego, kutu oyunu, müzik", "kirtasiye,kitapci,oyuncak,muzik"),
    ("D10_ANNE_BEBEK", "Anne, Bebek & Oyuncak", "Bebek bezi, ıslak mendil, devam sütü, biberon, emzik, bebek bakımı, oyuncak", "bebek,market,eczane,oyuncak"),
    ("D11_EVCIL_HAYVAN", "Evcil Hayvan (Petshop)", "Kedi/köpek maması, yaş mama, kedi kumu, malt/ödül, tasma, taşıma çantası", "petshop,market"),
    ("D12_SPOR_OUTDOOR", "Spor, Outdoor & Kamp", "Çadır, kamp ekipmanı, yoga/fitness, yüzme, bisiklet, tenis/padel, protein/kreatin", "spor,outdoor,eczane"),
    ("D13_HEDIYE_CICEK", "Hediye, Çiçek, Parti & Mevsimsel/Niş", "Taze çiçek, orkide, parti/balon, advent calendar, kutu çikolata, seyahat aksesuarı, şemsiye", "cicekci,hediyelik,pastane,kozmetik,market"),
    ("D14_GUNLUK_HIZMET", "Sokakta Acil İhtiyaç & Yerel Hizmetler", "Çilingir, anahtar, terzi, lostra, kuru temizleme, fotokopi/vesikalık, saat pili, ekran tamiri", "cilingir,terzi,lostra,kuru_temizleme,kirtasiye,saatci,telefoncu"),
]

# Structured (domain_id, sub_category, brand, product_name, variants_list, store_types, aliases)
# Each entry expands into clean family + variant SKUs!
CURATED_BRAND_MODELS = [
    # ==================== D01: SÜPERMARKET & FMCG (Marka + Çeşit + Gramaj) ====================
    ("D01_SUPERMARKET", "Hazır Noodle", "Indomie", "Indomie Hazır Noodle 70g", ["Körili", "Tavuklu", "Sebzeli", "Özel Baharatlı", "Soya Soslu", "Dana Etli", "Jumbo Tavuklu 120g", "5'li Paket"], "market,bakkal", "indomi,nudıl,nodul,noodle,çabuk erişte"),
    ("D01_SUPERMARKET", "Hazır Noodle", "Knorr", "Knorr Çabuk Noodle", ["Körili", "Tavuklu", "Acılı", "Sebzeli", "Soya Soslu"], "market,bakkal", "knor noodle,çabuk makarna"),
    ("D01_SUPERMARKET", "Hazır Noodle", "Samyang", "Samyang Buldak Acı Ramen", ["Original 2x Spicy", "Carbonara", "Cheese", "Quattro Cheese"], "market", "kore noodle,buldak,ramen,acı noodle"),
    ("D01_SUPERMARKET", "Gazlı İçecek", "Coca-Cola", "Coca-Cola", ["Orijinal 330ml Kutu", "Zero Sugar 330ml Kutu", "Orijinal 1L", "Zero Sugar 1L", "Orijinal 2.5L", "Zero Sugar 2.5L", "Cam Şişe 200ml"], "market,bakkal,tekel_bufe", "kola,coka kola,koka kola,zero,şekersiz kola"),
    ("D01_SUPERMARKET", "Gazlı İçecek", "Pepsi", "Pepsi", ["Orijinal 330ml", "Max 330ml", "Orijinal 1L", "Max 1L", "Twist Limonlu", "2.5L"], "market,bakkal,tekel_bufe", "pepsi max,kola"),
    ("D01_SUPERMARKET", "Gazlı İçecek", "Schweppes", "Schweppes", ["Mandarin 1L", "Tonic Water 1L", "Bitter Lemon 1L", "Pomegranate 1L", "250ml Cam"], "market,bakkal,tekel_bufe", "şveps,tonik,mandarin"),
    ("D01_SUPERMARKET", "Enerji İçeceği", "Red Bull", "Red Bull Enerji İçeceği", ["Klasik 250ml", "Sugarfree 250ml", "White Edition Hindistan Cevizi", "Yellow Edition Tropikal", "Summer Edition", "355ml", "4'lü Paket"], "market,bakkal,tekel_bufe", "redbul,enerji içeceği"),
    ("D01_SUPERMARKET", "Enerji İçeceği", "Monster", "Monster Energy 500ml", ["Original Yeşil", "Ultra White Şekersiz", "Mango Loco", "Pipeline Punch", "Ultra Paradise"], "market,bakkal,tekel_bufe", "monster enerji"),
    ("D01_SUPERMARKET", "Soğuk Çay", "Lipton", "Lipton Ice Tea", ["Şeftali 330ml", "Limon 330ml", "Mango 330ml", "Şeftali 1L", "Limon 1L", "2L"], "market,bakkal,tekel_bufe", "aysti,soğuk çay"),
    ("D01_SUPERMARKET", "Soğuk Çay", "Fuse Tea", "Fuse Tea", ["Şeftali 330ml", "Limon 330ml", "Mango Ananas 330ml", "Karpuz 330ml", "1L"], "market,bakkal,tekel_bufe", "fuzetea,soğuk çay"),
    ("D01_SUPERMARKET", "Maden Suyu", "Beypazarı", "Beypazarı Doğal Maden Suyu", ["Sade 6'lı", "Sade 24'lü Koli", "Limonlu 6'lı", "C+ Limonlu"], "market,bakkal", "soda,maden suyu"),
    ("D01_SUPERMARKET", "Maden Suyu", "Uludağ", "Uludağ Frutti & Maden Suyu", ["Sade Maden Suyu 6'lı", "Frutti Extra Limon", "Frutti Extra Orman Meyveli", "Efsane Gazoz 1L", "Portakallı Gazoz"], "market,bakkal", "gazoz,frutti,soda"),
    ("D01_SUPERMARKET", "Kahve", "Nescafe", "Nescafe", ["Gold 100g Cam Kavanoz", "Gold 200g", "Classic 100g", "3ü1 Arada Orijinal", "3ü1 Arada Sütlü Köpüklü", "2si1 Arada", "Xpress Original 250ml", "Xpress Black Roast"], "market,bakkal", "neskafe,granül kahve,soğuk kahve"),
    ("D01_SUPERMARKET", "Kahve", "Kurukahveci Mehmet Efendi", "Mehmet Efendi Türk Kahvesi", ["100g Paket", "250g Teneke Kutu", "500g Teneke Kutu", "Tek Fincanlık 12'li"], "market,bakkal", "türk kahvesi,mehmet efendi"),
    ("D01_SUPERMARKET", "Kahve", "Jacobs", "Jacobs Kahve", ["Monarch Filtre Kahve 250g", "Monarch Filtre Kahve 500g", "Monarch Gold 100g", "Cronat Gold 100g", "Barista Editions Çekirdek 1kg"], "market", "jakobs,filtre kahve"),
    ("D01_SUPERMARKET", "Kahve", "Tchibo", "Tchibo Kahve", ["Gold Selection 250g", "Family 250g", "Exclusive 250g", "Cafissimo Kapsül 10'lu", "Barista Espresso Çekirdek 1kg"], "market,kafe", "çibo,filtre kahve,kapsül kahve"),
    ("D01_SUPERMARKET", "Çay", "Çaykur", "Çaykur Siyah Çay", ["Rize Turist 1kg", "Tiryaki 1kg", "Filiz 1kg", "Kamelya 1kg", "Altınbaş 500g", "Organik Hemşin 400g", "42 No Tirebolu 500g"], "market,bakkal", "çay,rize çayı,dökme çay"),
    ("D01_SUPERMARKET", "Çikolata & Gofret", "Ülker", "Ülker Çikolata & Bisküvi", ["Çikolatalı Gofret 36g", "Albeni", "Metro", "Laviva", "Dido", "Caramio", "Antep Fıstıklı Kare 65g", "Sütlü Kare 65g", "Biskrem", "Halley", "Çizi", "Pötibör", "Probis", "İkram", "Çokoprens", "Rondo", "Saklıköy", "9 Kat Tat"], "market,bakkal,tekel_bufe", "ulker,gofret,çikolata,bisküvi"),
    ("D01_SUPERMARKET", "Çikolata & Bisküvi", "Eti", "Eti Çikolata & Atıştırmalık", ["Karam Gurme", "Canga", "Tutku", "Cin", "Hoşbeş Fındıklı", "Hoşbeş Çilekli", "Burçak", "Burçak Sütlü Çikolatalı", "Negro / Nero", "Popkek", "Browni Intense", "Puf", "Gong", "Crax", "Form Kepekli", "Lifalif Yulaf Ezmesi 500g", "Cicibebe 400g"], "market,bakkal,tekel_bufe", "eti,karam,tutku,burçak,yulaf"),
    ("D01_SUPERMARKET", "Çikolata & Sürme", "Nutella", "Nutella Fındık Kreması", ["400g", "630g", "750g", "Nutella B-Ready", "Nutella Biscuits"], "market,bakkal", "nutela,çikolata kreması,sürülebilir çikolata"),
    ("D01_SUPERMARKET", "Çikolata", "Kinder", "Kinder Çikolata", ["Kinder Bueno", "Kinder Bueno White", "Kinder Sürpriz Yumurta", "Kinder Pingui", "Kinder Süt Dilimi", "Kinder Delice", "Kinder Joy"], "market,bakkal", "kinder,bueno,sürpriz yumurta"),
    ("D01_SUPERMARKET", "Çikolata", "Milka", "Milka Çikolata", ["Alpine Milk 100g", "Oreo 100g", "Çilekli 100g", "Bütün Fındıklı 100g", "Bubbly", "Choco Moo"], "market,bakkal", "milka"),
    ("D01_SUPERMARKET", "Cips", "Lay's", "Lay's Patates Cipsi", ["Klasik Süper Boy", "Mevsim Yeşillikli", "Yoğurt ve Mevsim Yeşillikli", "Fırından Sade", "Fırından Yoğurtlu", "Baharatlı"], "market,bakkal,tekel_bufe", "leys,cips,patates cipsi"),
    ("D01_SUPERMARKET", "Cips", "Doritos", "Doritos Mısır Cipsi", ["Nacho Peynirli", "Taco Baharatlı", "Hot Corn Acılı", "Extreme", "Risk", "Dip Soslu"], "market,bakkal,tekel_bufe", "doritos,mısır cipsi"),
    ("D01_SUPERMARKET", "Cips", "Pringles", "Pringles 165g", ["Original", "Sour Cream & Onion", "Paprika", "Hot & Spicy", "Texas BBQ", "Cheesy Cheese"], "market,tekel_bufe", "pringıls,kutu cips"),
    ("D01_SUPERMARKET", "Sağlıklı Atıştırmalık", "Züber", "Züber Doğal Bar & Cips", ["Fıstık Ezmeli Bar", "Antep Fıstıklı Bar", "Çilekli Bar", "Nohut Cipsi", "Lokma", "Fıstık Ezmesi 315g", "Kakaolu Fındık Kreması"], "market,eczane", "zuber,şekersiz bar,protein bar"),
    ("D01_SUPERMARKET", "Süt & Süt Ürünleri", "Sütaş", "Sütaş Süt & Peynir", ["Tam Yağlı Süt 1L", "Yarım Yağlı Süt 1L", "Laktozsuz Süt 1L", "Süzme Peynir 500g", "Kaşar Peyniri 400g", "Kaymaklı Yoğurt 1kg", "Ayran 1L", "Tereyağı 250g", "Krem Peynir"], "market,bakkal", "sutas,süt,yoğurt,peynir,ayran"),
    ("D01_SUPERMARKET", "Süt & Süt Ürünleri", "Pınar", "Pınar Süt & Şarküteri", ["Süt 1L", "Protein Süt Kakaolu 500ml", "Protein Süt Vanilyalı 500ml", "Labne 180g", "Labne 400g", "Beyaz Peynir", "Sosis Uzun", "Sucuk"], "market,bakkal", "pinar,labne,protein süt"),
    ("D01_SUPERMARKET", "Süt & Bitkisel Süt", "Alpro", "Alpro Bitkisel Süt 1L", ["Badem Sütü Şekersiz", "Yulaf Sütü Barista", "Hindistan Cevizi Sütü", "Soya Sütü"], "market", "badem sütü,yulaf sütü,vegan süt"),
    ("D01_SUPERMARKET", "Dondurma", "Algida", "Algida Dondurma", ["Magnum Classic", "Magnum Badem", "Magnum Beyaz", "Magnum Double Çikolata", "Cornetto Disc", "Carte d'Or Classic", "Maraş Usulü", "Nogger Sandwich", "Twister"], "market,bakkal", "magnum,kornetto,dondurma"),
    ("D01_SUPERMARKET", "Makarna & Sos", "Barilla", "Barilla Makarna & Sos", ["Spaghetti No.5 500g", "Penne Rigate 500g", "Fusilli 500g", "Tagliatelle", "Lazanya Yaprağı", "Pesto Genovese Sos 190g", "Arrabbiata Sos 400g", "Napoleatana Sos"], "market", "barilla,spagetti,pesto sos,lazanya"),
    ("D01_SUPERMARKET", "Sos & Çeşni", "Heinz", "Heinz Soslar", ["Ketçap 460g", "Ketçap 700g", "Mayonez 400g", "Barbekü Sos", "Ranch Sos", "Burger Sos", "Sarımsaklı Mayonez", "Acı Sos"], "market", "heinz,ketçap,mayonez,barbekü sos"),
    ("D01_SUPERMARKET", "Dünya Mutfağı", "Kikkoman", "Kikkoman Soya Sosu", ["Doğal Fermente 150ml", "Az Tuzlu Yeşil Kapak 150ml", "Teriyaki Sos", "Ponzu Sos"], "market", "soya sosu,suşi sosu,teriyaki"),
    ("D01_SUPERMARKET", "Kuruyemiş", "Tadım", "Tadım Kuruyemiş", ["Kavrulmuş Fındık", "Kavrulmuş Badem", "Antep Fıstığı", "Kaju", "Dakota Ayçekirdeği", "Bol Tuzlu Ayçekirdeği", "Kabak Çekirdeği", "Karışık Kuruyemiş", "Tadımca Bar"], "market,bakkal,tekel_bufe", "tadım,çekirdek,kaju,fıstık,badem"),

    # ==================== D02: DIŞARIDA YEME-İÇME & LOKAL LEZZETLER (BARKODSUZ) ====================
    ("D02_YEME_ICME", "Lahmacun & Pide", "Lokal Lezzet", "Lahmacun", ["Taş Fırın Lahmacun", "Fındık Lahmacun", "Çıtır Lahmacun", "Sarımsaklı Antep Lahmacun", "Soğanlı Urfa Lahmacun", "Kaşarlı Lahmacun", "Acılı Lahmacun", "Cevizli Lahmacun"], "kebapci,restoran,pideci", "lahmacun,lahmacuncu,fındık lahmacun,taş fırın"),
    ("D02_YEME_ICME", "Lahmacun & Pide", "Lokal Lezzet", "Pide Çeşitleri", ["Kuşbaşılı Kaşarlı Pide", "Kıymalı Pide", "Kaşarlı Pide", "Kavurmalı Pide", "Sucuklu Yumurtalı Pide", "Karadeniz Kapalı Kıymalı Pide", "Konya Etli Ekmek", "Bıçak Arası Pide", "Mevlana Pide"], "pideci,kebapci,restoran", "pide,etli ekmek,karadeniz pidesi"),
    ("D02_YEME_ICME", "Kebap & Izgara", "Lokal Lezzet", "Kebap Çeşitleri", ["Adana Kebap", "Urfa Kebap", "İskender Kebap", "Beyti Sarma", "Ali Nazik", "Patlıcanlı Kebap", "Domatesli Kebap", "Cağ Kebabı", "Testi Kebabı", "Çöp Şiş", "Kuzu Şiş", "Tavuk Şiş", "Kanat Izgara", "Ciğer Şiş", "Kuzu Pirzola", "İnegöl Köfte", "Tekirdağ Köfte", "Akçaabat Köfte", "Islama Köfte"], "kebapci,restoran", "kebap,adana,iskender,köfte,ciğer,cağ kebabı"),
    ("D02_YEME_ICME", "Döner", "Lokal Lezzet", "Döner Çeşitleri", ["Yaprak Et Döner Porsiyon", "Et Döner Dürüm", "Tombik Ekmek Et Döner", "Pilav Üstü Et Döner", "Hatay Usulü Soslu Tavuk Döner", "Zurna Dürüm", "Tavuk Döner Dürüm"], "donerci,kebapci,restoran", "döner,et döner,hatay döner,zurna dürüm"),
    ("D02_YEME_ICME", "Çorba", "Lokal Lezzet", "Sıcak Çorbalar", ["Gaziantep Beyran Çorbası", "Kelle Paça Çorbası", "İşkembe Çorbası", "Tuzlama Çorbası", "Şırdan & Mumbar", "Mercimek Çorbası", "Ezogelin Çorbası", "Tarhana Çorbası", "Yayla Çorbası", "Tavuk Suyu Çorba", "Yuvalama Çorbası", "Konya Bamya Çorbası", "Arabaşı Çorbası"], "corbaci,restoran", "çorba,beyran,kelle paça,işkembe,mercimek"),
    ("D02_YEME_ICME", "Fırın & Pastane", "Lokal Lezzet", "Simit, Poğaça & Açma", ["Susamlı Çıtır Simit", "Tereyağlı Simit", "Kandil Simidi", "Zeytinli Poğaça", "Kaşarlı Poğaça", "Peynirli Poğaça", "Patatesli Poğaça", "Dereotlu Poğaça", "Sakallı Poğaça", "Sade Açma", "Zeytinli Açma", "Çikolatalı Açma", "İzmir Boyozu", "İzmir Gevreği", "Ekşi Mayalı Ekmek", "Tam Buğday Ekmek", "Ramazan Pidesi"], "firin,pastane", "simit,poğaça,açma,boyoz,ekşi maya,ekmek"),
    ("D02_YEME_ICME", "Fırın & Börek", "Lokal Lezzet", "Börek & Gözleme", ["Su Böreği", "Kıymalı Kol Böreği", "Peynirli Kol Böreği", "Ispanaklı Kol Böreği", "Patatesli Kol Böreği", "Sarıyer Böreği", "Kürt Böreği (Pudra Şekerli)", "Boşnak Böreği", "Sigara Böreği", "Paçanga Böreği", "Çiğ Börek (Eskişehir)", "El Açması Gözleme", "Katmer Gözleme"], "firin,pastane,borekci", "börek,su böreği,kürt böreği,sarıyer böreği,gözleme,çiğ börek"),
    ("D02_YEME_ICME", "Burger & Fast Food", "Lokal Lezzet", "Burger & Sandviç", ["Double Smash Burger", "Truffle / Trüflü Burger", "Klasik Cheeseburger", "Taksim Islak Hamburger", "Çıtır Tavuk Burger", "Philly Cheesesteak", "Kumru (Çeşme Usulü)", "Ayvalık Tostu", "Bazlama Tost", "Soğuk Sandviç"], "burgerci,restoran,kafe", "smash burger,hamburger,ıslak hamburger,kumru,ayvalık tostu"),
    ("D02_YEME_ICME", "3. Nesil Kahve & İçecek", "Lokal Lezzet", "Kafe İçecekleri", ["Double Espresso", "Americano", "Iced Americano", "Flat White", "Cortado", "Cappuccino", "Caffe Latte", "Iced Latte", "Caramel Macchiato", "V60 Demleme Filtre", "Chemex Filtre", "Cold Brew", "Matcha Latte", "Iced Matcha Latte", "Chai Tea Latte", "Kumda Türk Kahvesi", "Dibek Kahvesi", "Menengiç Kahvesi", "Sıcak Salep", "Vefa Boza", "Taze Sıkma Portakal Suyu", "Ev Yapımı Limonata"], "kafe,pastane", "kahve,latte,flat white,matcha,cold brew,salep,boza"),
    ("D02_YEME_ICME", "Tatlı & Baklava", "Lokal Lezzet", "Türk & Dünya Tatlıları", ["Antep Fıstıklı Baklava", "Cevizli Baklava", "Havuç Dilimi Baklava", "Soğuk Baklava", "Fıstıklı Şöbiyet", "Midye Baklava", "Fıstıklı Sarma", "Hatay Künefe", "Gaziantep Katmeri", "Fırın Sütlaç", "Kazandibi", "Tavukgöğsü", "Trileçe (Karamel/Frambuaz)", "San Sebastian Cheesecake", "Çilekli Magnolia", "Tiramisu", "Profiterol", "Supangle", "Waffle", "İzmir Lokması", "Tulumba Tatlısı", "Halka Tatlısı", "Maraş Dövme Dondurma", "İzmir Bombası"], "tatlici,pastane,kafe", "baklava,soğuk baklava,künefe,katmer,san sebastian,magnolia,waffle,sütlaç,dondurma"),
    ("D02_YEME_ICME", "Sokak Lezzetleri", "Lokal Lezzet", "Sokak Lezzetleri", ["İzmir Usulü İri Kıyım Kokoreç", "İstanbul Usulü Baharatlı Kokoreç", "Midye Dolma", "Midye Tava", "Mersin Et Tantuni", "Tavuk Tantuni", "Etsiz Çiğ Köfte Dürüm", "Ortaköy Kumpir", "Eminönü Balık Ekmek", "Tavuklu Nohut Pilav", "İzmir Söğüş", "Kestane Kebap", "Haşlanmış / Közlenmiş Mısır"], "sokak_lezzeti,restoran,donerci", "kokoreç,midye,tantuni,çiğ köfte,kumpir,balık ekmek,pilav"),
    ("D02_YEME_ICME", "Balık & Deniz Ürünleri", "Lokal Lezzet", "Taze Balık & Meze", ["Hamsi Tava", "İstavrit Tava", "Izgara Levrek", "Izgara Çipura", "Lakerda", "Kalamar Tava", "Karides Güveç", "Ahtapot Izgara", "Atom Meze", "Haydari", "Humus", "Şakşuka", "Deniz Börülcesi", "Girit Ezmesi", "Lakerda"], "balikci,restoran,meze", "balık,hamsi,levrek,kalamar,meze"),

    # ==================== D03: KİŞİSEL BAKIM, KOZMETİK & DERMOKOZMETİK ====================
    ("D03_KOZMETIK", "Deodorant & Roll-on", "Nivea", "Nivea Deodorant", ["Black & White Invisible Roll-on 50ml", "Black & White Invisible Sprey 150ml", "Fresh Natural Roll-on", "Men Deep Dimension Sprey", "Men Cool Kick Roll-on", "Pearl & Beauty Roll-on", "Derma Dry Control"], "kozmetik,market,eczane", "nivea deodorant,roll on,rolon,ter önleyici"),
    ("D03_KOZMETIK", "Deodorant & Roll-on", "Rexona", "Rexona Deodorant", ["Clinical Protection Stick", "Clinical Protection Sprey", "Invisible Black + White Roll-on", "Shower Fresh Sprey", "Men Cobalt Dry", "Sexy Bouquet"], "kozmetik,market", "reksona,deodorant,stick,roll on"),
    ("D03_KOZMETIK", "Deodorant & Bakım", "Dove", "Dove Deodorant & Duş", ["Original Roll-on 50ml", "Original Cream Bar Sabun", "Go Fresh Salatalık Sprey", "Deeply Nourishing Duş Jeli", "Invisible Dry Stick"], "kozmetik,market", "dov,deodorant,duş jeli,sabun"),
    ("D03_KOZMETIK", "Deodorant", "Old Spice", "Old Spice Stick & Sprey", ["Whitewater Stick 50ml", "Captain Stick 50ml", "Wolfthorn Stick 50ml", "Bearglove Stick 50ml", "Timber Sprey"], "kozmetik,market", "old spice,erkek deodorant,stick"),
    ("D03_KOZMETIK", "Deodorant", "Axe", "Axe Erkek Deodorant", ["Dark Temptation 150ml", "Black 150ml", "Apollo 150ml", "Ice Chill 150ml"], "kozmetik,market", "aks,axe deodorant"),
    ("D03_KOZMETIK", "Dermokozmetik", "La Roche-Posay", "La Roche-Posay Cilt Bakımı", ["Effaclar Duo+M 40ml", "Effaclar Jel Temizleyici 400ml", "Anthelios UVMune 400 SPF50+ Fluid", "Cicaplast Baume B5+ 40ml", "Cicaplast Baume B5+ 100ml", "Hyalu B5 Serum 30ml", "Toleriane Sensitive Krem", "Lipikar Baume AP+M"], "eczane,kozmetik", "la roche posay,effaclar,anthelios,cicaplast,güneş kremi,sivilce kremi"),
    ("D03_KOZMETIK", "Dermokozmetik", "CeraVe", "CeraVe Cilt Bakımı", ["Köpüren Temizleyici 236ml", "Köpüren Temizleyici 473ml", "Nemlendirici Temizleyici 236ml", "SA Smoothing Cleanser", "Nemlendirici Krem 340g", "Nemlendirici Losyon 473ml", "Göz Çevresi Kremi"], "eczane,kozmetik", "serave,cerave,yüz temizleme jeli,nemlendirici"),
    ("D03_KOZMETIK", "Dermokozmetik", "Bioderma", "Bioderma Cilt Bakımı", ["Sensibio H2O Misel Su 500ml", "Sebium Foaming Gel 500ml", "Atoderm Intensive Baume 500ml", "Photoderm Max SPF50+ Güneş Kremi", "Atoderm Duş Yağı 1L"], "eczane,kozmetik", "biyoderma,sensibio,misel su,makyaj temizleme"),
    ("D03_KOZMETIK", "Cilt Bakımı", "The Ordinary", "The Ordinary Serum", ["Niacinamide 10% + Zinc 1% 30ml", "Hyaluronic Acid 2% + B5 30ml", "Glycolic Acid 7% Tonik 240ml", "AHA 30% + BHA 2% Peeling", "Caffeine Solution 5% Göz Serumu"], "kozmetik", "the ordinary,niasinamid,glikolik asit,serum"),
    ("D03_KOZMETIK", "Cilt Bakımı", "Rossmann Isana", "Isana Cilt Bakımı & Özel Set", ["Isana Advent Calendar (Yılbaşı Takvimi)", "Isana Hyaluron Intense Serum", "Isana Med Yüz Yıkama Jeli", "Isana Duş Jeli", "Isana Kuru Şampuan"], "kozmetik", "rossmann,isana,advent calendar,yılbaşı takvimi"),
    ("D03_KOZMETIK", "Cilt Bakımı", "Garnier", "Garnier Bakım", ["Misel Kusursuz Makyaj Temizleme Suyu 400ml", "C Vitamini Parlaklık Serumu", "Hyaluronik Aloe Jel", "Ambre Solaire Güneş Kremi SPF50+", "Saf & Temiz 3ü1 Arada"], "kozmetik,market", "garniyer,misel su,c vitamini serum"),
    ("D03_KOZMETIK", "Makyaj", "Maybelline", "Maybelline Makyaj", ["Lash Sensational Sky High Maskara", "Lash Sensational Maskara", "SuperStay Vinyl Ink Ruj", "SuperStay Matte Ink Ruj", "Instant Anti Age Eraser Kapatıcı", "Fit Me Fondöten", "Lifter Gloss Dudak Parlatıcısı"], "kozmetik", "maybelline,sky high,maskara,rimel,ruj,kapatıcı"),
    ("D03_KOZMETIK", "Makyaj", "L'Oréal Paris", "L'Oréal Paris Makyaj & Bakım", ["Telescopic Lift Maskara", "Infaillible 32H Fresh Wear Fondöten", "True Match Fondöten", "Elseve Hydra Hyaluronic Şampuan", "Elseve Mucizevi Yağ", "Revitalift Hyaluronik Asit Serum"], "kozmetik,market", "loreal,elseve,fondöten,maskara"),
    ("D03_KOZMETIK", "Makyaj", "Flormar", "Flormar Makyaj", ["Waterproof Dudak Kalemi", "Terracotta Allık", "Matte Lipstick", "Oje Serisi", "BB Krem"], "kozmetik", "flormar,oje,dudak kalemi"),
    ("D03_KOZMETIK", "Makyaj", "Golden Rose", "Golden Rose Makyaj", ["Longstay Liquid Matte Lipstick", "Emily Dudak Kalemi", "Dream Lips Lipliner", "Ice Chic Oje", "Brow Color Kaş Maskarası"], "kozmetik", "golden rose,ruj,kalem"),
    ("D03_KOZMETIK", "Saç Bakımı", "Head & Shoulders", "Head & Shoulders Şampuan", ["Klasik Bakım 600ml", "Mentol Ferahlığı 600ml", "Limon Ferahlığı", "Clinical Strength Kepek Karşıtı", "Erkeklere Özel Eski Baharat"], "market,kozmetik", "head and shoulders,kepek şampuanı"),
    ("D03_KOZMETIK", "Saç Bakımı", "Pantene", "Pantene Saç Bakımı", ["Onarıcı ve Koruyucu Şampuan 600ml", "Doğal Sentez", "Miracle Serum Saç Kremi", "Argan Yağlı Elixir", "7/24 Belirgin Bukleler"], "market,kozmetik", "panten,şampuan,saç kremi"),
    ("D03_KOZMETIK", "Saç Bakımı", "Urban Care", "Urban Care Saç Bakımı", ["Argan Oil Şampuan", "Biotin & Caffeine Dökülme Karşıtı", "Hyaluronic Acid & Collagen", "Kuru Şampuan", "Hibiscus Bukle Belirginleştirici"], "kozmetik", "urban care,saç yağı,bukle"),
    ("D03_KOZMETIK", "Ağız Bakımı", "Oral-B", "Oral-B Elektrikli Fırça & Başlık", ["Vitality Pro Şarjlı Diş Fırçası", "iO Series 3/5/7", "CrossAction Yedek Başlık 4'lü", "Sensi UltraThin Yedek Başlık 4'lü", "Pro-Expert Diş Macunu", "Essential Floss Diş İpi"], "kozmetik,market,elektronik,eczane", "oral b,şarjlı diş fırçası,yedek başlık,diş ipi"),
    ("D03_KOZMETIK", "Ağız Bakımı", "Sensodyne", "Sensodyne Diş Macunu", ["Derin Temizlik", "Onarım ve Koruma", "Tam Koruma ve Beyazlatıcı", "Ferah Nefes", "Diş Eti Bakımı"], "market,kozmetik,eczane", "sensodin,hassas diş macunu"),
    ("D03_KOZMETIK", "Tıraş", "Gillette", "Gillette Tıraş Bıçağı", ["Fusion5 Yedek Tıraş Bıçağı 4'lü", "Mach3 Yedek Bıçak 4'lü", "ProGlide Makine", "Blue3 Kullan At 6'lı", "Venus Smooth Kadın Tıraş Bıçağı", "Series Tıraş Jeli"], "market,kozmetik", "jilet,gillette,tıraş bıçağı,fusion,mach3"),

    # ==================== D04: EV TEMİZLİK, MUTFAK & ZÜCCACİYE ====================
    ("D04_EV_TEMIZLIK", "Bulaşık Deterjanı", "Fairy", "Fairy Bulaşık Deterjanı & Kapsül", ["Platinum Plus 75'li Kapsül", "Platinum 100'lü Kapsül", "Hepsi Bir Arada 115'li", "Sıvı Bulaşık Deterjanı Limon 1350ml", "Losyonlu Bulaşık Deterjanı"], "market", "feyri,bulaşık tableti,bulaşık kapsülü"),
    ("D04_EV_TEMIZLIK", "Bulaşık Deterjanı", "Finish", "Finish Bulaşık Makinesi", ["Quantum Ultimate 80'li", "Powerball Classic 100'lü", "Makine Parlatıcısı 400ml", "Makine Tuzu 1.5kg", "Makine Temizleyici"], "market", "finiş,bulaşık tableti,makine tuzu,parlatıcı"),
    ("D04_EV_TEMIZLIK", "Çamaşır Deterjanı", "Ariel", "Ariel Çamaşır Deterjanı", ["Dağ Esintisi Toz 7kg", "Parlak Renkler Toz 7kg", "Sıvı Deterjan 2.6L", "All-in-1 Pods Kapsül 36'lı"], "market", "ariel,çamaşır deterjanı,pods"),
    ("D04_EV_TEMIZLIK", "Çamaşır Deterjanı", "Perwoll", "Perwoll Sıvı Deterjan", ["Siyahlar İçin 3L", "Renkliler İçin 3L", "Yünlü & Hassas 3L"], "market", "pervol,siyahlar için deterjan"),
    ("D04_EV_TEMIZLIK", "Ev Temizlik", "Asperox", "Asperox Temizleyici", ["Sarı Güç Yağ Çözücü 1L", "Mavi Güç Kireç Çözücü 1L", "Sparx Bulaşık Kapsülü"], "market", "asperoks,sarı güç,yağ çözücü"),
    ("D04_EV_TEMIZLIK", "Ev Temizlik", "Domestos", "Domestos Çamaşır Suyu", ["Dağ Esintisi 3240ml", "Çam Ferahlığı 750ml", "WC Blok"], "market", "domestos,çamaşır suyu"),
    ("D04_EV_TEMIZLIK", "Kağıt Ürünleri", "Selpak", "Selpak Kağıt Ürünleri", ["Tuvalet Kağıdı 32'li", "Kağıt Havlu 12'li", "Cep Mendili 10'lu", "Kutu Mendil"], "market", "selpak,tuvalet kağıdı,kağıt havlu"),
    ("D04_EV_TEMIZLIK", "Termos & Matara", "Stanley", "Stanley Termos", ["Quencher H2.0 Pipetli Termos 1.18L", "Classic Vakumlu Termos 1.0L", "Classic Vakumlu Termos 1.4L", "Trigger Action Seyahat Bardağı 0.47L", "IceFlow Flip Straw 0.89L", "NeverLeak 0.47L"], "spor,zuccaciye,ev_dekor,avm", "stenli,stanley termos,quencher,pipetli termos"),
    ("D04_EV_TEMIZLIK", "Kahve Ekipmanı", "Hario", "Hario V60 Ekipmanları", ["V60 02 Filtre Kağıdı 100'lü Beyaz", "V60 02 Dripper", "V60 Server Sürahi", "El Kahve Değirmeni"], "kafe,zuccaciye", "v60,filtre kağıdı,dripper,kahve ekipmanı"),
    ("D04_EV_TEMIZLIK", "Kahve Ekipmanı", "Bialetti", "Bialetti Moka Pot", ["Moka Express 3 Cup", "Moka Express 6 Cup", "Brikka 2 Cup", "Yedek Conta & Filtre"], "zuccaciye,kafe", "moka pot,bialetti"),
    ("D04_EV_TEMIZLIK", "Küçük Ev Aleti", "Dyson", "Dyson Süpürge & Saç", ["V15 Detect Absolute", "V12 Detect Slim", "Gen5detect", "Airwrap Complete Long", "Supersonic Saç Kurutma", "Airstrait"], "elektronik,avm", "daysın,dyson süpürge,airwrap"),
    ("D04_EV_TEMIZLIK", "Küçük Ev Aleti", "Philips", "Philips Ev Aletleri", ["Airfryer XXL HD9650", "Airfryer 5000 Serisi", "Marathon Ultimate Süpürge", "Azur Buharlı Ütü", "LatteGo Espresso Makinesi"], "elektronik,zuccaciye", "filips,airfryer,ütü,kahve makinesi"),
    ("D04_EV_TEMIZLIK", "Mutfak", "Tefal", "Tefal Tava & Tencere", ["Titanium 28cm Tava", "Ingenio Çıkarılabilir Saplı Set", "Clipso Düdüklü Tencere 6L", "Wok Tava"], "zuccaciye,avm", "tefal,tava,düdüklü tencere"),

    # ==================== D05: GİYİM, AYAKKABI & AKSESUAR (MARKA + MODEL) ====================
    ("D05_GIYIM_AYAKKABI", "Sneaker", "Nike", "Nike Ayakkabı", ["Air Force 1 '07 Beyaz", "Dunk Low Panda", "Air Max 90", "Air Max 270", "Zoom Vomero 5", "Air Zoom Pegasus 41", "Blazer Mid '77", "Metcon 9", "Court Vision Low"], "ayakkabi,spor", "nayk,nike,air force,dunk,air max,sneaker,spor ayakkabı"),
    ("D05_GIYIM_AYAKKABI", "Sneaker", "Adidas", "Adidas Ayakkabı", ["Samba OG", "Gazelle Indoor", "Handball Spezial", "Campus 00s", "Stan Smith", "Superstar", "Ultraboost Light", "Terrex Swift R3 GTX", "Adilette Terlik"], "ayakkabi,spor", "adidas,samba,gazelle,spezial,terrex,sneaker"),
    ("D05_GIYIM_AYAKKABI", "Sneaker", "New Balance", "New Balance Ayakkabı", ["530", "574 Classic", "9060", "1906R", "2002R", "327", "550"], "ayakkabi,spor", "new balance,nb 530,nb 574,sneaker"),
    ("D05_GIYIM_AYAKKABI", "Outdoor Ayakkabı", "Merrell", "Merrell Outdoor Ayakkabı", ["Moab 3 GTX Kadın", "Moab 3 GTX Erkek", "Moab 3 Mid Waterproof", "Agility Peak 5", "Speed Strike 2"], "ayakkabi,spor,outdoor", "merrel,merrell,moab 3,outdoor ayakkabı,trekking ayakkabı"),
    ("D05_GIYIM_AYAKKABI", "Outdoor Ayakkabı", "Salomon", "Salomon Outdoor & Trail", ["XT-6 GTX", "XA Pro 3D v9 GTX", "Speedcross 6", "X Ultra 4 GTX"], "ayakkabi,spor,outdoor", "salomon,xt6,goretex ayakkabı,trekking"),
    ("D05_GIYIM_AYAKKABI", "Sneaker & Yürüyüş", "Skechers", "Skechers Ayakkabı", ["Go Walk", "Arch Fit", "Uno Stand On Air", "D'Lites", "Slip-Ins"], "ayakkabi,spor", "skeçırs,skechers,yürüyüş ayakkabısı"),
    ("D05_GIYIM_AYAKKABI", "Sneaker", "Puma", "Puma Ayakkabı", ["Palermo", "Suede Classic", "RS-X", "Cali Dream", "Smash v2"], "ayakkabi,spor", "puma,palermo,sneaker"),
    ("D05_GIYIM_AYAKKABI", "Sneaker", "Vans", "Vans Ayakkabı", ["Old Skool Siyah", "Knu Skool", "Authentic", "Sk8-Hi", "Slip-On"], "ayakkabi,spor", "vans,old skool"),
    ("D05_GIYIM_AYAKKABI", "Sneaker", "Converse", "Converse Ayakkabı", ["Chuck Taylor All Star Yüksek", "Chuck 70", "Run Star Hike"], "ayakkabi,spor", "konvers,converse,all star"),
    ("D05_GIYIM_AYAKKABI", "Sneaker & Koşu", "Asics", "Asics Koşu & Sneaker", ["Gel-Kayano 14", "Gel-Nimbus 26", "Gel-NYC", "Gel-1130"], "ayakkabi,spor", "asics,koşu ayakkabısı"),
    ("D05_GIYIM_AYAKKABI", "Terlik & Sandalet", "Crocs", "Crocs Terlik", ["Classic Clog", "Baya Clog", "Echo Clog", "Classic Crush", "Jibbitz Süs"], "ayakkabi,spor", "kroks,crocs,terlik"),
    ("D05_GIYIM_AYAKKABI", "Terlik & Sandalet", "Birkenstock", "Birkenstock Terlik", ["Arizona Eva", "Arizona Süet", "Boston Clog", "Madrid"], "ayakkabi", "birkenstock,mantar terlik"),
    ("D05_GIYIM_AYAKKABI", "Bot", "Timberland", "Timberland Bot", ["6-Inch Premium Waterproof Sarı Bot", "Euro Sprint", "Chukka"], "ayakkabi,outdoor", "timberland,sarı bot,su geçirmez bot"),
    ("D05_GIYIM_AYAKKABI", "Bot", "UGG", "UGG Bot & Terlik", ["Classic Ultra Mini", "Tasman Terlik", "Tazz Platform"], "ayakkabi", "ugg,kürklü bot"),
    ("D05_GIYIM_AYAKKABI", "Dış Giyim", "Columbia", "Columbia Outdoor Giyim", ["Omni-Heat Mont", "Waterproof Yağmurluk", "Polar Sweatshirt", "Newton Ridge Bot"], "giyim,outdoor,spor", "kolombiya,columbia,mont,polar"),
    ("D05_GIYIM_AYAKKABI", "Dış Giyim", "The North Face", "The North Face", ["1996 Retro Nuptse Şişme Mont", "Thermoball Mont", "Borealis Sırt Çantası", "Base Camp Duffel"], "giyim,outdoor,spor", "north face,şişme mont,sırt çantası"),
    ("D05_GIYIM_AYAKKABI", "Jean & Günlük Giyim", "Mavi", "Mavi Jean & Giyim", ["Jake Erkek Jean", "Marcus Erkek Jean", "Serena Kadın Jean", "Lindy Kadın Jean", "Logo Tişört", "Sweatshirt"], "giyim", "mavi,kot pantolon,jean"),
    ("D05_GIYIM_AYAKKABI", "Jean", "Levi's", "Levi's Jean", ["501 Original Fit", "511 Slim Fit", "502 Taper", "Ribcage Straight"], "giyim", "levis,kot pantolon"),
    ("D05_GIYIM_AYAKKABI", "İç Giyim & Çorap", "Penti", "Penti Çorap & Pijama", ["İnce Külotlu Çorap", "Termal Tayt", "Pamuklu Pijama Takımı", "Bralet / Sütyen", "Bikini & Mayo"], "giyim", "penti,külotlu çorap,termal tayt"),
    ("D05_GIYIM_AYAKKABI", "Gözlük", "Ray-Ban", "Ray-Ban Güneş Gözlüğü", ["Wayfarer Classic", "Aviator Classic", "Clubmaster", "Round Metal"], "optik,aksesuar,avm", "rayban,güneş gözlüğü"),
    ("D05_GIYIM_AYAKKABI", "Çanta & Valiz", "Eastpak", "Eastpak Sırt Çantası", ["Padded Pak'r 24L", "Out of Office Laptop Çantası", "Springer Bel Çantası"], "canta,kirtasiye,spor", "eastpak,sırt çantası"),
    ("D05_GIYIM_AYAKKABI", "Valiz", "Samsonite", "Samsonite Valiz", ["Kabin Boy Sert Valiz 55cm", "Orta Boy Valiz", "Büyük Boy Valiz", "Laptop Sırt Çantası"], "canta,avm", "samsonite,kabin boy valiz,bavul"),

    # ==================== D06: ELEKTRONİK, TELEFON & BİLGİSAYAR AKSESUARLARI ====================
    ("D06_ELEKTRONIK", "Telefon & Aksesuar", "Apple", "Apple Ürün & Aksesuarları", ["iPhone 16 Pro / Pro Max", "iPhone 16 / 15", "AirPods Pro 2 (USB-C)", "AirPods 4", "20W USB-C Güç Adaptörü", "35W Çift USB-C Adaptör", "MagSafe Şarj Aygıtı", "USB-C - USB-C Örgülü Kablo 1m", "USB-C - Lightning Kablo 1m", "AirTag Tekli / 4'lü", "Apple Watch Series 10 / SE", "iPad Air / Pro", "Apple Pencil Pro"], "elektronik,telefoncu", "ayfon,iphone,airpods,şarj aleti,lightning,type c,magsafe,airtag"),
    ("D06_ELEKTRONIK", "Telefon & Aksesuar", "Samsung", "Samsung Ürün & Aksesuarları", ["Galaxy S25 / S24 Ultra", "Galaxy A55 / A35", "Galaxy Buds 3 / Buds 3 Pro", "25W Süper Hızlı Şarj Adaptörü", "45W Süper Hızlı Şarj Adaptörü", "Galaxy Watch 7", "SmartTag 2"], "elektronik,telefoncu", "samsung,galaxy,şarj adaptörü,kulaklık"),
    ("D06_ELEKTRONIK", "Şarj & Powerbank", "Anker", "Anker Şarj & Ses", ["Nano 30W GaN Adaptör", "Nano II 65W GaN Adaptör", "Prime 100W GaN Adaptör", "PowerCore 10000mAh Powerbank", "PowerCore 20000mAh Powerbank", "MagGo Kablosuz Powerbank", "PowerLine III USB-C Kablo", "Soundcore Q30 Kulaklık", "Soundcore Liberty 4 NC"], "elektronik,telefoncu", "anker,powerbank,hızlı şarj,gan adaptör,type c kablo"),
    ("D06_ELEKTRONIK", "Telefon Aksesuarı", "Spigen", "Spigen Koruma & Aksesuar", ["iPhone Rugged Armor Kılıf", "Ultra Hybrid Şeffaf Kılıf", "Glas.tR EZ Fit Ekran Koruyucu", "Araç İçi MagSafe Telefon Tutucu", "45W USB-C Şarj Aleti"], "telefoncu,elektronik", "spigen,telefon kılıfı,ekran koruyucu,araç tutucu"),
    ("D06_ELEKTRONIK", "Ses & Kulaklık", "JBL", "JBL Hoparlör & Kulaklık", ["Tune 520BT Kulaklık", "Tune 720BT", "Go 4 Bluetooth Hoparlör", "Clip 5 Hoparlör", "Flip 6 Hoparlör", "Charge 5 Hoparlör", "Wave Beam TWS"], "elektronik", "jbl,bluetooth hoparlör,kablosuz kulaklık"),
    ("D06_ELEKTRONIK", "Ses & Oyun", "Sony", "Sony Ses & PlayStation", ["WH-1000XM5 ANC Kulaklık", "WF-1000XM5 Kulak İçi", "PlayStation 5 Slim Konsol", "DualSense Kablosuz Oyun Kolu"], "elektronik", "sony,ps5,playstation,dualsense,kulaklık"),
    ("D06_ELEKTRONIK", "Bilgisayar Aksesuarı", "Logitech", "Logitech Mouse & Klavye", ["MX Master 3S Mouse", "MX Keys S Klavye", "G Pro X Superlight Gaming Mouse", "K380 Çoklu Cihaz Klavye", "Pebble M350 Sessiz Mouse", "C920 Webcam"], "elektronik,bilgisayar", "logitech,mouse,fare,klavye,webcam"),
    ("D06_ELEKTRONIK", "Pil", "Duracell", "Duracell Pil", ["AA Kalem Pil 4'lü / 12'li", "AAA İnce Kalem Pil 4'lü / 12'li", "CR2032 Düğme Lityum Pil 2'li", "CR2025 Düğme Pil", "9V Blok Pil", "Şarj Edilebilir AA Pil"], "market,elektronik,hirdavat,saatci", "pil,kalem pil,ince pil,2032,bios pili,kumanda pili,saat pili"),
    ("D06_ELEKTRONIK", "Depolama & Ağ", "SanDisk", "SanDisk Bellek & SSD", ["Ultra 64GB / 128GB USB 3.2 Flash Bellek", "Ultra Dual Drive Type-C Flash Bellek", "Extreme Pro microSD 128GB / 256GB", "Extreme Portable SSD 1TB"], "elektronik,bilgisayar", "flash bellek,usb bellek,hafıza kartı,ssd"),
    ("D06_ELEKTRONIK", "Kişisel Elektronik", "Philips", "Philips Kişisel Bakım Elektroniği", ["OneBlade Hibrit Tıraş Makinesi", "OneBlade Yedek Bıçak 2'li/3'lü", "Multigroom Erkek Bakım Seti", "Lumea IPL"], "elektronik,kozmetik", "oneblade,tıraş makinesi,sakal makinesi"),

    # ==================== D07: ECZANE (OTC) & SAĞLIK TAKVİYESİ ====================
    ("D07_ECZANE_SAGLIK", "Vitamin & Takviye", "Solgar", "Solgar Vitamin & Mineral", ["Vitamin D3 1000 IU", "Magnesium Citrate 60 Tablet", "Omega-3 950mg", "Vitamin B12 1000mcg Dilaltı", "VM-2000 Multivitamin", "Biotin 5000mcg", "Zinc Picolinate (Çinko)", "Gentle Iron (Demir)", "Ester-C 1000mg"], "eczane", "solgar,d vitamini,magnezyum,omega 3,b12,çinko,biotin"),
    ("D07_ECZANE_SAGLIK", "Vitamin & Takviye", "Orzax Ocean", "Ocean Takviye Edici Gıda", ["Ocean Vitamin D3K2 Damla", "Ocean Plus Omega-3 1200mg", "Ocean Extramag (Üçlü Magnezyum)", "Ocean Microfer Demir", "Ocean Imunol Kara Mürver", "Ocean Beauty Collagen"], "eczane", "ocean,orzax,d3k2,balık yağı,magnezyum,kolajen"),
    ("D07_ECZANE_SAGLIK", "Vitamin & Enerji", "Supradyn", "Supradyn Multivitamin", ["All Day 30 Tablet", "Energy Focus", "All Day Efervesan 15 Tablet", "Kids Gummies"], "eczane", "supradin,multivitamin,enerji vitamini"),
    ("D07_ECZANE_SAGLIK", "Bağışıklık", "Redoxon", "Redoxon C Vitamini", ["Üçlü Etki Efervesan (C+D+Çinko)", "Pro 1000mg Efervesan"], "eczane", "redokson,c vitamini"),
    ("D07_ECZANE_SAGLIK", "Cilt Onarım", "Bepanthol", "Bepanthol Bakım", ["Onarıcı Bakım Merhemi 30g / 100g", "Sensidaily Vücut Kremi 400ml", "Derma Nemlendirici Yüz Kremi", "Dudak Bakım Kremi", "Baby Pişik Önleyici Merhem 100g"], "eczane,kozmetik", "bepantol,bepanten,pişik kremi,el kremi,dudak kremi"),
    ("D07_ECZANE_SAGLIK", "Lens Bakımı", "Bausch & Lomb", "Lens Solüsyonu", ["Renu MultiPlus 360ml", "Biotrue 300ml", "Opti-Free PureMoist 300ml", "Tek Kullanımlık Suni Gözyaşı Damlası"], "eczane,optik", "lens suyu,lens solüsyonu,göz damlası"),
    ("D07_ECZANE_SAGLIK", "Medikal Cihaz", "Omron", "Omron Sağlık Cihazları", ["M3 Comfort Koldan Tansiyon Aleti", "M2 Basic Tansiyon Aleti", "C28P Nebulizatör"], "eczane,medikal", "tansiyon aleti,nebulizatör"),
    ("D07_ECZANE_SAGLIK", "İlk Yardım", "Hansaplast", "İlk Yardım & Yara Bakımı", ["Su Geçirmez Yara Bandı", "Elastik Yara Bandı", "Batikon / Antiseptik Solüsyon", "Steril Gazlı Bez", "Sıcak Su Torbası", "Buz Jel Kompres", "Dijital Ateş Ölçer"], "eczane,medikal,market", "yara bandı,sargı bezi,ateş ölçer,sıcak su torbası"),

    # ==================== D08: YAPI MARKET, HIRDAVAT & OTO BAKIM ====================
    ("D08_YAPI_OTO", "Çok Amaçlı Sprey", "WD-40", "WD-40 Pas Sökücü & Yağlayıcı", ["100ml", "200ml", "400ml Smart Straw", "Kontak Temizleyici Sprey"], "yapi_market,hirdavat,oto_parca", "wd40,wd 40,pas sökücü,yağlayıcı sprey"),
    ("D08_YAPI_OTO", "Yapıştırıcı & Silikon", "Pattex", "Pattex & Sista Yapıştırıcı", ["Japon Yapıştırıcı 3g", "Süper Japon Jel", "Çift Bileşenli Epoksi", "Montaj Yapıştırıcısı", "Sista Şeffaf Banyo Silikonu", "Sista Beyaz Silikon", "3M Çift Taraflı Akrilik Bant"], "yapi_market,hirdavat,kirtasiye", "japon yapıştırıcı,silikon,çift taraflı bant,epoksi"),
    ("D08_YAPI_OTO", "Elektrikli El Aleti", "Bosch", "Bosch El Aletleri", ["GSB 13 RE Darbeli Matkap", "GSR 120-LI Akülü Vidalama", "X-Line 33 Parça Matkap Uç Seti", "Zamo Lazer Metre", "IXO Şarjlı Tornavida"], "yapi_market,hirdavat", "bosch matkap,vidalama,matkap ucu"),
    ("D08_YAPI_OTO", "Aydınlatma", "Philips", "LED Ampul (Philips / Osram / Cata)", ["E27 9W-13W Beyaz Işık LED Ampul", "E27 9W-13W Gün Işığı (Sarı) LED Ampul", "E14 İnce Duy Buji LED Ampul", "GU10 Spot LED Ampul", "Şerit LED 5m"], "yapi_market,hirdavat,market,elektrikci", "ampul,led ampul,sarı ampul,beyaz ampul,e27,e14"),
    ("D08_YAPI_OTO", "Elektrik Malzemesi", "Viko", "Viko Priz & Uzatma Kablosu", ["Multi-Let 3'lü Topraklı Priz 2m / 5m", "Multi-Let 6'lı Anahtarlı Priz 2m", "Akım Korumalı 6'lı Grup Priz", "USB'li Grup Priz", "3'lü Golyat Fiş"], "yapi_market,hirdavat,elektronik,elektrikci", "üçlü priz,uzatma kablosu,akım korumalı priz,viko"),
    ("D08_YAPI_OTO", "Kilit & Güvenlik", "Kale Kilit", "Kale Kilit Ürünleri", ["68mm Standart Kapı Bareli", "Tuzaklı Çelik Barel", "40mm / 50mm Sarı Asma Kilit", "Şifreli Valiz / Dolap Kilidi"], "hirdavat,yapi_market,cilingir", "kapı kilidi,barel,asma kilit,kale kilit"),
    ("D08_YAPI_OTO", "Oto Motor Yağı", "Castrol", "Castrol Motor Yağı", ["Edge 5W-30 LL 4L", "Edge 5W-30 1L", "Edge 5W-40 4L", "Magnatec 10W-40 4L", "Magnatec 5W-30 Start-Stop 4L"], "oto_parca,oto_bakim,yapi_market", "castrol,motor yağı,5w30,5w40,10w40"),
    ("D08_YAPI_OTO", "Oto Motor Yağı", "Motul", "Motul Motor Yağı & Bakım", ["8100 X-cess 5W-40 5L", "8100 X-clean EFE 5W-30 5L", "7100 10W-40 Motosiklet Yağı 1L", "C2 Zincir Yağı Sprey"], "oto_parca,oto_bakim", "motul,motosiklet yağı,zincir yağı"),
    ("D08_YAPI_OTO", "Oto Bakım & Yedek", "Bosch", "Oto Bakım Ürünleri", ["Aerotwin Ön Silecek Takımı", "Antifrizli Cam Suyu -21°C 5L", "Antifriz Kırmızı / Mavi 3L", "Lastik Tamir Köpüğü", "Akü Takviye Kablosu", "Little Trees Oto Kokusu (Black Ice / Vanilya)", "Mutlu 12V 60Ah / 72Ah Akü"], "oto_parca,oto_bakim,yapi_market,market", "silecek,cam suyu,antifriz,oto kokusu,akü,lastik tamir"),

    # ==================== D09: KİTAP, DERGİ, KIRTASİYE & HOBİ ====================
    ("D09_KITAP_KIRTASIYE", "Dergi (Basılı Yayın)", "Dergi", "Türkiye & Global Dergiler", ["Yacht Türkiye Dergisi", "Motor Boat & Yachting Türkiye", "National Geographic Türkiye", "Ot Dergisi", "Kafa Dergisi", "Bavul Dergisi", "Vogue Türkiye", "GQ Türkiye", "Elle Türkiye", "Popular Science Türkiye", "Atlas Dergisi", "Bilim ve Teknik", "Level Oyun Dergisi", "Auto Show", "Forbes Türkiye", "Harvard Business Review Türkiye", "Ekonomist"], "kitapci,kirtasiye,market,gazete_bayi", "dergi,yacht türkiye,yat dergisi,kafa,ot,vogue,national geographic"),
    ("D09_KITAP_KIRTASIYE", "Kırtasiye", "Faber-Castell", "Faber-Castell Kalem & Boya", ["Grip 2011 0.7mm Versatil Kalem", "Grip 2011 0.5mm Versatil Kalem", "Grip 1347 0.7mm", "0.7mm / 0.5mm 2B Kalem Ucu", "Sınav Silgisi Mavi", "Fosforlu Kalem 4'lü Set", "12'li / 24'lü Kuru Boya", "Keçeli Kalem 12'li", "Polychromos Sanatçı Boyası"], "kirtasiye,kitapci", "faber castell,uçlu kalem,0.7 kalem,silgi,fosforlu kalem,boya kalemi"),
    ("D09_KITAP_KIRTASIYE", "Kırtasiye", "Rotring", "Rotring Teknik Kalem", ["Tikky 0.5mm / 0.7mm", "Rapid 0.5mm / 0.7mm", "Rotring 500 / 600 Metal", "Visuclick"], "kirtasiye,kitapci", "rotring,versatil kalem,uçlu kalem"),
    ("D09_KITAP_KIRTASIYE", "Kırtasiye", "Stabilo", "Stabilo Kalem", ["Boss Original Fosforlu Kalem", "Boss Pastel Fosforlu Set", "Point 88 Fineliner Set"], "kirtasiye,kitapci", "stabilo,fosforlu kalem,pastel kalem"),
    ("D09_KITAP_KIRTASIYE", "Kırtasiye & Defter", "Moleskine", "Defter & Kağıt", ["Moleskine Classic Çizgili / Noktalı Defter", "A4 80g Fotokopi Kağıdı 500'lü Paket", "Post-it Yapışkanlı Not Kağıdı", "Kareli / Çizgili Spiralli Defter", "Casio fx-991EX / fx-82MS Bilimsel Hesap Makinesi"], "kirtasiye,kitapci", "defter,moleskine,a4 kağıt,post it,hesap makinesi"),
    ("D09_KITAP_KIRTASIYE", "Hobi & Oyuncak", "Lego", "Lego Yapım Setleri", ["Lego Technic", "Lego Botanicals (Çiçek Buketi / Orkide)", "Lego Speed Champions", "Lego Star Wars", "Lego City", "Lego Classic Kutu"], "oyuncak,kitapci,avm", "lego,yapı oyuncak"),
    ("D09_KITAP_KIRTASIYE", "Kutu Oyunu & Puzzle", "Hasbro", "Kutu Oyunları & Puzzle", ["Monopoly Klasik / Türkiye", "Tabu XL", "Uno Kart Oyunu", "Catan Kutu Oyunu", "Jenga", "Scrabble Türkçe", "Tavla Takımı", "Okey Takımı", "Ravensburger 1000 Parça Puzzle"], "oyuncak,kitapci", "monopoly,tabu,uno,kutu oyunu,puzzle,tavla,okey"),
    ("D09_KITAP_KIRTASIYE", "Müzik Aksesuarı", "D'Addario", "Müzik Aleti Aksesuarları", ["Klasik Gitar Teli Takımı", "Akustik Gitar Teli (Elixir / D'Addario)", "Elektro Gitar Teli 0.09 / 0.10", "Gitar Penası", "Klipsli Akort Aleti (Tuner)", "Gitar Kaposu"], "muzik", "gitar teli,pena,kapo,akort aleti"),

    # ==================== D10: ANNE, BEBEK & OYUNCAK ====================
    ("D10_ANNE_BEBEK", "Bebek Bezi", "Prima", "Prima Bebek Bezi", ["Premium Care 1-2-3-4-5 Numara", "Aktif Bebek 3-4-5-6 Numara", "Pampers Külot Bez", "Yüzücü Bebek Bezi"], "market,bebek,eczane", "prima,pampers,bebek bezi,külot bez"),
    ("D10_ANNE_BEBEK", "Bebek Bezi", "Sleepy", "Sleepy Bebek Bezi & Mendil", ["Bio Natural Bebek Bezi", "Extra Günlük Aktivite", "Sensitive Islak Havlu 90'lı", "Yüzey Temizlik Havlusu 100'lü"], "market,bebek", "sleepy,ıslak mendil,bebek bezi,yüzey temizlik havlusu"),
    ("D10_ANNE_BEBEK", "Bebek Maması", "Aptamil", "Aptamil Devam Sütü", ["Aptamil 1 (0-6 Ay) 800g", "Aptamil 2 (6-9 Ay) 800g", "Aptamil 3 (9-12 Ay) 800g", "Aptamil 4 (1+ Yaş) 800g", "Conformil"], "market,eczane,bebek", "aptamil,bebek maması,devam sütü"),
    ("D10_ANNE_BEBEK", "Bebek Beslenme", "Philips Avent", "Philips Avent Bebek", ["Natural Response Biberon 125ml / 260ml", "Ultra Air Emzik 0-6 / 6-18 Ay", "Elektrikli Göğüs Pompası", "Alıştırma Bardağı"], "bebek,eczane", "avent,biberon,emzik,süt pompası"),
    ("D10_ANNE_BEBEK", "Bebek Bakımı", "Mustela", "Mustela Bebek Bakımı", ["Yenidoğan Şampuan 500ml", "Stelatopia Emollient Krem", "Vitamin Barrier Pişik Kremi", "Bebek Güneş Kremi SPF50+"], "eczane,bebek,kozmetik", "mustela,bebek şampuanı,pişik kremi"),

    # ==================== D11: EVCİL HAYVAN (PETSHOP) ====================
    ("D11_EVCIL_HAYVAN", "Kedi Maması", "Royal Canin", "Royal Canin Kedi & Köpek Maması", ["Sterilised 37 Kısırlaştırılmış Kedi 2kg / 4kg / 10kg", "Kitten Yavru Kedi 2kg", "Indoor 27 Ev Kedisi 2kg", "Sensible 33 Hassas Kedi", "Urinary Care", "Mother & Babycat", "Mini Adult Köpek Maması 2kg / 8kg", "Yaş Kedi Maması Pouch 85g"], "petshop", "royal canin,kedi maması,kısır kedi maması,köpek maması"),
    ("D11_EVCIL_HAYVAN", "Kedi Maması", "Pro Plan", "Purina Pro Plan Kedi Maması", ["Sterilised Somonlu 1.5kg / 3kg / 10kg", "Sterilised Hindili", "Kitten Tavuklu", "Delicate Kuzu Etli", "LiveClear"], "petshop", "proplan,pro plan,kedi maması,somonlu mama"),
    ("D11_EVCIL_HAYVAN", "Kedi Maması", "N&D", "Farmina N&D Kedi & Köpek Maması", ["Prime Tavuk & Narlı Tahılsız", "Ocean Ringa Balığı & Portakallı", "Pumpkin Kuzu & Balkabaklı", "Quinoa Urinary / Digestion"], "petshop", "nd mama,tahılsız kedi maması,farmina"),
    ("D11_EVCIL_HAYVAN", "Yaş Mama & Ödül", "Felix", "Yaş Kedi Maması & Ödül", ["Felix Sığır/Tavuk/Somon Jöleli 85g", "Whiskas Pouch 85g", "Gourmet Gold Kıyılmış Konserve 85g", "Sheba Yaş Mama", "GimCat Malt-Soft Extra Macun 50g/100g", "Wanpy Krema Sıvı Ödül 5'li"], "petshop,market", "yaş mama,konserve kedi maması,kedi ödülü,malt macunu,felix,whiskas,gourmet"),
    ("D11_EVCIL_HAYVAN", "Kedi Kumu", "Ever Clean", "Kedi Kumu Çeşitleri", ["Ever Clean Extra Strong 10L", "Pro Line Aktif Karbonlu 10L", "Reflex İnce Taneli Bentonit 10L", "Lindocat Marsilya Sabunlu 10L", "Silika Kristal Kedi Kumu", "Tofu Doğal Kedi Kumu 6L", "Çam Peleti Kedi Kumu"], "petshop,market", "kedi kumu,bentonit,aktif karbonlu kum,tofu kum,silika kum"),

    # ==================== D12: SPOR, OUTDOOR & KAMP ====================
    ("D12_SPOR_OUTDOOR", "Kamp & Outdoor", "Decathlon Quechua", "Quechua Kamp Ekipmanları", ["2 Seconds 2/3 Kişilik Çadır", "Katlanır Kamp Sandalyesi", "Şişme Kamp Matı / Yatağı", "Uyku Tulumu 10°C / 0°C", "Arpenaz 10L / 20L Sırt Çantası", "Kafa Feneri", "Paslanmaz Çelik Kamp Termosu", "Campingaz / Nurgaz 230g Vidalı Gaz Kartuşu"], "spor,outdoor", "decathlon,quechua,çadır,kamp sandalyesi,uyku tulumu,gaz kartuşu,kamp ocağı"),
    ("D12_SPOR_OUTDOOR", "Fitness & Yüzme", "Decathlon Domyos", "Fitness, Yüzme & Bisiklet", ["Yoga & Pilates Matı 8mm", "Direnç Bandı Seti", "5kg / 10kg Dambıl", "Nabaiji Yüzücü Gözlüğü", "Silikon Yüzücü Bonesi", "Mikrofiber Hızlı Kuruyan Havlu", "Bisiklet İç Lastik (26/27.5/28/29 Jant)", "Bisiklet El Pompası", "Bisiklet U-Kilit / Zincir Kilit", "Tenis / Padel Topu 3'lü Kutu"], "spor,outdoor", "yoga matı,dambıl,yüzücü gözlüğü,bone,bisiklet lastiği,pompa,padel topu"),
    ("D12_SPOR_OUTDOOR", "Sporcu Besini", "Optimum Nutrition", "Sporcu Takviyeleri", ["Gold Standard %100 Whey Protein 2270g", "Hardline Whey 3Matrix 2300g", "BigJoy Whey Protein", "Kreatin Monohidrat 300g / 500g", "BCAA 4:1:1", "Pre-Workout", "L-Karnitin", "Protein Shaker 700ml"], "spor,eczane", "protein tozu,whey,kreatin,bcaa,preworkout,shaker"),

    # ==================== D13: HEDİYE, ÇİÇEK, PARTİ & MEVSİMSEL/NİŞ ====================
    ("D13_HEDIYE_CICEK", "Çiçek & Bitki", "Çiçekçi", "Taze Çiçek & Saksı Bitkisi", ["Kırmızı Gül Buketi", "Beyaz / Mor Çift Dallı Orkide", "Papatya Buketi", "Ayçiçeği Buketi", "Sukulent & Kaktüs", "Cam Teraryum", "Monstera / Salon Bitkisi"], "cicekci", "çiçek,gül buketi,orkide,papatya,sukulent,saksı çiçeği"),
    ("D13_HEDIYE_CICEK", "Parti & Kutlama", "Parti", "Doğum Günü & Parti Malzemeleri", ["Rakam Folyo Balon", "Helyum Balon Demeti", "Doğum Günü Pastası Mumu / Maytap", "Konfeti", "Hediye Paketi & Karton Çanta"], "hediyelik,kirtasiye,market", "balon,helyum balon,doğum günü mumu,parti malzemesi,hediye paketi"),
    ("D13_HEDIYE_CICEK", "Hediye Çikolata", "Godiva", "Özel Kutu Çikolata", ["Godiva Gold Kutu Çikolata", "Vakko Chocolate Kutu", "Kahve Dünyası Lavi / Roche Kutu", "Patiswiss Çilekli Draje", "Ferrero Rocher 16'lı / 24'lü Hediye Kutusu", "Söz / Nişan / İsteme Çikolatası"], "pastane,hediyelik,market", "kutu çikolata,isteme çikolatası,godiva,vakko,ferrero rocher"),
    ("D13_HEDIYE_CICEK", "Seyahat & Yağmur", "Seyahat", "Acil Seyahat & Hava Durumu", ["Evrensel Seyahat Priz Dönüştürücü (UK/US/EU)", "Hafızalı Sünger Boyun Yastığı", "Katlanır Rüzgar Korumalı Şemsiye", "Tek Kullanımlık Yağmurluk", "TSA Şifreli Valiz Kilidi", "Seyahat Boy 100ml Şişe Seti"], "avm,hediyelik,market,elektronik", "şemsiye,yağmurluk,seyahat adaptörü,priz dönüştürücü,boyun yastığı"),

    # ==================== D14: SOKAKTA ACİL İHTİYAÇ & YEREL HİZMETLER ====================
    ("D14_GUNLUK_HIZMET", "Acil Hizmet", "Yerel Esnaf", "Günlük Acil Esnaf Hizmetleri", ["Ev / Oto Anahtar Kopyalama", "7/24 Acil Çilingir", "Pantolon Paça Kısaltma & Terzi", "Ayakkabı Tamiri & Lostra", "Kuru Temizleme & Takım Elbise Ütü", "Ozalit, Renkli Çıktı & Fotokopi", "Biyometrik / Vesikalık Fotoğraf", "Kol Saati Pili & Kordon Değişimi", "Telefon Ekran & Batarya Değişimi", "Araç Lastik Tamiri & Nitrojen", "İç-Dış Oto Yıkama"], "cilingir,terzi,lostra,kuru_temizleme,kirtasiye,saatci,telefoncu,oto_bakim", "çilingir,anahtarcı,terzi,lostra,kuru temizleme,fotokopi,vesikalık,saat pili,ekran tamiri"),
]


def det_code(seed: str) -> str:
    h = int(hashlib.sha1(seed.encode("utf-8")).hexdigest()[:8], 16)
    return f"{100000 + (h % 899999)}"


def generate_curated_rows():
    """Returns list of dicts for 14-domain curated Turkey Master SKUs (family + every real variant)."""
    rows = []
    domain_map = {d[0]: d[1] for d in DOMAINS}
    for dom_id, subcat, brand, prod_name, variants, store_types, aliases in CURATED_BRAND_MODELS:
        base_num = det_code(f"{dom_id}|{brand}|{prod_name}")
        fam_sku = f"PKH-TR-{base_num}"
        rows.append({
            "sku_code": fam_sku,
            "short_code": base_num,
            "source": "Pakhet TR 14-Dikey Ana",
            "match_tier": "TR_OZEL_KATALOG",
            "domain_id": dom_id,
            "domain_name": domain_map[dom_id],
            "sub_category": subcat,
            "brand": brand,
            "product_name": prod_name,
            "variant_or_qty": f"Aile ({len(variants)} çeşit)",
            "store_types": store_types,
            "aliases": aliases,
            "barcode": "",
        })
        for idx, var_label in enumerate(variants):
            suffix = chr(ord("A") + idx) if idx < 26 else f"V{idx+1}"
            v_sku = f"{fam_sku}{suffix}"
            rows.append({
                "sku_code": v_sku,
                "short_code": f"{base_num}{suffix.lower()}",
                "source": "Pakhet TR 14-Dikey Varyant",
                "match_tier": "TR_OZEL_KATALOG",
                "domain_id": dom_id,
                "domain_name": domain_map[dom_id],
                "sub_category": subcat,
                "brand": brand,
                "product_name": f"{prod_name} · {var_label}",
                "variant_or_qty": var_label,
                "store_types": store_types,
                "aliases": aliases,
                "barcode": "",
            })
    return rows


if __name__ == "__main__":
    r = generate_curated_rows()
    print(f"CURATED_14_DOMAIN_SKUS: {len(r)} across {len(DOMAINS)} domains")
