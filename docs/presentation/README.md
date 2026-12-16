# Final sunumu: buradan başla

Bu klasörde final sunumu ve canlı demo için gereken her şey var. Önce dalı çek:

```powershell
git fetch
git switch docs/final-presentation
```

## Ne nerede

| Ne | Nerede | Ne işe yarar |
|---|---|---|
| **Sunum** | [`final/fig-lms-final-sunum.pptx`](final/fig-lms-final-sunum.pptx) | 15 slayt. 10. ve 13. slayttaki yan yana videolar dosyanın içinde. Her slaytta konuşma notu var. |
| Sunum (PDF) | [`final/fig-lms-final-sunum.pdf`](final/fig-lms-final-sunum.pdf) | Aynı slaytlar, videosuz. Hızlı bakmak için. |
| **3B mimari sayfaları** | [`final/mimari-1-katmanlar.html`](final/mimari-1-katmanlar.html), [`mimari-2-kod-sehri.html`](final/mimari-2-kod-sehri.html), [`mimari-3-backend-graf.html`](final/mimari-3-backend-graf.html) | Çift tıkla, internetsiz açılır. Slayt 7, 3 ve 8'deki düğmeler bunları açar; bu yüzden sunumla aynı klasörde kalmalılar. |
| **Görsel demo rehberi** | [`demo-notlari/gorsel-rehber.html`](demo-notlari/gorsel-rehber.html) | Canlı demoda gösterilecek iki akış (derse kayıt, ön koşul) adım adım, işaretli ekran görüntüleriyle: nereye tıklanır, ne gösterilir, ne söylenir. GitHub'da açılmaz: indirip tarayıcıda aç. |
| Demo notu (metin) | [`demo-notlari/demo-rehberi-akis-2-ve-5.txt`](demo-notlari/demo-rehberi-akis-2-ve-5.txt) | Aynı akışlar ayrıntılı; hocanın sorabilecekleri; iki sistemde öğrenci, öğretmen ve yöneticinin neler yapabildiği. |
| **Tek tıkla demo** | [`demo-notlari/demo-baslat.cmd`](demo-notlari/demo-baslat.cmd) (Windows), [`demo-notlari/demo-baslat.command`](demo-notlari/demo-baslat.command) (Mac) | Aşağıda. |
| Yalnız sıfırlama | [`demo-notlari/sifirla.sh`](demo-notlari/sifirla.sh) | Demo öğrencilerini akışların başına döndürür (`demo-baslat.cmd` bunu zaten yapar). |
| Yan yana videolar | [`videolar-1080p/`](videolar-1080p/) | Altı akışın eski ve yeni sistemdeki 1080p kayıtları: giriş, derse kayıt, not görüntüleme, ödev, ön koşul, çalışma planı. |
| 3B sayfaların kaynağı | [`mimari/kaynak/`](mimari/kaynak/) | Sayfaları yeniden üretmek için (README orada). |

## Canlı demo: tek tıkla hazırlık

Gerekenler: **Docker Desktop**, **Git for Windows** (Git Bash) ve **Chrome**.

1. Dosya Gezgini'nde `docs\presentation\demo-notlari\demo-baslat.cmd` dosyasına **çift tıkla**. Sırayla şunları yapar:
   - Docker Desktop kapalıysa açar.
   - İki sistem çalışmıyorsa `./demo.sh` ile başlatır. Bir bilgisayarda ilk sefer yaklaşık 10 dakika sürer ve internet ister; sonra internetsiz çalışır.
   - Demo öğrencilerini hazırlar: `student1` (eski sistem) ve `student2` (yeni sistem) yalnız CS101'e kayıtlı ve CS101'i geçmemiş olur. Moodle'da öğrencinin kataloğa ulaşabilmesi için "Home" bağlantısını açar.
   - Öğrenci şifresini panoya kopyalar (ekrana yazmaz).
   - Ekranı ikiye bölen iki temiz Chrome penceresi açar: **solda eski sistem** (http://localhost:8000), **sağda yeni sistem** (http://localhost:8081), ikisi de giriş sayfasında.
2. Giriş sayfasında kullanıcı adını yaz (`student1` solda, `student2` sağda), şifre kutusunda <kbd>Ctrl</kbd>+<kbd>V</kbd>.
3. [Görsel rehberdeki](demo-notlari/gorsel-rehber.html) adımları izle.
4. Provadan sonra demo pencerelerini kapat ve `demo-baslat.cmd`'ye yeniden çift tıkla: her şey baştan hazırlanır.

Not: `./reset.sh` Moodle'ı demo başlangıç kaydına döndürür ve "Home" bağlantısını yeniden kapatır. Sonrasında `demo-baslat.cmd`'yi bir kez daha çalıştır.

### Mac'te

Gerekenler: **Docker Desktop** ve **Chrome** (yoksa Edge). Git ve bash Mac'te zaten var.

Finder'da `docs/presentation/demo-notlari/demo-baslat.command` dosyasına **çift tıkla**: Terminal açılır ve Windows'taki adımların aynısını yapar. Şifre kutusunda <kbd>Cmd</kbd>+<kbd>V</kbd>. Ya da Terminal'de, repo kökünde:

```bash
bash docs/presentation/demo-notlari/demo-baslat.command
```

Çift tıklayınca "açılamıyor" ya da "izin yok" uyarısı çıkarsa, bir kez Terminal'de çalıştır ya da şu komutla çalıştırma izni ver: `chmod +x docs/presentation/demo-notlari/demo-baslat.command`. macOS "tanımlanamayan geliştirici" uyarısı verirse dosyaya sağ tıklayıp **Aç**'ı seç.

## Paylaşmak için zip

Hepsini tek klasörde toplayan iki zip üretir (`2-videolar` olan yaklaşık 186 MB, videosuz olan yaklaşık 7 MB):

```powershell
python docs/presentation/paket.py
```

Zip'teki `demo-baslat.cmd` yalnız bir kopya. Canlı demo her zaman repo içinden çalışır, çünkü iki sistemi repodaki Docker dosyaları kaldırır.
