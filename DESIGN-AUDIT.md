# DESIGN-AUDIT — görünümü yenileyen refinement turu

Başlangıç: 2026-12-01. Dal: `feat/frontend-campus-redesign`.
Başlangıç yedeği yalnız çalışmayı yapan bilgisayarda: `Documents/fig-lms-yedek/redesign-before-refinement-20261201.tar.gz`.

Oturum yarıda kalırsa bu dosyadaki **Durum** tablosundan devam edilir.

## Durum

| Aşama | Konu | Durum |
|---|---|---|
| 0 | Bağlam ve envanter | tamam |
| 1 | Ölçüm | tamam |
| 2 | Yön ve tasarım sistemi | tamam |
| 3 | Tema sistemi ve ön ayarlar | tamam |
| 4 | Ortak bileşenler, **sonra dur ve göster** | tamam, kabul edildi |
| 5 | Modül modül refinement | **yapılmayacak** (kullanıcı kararı, 2026-12-01) |
| 6 | Animasyon | yapılmayacak (aynı karar) |
| 7 | Bağımsız denetim | yapılmayacak (aynı karar) |
| 8 | Kalıcılaştırma ve rapor | yapılmayacak (aynı karar) |

## Kararlar ve kısıtlar

| Konu | Karar | Kimden |
|---|---|---|
| Refinement türü | Görünüm yenilenir; yapı, içerik, metin ve işlev korunur; eski köşeli görünüm korunmaz | kullanıcı |
| Impeccable motoru | İndirilmedi. Yönergeler elle uygulanır; otomatik tarayıcı bulgusu yok | öneri |
| Toast kütüphanesi | Sonner önerildi; onay gelmediği için kurulmadı, yerel bileşen kullanıldı | onay bekliyor |
| "Görünüm" paneli | Üst bar paneli + yeni `/appearance` sayfası uygulandı (istek metni ikisini de istiyor) | onayına açık |
| Kod yorumları | Yeni yazılan kodda yorum yok; ekibin mevcut yorumları silinmez | yorum |
| Varsayılan | Açık mod, mercan turuncu | önceki kullanıcı tercihi |
| Varsayılan stil | **Cam** (2026-12-01; öncesinde Yumuşak). Kayıtlı tercihi olan tarayıcıda o tercih kalır. 114 ekran yeniden ölçüldü ([`default-glass/`](docs/design-audit/default-glass/)): 0 kontrast hatası, 0 küçük hedef; e2e 9/9 | kullanıcı |
| Giriş sahnesi videosu | Ekran kayıtları ve 4K fotoğraflar [`docs/design-audit/video/`](docs/design-audit/video/) (betikler `tools/record.js`, `tools/stills.js`). Kullanıcı cihaz maketine yerleştirecek | kullanıcı |

## Aşama 0 — Envanter

