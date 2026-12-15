"""Content of the final deck, one dict per slide. Layout lives in build_deck.py.

Every slide compares the two systems side by side: Moodle 5.3.1 on the left, Fig LMS on the right.
Fields: no, section, title, people, notes, sources, plus the slide's own content keys.
Numbers that also appear on the 3D pages are read from the same data files, so the two cannot disagree:
the backend graph (mimari/kaynak/v3/graph.json) and the p95 table (docs/kpi/performance.md).
Sources go into the speaker notes, not onto the slide.
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
GRAPH = json.loads((HERE.parent / "mimari" / "kaynak" / "v3" / "graph.json").read_text("utf-8"))


def cyclic_pairs(side: str) -> int:
    """File or class pairs that call each other (A → B and B → A) in the traced requests."""
    edges = {(e["from"], e["to"]) for e in GRAPH[side]["edges"]}
    return sum(1 for a, b in edges if a < b and (b, a) in edges)


def perf_rows(md: str) -> list[tuple[str, float, float]]:
    """(kpi, moodle_p95, fig_p95) from the "New system and Moodle on the same machine" table."""
    section = md.split("## New system and Moodle on the same machine", 1)[1].split("\n## ", 1)[0]
    rows = []
    for line in section.splitlines():
        cells = [c.strip().strip("*") for c in line.strip().strip("|").split("|")]
        if len(cells) >= 7 and re.fullmatch(r"PERF-0\d", cells[0]):
            rows.append((cells[0], float(cells[4]), float(cells[6])))
    return rows


def num(x: float, digits: int = 1) -> str:
    """Turkish number format: 1.234,5"""
    return f"{x:,.{digits}f}".replace(",", " ").replace(".", ",").replace(" ", ".")


M_CYCLES, F_CYCLES = cyclic_pairs("moodle"), cyclic_pairs("fig")
M_SKIPS, F_SKIPS = GRAPH["moodle"]["stats"]["layer_skips"], GRAPH["fig"]["stats"]["layer_skips"]
PERF = perf_rows((REPO / "docs" / "kpi" / "performance.md").read_text("utf-8"))
PERF_NAMES = {"PERF-01": "Giriş", "PERF-02": "Ders sayfası", "PERF-03": "Ödev sayfası",
              "PERF-04": "Not defteri", "PERF-05": "REST API", "PERF-06": "Ders, 20 kullanıcı"}
SPEEDUP = [m / f for _, m, f in PERF]

TEAM = ["Sertug", "Hasan", "Efekan", "Sercan", "Oğuz"]

# Each problem is named on slide 4 and closed on the slide that solves it; the tracker on top shows which are closed.
SOLVED_ON = {1: 8, 2: 9, 3: 9, 4: 10, 5: 9}

SLIDES = [
    {
        "no": 1, "section": "Giriş", "people": TEAM,
        "title": "Moodle'ın 6 modülünü yeniden yazdık; 197 senaryoda Moodle ile aynı sonucu veriyor",
        "subtitle": "Yapay zekâ destekli Moodle modernizasyonu · Final sunumu · Aralık 2026",
        "sources": ["tests/golden-master/README.md §5"],
        "notes": (
            "Merhaba, biz Fig LMS ekibiyiz: Sertug, Hasan, Efekan, Sercan ve Oğuz. Görevimiz Moodle'ın bazı "
            "modüllerini yapay zekâ yardımıyla başka bir dilde ve mimaride yeniden yazmak, sonra da kuralları "
            "koruduğumuzu ölçerek göstermekti. Sunum boyunca her slaytta solda eski sistem Moodle, sağda yeni sistem "
            "Fig LMS duruyor. Üç adımda ilerleyeceğiz: önce Moodle'da ne bulduk, sonra bunu nasıl çözdük, en sonda "
            "da işe yaradığını nasıl kanıtladık. Mimari bölümünde üç 3B sayfayı canlı açacağız."
        ),
    },
    {
        "no": 2, "section": "Giriş", "people": TEAM,
        "title": "Moodle'dan 6 modülü aldık, Moodle'da olmayan bir modül ekledik",
        "rows": [
            ("Kimlik ve yetki", "auth/ · login/ · user/", "identity", "Hasan"),
            ("Ders ve kayıt", "course/ · enrol/", "course", "Efekan"),
            ("Danışmanlık", "availability/ · completion/", "advising", "Sertug"),
            ("Ödev", "mod/assign/", "assignment", "Sercan"),
            ("Not", "grade/", "grading", "Oğuz"),
            ("Dosya", "lib/filestorage/ · repository/", "files", "Sertug"),
            ("Çalışma planı", None, "planning", "Sertug"),
        ],
        "footnote": "Kapsam dışı: forum, quiz, messaging, plugin'ler. Moodle sürümü sabit: 5.3.1.",
        "sources": ["docs/srs/SRS.md §1.2", "docs/report/final-report.md §2"],
        "notes": (
            "Kapsamı baştan sınırladık. Moodle 5.3.1 sürümünü sabitledik ve altı modül seçtik. Solda Moodle'daki "
            "klasörleri, sağda Fig'deki karşılığı olan Java paketini görüyorsunuz. Her modülün bir sahibi var: o kişi "
            "Moodle kodundan modülün kurallarını çıkardı ve gereksinim dosyasına numarasıyla yazdı. Son satırdaki "
            "çalışma planı Moodle'da hiç yok, projenin yeni modülü. Forum, quiz, messaging ve plugin'ler kapsam dışı "
            "kaldı. Bu yüzden sonraki karşılaştırmalar Moodle'ın tamamıyla değil, bu altı modülle yapılıyor."
        ),
    },
    {
        "no": 3, "section": "Sorun", "people": ["Efekan", "Oğuz"],
        "title": "Moodle'ın seçtiğimiz 6 modülü bile 218 bin satır; Fig'in tamamı 15 bin",
        "moodle": ("218.058", "satır · 1.941 dosya · PHP"),
        "fig": ("15.307", "satır · 202 dosya · Java + TypeScript"),
        "image": "img/sehir.png", "link": ("Kod şehrini aç", "mimari-2-kod-sehri.html"),
        "caption": "CodeCharta: bina = dosya · taban = satır · yükseklik = en yüksek cyclomatic complexity",
        "sources": ["CodeCharta unifiedparser, docs/presentation/mimari/kaynak/v2/city.json"],
        "notes": (
            "İki kod tabanını CodeCharta ile taradık ve aynı ölçekte çizdik. Her bina bir dosya; tabanı satır sayısı, "
            "yüksekliği o dosyadaki en yüksek cyclomatic complexity. Solda Moodle'ın yalnızca bizim seçtiğimiz altı "
            "modülü var: 218 bin satır. Sağdaki küçük ada Fig'in backend ve arayüzüyle bütün kodu: 15 bin satır. "
            "[Kod şehrini açıp bir modül seçiyoruz, iki şehirde de aynı modül yanıyor.] Fig'in küçük olması tek başına "
            "başarı değil, çünkü daha az iş yapıyor. Asıl fark modüllerin birbirine nasıl bağlandığında; onu mimari "
            "bölümünde backend grafında göstereceğiz."
        ),
    },
    {
        "no": 4, "section": "Sorun", "people": ["Oğuz", "Sercan", "Sertug", "Hasan"],
        "title": "Moodle'ı incelerken beş sorun bulduk",
        "problems": [
            ("①", "Module boundary yok",
             f"Her PHP dosyası her global function'ı çağırabiliyor; dört ekranın izinde {M_CYCLES} dosya çifti "
             "birbirini karşılıklı çağırıyor (cyclic dependency).", "lib/ · course/ · grade/", "Oğuz"),
            ("②", "MDL-87490", "Taslağa geri alınan ödev teslimi, öğrenciye fazladan bir deneme hakkı veriyor.",
             "mod/assign/locallib.php", "Sercan"),
            ("③", "MDL-85503", "Kategori sayfası, öğrencinin kayıtlı olduğu dersin kategorisini gizliyor.",
             "course/index.php", "Oğuz"),
            ("④", "Ön koşul yok", "CS101'i geçmeyen öğrenci CS201'e kaydolabiliyor (MDL-22648).",
             "enrol/ · availability/", "Sertug"),
            ("⑤", "Zayıf security default'ları",
             "Account lockout kapalı, session timeout 8 saat, en kısa parola 8 karakter.", "varsayılan site ayarları",
             "Hasan"),
        ],
        "sources": ["docs/bugs/MDL-87490.md", "docs/bugs/MDL-85503.md", "docs/srs/modules/advising.md",
                    "docs/srs/kpi.md (SEC-08, SEC-09, SEC-10)", "mimari/kaynak/v3/graph.json"],
        "notes": (
            "Analizde beş sorun bulduk. Sağ üstteki beş daire bu sorunlar; sunum ilerledikçe çözülenler yeşile dönecek. "
            "Birincisi mimari: Moodle'da module boundary yok, her PHP dosyası her global function'ı çağırabiliyor ve "
            "dört ekranın izinde dosyalar birbirini karşılıklı çağırıyor. İkinci ve üçüncüsü Moodle'ın bug tracker'ında "
            "hâlâ açık iki hata; ikisini de 5.3.1'de kendimiz yeniden ürettik. Dördüncüsü eksik özellik: ders ön koşulu. "
            "Beşincisi security: varsayılan kurulumda account lockout kapalı, session sekiz saat açık kalıyor. Her "
            "satırın sonunda o sorunu bulan kişinin adı var."
        ),
    },
    {
        "no": 5, "section": "Sorun", "people": ["Efekan", "Hasan", "Oğuz", "Sercan"],
        "title": "Kod yazmadan önce Moodle'ı ölçtük ve 26 KPI hedefi koyduk",
        "rows": [
            ("Performance", "6 KPI · k6", "Ders sayfası p95", "40,4 ms", "≤ 40 ms", "Efekan"),
            ("Security", "11 KPI · OWASP A01, A07", "Account lockout", "kapalı", "5 hata → 15 dk", "Hasan"),
            ("Maintainability", "5 KPI · lizard, PCOV", "En yüksek cyclomatic complexity", "31–107", "≤ 15", "Oğuz"),
            ("Usability", "4 KPI · tık sayısı", "Ödev oluşturma", "8 tık", "≤ 6 tık", "Sercan"),
        ],
        "sources": ["docs/srs/kpi.md"],
        "notes": (
            "Yeni sistemin daha iyi olduğunu sonradan iddia etmemek için hedefleri önceden koyduk. 22 ve 23 Kasım'da, "
            "tek satır kod yazmadan, Moodle'da 26 KPI ölçtük. Solda Moodle'da ölçtüğümüz değer, sağda koyduğumuz hedef "
            "var; her kategoriden bir örnek. Performance'ı k6 ile, iki sistem için aynı makinede ve aynı veriyle ölçtük. "
            "Security'de OWASP'ın access control ve authentication başlıklarını denedik. Maintainability'de cyclomatic "
            "complexity'yi lizard ile, test coverage'ı PCOV ile ölçtük. Usability'de beş akışta tık sayısını saydık. "
            "Sonuçları kanıt bölümünde aynı düzenle göstereceğiz."
        ),
    },
    {
        "no": 6, "section": "Çözüm", "people": ["Oğuz", "Sertug"],
        "title": "Çalışan Moodle bizim şartnamemiz oldu: golden master testi",
        "rule": ("REQ-ASG-06 · normal", "en fazla 2 deneme hakkı"),
        "snippet": '{ "second": { "attempt": 1,\n              "granted": true,\n              "status": "reopened" },\n  "third": false }',
        "steps": [
            ("Kuralı numarala", "Moodle'daki kaynak satırıyla"),
            ("4 senaryo yaz", "normal · sınır · geçersiz · yetkisiz"),
            ("Request gönder", "aynı girdi Moodle 5.3.1'e ve Fig'e"),
            ("Normalize et", "id ve timestamp atılır, listeler sıralanır"),
            ("Karşılaştır", "fark varsa test kırılır"),
        ],
        "footnote": "Moodle'ın cevapları snapshot olarak repoda; CI her pull request'te testleri Moodle olmadan çalıştırıyor.",
        "sources": ["tests/golden-master/README.md", "tests/golden-master/snapshots/rules/assignment.json",
                    "docs/srs/traceability.md"],
        "notes": (
            "Yeniden yazımın en büyük riski bir kuralın sessizce değişmesi. Bunu golden master yöntemiyle önledik. Her "
            "korunan kurala bir numara verdik, örneğin REQ-ASG-06: bir ödevde en fazla iki deneme hakkı. Her kural için "
            "dört senaryo yazdık: normal, sınır, geçersiz girdi ve yetkisiz kullanıcı. Aynı request hem çalışan Moodle'a "
            "hem Fig'e gidiyor. Cevaplardan id ve timestamp gibi her seferinde değişen kısımlar atılıyor, sonra iki cevap "
            "karşılaştırılıyor. Ekrandaki iki cevap gerçek; birebir aynı. Moodle'ın cevapları snapshot olarak repoda "
            "durduğu için CI testleri Moodle olmadan da çalıştırıyor. Altyapıyı Oğuz kurdu, kuralların çoğunu Sertug yazdı."
        ),
    },
    {
        "no": 7, "section": "Çözüm", "people": ["Sertug", "Hasan"],
        "title": "Her katmanda teknolojiyi değiştirdik; merkezde PHP yerine Java 21 modular monolith var",
        "rows": [
            ("Client", "Mustache + Bootstrap · server-side rendering", "React 18 + TypeScript · SPA"),
            ("Web ve API", "Apache mod_php · her URL bir PHP script", "nginx + Spring MVC · @RestController, JSON"),
            ("Security", "auth plugin'leri · sesskey · has_capability()", "Spring Security · LoginThrottle · course ACL"),
            ("Uygulama", "global function'lar · module boundary yok", "7 Spring Modulith modülü · api/ + internal/"),
            ("Veri erişimi", "$DB (DML) · MUC cache", "JdbcClient, elle yazılmış SQL · Flyway migration"),
            ("Veritabanı", "PostgreSQL 17 · 499 mdl_ tablosu", "PostgreSQL 17 · her modülün kendi tabloları"),
        ],
        "why": ("Neden Java", "Multi-SWE-bench'te AI agent'lar Java bug'larının %23,4'ünü, TypeScript'tekilerin "
                "%11,6'sını çözüyor. Statik tipler ve Spring Modulith'in verify() testi hatayı CI'da yakalıyor."),
        "link": ("Katman sayfasını aç", "mimari-1-katmanlar.html"),
        "sources": ["docs/adr/0001-language-and-architecture.md (Zan vd. 2025; Mündler vd., PLDI 2025)",
                    "backend/pom.xml", "frontend/package.json", "infra/docker-compose.yml"],
        "notes": (
            "Mimarinin ilk görünümü katmanlar. Her satır bir layer: solda Moodle'ın, sağda Fig'in kullandığı teknoloji. "
            "[Katman sayfasını açıyoruz; bir katmana tıklayınca iki sistemin teknolojisi, neden seçildiği ve bedeli yan "
            "yana çıkıyor.] En büyük karar uygulama katmanında. Kodun çoğunu yapay zekâ yazacaktı ve biz review "
            "edecektik, bu yüzden hataların en erken yakalandığı dili seçtik: Multi-SWE-bench'te agent'lar Java'daki "
            "gerçek bug'ların yüzde 23'ünü, TypeScript'tekilerin yüzde 12'sini çözüyor. Microservice'i de düşündük, ama "
            "beş kişilik ekip ve yedi hafta buna yetmezdi; modular monolith seçtik. Gerekçeler ADR-0001'de."
        ),
    },
    {
        "no": 8, "section": "Çözüm", "people": ["Hasan", "Sertug"],
        "title": "Bir request'in backend'deki yolu: Moodle'da her şey birbirine bağlı, Fig'de akış tek yönlü",
        "moodle": [(str(M_CYCLES), "cyclic dependency çifti"), (str(M_SKIPS), "layer atlayan çağrı")],
        "fig": [(str(F_CYCLES), "cyclic dependency çifti"), (str(F_SKIPS), "layer atlayan çağrı")],
        "image": "img/graf.png", "link": ("Backend grafını aç", "mimari-3-backend-graf.html"),
        "solved": "① çözüldü: her modülün api/ ve internal/ paketi var; ModularityTest boundary ihlalinde CI'ı kırıyor.",
        "sources": ["docs/presentation/mimari/kaynak/deps/graph_deps.py → v3/graph.json",
                    "backend/src/test/java/com/figlms/ModularityTest.java"],
        "notes": (
            "Katmanlar hangi teknolojiyi kullandığımızı gösteriyor; backend grafı ise bir request'in nereye gittiğini. "
            "Giriş, ders sayfası, ödev sayfası ve not defteri için koddan bir graf çıkardık: en üstte HTTP request, "
            "sonra entry point, business logic, data access ve en altta tablolar. Oklar elle çizilmedi; betik PHP ve "
            "Java kodunu tarayıp çağrıları saydı. [Grafı açıp Ders sayfasını seçiyoruz.] Moodle'da dosyalar birbirini "
            "karşılıklı çağırıyor ve çağrılar katman atlıyor. Fig'de akış controller, service, repository sırasıyla tek "
            "yönde iniyor; tek istisna bir controller'ın doğrudan repository'ye gitmesi. Böylece birinci sorun çözüldü."
        ),
    },
    {
        "no": 9, "section": "Çözüm", "people": ["Sercan", "Oğuz", "Hasan"],
        "title": "Üç sorunu kodda düzelttik ve her birini bir testle kanıtladık",
        "rows": [
            ("MDL-87490 · taslağa geri alma", '{ "attempt": 1, "status": "reopened",\n  "filesInCurrentAttempt": 0 }',
             "② çözüldü", '{ "attempt": 0, "status": "draft",\n  "filesInCurrentAttempt": 1 }', "BugFixGoldenMasterTest"),
            ("MDL-85503 · öğrenci, kategori sayfasında", '{ "categoryShown": false,\n  "enrolledCourseShown": false }',
             "③ çözüldü", '{ "categoryShown": true,\n  "enrolledCourseShown": true }', "BugFixGoldenMasterTest"),
            ("Security default'ları", "lockout kapalı · session 8 saat\nparola ≥ 8 karakter",
             "⑤ çözüldü", "15 dk'da 5 hata → 15 dk lockout\nsession 2 saat · parola ≥ 12 · bcrypt",
             "LoginThrottle · SEC-08, SEC-09, SEC-10"),
        ],
        "sources": ["tests/golden-master/snapshots/rules/bugfixes.json", "tests/golden-master/README.md",
                    "docs/kpi/security.md"],
        "notes": (
            "Üç sorunu kodda düzelttik. İlk iki satırdaki JSON'lar golden master'ın gerçek çıktıları: solda Moodle'ın "
            "cevabı, sağda Fig'in. Taslağa geri alınan teslimde Moodle deneme sayısını bire çıkarıp dosyayı kaybediyor; "
            "Fig aynı denemede kalıyor ve dosya duruyor. Kategori hatasında Moodle öğrenciye kategoriyi göstermiyor, Fig "
            "gösteriyor. Bu iki senaryoda golden master bilerek farklı sonuç bekliyor. Security'de SRS'e yazdığımız "
            "hedefleri uyguladık: on beş dakikada beş hatalı girişte hesap kilitleniyor, session iki saatte kapanıyor, "
            "parola en az on iki karakter ve bcrypt ile saklanıyor."
        ),
    },
    {
        "no": 10, "section": "Çözüm", "people": ["Sertug"],
        "title": "Moodle'da olmayan kuralları ekledik: ön koşul, danışman onayı ve kredi sınırı",
        "video": "../videolar-1080p/5-on-kosul-kontrolu.mp4",
        "moodle": "CS101'i geçmeyen öğrenciyi CS201'e kaydediyor",
        "fig": "④ çözüldü: kaydı reddediyor (PREREQUISITES_MISSING)",
        "footnote": ("Ayrıca: danışman onayı isteyen derse onaysız kayıt yok · dönem kredi sınırı · Timefold "
                     "constraint solver ile otomatik çalışma planı (aynı girdi → aynı plan)"),
        "sources": ["docs/srs/modules/advising.md", "docs/srs/modules/planning.md",
                    "docs/adr/0003-study-planner-timefold.md", "PrerequisiteGoldenMasterTest"],
        "notes": (
            "Dördüncü sorun eksik bir özellikti. Videoda aynı öğrenci aynı derse kaydolmaya çalışıyor. Solda Moodle, "
            "CS101'i geçmemiş öğrenciyi CS201'e kaydediyor. Sağda Fig kaydı reddediyor ve eksik ön koşulu gösteriyor. "
            "Bunu beş golden master senaryosu doğruluyor. Aynı modüle iki kural daha ekledik: danışman onayı isteyen "
            "bir derse öğrenci onaysız kaydolamıyor, kayıt da dönem kredi sınırına bakıyor. Üstüne Moodle'da hiç olmayan "
            "bir modül yazdık: Timefold constraint solver ile mezuniyete kadar çalışma planı. Kesin kurallar hiç "
            "çiğnenmiyor ve aynı girdi her zaman aynı planı veriyor."
        ),
    },
    {
        "no": 11, "section": "Çözüm", "people": ["Hasan", "Sercan"],
        "title": "Moodle her tıklamada sayfanın tamamını gönderiyor; Fig yalnız veriyi JSON olarak alıyor",
        "moodle": ("175 KB", "HTML · ders sayfası · 1 request",
                   "Server-side rendering: her tıklamada sayfa baştan yükleniyor", "Ödev oluşturma: 8 tık"),
        "fig": ("1,2 KB", "JSON · ders sayfası · 3 API çağrısı",
                "React SPA: sayfa yerinde güncelleniyor, yeniden yüklenmiyor", "Ödev oluşturma: 3 tık"),
        "images": ("img/arayuz-moodle.png", "img/arayuz-fig.png"),
        "sources": ["docs/presentation/mimari/kaynak/v2/trace.json (2026-12-14)", "docs/kpi/usability.md (USAB-01)",
                    "videolar-1080p/2-derse-kayit.mp4 (son kare)"],
        "notes": (
            "Arayüzü baştan yazdık ve fark ağ trafiğinde görünüyor. Moodle sayfayı sunucuda üretiyor: ders sayfasına "
            "tıklayınca 175 KB'lık bir HTML geliyor ve tarayıcı sayfayı baştan çiziyor. Fig'de arayüz React ile yazılmış "
            "bir SPA: tarayıcıda bir kez yükleniyor, sonra her ekran yalnızca ihtiyaç duyduğu veriyi JSON olarak istiyor; "
            "ders sayfası üç API çağrısıyla toplam 1,2 KB. Alttaki görüntüler iki sistemde aynı ders listesi ekranı. Usability "
            "tarafında ödev oluşturmak Moodle'da sekiz tık, Fig'de üç tık. Bu ekranları Hasan tasarladı, tık "
            "ölçümlerini Sercan yaptı."
        ),
    },
    {
        "no": 12, "section": "Kanıt", "people": ["Oğuz", "Sertug"],
        "title": "197 senaryoda Moodle ile aynı sonuç; kalan 2'si bilerek düzelttiğimiz bug'lar",
        "golden": ("197 / 197", "golden master senaryosu Moodle ile aynı",
                   [("Kimlik", 28), ("Ders", 48), ("Not", 32), ("Danışmanlık", 32), ("Ödev", 28), ("Dosya", 24),
                    ("Ön koşul", 5)]),
        "migration": ("20 / 20", "entity Moodle'dan birebir taşındı",
                      "Bağımsız kontrol 20 entity'nin hepsinde satırları aynı buldu. Migration ikinci kez "
                      "çalışınca hiçbir şeyi değiştirmiyor (idempotent).",
                      "Sınır: Moodle'ın parola hash'leri taşınamıyor; kullanıcı parolasını sıfırlıyor."),
        "caught": "Golden master yayından önce Fig'de 2 bug yakaladı: not defteri olmayan derste HTTP 500, "
                  "düzenleme yetkisi olmayan öğretmende fazla bir capability.",
        "sources": ["tests/golden-master/README.md §5", "infra/migration/README.md", "docs/report/final-report.md §5"],
        "notes": (
            "Kanıt bölümüne geçiyoruz. Solda golden master: 48 korunan kuralın her biri için dört senaryo ve ön koşul "
            "için beş senaryo, toplam 197 karşılaştırmanın hepsinde Moodle ile aynı sonucu aldık. Kalan iki senaryo "
            "bilerek düzelttiğimiz iki Moodle bug'ı. Bu test yalnız onay vermedi, hata da yakaladı: yayından önce Fig'de "
            "iki bug buldu. Sağda veri tarafı: Moodle'daki veriyi Fig'in şemasına taşıyan bir migration yazdık. "
            "Bağımsız bir kontrol 20 entity'nin hepsinde satırları birebir aynı buldu. Bir sınır var: Moodle'ın parola "
            "hash'leri taşınamıyor, kullanıcılar parolasını sıfırlıyor."
        ),
    },
    {
        "no": 13, "section": "Kanıt", "people": ["Hasan", "Efekan"],
        "title": f"Aynı işlem Fig'de {num(min(SPEEDUP))} ila {num(max(SPEEDUP), 0)} kat daha hızlı",
        "video": "../videolar-1080p/2-derse-kayit.mp4",
        "perf": [(PERF_NAMES[k], m, f) for k, m, f in PERF],
        "caption": "p95 sunucu süresi, k6 · aynı makine, aynı veri · request'lerin %95'i bu sürenin altında biter. "
                   "Videonun altındaki süre: akışın baştan sona tamamlanması.",
        "sources": ["docs/kpi/performance.md", "docs/kpi/performance/side-by-side-2026-12-08/README.md"],
        "notes": (
            "Videoda iki sistem yan yana, aynı makinede, aynı tıklamayla derse kayıt yapıyor. Her ekranın altındaki süre, akışın baştan sona tamamlanma süresi: Moodle 8,9, Fig 7,7 saniye. Kayıt izlenebilsin diye her adımdan sonra kısa bir bekleme var, bu yüzden fark saniyelerde küçük görünüyor. Alttaki tablo k6 ile "
            "ölçülen p95 sunucu süresi: request'lerin yüzde 95'i bu sürenin altında bitiyor. Fig her ekranda 2,4 ile 13 kat "
            "arasında daha hızlı. En yakın sonuç girişte, çünkü parolayı kontrol eden bcrypt bilerek yavaş. Bu farkın "
            "hepsi dilden gelmiyor: Moodle sayfayı sunucuda HTML olarak üretiyor, Fig ise küçük JSON çağrılarıyla "
            "çalışıyor. Ayrıca Fig, Moodle'ın her şeyini yapmıyor. Ölçümleri Efekan kurdu, yan yana videoları Hasan çekti."
        ),
    },
    {
        "no": 14, "section": "Kanıt", "people": TEAM,
        "title": "26 KPI'dan 24'ünü tuttuk; maintainability'de 2 hedef kaçtı",
        "score": "24 / 26",
        "rows": [
            ("Performance", "6 / 6", "Ders sayfası p95: 40,4 ms", "13,7 ms (hedef ≤ 40)", True),
            ("Security", "11 / 11", "Account lockout: kapalı", "5 hatada 15 dk lockout", True),
            ("Maintainability", "3 / 5", "Max cyclomatic complexity: 31–107", "14 (hedef ≤ 15)", True),
            ("", "", "Complex function oranı: %5,8–10,2", "%2,5–2,9 (hedef ≤ %2)", False),
            ("", "", "Test / kod satır oranı: 0,44–0,97", "0,28–0,61 (hedef ≥ 0,8)", False),
            ("Usability", "4 / 4", "Ödev oluşturma: 8 tık", "3 tık (hedef ≤ 6)", True),
        ],
        "sources": ["docs/srs/kpi.md", "docs/kpi/maintainability.md", "docs/report/final-report.md §6"],
        "notes": (
            "Başta koyduğumuz 26 hedefe dönüyoruz; solda Moodle'ın başlangıç değeri, sağda Fig'in sonucu. Performance'ın "
            "altısı ve security'nin on biri tuttu. Maintainability'de beşte üç tuttu: ortalama ve en yüksek cyclomatic "
            "complexity ile test coverage hedefin üstünde. İki hedef kaçtı. Complex function oranı üç modülde yüzde 2,5 "
            "ile 2,9 arasında, çünkü kurallar Moodle'ın koşul sırasını birebir izliyor; fonksiyonları bölseydik o sıra "
            "görünmez olurdu. Test ve kod satır oranı da 0,8'in altında, çünkü kod kısa ve testler satırların yüzde 86 ile "
            "94'ünü daha az satırla kapsıyor. Usability'nin dördü de tuttu."
        ),
    },
    {
        "no": 15, "section": "Kapanış", "people": TEAM,
        "title": "Kodu yapay zekâyla yazdık, bug'ları review'da yakaladık; açık konuları da biliyoruz",
        "ai": ("36", "AI log kaydı", "Her kayıtta model, verilen context, tutulan ve atılan çıktı yazılı. Review'da "
               "bulunan bug'lar: golden master'da 12, migration'da 6. Her pull request'i başka bir ekip üyesi review etti."),
        "open": ["/access endpoint'i 25 capability için ayrı sorgu atıyor (N+1 query)",
                 "Bildirim ve e-posta gönderimi yok",
                 "AI ile elle geliştirme karşılaştırılmadı; kazandırdığı zaman ölçülmedi"],
        "sources": ["docs/ai-log/ (36 kayıt)", "docs/report/final-report.md §5, §8–9"],
        "notes": (
            "Kodun çoğunu Claude yazdı. Biz kapsamı, kuralları ve testleri belirledik; her pull request'i başka bir ekip "
            "üyesi review etti. 36 kayıtta hangi modelin ne ürettiğini, neyi tuttuğumuzu ve review'da bulunan bug'ları "
            "yazdık; golden master testlerinde 12, migration'da 6 bug çıktı. Açık konuları da söylemek istiyoruz. Yetki "
            "listesini veren endpoint 25 capability için ayrı sorgu atıyor; bu bir N+1 query problemi. Bildirim ve "
            "e-posta yok. En önemlisi, yapay zekâ ile elle geliştirmeyi karşılaştırmadık, bu yüzden ne kadar zaman "
            "kazandırdığını ölçemedik. Dinlediğiniz için teşekkürler, sorularınızı alalım."
        ),
    },
]
