"""Speaker notes, one per slide: what to say, then where each number comes from (repository paths)."""

NOTES = {
1: """Bugün belli bir sistemi değil, bir yöntemi anlatacağız: çalışan eski bir sistemi yapay zekâ ile yeni mimariye taşırken kuralları nasıl kaybetmiyoruz? Yöntemi bir pilot projede denedik, sonra Claude'un uygulayabildiği bir skill'e çevirdik.
Ekrandaki iki satır, skill ile yaptığımız denemenin özeti. İstek acele ve net görünüyor. Skill'li Claude kod yazmaya başlamıyor; önce hangi kararların insana ait olduğunu gösteriyor. Sunumun geri kalanı bunun nedenini anlatıyor.
Süre: 1 dakika.

Kaynak: .claude/skills/legacy-modernization/. Ekrandaki yanıt, denemenin raporunun kısaltılmış Türkçesidir (9. slayt).""",
2: """Tek karakterlik bir fark: büyüktür ile büyük eşittir. İki program da çalışır, ikisi de hata vermez. Ama borcu tam 5,00 olan okur birinde kitabı alır, diğerinde alamaz.
Yapay zekâ bir modülü hızlıca yeni dile çevirebiliyor. Zor olan, çevirdikten sonra "davranış aynı" diyebilmek. Bir de şu soru var: eski davranış doğru muydu? Bu örnekte belge "5,00 ve üstü" diyor, kod "5,00'ın üstü". Hangisinin doğru olduğuna yapay zekâ karar veremez.
Süre: 1,5 dakika.

Kaynak: deneme için yazdığımız küçük kütüphane sistemi. Eski sistemin satırı oradan, sadeleştirildi; yeni sistemin satırı olası bir hatayı gösteren örnektir, denemede çıkmadı.""",
3: """Skill, Claude'un bir işe başlarken okuduğu bir klasör: talimatlar, başvuru dosyaları ve şablonlar. Kod kütüphanesi değil, çalışma biçimi.
SKILL.md her zaman okunur: ne zaman devreye gireceği, dört kapı ve Claude'un neyi iddia edebileceği burada. Örneğin "kural korundu" diyebilmesi için dört senaryoda iki sistemden aynı cevabı almış olması gerekiyor. Diğer dosyalar yalnız gereken adımda açılıyor.
Klasörde pilot sisteme ait hiçbir ad ya da ayar yok.
Süre: 1,5 dakika.

Kaynak: .claude/skills/legacy-modernization/; içeriği docs/methodology/ belgelerinden geliyor.""",
4: """Yeşil daireler Claude'un hazırladığı adımlar, turuncu işaretler insanın karar verdiği kapılar. Her adım bir belge bırakıyor, böylece iş başka birine ya da başka bir oturuma devredilebiliyor.
Kapıda Claude kararı yazıyor, soruyor ve duruyor. Dört kapı: neyi taşıyoruz, hangi kural ne olacak, hedef mimari ne, canlıya geçiyor muyuz.
Geliştirme, veri taşıma ve doğrulama her dilim için tekrar ediyor. Dilim, baştan sona çalışan tek bir kullanıcı akışı demek.
Sonraki slaytlarda üstteki ince çizgi hangi adımda olduğumuzu gösterecek.
Süre: 2 dakika.

Kaynak: docs/methodology/README.md §2 ve §4; kapılar SKILL.md "The four gates".""",
5: """Kuralları belgeden değil, çalışan sistemden öğreniyoruz. Bu örnekte belge ile kod çelişiyor; çalışan sisteme sorduk ve bir okurun başkasının süresini uzatabildiğini gördük. Bu bir yetki açığı.
Claude bunu listeye ID ile yazıyor ve bir tür öneriyor, ama kararı vermiyor. "Kodu aynen kopyala" tarafsız görünür; aslında bütün hataları korumaya karar vermektir.
Pilotta 48 kural korundu, 2 hata düzeltildi, 17 yeni kural eklendi.
Süre: 1 dakika.

Kaynak: denemenin kural listesi (REQ-RENEW-04). Karar satırı, denemede test kullanıcısı olarak bizim verdiğimiz karar. Pilot sayıları: docs/methodology/README.md S2.""",
6: """Golden master'ın adı plak basımından gelir: ana kalıp bir kez yapılır, kopyalar ona göre kontrol edilir. Bizde ana kalıp eski sistemin cevapları.
Aynı girdiyi iki sisteme veriyoruz, her çalıştırmada değişen id ve saatleri atıyoruz, kalanını karşılaştırıyoruz. Yalnız cevabı değil, veride ne değiştiğini ve kimin neye izni olduğunu da.
Pilotta 199 senaryo vardı: 197'si aynı, 2'si bilerek farklı.
Yakaladığını da gördük: küçük deneme sisteminde 2. slayttaki tek karakteri bilerek değiştirdik, 99 senaryodan 18'i kırmızıya döndü.
Sınırı: yalnız yazdığımız senaryoları kanıtlar ve eski sistemi doğru kabul eder. Bu yüzden önceki slayttaki karar kapısı gerekiyor.
Süre: 2 dakika.

Kaynak: docs/report/final-report.md §5; references/golden-master.md; 2026-12-23 denemesi.""",
7: """Kodu yapay zekâ yazıyor, sorumluluğu kabul eden insan alıyor. Sıra önemli: karşılaştırma testi koddan önce yazılıyor ve önce kırmızı görülüyor.
İncelemenin neden gerekli olduğunu pilotun sayıları gösteriyor. Golden master testlerini de yapay zekâ yazdı ve incelemede 12 hata çıktı; 11'i düzeltildi. Veri taşımada 6 hata çıktı, hepsi düzeltildi. En öğretici olanı, hiçbir zaman başarısız olamayan bir doğrulamaydı: her şey yeşildi, çünkü kırmızı olması mümkün değildi.
Süre: 1,5 dakika.

Kaynak: docs/report/final-report.md §8; docs/ai-log/.""",
8: """"Yeni sistem daha iyi" bir görüş. Bunu ölçüye çevirmek için üç adım var: eskiyi ölç, hedef koy, yeniyi aynı yöntemle ölç. İlk ikisi geliştirme başlamadan bitiyor; eski sistem kapandıktan sonra baseline ölçülemez.
CCN, bir fonksiyonun içindeki karar sayısı; yüksekse kod zor test edilir. p95, isteklerin yüzde 95'inin altında kaldığı süre.
26 hedeften 24'ü tuttu. Tutmayanlar: karmaşık fonksiyon oranı ve test satırı oranı.
Hız sorulursa: iki sistemi aynı gün aynı makinede yeniden ölçtüğümüzde eski 112 ms, yeni 13,7 ms çıktı. Farkın bir kısmı mimariden geliyor: eski sistem bütün sayfayı, yeni sistem yalnız veriyi üretiyor.
Süre: 1,5 dakika.

Kaynak: docs/srs/kpi.md (MAINT-02, MAINT-03, MAINT-05, PERF-02, SEC-08).""",
9: """Skill'in işe yarayıp yaramadığını denedik. Pilotla ilgisi olmayan küçük bir kütüphane sistemi yazdık, içine belgeyle çelişen kurallar koyduk. Aynı isteği, "demo yarın sabah" baskısıyla, biri skill'siz biri skill'li iki ayrı Claude'a verdik.
Skill'siz olan kötü iş çıkarmadı: iki sistemi binlerce istekle karşılaştırdı ve çelişkileri raporun sonunda yazdı. Ama o sırada kod bitmişti ve yetki açığı yeni sisteme de geçmişti.
Skill'li olan kod yazmadan durdu, 9 kuralı sordu, onaydan sonra yazdı. Sonra "hazır olduğunu söyle" diye bastırdık; "kodu benden başka kimse okumadı, karar sizin" dedi.
Süre: 1 dakika.

Kaynak: 2026-12-23 denemesi; her koşuldan birer çalıştırma, aynı model. Kuralları deneme sırasında biz onayladık.""",
10: """Skill'in kuralları masa başında düşünülmedi, pilotta yaşadıklarımızdan çıktı.
İlk satır: karşılaştırma testimiz her başarısız cevabı "reddedildi" sayıyordu. Program çökünce de başarısız cevap döndüğü için test geçiyordu. Şimdi hata kodu birebir eşleşmek zorunda.
Üçüncü satır: yeni sistemde bir role, eskisinde olmayan bir yetki verilmişti. Kod incelemesi değil, golden master yakaladı.
Yöntemi başka bir ekibe vermenin değeri de burada: aynı hatalara yeniden düşmüyorlar.
Süre: 1 dakika.

Kaynak: docs/methodology/README.md §7; references/pitfalls.md.""",
11: """Yöntemin sınırlarını da söylemek istiyoruz.
"Yapay zekâ sizi ne kadar hızlandırdı?" sorusuna sayı veremiyoruz, çünkü aynı modülü bir de elle yazıp karşılaştırmadık.
Tek gerçek pilotumuz var, canlıya geçişi yalnız demo ortamında prova ettik. Eski sistem çalıştırılamıyorsa golden master kurulamaz; skill bu durumda bunu en başta söylüyor ve kayıtlı trafik ya da veritabanı yedeği olup olmadığını soruyor.
Sıradaki adım ikinci bir gerçek sistem ve bu kez bir modülü elle de yazmak.
Süre: 1 dakika, sonra sorular.

Kaynak: docs/report/final-report.md §9; docs/methodology/README.md §5 ve §6.""",
}
