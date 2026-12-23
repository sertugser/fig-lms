# Modernizasyon skill'i ve genel yöntem sunumu: tasarım

Tarih: 2026-12-23 · Durum: onaylandı (2026-12-23)

## Amaç

Bir sunumda "yapay zekâ ile modernizasyonu nasıl yapıyoruz, metodolojimiz ne" sorusunu anlatmak. Konu yöntemdir; hangi sistemin modernize edildiği anlatılmaz. Yöntem bunun için gerçek bir Claude skill'ine çevrilir ve sunum o skill'in anatomisi üzerinden ilerler.

**Başarı:** Dinleyici sunumdan çıkınca yöntemin adımlarını, insanın nerede karar verdiğini ve sonucun nasıl kanıtlandığını söyleyebilir. Başka bir ekip skill klasörünü kopyalayıp kendi sisteminde başlatabilir.

**Başarısızlık sayılacaklar:** Sistem adının geçmesi, kaynağı olmayan sayı, skill'in yapmadığı bir şeyi sunumda yapıyor gibi göstermek, final sunumunun kısaltılmış kopyası olması.

## Kararlar

| Konu | Karar | Kim verdi |
|---|---|---|
| Skill | Sunumdan önce gerçekten yapılacak | Hasan |
| Akış | Skill'in anatomisi | Hasan |
| Süre | 15 dakika, yaklaşık 10 slayt | Hasan |
| Sistem adı | Geçmez; sayılar "pilot projemizde" diye verilir | Hasan (ad), Claude (sayıların kalması) |
| Skill'in dili | İngilizce (repodaki yöntem belgeleri gibi); sunum Türkçe, mühendislik terimleri İngilizce | Claude |
| Biçim | PowerPoint ve PDF; final sunumundan ayrı klasör: `docs/presentation/genel-yontem/` | Claude |

## Değerlendirilen yollar

1. **Skill'in anatomisi (seçildi).** Yöntem somut bir ürünün içinden anlatılır. Bedeli: skill'in gerçekten çalışması gerekir.
2. **Riskler → cevaplar.** En akıcı anlatım, ama skill sonda tek slayta kalır.
3. **Adım adım süreç.** En eksiksiz anlatım, ama birbirine benzeyen sekiz slayt çıkar.

## 1. Bölüm: skill

Yer: `.claude/skills/legacy-modernization/`. Repo açılınca Claude Code onu kendiliğinden görür; başka bir projede kullanmak için klasör `~/.claude/skills/` altına kopyalanır.

```text
legacy-modernization/
  SKILL.md                 ne zaman kullanılır, ilkeler, 8 adım, onay kapıları
  references/
    steps.md               her adım: girdi, iş, çıktı, bitiş kriteri
    golden-master.md       senaryo yazma, normalleştirme, sık yapılan hatalar
    checklists.md          karar ve kontrol listeleri
    pitfalls.md            pilotta çıkan sorunlar ve onlardan doğan kurallar
  templates/               8 şablon: modül analizi, gereksinim satırı, ADR, golden master
                           senaryosu, KPI, veri taşıma eşlemesi, geçiş planı, AI log
```

- **Kaynak:** `docs/methodology/`. İçerik oradan alınır, sisteme özel örnekler çıkarılır. Yeni yöntem uydurulmaz.
- **Ne ister:** eski sistemin kaynağı, çalışan bir kopyası ve kapsam. Çalışan kopya yoksa skill bunu söyler ve golden master yerine neyin mümkün olduğunu sorar.
- **İnsan onayı istediği dört yer:** kapsam (S1), kuralların sınıflandırılması: korunan / hata düzeltmesi / yeni (S2), hedef mimari (S3), canlıya geçiş (S8). Skill bu noktalarda durur.
- **Değişmeyen kurallar:** kural ID'si olmadan kod yazılmaz; KPI baseline'ı ölçülmeden geliştirme başlamaz; eski sistemle karşılaştırılmadan "korundu" denmez; tutmayan sonuç da raporlanır.
- **Deneme:** pilotla ilgisi olmayan, küçük bir örnek eski sistem üzerinde temiz bağlamlı bir ajan skill ile S1 ve S2'yi yürütür. Bakılacaklar: onay kapısında duruyor mu, kuralları ID ile çıkarıyor mu, baseline'dan önce kod yazmaya kalkıyor mu. Aynı görev bir kez de skill'siz verilir ki fark görülsün.

## 2. Bölüm: sunum

| # | Başlık (taslak) | Görsel |
|---|---|---|
| 1 | Yapay zekâ ile modernizasyonu tekrarlanabilir bir yönteme çevirdik | Skill'in çağrıldığı tek satır |
| 2 | Kodu yazdırmak kolay, davranışın aynı kaldığını göstermek zor | Aynı girdi, iki sistem, sessizce farklı iki sonuç |
| 3 | Skill, yöntemi Claude'un uyduğu kurallara çeviriyor | Klasör ağacı ve her parçanın görevi |
| 4 | Sekiz adım, dört yerde insan karar veriyor | Akış haritası, onay kapıları işaretli |
| 5 | Çalışan eski sistem, şartnamenin kendisi | Bir kuralın yolu: kaynak → ID → tür → senaryo |
| 6 | Golden master: aynı girdi, aynı cevap | İki sistem ve karşılaştırma; pilot: 197 aynı, 2 bilerek farklı |
| 7 | Yapay zekânın çıktısı bir taslak | Dilim döngüsü: yaz, test, review, log; pilotta review'ın yakaladığı hatalar |
| 8 | Hedefler koddan önce konuyor | KPI: baseline → hedef → ölçüm; pilot: 26'da 24 |
| 9 | Pilotta düştüğümüz hatalar skill'in kuralı oldu | Sorun → kural çiftleri |
| 10 | Neyi henüz bilmiyoruz | Açık konular ve sıradaki adım |

- Her slaytta tek mesaj ve tek görsel; ayrıntı konuşma notunda, kaynak dosyasıyla birlikte.
- Görünüm final sunumuyla aynı aileden, ama "eski / yeni" ikiye bölünmüş düzen kullanılmaz: burada karşılaştırma değil süreç anlatılıyor.
- **10. slaytta açıkça söylenecekler:** elle geliştirmeyle karşılaştırma yapılmadı, bu yüzden "şu kadar hızlandık" denemez; yöntem tek pilotta denendi; canlıya geçiş yalnız prova edildi.

## Kapsam dışı

Skill'i bir plugin olarak yayımlamak, yöntemi ikinci bir gerçek sistemde baştan sona uygulamak, final sunumunu değiştirmek.
