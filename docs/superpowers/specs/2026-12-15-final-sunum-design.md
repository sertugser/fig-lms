# Final sunumu ve birleşik mimari sayfası: tasarım

Tarih: 2026-12-15 · Durum: onay bekliyor

## 1. Amaç

Projenin tamamını hocaya ve jüriye (mühendisler) anlatan tek bir sunum. İlk sunumda hoca iki şey söyledi:

- **Akış yoktu.** Sunum bir hikâye gibi, bir yerden bir yere gitmeli.
- **50 / 30 / 20 kuralı.** Dinleyici bir slaytın %50'sini ilk bakışta anlamalı, %30'unu konuşmacı anlatmalı, %20'si merak uyandırmalı.

Sunumda ekibin beş üyesinin de ne yaptığı görünmeli. Mimari, eski ve yeni sistem karşılaştırılarak anlatılmalı; bunun için iki 3B sayfa ve okların çizildiği bir bağımlılık grafı kullanılacak.

## 2. Hedefler, hedef dışı olanlar, başarısızlık sayılacaklar

**Hedefler**

- Akış A: sorun → çözüm → kanıt → kapanış. Bölüm adları slaytlarda görünür.
- Her slaytın başlığı tam bir cümle ve tek başına okunduğunda anlaşılır (%50). Slaytta bir görsel ve en fazla bir öne çıkan sayı olur. Ayrıntıyı konuşmacı anlatır (%30). 3B sayfalar ve canlı açılış merakı karşılar (%20).
- 3B sayfalar sunumun ortasında, ilgili bölümde açılır: şehir sayfası sorun bölümünde, katman sayfası çözüm bölümünde.
- Her bölümde o işi yapanların adı küçük bir etiketle görünür.
- Katman sayfasına modüller arası bağımlılık okları ve modülden tabloya inen çizgiler eklenir. Ayrı bir graf sayfası olmaz.

**Hedef dışı**

- Her akış için ayrı sunum hazırlamak. Ekip A'yı seçti.
- Kişi başına ayrı slayt. Katkılar bölümlerin içinde görünür.
- Yeni ölçüm yapmak. Yalnız Moodle'ın bağımlılık sayıları yeni çıkarılacak, gerisi mevcut belgelerden alınacak.

**Başarısızlık sayılacaklar**

- Aynı bilginin iki slaytta tekrarlanması. Sorunlar yalnız 4. slaytta numaralandırılır, çözüm slaytları "② çözüldü" diye o numaralara bağlanır.
- Kaynağı olmayan bir sayı ya da elle çizilmiş bir ok.
- Okların ekranı karıştırması. Varsayılan görünüm bugünkü sayfa kadar sade kalmalı.
- Açık konuların (N+1, bildirim yok, YZ ile elle geliştirmenin karşılaştırılmaması) saklanması.

## 3. Kısıtlar

- Dil Türkçe. Dinleyici mühendis olduğu için terimler kullanılabilir, ama her terim slaytta bir kez açıklanır.
- Sayılar `main` üzerindeki belgelerden alınır: `docs/report/final-report.md`, `docs/kpi/*`, `docs/kpi/performance/side-by-side-2026-12-08/`.
- 3B sayfalar internetsiz çalışan tek HTML dosyalarıdır (`docs/presentation/mimari/`). Sunumda canlı açılırlar. Açılmazlarsa slayttaki ekran görüntüsü yedek olarak kullanılır.
- Sunum süresi bilinmiyor. **Varsayım: yaklaşık 20 dakika, 15 slayt.** Süre farklıysa slayt sayısı buna göre değiştirilir.

## 4. Değerlendirilen yaklaşımlar

**Akış:** A (sorun → çözüm → kanıt), B (tek bir örnek olay üzerinden), C (herkes kendi modülünü anlatır), D (önce sonuç). **Seçilen: A, örnek olay eklenmeden.** En tanıdık ve en kolay takip edilen akış; hocanın "akış yok" eleştirisine en doğrudan cevap bu.

**Mimari graf:**

1. Modül haritası. Oklar gerçek bağımlılıklar.
2. Sistem haritası. Bilgisi katman sayfasıyla aynı olduğu için tekrar olurdu.
3. Tablo haritası. Moodle'ın 499 tablosu yüzünden okunamazdı.

**Seçilen: 1, internetteki backend görselleştirme araçlarının görünümüyle** (tıklanınca bağlantıları yanan düğümler). Hazır araçlar kullanılmadı, çünkü PHP ile Java'yı birlikte destekleyen ve bakımı süren bir araç bulunamadı (örneğin Emerge PHP'yi desteklemiyor).

**Grafın yeri:** ayrı sayfa, şehir sayfası ya da katman sayfası. **Seçilen: katman sayfasıyla birleştirmek.** İki sayfa farklı sorulara cevap veriyor: katman sayfası "hangi teknoloji", graf "kim kime bağlı". Birleşince üçüncü bir sayfa gerekmiyor.

## 5. Kararlar

### 5.1 Slaytlar (A akışı)

