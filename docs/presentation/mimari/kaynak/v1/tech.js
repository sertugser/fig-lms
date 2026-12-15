// One card per block. Moodle: what / role / issue. Fig: what / why / gain (+ cost). pair = the block on the other side
// that does the same job (null when there is none). Every claim is from the code, config or a measurement.

export const TECH = {
  // ---------- 01 client ----------
  'b-must': {
    name: 'Mustache şablonları', pair: 'b-react',
    what: 'Mantıksız (logic-less) şablon dili. Moodle’da templates/*.mustache dosyaları; PHP’deki renderer sınıfları veriyi hazırlar, HTML sunucuda üretilir.',
    role: 'Her ekranın HTML’ini üretir. Aynı şablon tarayıcıda core/templates ile de çizilebilir.',
    issue: 'Ekran sunucu request’ine bağlı: her tıklamada sayfa baştan üretilir ve tam HTML gelir (ders sayfası 175 138 B).',
  },
  'b-boost': {
    name: 'Boost teması', pair: null,
    what: 'Moodle’ın varsayılan teması (theme/boost). Bootstrap 5 tabanlı, SCSS’ten CSS derlenir.',
    role: 'Sayfa düzeni, gezinme çekmeceleri, component stilleri. Görünüm değişikliği renderer override ya da SCSS ile yapılır.',
    issue: 'Tema, PHP renderer’larıyla iç içe: görünümü değiştirmek çoğu zaman PHP sınıfını ezmek demek.',
  },
  'b-amd': {
    name: 'AMD / RequireJS modülleri', pair: 'b-apits',
    what: 'amd/src/*.js dosyaları derlenip amd/build’e konur, sayfada RequireJS ile yüklenir. core/ajax üzerinden web servis fonksiyonlarını çağırır.',
    role: 'Sunucunun ürettiği HTML’in üstüne etkileşim ekler (açılır menü, sürükle-bırak, form doğrulama).',
    issue: 'Arayüz iki dünyalı: HTML PHP’de, davranış JS’te. Aynı ekranın kodu iki dilde iki yerde.',
  },
  'b-react': {
    name: 'React 18 + TypeScript', pair: 'b-must',
    what: 'React 18.3.1 ile component tabanlı tek sayfa uygulaması, TypeScript 5.6.3 ile tipli, Vite 5.4.11 ile paketlenir.',
    why: 'Arayüz ile iş kuralını ayırmak için. TypeScript, API cevabının biçimi değişirse hatayı derleme anında verir; ADR-0001’e göre AI’ın yazdığı koddaki hataların bir kısmını çalışmadan önce yakalar.',
    gain: 'Backend ekranı bilmez, yalnız JSON verir; aynı API’yi golden master ve yük testleri de kullanır. Ekran geçişinde yalnız veri gelir: ders sayfası 3 çağrı, 1 153 B.',
    cost: 'İlk ziyarette 479 KB JS + CSS iner; nginx’te gzip ve cache header’ı henüz açık değil.',
    src: 'frontend/package.json · frontend/src/App.tsx',
  },
  'b-router': {
    name: 'React Router 6.28', pair: null,
    what: 'Client-side routing: adres değişince sayfa yenilenmeden ilgili component çizilir. App.tsx’te 25 rota.',
    why: '/courses/CS101 gibi adreslerin doğrudan açılabilmesi, paylaşılabilmesi ve geri tuşunun çalışması için.',
    gain: 'Ekran geçişi sunucuya HTML request’i atmaz. nginx bilinmeyen yolları index.html’e verir (try_files), routing’i tarayıcı yapar.',
    src: 'frontend/src/App.tsx · frontend/nginx.conf',
  },
  'b-apits': {
    name: 'api.ts (HTTP client)', pair: 'b-amd',
    what: 'fetch üzerine ince bir katman. Tüm backend çağrıları buradan geçer.',
    why: 'CSRF, hata biçimi ve session düşmesi bir kez, tek yerde yazılsın diye.',
    gain: 'XSRF-TOKEN çerezini okuyup X-XSRF-TOKEN başlığına koyar; X-Requested-With ile 401’de tarayıcının parola penceresini engeller; hataları ApiError’a çevirir; 401 gelince giriş ekranına döner. Component’ler ağ ayrıntısını bilmez.',
    src: 'frontend/src/api.ts',
  },

  // ---------- 02 gate ----------
  'b-apache': {
    name: 'Apache 2.4 + mod_php', pair: 'b-nginx',
    what: 'Apache 2.4.71, prefork MPM: her request ayrı bir süreçte, PHP 8.3.37 yorumlayıcısı sürecin içinde (mod_php).',
    role: 'Hem statik dosyaları hem PHP sayfalarını aynı süreçte verir.',
    issue: 'Her request config.php → lib/setup.php ile çekirdeği yeniden kurar (DB bağlantısı, cache, session, $PAGE). opcache derlenmiş kodu tutar, ama kurulum her request’te tekrarlanır.',
  },
  'b-php': {
    name: '*.php sayfaları', pair: 'b-disp',
    what: 'Adres doğrudan bir dosya: /course/view.php, /mod/assign/view.php, /grade/report/grader/index.php.',
    role: 'Dosya sırayla require_login() çağırır, veriyi çeker, renderer ile HTML basar.',
    issue: 'Adres = dosya yolu. Routing, yetki ve çıktı her dosyada ayrı yazılır.',
  },
  'b-ws': {
    name: 'Web servis (REST server.php)', pair: 'b-rest',
    what: '/webservice/rest/server.php?wsfunction=…&wstoken=…. Fonksiyonlar her plugin’in db/services.php dosyasında tanımlı external function’lar.',
    role: 'Mobil uygulama ve dış sistemler için programlı erişim; token ile.',
    issue: 'Ekranlar ve web servisi iki ayrı kapı: aynı iş kuralına iki giriş, yetki kontrolü ikisinde ayrı.',
  },
  'b-nginx': {
    name: 'nginx 1.27.5', pair: 'b-apache',
    what: 'Ters vekil (reverse proxy) ve statik dosya sunucusu.',
    why: 'Arayüz paketi ile API aynı adresten (aynı origin) sunulsun diye: /api/ request’leri proxy_pass ile fig-backend:8080’e gider, gerisi statik dosya.',
    gain: 'Aynı origin olduğu için çerez ve CSRF CORS ayarı olmadan çalışır. Güvenlik başlıkları tek yerde: Content-Security-Policy (default-src \'self\', frame-ancestors \'none\'), X-Frame-Options DENY, nosniff, Referrer-Policy.',
    cost: 'gzip ve Cache-Control henüz açık değil (ölçüldü).',
    src: 'frontend/nginx.conf',
  },
  'b-disp': {
    name: 'DispatcherServlet (Spring MVC)', pair: 'b-php',
    what: 'Spring MVC’nin ön denetleyicisi: her request’i @GetMapping / @PostMapping eşleşmesine göre ilgili controller metoduna dispatch eder. JSON’u Jackson ile nesneye çevirir.',
    why: 'Routing koddaki anotasyonlarda; adres dosya yoluna bağlı değil.',
    gain: 'Hatalar tek yerde yakalanır (ApiErrorHandler): her endpoint aynı {"error","message"} biçiminde response döner; 401 = giriş yok, 403 = yetki yok.',
    src: 'backend/src/main/java/com/figlms/ApiErrorHandler.java',
  },
  'b-rest': {
    name: '87 REST endpoint', pair: 'b-ws',
    what: '/api/{modül}/… biçiminde 87 endpoint. Ör. POST /api/identity/login, GET /api/course/courses/{c}/access, GET /api/files/{id}.',
    why: 'Tek kapı: ekran da program da aynı endpoint’i kullanır.',
    gain: 'Arayüz, golden master testleri (192 senaryo) ve k6/JMeter yük testleri aynı API’yi çağırır. Endpoint listesi koddan çıkarılabilir.',
    src: 'backend/**/internal/*Controller.java',
  },

  // ---------- 03 security ----------
  'b-auth': {
    name: 'auth plugin’leri', pair: 'b-chain',
    what: '10 authentication plugin (manual, email, ldap, oauth2, …). authenticate_user_login() açık olanları sırayla dener.',
    role: 'manual plugin parolayı password_verify() ile denetler; hash biçimi $6$ (SHA-512 crypt).',
    issue: 'Account lockout varsayılanda kapalı (lockoutthreshold = 0); en kısa parola 8 karakter.',
  },
  'b-sesskey': {
    name: 'sesskey (CSRF anahtarı)', pair: 'b-chain',
    what: 'Session’a bağlı rastgele bir anahtar. Formlarda ve değiştiren bağlantılarda gönderilir; require_sesskey() / confirm_sesskey() denetler.',
    role: 'Başka siteden gelen sahte request’i (CSRF) engeller.',
    issue: 'Her değiştiren sayfada elle çağrılmalı; unutulan sayfa korumasız kalır.',
  },
  'b-accesslib': {
    name: 'accesslib (has_capability)', pair: 'b-acl',
    what: 'lib/accesslib.php: has_capability(), require_capability(), is_enrolled(). 764 yetki (270 çekirdek), 6 bağlam düzeyi.',
    role: 'Kullanıcının rol tanımlarını request başına bir kez yükleyip bellekte tutar; sonraki sorular cache’ten cevaplanır.',
    issue: 'Kontrol her sayfada elle çağrılır; hangi sayfanın neyi denetlediği merkezi bir yerden görülmez.',
  },
  'b-chain': {
    name: 'Spring Security filtre zinciri', pair: 'b-auth',
    what: 'Her /api/ request’i controller’a varmadan filtrelerden geçer: session, kimlik, CSRF. Giriş: AuthenticationManager → DaoAuthenticationProvider → DatabaseUserDetailsService (idn_user) → bcrypt.',
    why: 'Güvenlik her endpoint’te otomatik olsun, elle çağrılmayı beklemesin diye. CSRF: XSRF-TOKEN çerezi → X-XSRF-TOKEN başlığı (CookieCsrfTokenRepository).',
    gain: 'Girişte session id yenilenir (session fixation koruması), session 2 saat. Güvenlik KPI’larında 30 kontrolün 30’u geçti.',
    cost: 'Session JVM belleğinde: backend yeniden başlarsa herkes çıkış yapar.',
    src: 'identity/internal/SecurityConfig.java',
  },
  'b-throttle': {
    name: 'LoginThrottle', pair: null,
    what: 'Spring Security’nin giriş olaylarını (@EventListener: başarı, başarısızlık) dinleyen sınıf.',
    why: 'Moodle’da account lockout varsayılanda kapalı; parola sınırsız denenebiliyordu.',
    gain: '15 dakikada 5 hatalı giriş → hesap 15 dakika kilitli. Başarılı giriş sayacı sıfırlar. Parola en az 12 karakter ve 1 rakam (PasswordPolicy).',
    src: 'identity/internal/LoginThrottle.java · PasswordPolicy.java',
  },
  'b-acl': {
    name: 'AccessControl', pair: 'b-accesslib',
    what: 'course modülünün api paketindeki arayüz: has(), require(), isEnrolled(). Diğer tüm modüller yetkiyi buradan sorar.',
    why: 'Yetki kuralı tek yerde olsun, her modül kendi kontrolünü yazmasın diye.',
    gain: 'Test edilebilir: CapabilityDefaultsTest her yetkinin varsayılanını Moodle’ın rol şablonlarıyla karşılaştırır.',
    cost: 'Cache yok: GET /courses/{c}/access 25 yetkinin her biri için ayrı sorgu atıyor (N+1).',
    src: 'course/api/AccessControl.java · CapabilityDefaultsTest.java',
  },

  // ---------- 04 app (modules) ----------
  'm-identity': { name: 'Kimlik: auth, login, user, roles', pair: 'f-identity', what: 'auth/*, login/, user/, admin/roles/, lib/accesslib.php. 343 dosya, 32 156 satır (PHP + JS).', role: 'Giriş, hesap, rol ve yetki tanımları.', issue: 'Diğer plugin’ler bu kodu global fonksiyonlarla çağırır; sınırı denetleyen bir araç yok.' },
  'm-course': { name: 'Ders ve kayıt: course, enrol', pair: 'f-course', what: 'course/, enrol/* (13 kayıt yöntemi), lib/enrollib.php, lib/modinfolib.php. 630 dosya, 73 107 satır.', role: 'Ders, kategori, bölüm, kayıt yöntemleri, gruplar.', issue: 'MDL-85503: kategori görünümü, kayıtlı derslerin kategorilerini öğrenciden gizliyor.' },
  'm-advising': { name: 'Tamamlama: availability, completion', pair: 'f-advising', what: 'availability/, completion/, lib/completionlib.php. 80 dosya, 8 925 satır.', role: 'Erişim koşulları ve etkinlik/ders tamamlama.', issue: 'Ön koşul, kredi sınırı ve danışman onayı gibi danışmanlık kuralları Moodle’da yok.' },
  'm-assignment': { name: 'Ödev: mod/assign', pair: 'f-assignment', what: 'mod/assign (3 teslim, 4 geri bildirim subplugin’i). 339 dosya, 41 288 satır.', role: 'Ödev tarihleri, teslim, taslak, yeniden açma, notlandırma ekranı.', issue: 'MDL-87490: notlanmamış teslimi taslağa geri almak öğrenciye fazladan deneme hakkı veriyor.' },
  'm-grading': { name: 'Not: grade', pair: 'f-grading', what: 'grade/, lib/grade/, lib/gradelib.php. 364 dosya, 38 784 satır.', role: 'Not kalemleri, kategoriler, toplama (aggregation), raporlar.', issue: 'En karmaşık fonksiyonlar burada: grade_category.php’de CCN 107 (CodeCharta).' },
  'm-files': { name: 'Dosya: filestorage, repository', pair: 'f-files', what: 'lib/filestorage, lib/filelib.php, repository/* (23). 185 dosya, 23 798 satır.', role: 'Dosya API’si, depolar, pluginfile.php ile indirme.', issue: 'lib/filelib.php’de tek fonksiyonun CCN’i 269: kapsamdaki en karmaşık kod.' },
  'm-other': { name: 'Kapsam dışı: 57 plugin türü', pair: null, what: 'Forum, sınav (quiz), mesajlaşma, rozet, yapay zekâ sağlayıcıları ve diğerleri.', role: 'Moodle’ın geri kalanı.', issue: 'Fig LMS bunları yeniden yazmıyor; karşılaştırma yalnız 6 alt sistem için.' },
  'f-identity': { name: 'identity modülü', pair: 'm-identity', what: 'com.figlms.identity: 18 Java dosyası, 912 satır. Hesaplar, parola politikası, account lockout, roller. Hiçbir modüle bağımlı değil.', why: 'Moodle’ın auth + accesslib alanının yerine, kendi api/internal sınırıyla.', gain: 'Account lockout, 12 karakterlik parola, bcrypt, 2 saatlik session varsayılan olarak açık.', src: 'backend/src/main/java/com/figlms/identity' },
  'f-course': { name: 'course modülü', pair: 'm-course', what: 'com.figlms.course: 28 Java dosyası, 2 560 satır. Ders, kategori, kayıt, bölüm, grup, duyuru; AccessControl burada. identity’ye bağlı.', why: 'Moodle’ın course + enrol alanının yerine.', gain: 'MDL-85503 düzeltildi: öğrenci kayıtlı olduğu derslerin kategorilerini görür.', src: 'backend/src/main/java/com/figlms/course' },
  'f-advising': { name: 'advising modülü', pair: 'm-advising', what: 'com.figlms.advising: 28 Java dosyası, 1 792 satır. Ön koşul, tamamlama, kredi sınırı, danışman onayı. course, grading, identity’ye bağlı.', why: 'Moodle’ın availability + completion alanı ve üniversitenin danışmanlık kuralları.', gain: 'Ön koşul ve kredi kuralları tek modülde, testli.', src: 'backend/src/main/java/com/figlms/advising' },
  'f-assignment': { name: 'assignment modülü', pair: 'm-assignment', what: 'com.figlms.assignment: 14 Java dosyası, 1 529 satır. Tarihler, dosya teslimi, geç teslim, taslak, yeniden açma. advising, course, files, grading, identity’ye bağlı.', why: 'Moodle’ın mod/assign plugin’inin yerine.', gain: 'MDL-87490 düzeltildi: taslağa geri alma deneme sayısını artırmıyor.', src: 'backend/src/main/java/com/figlms/assignment' },
  'f-grading': { name: 'grading modülü', pair: 'm-grading', what: 'com.figlms.grading: 12 Java dosyası, 923 satır. Not kalemleri, ağırlıklı ortalama, sınırlar, gizli notlar, raporlar. course ve identity’ye bağlı.', why: 'Moodle’ın grade alanının yerine.', gain: 'Toplama kuralları golden master ile Moodle’la aynı sonucu veriyor.', src: 'backend/src/main/java/com/figlms/grading' },
  'f-files': { name: 'files modülü', pair: 'm-files', what: 'com.figlms.files: 12 Java dosyası, 514 satır. İçerik adresli depo (ContentStore) ve erişim politikası. Hiçbir modüle bağımlı değil.', why: 'Moodle’ın filestorage alanının yerine.', gain: 'SHA-256, atomik yazma, dosya 20 MB / request 100 MB sınırı; indirme FileAccessPolicy’den geçer.', src: 'backend/src/main/java/com/figlms/files' },
  'm-planning': { name: 'planning modülü (yeni)', pair: null, what: 'com.figlms.planning: 13 Java dosyası, 779 satır. Timefold Solver 1.35.0 ile dönem dönem ders planı. advising, course, grading, identity’ye bağlı.', why: 'Ders planı bir kısıt problemi: ön koşullar, kredi sınırı, dönemde açılan dersler. Kısıt çözücü bunları elle yazılmış döngüden daha güvenilir çözer.', gain: 'Moodle’da karşılığı olmayan yeni özellik: öğrenciye mezuniyete kadar dönemlik plan.', src: 'backend/src/main/java/com/figlms/planning' },

  // ---------- 05 data ----------
  'b-dml': {
    name: '$DB (DML)', pair: 'b-jdbc',
    what: 'Global $DB nesnesi (moodle_database): get_record(), get_records_sql(), insert_record(). 5 veritabanı sürücüsü; {table} yazımı mdl_ önekine çevrilir.',
    role: 'Tüm plugin’lerin veritabanına tek erişim yolu.',
    issue: 'SQL 5 VTYS’nin ortak paydasında yazılır; her plugin her tabloyu sorgulayabilir.',
  },
  'b-muc': {
    name: 'MUC (Moodle Universal Cache)', pair: null,
    what: 'Uygulama, session ve request düzeyinde cache’ler; tanımlar her plugin’in db/caches.php dosyasında.',
    role: 'Tekrar eden sorguları keser: rol tanımları, ders modülleri listesi, ayarlar.',
    issue: 'Cache invalidation her plugin’de ayrı yazılır. Fig’de karşılığı yok (açık konu).',
  },
  'b-xmldb': {
    name: 'XMLDB (install.xml + upgrade.php)', pair: 'b-flyway',
    what: 'Her plugin’in db/install.xml dosyası şemayı tanımlar, db/upgrade.php sürüm sürüm değişiklik adımlarını içerir, version.php sürümü tutar.',
    role: 'Kurulumda tabloları yaratır, yükseltmede adımları çalıştırır (admin/index.php).',
    issue: 'Şema 63 plugin türüne dağılmış; bir değişikliğin tamamı tek yerde görülmüyor.',
  },
  'b-jdbc': {
    name: 'Spring JdbcClient', pair: 'b-dml',
    what: 'Spring’in JDBC client’ı: SQL metin olarak yazılır, parametreler adla bağlanır (:id), sonuç Java record’una eşlenir. 10 repository sınıfı, 0 @Entity.',
    why: 'SQL görünür kalsın, doğrudan okunup EXPLAIN edilebilsin diye; ORM’in arka planda attığı gizli sorgular yok. (ADR-0001 JPA diyor, ekip JDBC kullandı.)',
    gain: 'Her modül yalnız kendi tablolarına SQL yazar; repository’ler internal pakette, başka modül erişemez.',
    cost: 'N+1 kendiliğinden engellenmez: /access her yetki için ayrı sorgu atıyor. Yalnız PostgreSQL.',
    src: '*/internal/*Repository.java',
  },
  'b-flyway': {
    name: 'Flyway', pair: 'b-xmldb',
    what: 'Versiyonlu schema migration’ları: V1…V12 numaralı SQL dosyaları. Uygulama açılırken flyway_schema_history tablosuna bakar, eksik olanları sırayla uygular.',
    why: 'Şema değişikliği kodla aynı PR’da incelensin, her ortam aynı şemaya ulaşsın diye.',
    gain: 'Boş bir veritabanından tek komutla aynı şema ve örnek veri (V2, V3–V8). Moodle verisi infra/migration aracıyla taşınır.',
    src: 'backend/src/main/resources/db/migration',
  },
  'b-hikari': {
    name: 'HikariCP', pair: null,
    what: 'Spring Boot’un varsayılan JDBC connection pool. Veritabanı bağlantıları açık tutulur, her request pool’dan bir bağlantı alıp geri verir.',
    why: 'Her request’te yeni TCP bağlantısı ve authentication maliyetini ödememek için. (Moodle, kalıcı bağlantı kapalıyken her request’te yeni bağlantı açar.)',
    gain: 'Request başına bağlantı kurma süresi yok; eşzamanlı bağlantı sayısı sınırlı ve öngörülebilir.',
    src: 'spring-boot-starter-jdbc (varsayılan)',
  },

  // ---------- 06 storage ----------
  'b-mdl': {
    name: 'mdl_* tabloları', pair: 'b-figdb',
    what: 'PostgreSQL 17.12’de 499 tablo, hepsi mdl_ önekli; tüm plugin’ler aynı şemayı paylaşır.',
    role: 'Moodle’ın tüm verisi.',
    issue: 'Tablolar arasında sahiplik sınırı yok; hangi plugin’in hangi tabloya yazdığı tek bakışta görülmüyor.',
  },
  'b-filedir': {
    name: 'moodledata/filedir', pair: 'b-figfiles',
    what: 'Dosya içerikleri filedir/ab/cd/<sha1> altında; bilgileri mdl_files tablosunda (component, filearea, itemid, contenthash).',
    role: 'pluginfile.php dosyayı, sahibi plugin’in erişim callback’ine sorarak verir.',
    issue: 'İçerik SHA-1 ile adlandırılıyor; SHA-1’de bilinçli çakışma üretilebiliyor.',
  },
  'b-figdb': {
    name: 'PostgreSQL 17, 36 tablo', pair: 'b-mdl',
    what: 'Ayrı veritabanı: 36 tablo + flyway_schema_history. Önekler modülü gösterir: idn_, crs_, adv_, asg_, grd_, fil_, pln_.',
    why: 'Modül sınırı veride de görünsün diye.',
    gain: 'Bir tablonun sahibi adından belli; tablolar yalnız sahibi modülün repository’sinden yazılır.',
    src: 'backend/src/main/resources/db/migration',
  },
  'b-figfiles': {
    name: 'ContentStore (SHA-256)', pair: 'b-filedir',
    what: 'İçerik adresli dosya deposu: /data/files/ab/cd/<sha256>. İçerik önce geçici dosyaya akıtılır, hash hesaplanır, sonra atomik taşınır.',
    why: 'SHA-1 yerine çakışmaya dayanıklı SHA-256; yarım yazılmış dosya hiç görünmesin diye atomik taşıma.',
    gain: 'Aynı içerik bir kez saklanır. Dosya başına 20 MB, request başına 100 MB sınırı. İndirme GET /api/files/{id}, FileAccessPolicy ile.',
    cost: 'Dosyalar tek makinenin diskinde (Docker volume); yedek ayrıca kurulmalı.',
    src: 'files/internal/ContentStore.java',
  },

  // ---------- 07 runtime ----------
  'b-c-moodle': {
    name: 'moodle konteyneri', pair: 'b-c-fback',
    what: 'moodlehq/moodle-php-apache:8.3 imajı: PHP 8.3 + Apache. Healthcheck: /login/index.php’ye curl.',
    role: 'Tüm Moodle uygulaması tek süreç grubunda.',
    issue: 'Arayüz ve iş kuralı aynı konteynerde; ayrı ölçeklenemez.',
  },
  'b-c-cron': {
    name: 'moodle-cron', pair: null,
    what: 'Her dakika admin/cli/cron.php çalıştıran konteyner.',
    role: 'Scheduled task’lar, adhoc görev kuyruğu, bildirim ve e-posta gönderimi.',
    issue: 'Her dakika CPU kullanır; performans ölçümlerinde dalgalanmanın bir kaynağı (ölçüm sırasında durduruldu).',
  },
  'b-c-mdb': {
    name: 'moodle-db', pair: 'b-c-fdb',
    what: 'PostgreSQL 17. Healthcheck: pg_isready.',
    role: 'Moodle’ın 499 tablosu.',
    issue: '—',
  },
  'b-c-ffront': {
    name: 'fig-frontend', pair: null,
    what: 'Çok aşamalı imaj: node:22-alpine’de Vite ile derlenir, çıktı nginx:1.27-alpine’e kopyalanır.',
    why: 'Çalışan imajda Node ve kaynak kod olmasın, yalnız derlenmiş statik dosyalar ve nginx olsun diye.',
    gain: 'Küçük, saldırı yüzeyi dar imaj. Backend sağlıklı olana kadar başlamaz.',
    src: 'frontend/Dockerfile · infra/docker-compose.yml',
  },
  'b-c-fback': {
    name: 'fig-backend', pair: 'b-c-moodle',
    what: 'Çok aşamalı imaj: eclipse-temurin:21-jdk’da Maven ile derlenir, çalışan imaj eclipse-temurin:21-jre.',
    why: 'Çalışan imajda derleyici olmasın diye. Healthcheck /actuator/health UP diyene kadar Compose bağımlı servisleri bekletir.',
    gain: 'Scheduled job yok (0 @Scheduled): işler request içinde, aynı transaction’da yapılır; ayrı cron konteyneri gerekmez.',
    cost: 'JVM açılışı Moodle’dan yavaş; bildirim ve e-posta yok.',
    src: 'backend/Dockerfile · infra/docker-compose.yml',
  },
  'b-c-fdb': {
    name: 'fig-db', pair: 'b-c-mdb',
    what: 'PostgreSQL 17. Healthcheck: pg_isready.',
    why: 'Moodle ile aynı sürüm (PostgreSQL 17): iki sistem aynı veritabanı motoruyla karşılaştırılır.',
    gain: 'Ayrı veritabanı: Fig, Moodle’ın tablolarına dokunmaz.',
    src: 'infra/docker-compose.yml',
  },
};