Projede **takvim, profil, ayarlar, duyuru ve danışman onayı ekranı yok** (danışman onayının yalnızca API'si var).
Arayüz metinleri yalnızca İngilizce; Türkçe metin ya da dil seçimi yok.

Mod: Giriş = **Persuade** (hafif; tek eylemli kapı ekranı). Diğer hepsi **Operate**.

| No | Ekran | Yol | Rol | Mod |
|---|---|---|---|---|
| E1 | Giriş | `/login` | herkes | Persuade |
| E2 | Açılış (splash) | her yol | herkes | Operate |
| E3 | Çerçeve (üst bar, alt menü, kullanıcı) | her yol | oturumlu | Operate |
| E4 | Derslerim (dashboard) | `/` | herkes | Operate |
| E5 | Ders kataloğu | `/categories` | herkes | Operate |
| E6 | Ders sayfası ve kayıt | `/courses/:shortname` | herkes | Operate |
| E7 | Ödev, öğrenci teslimi | `/assignments/:id` | öğrenci | Operate |
| E8 | Ödev, teslim listesi | `/assignments/:id` | öğretmen | Operate |
| E9 | Not verme | `/assignments/:id/submissions/:username` | öğretmen | Operate |
| E10 | Yeni ödev | `/courses/:shortname/assignments/new` | öğretmen | Operate |
| E11 | Notlarım | `/courses/:shortname/grades` | öğrenci | Operate |
| E12 | Not raporu | `/courses/:shortname/grades` | öğretmen | Operate |
| E13 | Çalışma planı | `/plan` | öğrenci | Operate |
| E14 | Sayfa bulunamadı | `*` | oturumlu | Operate |

### Durum envanteri

`—` = ekranda böyle bir durum yok. `eksik` = olması gerekir ama kodda yok.

| Ekran | Dolu | Boş | Yükleniyor | Hata | Başarı | Doğrulama |
|---|---|---|---|---|---|---|
| E1 Giriş | form | — | düğme pasif (`aria-busy`), görsel işaret yok | yanlış şifre/kilit kutusu; sunucu kapalıysa üstte kutu | yönlendirme | tarayıcının `required` uyarısı |
| E2 Açılış | — | — | logo + "Loading…" | sunucu kapalıysa girişe düşer | — | — |
| E3 Çerçeve | menü, ad, çıkış | — | — | — | — | — |
| E4 Derslerim | ders şeritleri; gizli ders etiketi; admin notu | "No courses yet" | iskelet | "Your courses did not load" | — | — |
| E5 Katalog | kategori ve karolar; gizli etiketi | "There are no courses you can see." | iskelet | "The course catalogue did not load" | — | — |
| E6 Ders | başlık, sıradaki ödev, gruplar; kayıtsızsa kayıt paneli | "No assignments yet." / "Nothing is due ahead." | iskelet | "This course did not load"; kayıt reddi kutusu | "You are enrolled in …" | — |
| E7 Teslim | adımlar, büyük durum, tablo, geçmiş; düzenleme formu; teslim onayı | "Nothing handed in yet." | iskelet; **kaydetme/teslim sırasında işaret yok** | yükleme hatası; kayıt/teslim reddi | "Your changes have been saved."; teslimde yalnızca ekran değişir | sunucu reddi kutuda; `required` yok |
| E8 Teslim listesi | tablo | "No students to grade in this course yet." (boş tablo başlığı da görünür) | iskelet | "The submissions did not load" | — | — |
| E9 Not verme | teslim tablosu, not paneli, geçer notu önizlemesi | "No files" | iskelet; **kaydetme sırasında işaret yok** | yükleme hatası; işlem reddi | "The grade changes were saved." / "The submission is a draft again." | `required`; sunucu reddi |
| E10 Yeni ödev | form + özet | "Name not written yet" | **kaydetme sırasında işaret yok** | sunucu reddi kutusu (formun başında) | ödev sayfasına geçiş | `required`, `min/max` |
| E11 Notlarım | toplam + şeritler | "No grade items yet." | iskelet | "The grades did not load" | — | — |
| E12 Not raporu | yapışık sütunlu tablo | "No students in this course yet." | iskelet | "The grades did not load" | — | — |
| E13 Plan | dönem çizelgesi, uyarılar, yerleşemeyenler | "No terms to plan." | iskelet | "Your study plan did not load" | — | — |
| E14 Bulunamadı | "Page not found." | — | — | — | — | — |

## Aşama 1 — Ölçüm (hiçbir şey değiştirilmeden)

Ölçüm 2026-12-01, `http://localhost:8081`, sıfırlanmış örnek veri. 57 durum × 2 genişlik (1280 ve 390 px) = **114 görüntü**: [`docs/design-audit/before/`](docs/design-audit/before/). Sayısal ölçümler: [`metrics.json`](docs/design-audit/before/metrics.json). Tekrar çalıştırma:

```
node docs/design-audit/tools/capture.js docs/design-audit/before
python docs/design-audit/tools/summarize.py docs/design-audit/before
./reset.sh
```

Hata, boş ve yükleniyor durumları yalnızca tarayıcıda API yanıtı araya girilerek üretildi (sunucuya dokunulmadı). Teslim ve not kaydetme akışları gerçek çalıştırıldı, sonra veri sıfırlandı.

### Yöntem ve sınırlar

| İstenen | Nasıl yapıldı |
|---|---|
| /impeccable critique, audit | Yönergeler elle uygulandı. Impeccable motoru indirilmediği için **otomatik tarayıcı çalışmadı**; değerlendirme tek kişilik (ayrı bağımsız değerlendirici yok, Aşama 7'de yapılacak) |
| tastemaker audit | `anti_slop_scan`: geçti. `check_component_coherence`: geçti. `audit_motion`: 1 uyarı (1,4 s iskelet nabzı) |
| designer-skills (critique-screen, accessibility, heuristic, debt, token) | Skill yönergeleri + `measure.js` ölçümleri + görüntü incelemesi |
| emil (find-animation-opportunities, improve-animations) | Skill yönergeleri, `styles.css` okunarak |
| Erişilebilirlik | Kendi ölçümüm (kontrast, hedef boyutu, adsız kontrol, başlık sırası). axe, ekran okuyucu ve gerçek telefon **denenmedi** |

### "Önce" puanları

| No | Ekran | Puan /10 | En büyük sorun |
|---|---|---|---|
| E1 | Giriş | 7 | Giriş sürerken görünür işaret yok |
| E2 | Açılış | 5 | Çıplak "Loading…" |
| E3 | Çerçeve | 6 | Her sayfanın sekme adı aynı |
| E4 | Derslerim | 5 | Hafta işareti dev blok olarak çiziliyor (H1) |
| E5 | Katalog | 6 | Birbirinin aynısı karolar, bol boşluk |
| E6 | Ders sayfası | 5 | H1; her şey aynı ağırlıkta çerçeveli satır |
| E7 | Öğrenci teslimi | 6 | İki kutu yarışıyor; kaydetme sırasında işaret yok |
| E8 | Teslim listesi | 4 | Telefonda "Grade" eylemi ekran dışında |
| E9 | Not verme | 6 | Hata paneli uzakta; kayıt geri bildirimi zayıf |
| E10 | Yeni ödev | 5 | Çerçeve içinde çerçeve; hata görünmeyen yerde |
| E11 | Notlarım | 6 | Seyrek; boş durumda "–" çubuk gibi |
| E12 | Not raporu | 6 | Boşken tablo başlığı kalıyor |
| E13 | Çalışma planı | 7 | Dönem kartları ağır |
| E14 | Bulunamadı | 2 | Tek satır düz metin |
| | **Ortalama** | **5,4** | |

### Genel ölçüm sonuçları

| Ölçüm | Sonuç |
|---|---|
| Metin kontrastı (AA) | 114 görüntüde 0 hata (yalnızca açık turuncu tema) |
| Yatay taşma | 0 |
| Adsız form alanı / düğme | 0 |
| Konsol / sayfa hatası | 0 |
| 44 px altı hedef | 2 tür: "Grade" bağlantısı 42×21; onay kutusu satırları 32 px |
| Sekme başlığı | 114/114 "Fig LMS" (WCAG 2.4.2) |
| `h1` olmayan durum | 13 (splash, yükleniyor, hata, bulunamadı) |
| Farklı yazı boyutu | 23 (hedef: en fazla 9) |
| Farklı radius / gölge | 5 / 1 |
| Nielsen toplamı | 20/40 |
| Impeccable audit | 12/20 ("Acceptable") |

**Impeccable audit boyutları (0–4):** Erişilebilirlik 3 · Performans 3 · Tema 1 · Duyarlılık 3 · Uygulama bütünlüğü 2.

**Nielsen (0–4):** durum görünürlüğü 2 · gerçek dünya 3 · kontrol 2 · tutarlılık 2 · hata önleme 2 · tanıma 3 · verimlilik 1 · sadelik 2 · hatadan dönüş 2 · yardım 1.

### Bulgu listesi (öncelik sırasıyla)

P0 görevi engeller veya ekranı bozar · P1 ciddi zorluk ya da WCAG ihlali · P2 rahatsızlık · P3 cila. Şiddet: Nielsen 0–4.

| Kod | Öncelik | Şiddet | Ekran | Bulgu | Kaynak | Aşama |
|---|---|---|---|---|---|---|
| H1 | P0 | 3 | E4, E6 | "Bu hafta" işareti dev bir blok: `.ruler > .now`, teslim panelinin `.now` sınıfıyla çakışıyor. **Önceki turda ben ekledim.** | critique, debt | 4 |
| H2 | P1 | 3 | E8 | Telefonda tablo yana kayıyor, tek eylem "Grade" görünmüyor | responsive, heuristic | 4–5 |
| H3 | P1 | 3 | E10 (E7, E9) | Sunucu reddi formun başında; uzun formda ve telefonda Save'e basınca görünmüyor | heuristic 9, WCAG 3.3.1 | 4–5 |
| H4 | P1 | 3 | E7, E9, E10 | Kaydetme/teslim sürerken işaret yok, düğme ikinci kez basılabiliyor | heuristic 1, 5 | 4–5 |
| H5 | P1 | 2 | hepsi | Sekme başlığı her yerde aynı | WCAG 2.4.2 (A) | 5 |
| H6 | P1 | 2 | tema | Tek katmanlı token; koyu mod, tema ve stil yok | audit, token | 3 |
| H7 | P2 | 2 | E5–E13 | Yükleme ve hata durumunda başlık ve konum yolu kayboluyor; "yeniden dene" düğmesi yok | heuristic 3, 6, 9 | 5 |
| H8 | P2 | 2 | hepsi | Kutu içinde kutu: 1–2 px çerçeveli en az 9 farklı panel biçimi; hiyerarşi çizgiyle kuruluyor | critique, debt, brief | 4 |
| H9 | P2 | 2 | E6, E7, E9–E13 | 5 farklı sayfa başlığı biçimi (renkli, düz, çıplak) | consistency | 4–5 |
| H10 | P2 | 2 | E6, E7, E9 | Başarı mesajı sayfaya sıkışan kutu, kalıcı kalıyor | feedback | 4 |
| H11 | P2 | 2 | E8, E12 | Boşken başlık satırı görünmeye devam ediyor | harden | 4–5 |
| H12 | P2 | 2 | E14 | Bulunamadı ekranında yol gösteren bir şey yok | onboard, heuristic 3 | 4 |
| H13 | P2 | 2 | formlar | Zorunlu alanlar gönderene kadar belli değil | WCAG 3.3.2 | 5 |
| H14 | P2 | 2 | E8, E10 | 44 px altı hedefler | WCAG 2.5.8, proje kuralı | 4 |
| H15 | P2 | 1 | hepsi | Sayfa değişince odak ve ekran okuyucu bilgilendirilmiyor | WCAG 2.4.3 | 5 |
| H16 | P2 | 2 | E9 | Öğretmen sıradaki öğrenciye ancak listeye dönerek geçebiliyor (yeni işlev; sorulmadan eklenmez) | heuristic 7 | açık |
| H17 | P3 | 1 | E4 | Başlık üstündeki "Welcome back" küçük satırı kalıp bir görünüm veriyor (metin korunacak, biçimi değişecek) | tastemaker | 4 |
| H18 | P3 | 1 | E11 | Gizli toplamda büyük "–" bir çubuk gibi okunuyor | typography | 5 |
| H19 | P3 | 1 | E1 | Sunucu kapalı uyarısı tam genişlikte, düzeni aşağı itiyor | composition | 5 |
| H20 | P3 | 1 | E9 | Başlıkta ad yerine kullanıcı adı (API bu ekranda adı vermiyor; değiştirilmeyecek) | not | açık |

### Görsel eleştiri (critique-screen, yedi boyut)

- **Hiyerarşi:** her ekranda ilk cevap var (kalan süre, toplam not, sıradaki ödev). Güçlü yan. İkincil panellerin hepsi aynı çerçeveyle yarışıyor.
- **Marka:** mercan ve ders renkleri tutarlı. "Kampüs" sıcaklığı başlıklarda var, listeler ve formlar kurumsal-düz.
- **Kompozisyon:** masaüstünde 5–6 ekranda sayfanın alt yarısı boş; kart içi boşluklar eşit, ritim yok.
- **Tipografi:** başlık/gövde çifti iyi. 23 ayrı boyut; ara boyutlar (12,8 / 13,6 / 14,4 / 15,2) ayırt edilmiyor.
- **Renk:** kontrast temiz. Anlamsal renk (başarı, uyarı, tehlike) yalnızca uyarı kutularında.
- **Eyleme çağrı:** ana düğmeler net. Tablo içi "Grade" bağlantısı zayıf.
- **Yoğunluk:** dengeli; teslim ekranında durum tablosu başlıktaki bilgiyi tekrar ediyor (Moodle tablosu korunacak, ağırlığı azaltılacak).

En güçlü boyut hiyerarşi, en zayıf boyut kompozisyon (kutulu, tekdüze ayırma).

### Erişilebilirlik (WCAG 2.2 AA)

İyi: kontrast, etiketli alanlar, `main`/`nav` bölgeleri, görünür odak, `role=status/alert`, renk dışında metinle durum, `prefers-reduced-motion`. Eksik: H3, H5, H7, H13, H14, H15. Denenmedi: ekran okuyucu, %200 yakınlaştırma, gerçek cihaz.

### Hareket denetimi (improve-animations)

| Şiddet | Yer | Bulgu | Öneri |
|---|---|---|---|
| MEDIUM | `.course-row`, `.next-up` | 240 ms yükselme + 45 ms kademe, günde defalarca görülen ekranda; keyframe yarıda kesilemiyor | Oturumda ilk girişte ve stile göre ölçekli |
| MEDIUM | düğmeler | Basma geri bildirimi 1 px, geçişsiz | `scale(0.97)`, 140 ms, `ease-out` |
| LOW | `.bone` | Döngüde `ease-out` | Döngü için `ease-in-out` |
| LOW | genel | Süreler elle yazılı (240, 160, 45 ms, 1,4 s); tek eğri token'ı | Hareket token'ları |
| LOW | reduced motion | Seçici listesiyle kapatılıyor, yeni animasyon unutulabilir | Süre token'larını tek yerde sıfırla |

### Hareket fırsatları (find-animation-opportunities)

| # | Yer | Amaç | Sıklık | Reçete |
|---|---|---|---|---|
| 1 | düğmeler | geri bildirim | onlarca/gün | `:active` `scale(.97)`, 140 ms |
| 2 | başarı toast'ı | ani değişimi yumuşatma | ara sıra | alttan gir/çık, 240 ms |
| 3 | görünüm paneli / sheet | mekânsal süreklilik | ara sıra | tetikleyiciden ölçek+opaklık, 200 ms; sheet 300 ms |
| 4 | teslim edildi adımı | keyif | seyrek | onay işareti çizilir, 400 ms |
| 5 | düzenleme formunun açılması | ani değişimi yumuşatma | ara sıra | opaklık + 6 px, 200 ms |
| 6 | geçer/geçmez rengi | durum | kayıt başına | yalnızca renk, 200 ms |

**Bilerek hareketsiz:** tablolar ve listeler (veri okunuyor), alt/üst menü ve sayfa geçişi (çok sık), klavye odağı, not yazarken çubuk dışında her şey.

### Token denetimi

| Tür | Token kullanımı | Not |
|---|---|---|
| Renk | %100 (kök dışında renk kodu yok) | tek katman |
| Radius | 34/38 | `50%` ×3, `0` ×1 |
| Gölge | %100 | tek gölge, ifade yok |
| Boşluk | ~%95 | 7 ham `px` |
| Yazı boyutu | %0 | 32 bildirim + 21 `font` kısaltması |
| Hareket | yalnızca 1 eğri | süreler ham |
| Çizgi kalınlığı | %0 | 27 ham 1–3 px çerçeve |

### Tasarım borcu özeti

Hızlı kazanç: H1, H11, H12, H14, H17. Yapısal: H6, H8, H9 (token ve bileşen katmanı). Erişilebilirlik: H3, H5, H13, H15. Silinecek borç: tek dosyalık 1860 satırlık `styles.css` temaya ve bileşenlere bölünecek.

## Aşama 2 — Yön ve tasarım sistemi

- Style lock yenilendi: [`.tastemaker/style-lock.md`](.tastemaker/style-lock.md).
- Tip ölçeği 9 basamak: 13, 14, 16, 18, 22, 28, 36, 48, 88 px (önce 23 farklı boyut). Satır yüksekliği 1,12 / 1,3 / 1,55; ağırlık 400, 700, 800.
- Boşluk: 4 px tabanlı 4–64 ölçeği; stile göre değişen anlamsal boşluk (`--pad-card`, `--gap-stack`, `--gap-section`, `--control-height`).
- Hareket: 80 / 140 / 200 / 300 ms, `ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`; basma ölçeği 0,97.
- Radius: kart 20, iç 14, kontrol 12, rozet/avatar/çubuk tam yuvarlak; dar iç boşlukta iç = dış − boşluk.

### Varyantlar

`emil:prototype` yalnızca kullanıcı çalıştırabildiği için kullanılamadı; `/impeccable generate` indirilmeyen motoru istiyor. Üç ekran için üçer **statik taslak** elle üretildi: [`docs/design-audit/variants/`](docs/design-audit/variants/).

| Ekran | Seçilen | Neden | Elenenler |
|---|---|---|---|
| Derslerim | **B**: tarih kartı + ders renginde şeritler, içte hafta kartı | Ders rengi bir bakışta tanınıyor, 1–10 derste de dolu duruyor | A: tek derste boş kalan renk blokları · C: mercan sütun dersleri ikinci plana itiyor |
| Ders sayfası | **B**: geniş ekranda yapışkan ders kartı, yanında ödevler | Sıradaki ödev kaydırmadan görünüyor, ders kimliği ekranda kalıyor | A: üste binen kart telefonda ağır · C: pano düzeni tarih sırasını bozuyor |
| Not verme | **A**: solda teslim, sağda yapışkan not kartı | Öğretmen işi okurken notu görüyor | B: notu işten önce soruyor · C: masaüstünü boş bırakıyor |

## Aşama 3 — Tema sistemi

| İstenen | Durum |
|---|---|
| Üç katman (palette → anlamsal → bileşen) | `src/theme/color.ts` → `palettes.css` → `src/styles/`. Test, bileşenlerin palet okumasını engelliyor |
| Renk temaları | Coral (varsayılan, `#c2410c`), Violet, Blue, Green, Rose, Ink + Custom. OKLCH, 50–950 |
| Kontrast garantisi | Her tema + 8 zorlayıcı özel renk × açık/koyu birim testiyle; geçmeyen ton otomatik kayıyor |
| Açık / koyu / sistem | Var; varsayılan açık |
| Stiller | Soft (varsayılan), Plain, Glass: radius, gölge, yoğunluk, yüzey, hareket |
| Ders renkleri | Ayrı grup; ton sabit, yalnızca açıklık ve doygunluk moda uyuyor |
| Görünüm paneli | Üst bar düğmesi (masaüstü açılır panel, telefon alttan sayfa) + yeni `/appearance` sayfası |
| Anında uygulama | `data-theme`, `data-style`, `data-mode`; renk/mod değişiminde yerleşim kayması 0 px; azaltılmış harekette geçiş yok |
| Kalıcılık | `localStorage` (try/catch). Backend'de alan yok, dokunulmadı |
| Yanlış tema parlaması | `public/theme-boot.js` uygulamadan önce çalışıyor; tarayıcıda doğrulandı |
| Önizleme sayfası | `/theme-preview`: 7 × 3 × 2 = 42 birleşim. Görüntüler [`docs/design-audit/theme-preview/`](docs/design-audit/theme-preview/); ölçümde 0 kontrast hatası |

Testlerin yakaladığı ve düzeltilen hatalar: açılış betiği kayıt yokken temayı `undefined` yazıyordu; panelde renk dairesi tıklamayı yutuyordu; özel renk seçiciden aynı renge dönüş temayı seçmiyordu; Cam stilinde üst bar camı yalnız orta sütunu kaplıyordu.

## Aşama 4 — Ortak bileşenler

Güncellenen: Card, Button, Input, Select, Badge, Table, Tabs (navigasyon ve bölmeli seçici), Progress (hafta çubuğu, not çubuğu, yük çubuğu), Avatar, Dialog/Sheet, Toast, Skeleton, Empty, Error. Ayrı bir Modal kullanan ekran yok; Görünüm paneli aynı `dialog` bileşeni.

Görüntüler: [`docs/design-audit/after-a4/`](docs/design-audit/after-a4/) (114), başka temalarda [`docs/design-audit/combos/`](docs/design-audit/combos/).

### Ölçüm, aynı betikle

| Ölçüm | Önce | Aşama 4 sonrası |
|---|---|---|
| Kontrast hatası (varsayılan tema) | 0 | 0 |
| Yatay taşma | 0 | 0 |
| 44 px altı hedef | 2 tür | 0 |
| Farklı yazı boyutu | 23 | 9 |
| Birim testi | 43 | 182 |
| Tarayıcı testi (e2e) | 9/9 | 9/9 |
| Veri çağrıları (`main` ile) | aynı | aynı (32) |

Kod taraması: tema kaynağı dışında renk kodu yok; CSS'te sabit radius, gölge, süre, yazı boyutu yok (`tokens.test.ts`). İstisna: `art.tsx` içindeki çizimlerin köşe geometrisi.
`audit_motion` uyarıları: `ease-in-out` adlarını `ease-in` sanıyor (yanlış alarm); kartlarda `box-shadow` geçişi var (Aşama 6'da ele alınacak).

### Bulguların durumu

| Çözüldü | H1, H2, H6, H8, H9, H10, H11, H14, H17 |
|---|---|
| Kısmen | H12 (görseli yenilendi, yönlendiren bağlantı yok) |
| Aşama 5'e kaldı | H3, H4 (bileşende "meşgul" hâli hazır, sayfalara bağlanmadı), H5, H7, H13, H15, H18, H19 |
| Açık | H16, H20 |
| Yeni | **H21** (P2): ay adları tarayıcı dilinden geliyor; İngilizce arayüzde "Eyl 2026" görünebiliyor |

### Davranışta ve yerleşimde bilinçli değişiklikler (onayına açık)

1. Ders sayfasında başlık, geniş ekranda solda yapışkan sütun oldu.
2. "Welcome back" satırı başlığın altına indi.
3. Başarı mesajları 6 sn sonra kaybolan bildirim oldu (üzerinde durunca bekliyor, kapatılabiliyor).
4. Telefonda teslim listesi kartlara dönüştü; boşken tablo başlığı gizleniyor.
5. İki yeni sayfa: `/appearance`, `/theme-preview`.
6. Koyu modda logo açık bir zemin üzerinde (logo dosyası değişmedi).

### Ek istek: giriş sayfası (2026-12-01)

İlk sürüm CSS ile kurulan cihaz sahnesiydi (yedeği `Documents/fig-lms-yedek/css-stage-20261201/`). Kullanıcı sistemin ekran kayıtlarını cihaz maketine yerleştirip her renk teması için ayrı video gönderdi (kaynaklar `docs/design-audit/<tema>.mp4`, 3840×2160, 60 fps, 30 sn, her biri ~290 MB).

| Konu | Durum |
|---|---|
| Sayfadaki | `public/showcase/<tema>.mp4` 1440×810, 30 fps, 30 sn, döngüde (`tools/web-video.js`) |
| Tema | Tarayıcıda seçili temanın videosu; özel renkte en yakın hazır tema; yalnız o video iner |
| Yerleşim | Kullanıcının gösterdiği resimdeki gibi: sağda tam boy panel, slogan panelin içinde, video panel genişliğinde; panel rengi her videodan ölçüldü. Giriş formu soldan 64 px içeride; 2200×1100 üstünde form orantılı büyüyor. (Arada denenen dolgusuz, %10 küçük sürüm kullanıcıya orantısız geldi) |
| Slogan | "Your campus, in your colour." (kullanıcının seçtiği A seçeneği, "Try our new version" yerine). Kelimeler sayfa açılınca bir kez sırayla beliriyor; ikinci satır temanın 700 tonunda (altı temada kontrast ≥ 4,5). Sade stilde yalnız sırayla solarak, azaltılmış harekette hep birlikte solarak geliyor |
| Denetim | Video durdurulamıyor (kullanıcı isteği): tıklama, sağ tık ve düğme yok. Azaltılmış harekette durağan görüntü; 900 px altında dosya inmez |
| Açık | Koyu modda da açık video gösteriliyor. **WCAG 2.2.2 (A düzeyi) karşılanmıyor:** 5 saniyeden uzun otomatik hareketin durdurma yolu olmalı; kullanıcı isteğiyle kaldırıldı, işletim sistemindeki "hareketi azalt" ayarı dışında seçenek yok. PRODUCT.md'deki WCAG 2.2 AA hedefiyle çelişiyor |

Moodle tescilli markadır; giriş sayfası yayına çıkmadan önce marka kuralları kontrol edilmeli. **Kaynak videolar commit edilmemeli** (toplam ~2 GB, GitHub 100 MB sınırı).

### Boyut kontrolü (2026-12-01)

`localhost:8081`, Chrome ile taklit edilen görünüm alanları; gerçek telefon ve Safari denenmedi.

| Cihaz | Görünüm alanı |
|---|---|
| 16 inç (Mac, Windows %125) | 1728×997, 1536×830 |
| 14 inç (Mac, Windows %150) | 1512×860, 1280×600 |
| Telefon | 430×932, 390×844, 360×740, 375×667 |

15 ekran × 8 boyut = 120 durum: sayfa dışına taşan öğe, yana kaydırma, kesilen yazı, kontrast hatası ve telefonda 44 px altı hedef yok. Tek bulgu: giriş sayfası 1280×600'de 84 px kayıyordu; 700 px ve altı yükseklik için sıkıştırıldı, sonra ölçülen yedi masaüstü ve iki telefon boyutunda kayma yok. 900 px altında giriş sayfasında slogan ve video görünmez, yalnız form vardır.

### Skill kullanımı ve sapmalar (Aşama 0–4)

Kullanıldı: impeccable (init, document, audit, critique ölçütleri ve craft-floor elle), tastemaker (style lock, üç tarama), designer-skills (critique-screen, accessibility-audit, heuristic-evaluation, design-debt-audit, design-token-audit, type-system, spacing-system, motion-system, theming-system, color-system, dark-mode-design, naming-convention, component-spec), emil (find-animation-opportunities, improve-animations, emil-design-eng, apple-design, ask-sonner), web-design-skills (beautiful-shadows, progressive-blur).

Kullanılmadı: `emil:prototype` ve `emil:pick-ui-library` (yalnız kullanıcı çalıştırabilir), `/impeccable polish` yönergesi ayrıca yüklenmedi, `emil:animate` Aşama 0–4'te çağrılmadı (kuralları emil-design-eng'den uygulandı; giriş sloganında sonradan kullanıldı), `beam-glow-states` (isteğe bağlıydı), `designer-skills:design-token` ve `color-palette`.

**Sonner kurulmadı** (onay gelmedi); yerine küçük bir yerel bildirim bileşeni var (`components/toast.tsx`).

## Kapanış (2026-12-01)

Kullanıcı mevcut hâli yeterli buldu ("önceki kararlar iyi"), Aşama 5 planını uygulatmadı ve çalışmanın commit edilip gönderilmesini istedi. Giriş sayfası daha önce onaylanmıştı ("Tut").

**Açık kalan bulgular:** H3, H4, H5, H7, H12, H13, H15, H18, H19, H21 (2026-12-01'de kodda doğrulandı), H16 ve H20; giriş videosu için WCAG 2.2.2. "Sonra" puanı verilmedi, bağımsız denetim yapılmadı. Uçtan uca testler son değişikliklerden (slogan, video denetimi, kısa ekran) sonra çalıştırılmadı.

**Depoda olmayanlar:** kaynak videolar ve ekran kayıtları (`docs/design-audit/**/*.mp4`, toplam ~2 GB; `.gitignore` ile dışarıda). Sayfanın kullandığı küçültülmüş videolar `frontend/public/showcase/` içinde.

**Sonner kurulmadı**; yerel bildirim bileşeni (`components/toast.tsx`) kullanılıyor.

## Kapanıştan sonra: tek stil ve koyu modda logo (2026-12-01)

Kullanıcı isteği: "Design style" düğmeleri kaldırıldı, görünüm her zaman Cam. Daha önce Soft ya da Plain seçmiş tarayıcılar da Cam görür; iki eski stilin token blokları silindi. Koyu modda logonun arkasındaki beyaz zemin kaldırıldı; koyu zeminde kaybolan kep için açık renkli kopya (`public/moodle-logo-dark.webp`, turuncu aynı). Görünüm panelindeki "Open the appearance page" bağlantısı 38 px yerine 44 px oldu. Önceki bölümlerdeki üç stilli ölçümler eski hâle aittir.

## Aşama 5 planı (uygulanmadı)

Açık bulgular ele alınmak istenirse sıra: ortak (sekme adı, odak, yükleme ve hata durumu, tarih dili) → yeni ödev → öğrenci teslimi → not verme ve teslim listesi → derslerim ve ders → notlar → katalog ve plan → bulunamadı, açılış, giriş → telefon ve uç veri. Kaydetme sırasında düğme kilidi, hata kutusunun yeri, "Try again" düğmesi, odak taşıma ve `en-GB` tarih biçimi davranış değişikliğidir; yapılmadan önce onay alınmalı.