| # | Bölüm | Başlık (cümle) ve içerik | Kim |
|---|---|---|---|
| 1 | Giriş | "Moodle'ın 6 alt işlevini yeniden yazdık; 199 senaryoda Moodle ile aynı sonucu veriyor." Ekip adları. | herkes |
| 2 | Giriş | Kapsam: 6 modül ve 1 yeni modül (plan); kapsam dışında kalanlar. | — |
| 3 | Sorun | "Moodle büyük ve modülleri birbirine dolaşık." **[3B şehir, canlı]** 218 bin satıra karşı 15 bin. | Efekan (ortam), Oğuz (bakım ölçümü) |
| 4 | Sorun | "Moodle'da beş sorun bulduk." ① modül sınırı yok ② MDL-87490 ③ MDL-85503 ④ MDL-22648 (ön koşul) ⑤ zayıf güvenlik varsayılanları | Sercan, Oğuz, Sertug, Hasan |
| 5 | Sorun | "Kod yazmadan önce Moodle'ı ölçtük: 26 KPI." Performans, güvenlik, bakım, kullanılabilirlik. | Efekan, Hasan, Oğuz, Sercan |
| 6 | Çözüm | "Çalışan Moodle bizim şartnamemiz." Kural → kimlik numarası → kod → aynı girdiyle karşılaştırma (golden master). | Oğuz (altyapı), Sertug (44 kural) |
| 7 | Çözüm | "Java ve modüler monolit seçtik, çünkü…" (ADR-0001'den üç gerekçe). | Sertug |
| 8 | Çözüm | **[3B katmanlar ve bağımlılık okları, canlı]** "Eski ve yeni sistem katman katman." ① çözüldü. | Hasan (sayfa), Sertug (backend) |
| 9 | Çözüm | "Diğer dört sorunu böyle çözdük." ② ③ ④ ⑤ için birer satır ve kanıt dosyası. | Sertug, Hasan |
| 10 | Çözüm | "Moodle'da olmayan iki özellik ekledik: ön koşul kontrolü ve çalışma planı." | Sertug |
| 11 | Çözüm | "Yeni arayüz ve veri taşıma": Kampüs arayüzü; 20 varlık birebir taşındı. | Hasan, Sertug |
| 12 | Kanıt | "199 senaryonun hepsinde Moodle ile aynı sonuç." | Oğuz, Sertug |
| 13 | Kanıt | "Aynı işlem 2 ila 13 kat daha hızlı." Yan yana video ve tek grafik. | Hasan, Efekan |
| 14 | Kanıt | "26 KPI'dan şunları tuttuk, şunları tutturamadık." Bakımda 2 hedef kaçtı, sebepleriyle. | herkes |
| 15 | Kapanış | Yapay zekâyı nasıl kullandık (review'da bulunan hatalar), açık konular, teşekkür. | — |

Her slaytın konuşmacı notu da yazılır (%30'luk kısım).

### 5.2 Birleşik katman sayfası (`mimari-1-katmanlar.html`)

- **Yatay oklar:** "Uygulama modülleri" katmanında modül kutuları arasında bağımlılık okları. Okun kalınlığı bağlantı sayısına göre değişir. Fig tarafında yön tek yönlüdür.
- **Dikey çizgiler:** her modülden veritabanı katmanına, kullandığı tablo grubuna inen çizgiler. Moodle'da ortak `mdl_*` tablolarına dağınık, Fig'de modülün kendi tablolarına.
- **Görünürlük:** oklar varsayılan olarak kapalıdır. "Bağlantılar" düğmesiyle ya da uygulama katmanı seçilince açılır.
- **Modüle tıklayınca:** öteki her şey soluklaşır, yalnız o modülün okları ve tabloları yanık kalır. Sağ panelde "kimi çağırıyor / kim onu çağırıyor / hangi fonksiyon ya da endpoint üzerinden / hangi tablolar" listesi ve sayılar görünür. Mevcut teknoloji kartıyla aynı panel kullanılır.
- **Veri:**
  - Fig: Spring Modulith çıktısı (7 modül, 15 bağlantı) ve repository sınıflarındaki SQL'den tablo listesi.
  - Moodle: aynı 6 modülün kodundan statik olarak sayılır: modüller arası fonksiyon ve sınıf çağrıları ile `$DB->...('tablo')` kullanımları. Yöntem ve sınırları sayfadaki "Özet ve kaynaklar" sekmesine yazılır.

### 5.3 Teslim edilecekler

- `docs/presentation/final/fig-lms-final-sunum.pptx` ve aynısının PDF'i.
- Güncellenmiş `docs/presentation/mimari/mimari-1-katmanlar.html`.
- Moodle bağımlılık sayımını yapan betik ve çıktısı, tekrar çalıştırılabilsin diye.

## 6. Yapanın kararına bırakılanlar

- Slaytların görsel tarzı. Test sunumuyla tutarlı olacak: aynı renkler, Moodle turuncu, Fig turkuaz.
- Moodle bağımlılıklarının tam sayım kuralları: hangi çağrının "bağlantı" sayılacağı. Sınırlar sayfada açıkça yazılacak.
- Sunumun hangi araçla üretileceği (PowerPoint COM ya da python-pptx).
- Ekran görüntülerinin tam karesi.

## 7. Yapanın kendi verdiği kararlar (kontrol edin)

- Biçim PowerPoint (.pptx), çünkü önceki test sunumu da öyle, videolar ona gömülü ve ekip onu biliyor.
- 15 slayt, yaklaşık 20 dakika.
- Slayt 11'de arayüz ile veri taşıma tek slaytta birleşti, ikisi de kısa olduğu için.
- Test sunumundan yalnız yan yana video ve bir grafik alınır (slayt 13). Diğer 6 slaytı alınmaz.
