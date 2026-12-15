// Content of version 1. Every number has a source: a file in the repository, a database query or the trace of
// 2026-12-14 (trace.py, warm second run, one sample per step). "kod" = read from the code, not measured.

export const LAYERS = [
  {
    id: 'client',
    name: 'Client',
    q: 'Ekranı kim üretiyor, tarayıcıya ne gidiyor?',
    moodle: {
      tech: ['PHP renderer', 'Mustache şablonları', 'Boost teması', 'AMD / RequireJS'],
      how: 'Sunucu taraflı render. Her tıklama tam bir HTTP request’i; PHP sayfanın HTML’ini baştan üretir ve tarayıcı sayfayı yeniden yükler. JavaScript, AMD modülleriyle hazır HTML’in üstüne eklenir.',
      issue: 'Ekran ile iş kuralı aynı PHP dosyasında (ör. course/view.php). Arayüzü değiştirmek sunucu kodunu değiştirmek demek.',
      src: 'Ölçüm: GET /course/view.php?id=2 → 175 138 B HTML',
    },
    fig: {
      tech: ['React 18.3.1', 'TypeScript 5.6.3', 'React Router 6.28', 'Vite 5.4.11'],
      how: 'Tek sayfa uygulaması (SPA). 479 KB’lık JS + CSS paketi ilk açılışta bir kez iner; sonra ekran geçişlerinde sayfa yenilenmez, yalnız JSON çağrıları gider. 25 client route (App.tsx).',
      why: 'Arayüz ile API ayrıştı: backend ekranı bilmez, aynı API’yi betikler, golden master testleri ve yük testleri de kullanır. TypeScript, API response’larının biçimini derleme anında denetler.',
      cost: 'İlk ziyarette 479 KB iner; nginx’te gzip ve Cache-Control henüz açık değil (ölçüldü). JS kapalı tarayıcıda çalışmaz.',
      src: 'frontend/package.json · frontend/src/App.tsx · ölçüm: 3 çağrı, toplam 1 153 B JSON',
    },
    metric: { label: 'Ders sayfası, ağdan gelen response body', unit: 'B', moodle: 175138, fig: 1153, note: 'Fig: 3 JSON çağrısı; 479 KB paket ilk ziyarette bir kez' },
    fixes: [
      ['Ekran ile iş kuralı aynı PHP dosyasında (ör. course/view.php); arayüzü değiştirmek sunucu kodunu değiştirmek demek.', 'React SPA yalnız ekranı, backend yalnız JSON API’yi yazar. İkisi ayrı test edilir, ayrı imajla dağıtılır.', 'frontend/Dockerfile · backend/Dockerfile'],
      ['Her tıklamada tam sayfa HTML yeniden üretilir: ders sayfası 175 138 B.', 'Ekran geçişinde sayfa yenilenmez, yalnız veri gelir: ders sayfası 3 JSON çağrısı, 1 153 B.', 'Request trace, 2026-12-14'],
    ],
    blocks: {
      moodle: [['Mustache', 'b-must'], ['Boost', 'b-boost'], ['AMD JS', 'b-amd']],
      fig: [['React SPA', 'b-react'], ['Router', 'b-router'], ['api.ts', 'b-apits']],
    },
  },
  {
    id: 'gate',
    name: 'Web sunucusu ve API',
    q: 'Request sunucuya nereden girip hangi koda ulaşıyor?',
    moodle: {
      tech: ['Apache 2.4.71 (prefork)', 'mod_php', 'PHP 8.3.37'],
      how: 'URL doğrudan bir PHP dosyası: /course/view.php, /mod/assign/view.php. Her dosya önce config.php → lib/setup.php ile çekirdeği yükler: DB bağlantısı, MUC cache, session, $USER, $PAGE. Programlar için ayrı kapı var: /webservice/rest/server.php?wsfunction=… (token ile).',
      issue: 'Adres = dosya yolu. Ekran ve web servisi iki ayrı giriş; yetki kontrolü her girişte ayrı yazılmış.',
      src: 'infra/moodle/Dockerfile (moodlehq/moodle-php-apache:8.3)',
    },
    fig: {
      tech: ['nginx 1.27.5', 'Spring Boot 3.5.16', 'Gömülü Tomcat', 'Jackson (JSON)'],
      how: 'nginx statik dosyaları verir, /api/ ile başlayan request’leri proxy_pass ile fig-backend:8080’e iletir. Aynı origin olduğu için çerez ve CSRF, CORS ayarı olmadan çalışır. Backend’de 87 REST endpoint: /api/{modül}/…, JSON body, tek hata biçimi {"error","message"}; 401 = giriş yok, 403 = yetki yok.',
      why: 'Tek kapı: ekran da betik de aynı endpoint’leri kullanır, liste koddan çıkarılabilir. Güvenlik başlıkları tek yerde: CSP, X-Frame-Options DENY, nosniff.',
      cost: 'İki süreç (nginx ve JVM) yönetilir. JVM açılışı Moodle’dan yavaş; Compose, /actuator/health UP olana kadar frontend’i başlatmaz.',
      src: 'frontend/nginx.conf · backend/**/internal/*Controller.java (87 @…Mapping)',
    },
    fixes: [
      ['Adres = dosya yolu. Ekranlar *.php, programlar /webservice/rest/server.php; iki ayrı kapı, yetki her birinde ayrı yazılmış.', 'Tek kapı: 87 REST endpoint, /api/{modül}/…. Arayüz, golden master testleri ve yük testleri aynı endpoint’leri çağırır.', 'backend/**/internal/*Controller.java'],
      ['Hata cevabı kapıya göre değişir: sayfalarda HTML hata sayfası, web serviste JSON exception.', 'Tek hata biçimi {"error","message"}; 401 = giriş yok, 403 = yetki yok. Güvenlik başlıkları (CSP, X-Frame-Options DENY, nosniff) nginx’te tek yerde.', 'frontend/nginx.conf'],
    ],
    blocks: {
      moodle: [['Apache', 'b-apache'], ['*.php sayfaları', 'b-php'], ['REST server.php', 'b-ws']],
      fig: [['nginx', 'b-nginx'], ['DispatcherServlet', 'b-disp'], ['87 endpoint', 'b-rest']],
    },
  },
  {
    id: 'security',
    name: 'Kimlik, session, yetki',
    q: 'Kim olduğunu nasıl kanıtlıyor, neye izni var?',
    moodle: {
      tech: ['10 auth plugin', 'SHA-512 crypt ($6$)', 'sesskey', 'has_capability()'],
      how: 'authenticate_user_login() açık auth plugin’lerini sırayla dener; manual plugin’de password_verify() ile $6$ hash denetlenir. Session moodledata/sessions altında dosyada (dbsessions = 0), mdl_sessions’ta bir satır. CSRF için formlarda sesskey ve logintoken. Yetki: 764 yetki (270 çekirdek), 6 bağlam düzeyi.',
      issue: 'Aynı soru her sayfada tekrar soruluyor: require_login(), is_enrolled(), has_capability(). Varsayılanlar: account lockout kapalı, session 8 saat.',
      src: 'Sorgu: mdl_capabilities (764), mdl_config (sessiontimeout 28800), mdl_user.password ($6$)',
    },
    fig: {
      tech: ['Spring Security', 'bcrypt', 'HttpSession', 'CookieCsrfTokenRepository'],
      how: 'POST /api/identity/login → AuthenticationManager → DaoAuthenticationProvider → DatabaseUserDetailsService (idn_user) → bcrypt. Başarı/hata olaylarını LoginThrottle dinler: 15 dk’da 5 hata → 15 dk lockout. Session Tomcat HttpSession (JSESSIONID, 2 saat, girişte session id yenilenir). CSRF: XSRF-TOKEN çerezi → X-XSRF-TOKEN başlığı. Yetki tek arayüzde: course.api.AccessControl (has, require, isEnrolled).',
      why: 'Her modül aynı AccessControl’e sorar; kural tek yerde ve test edilebilir. Güvenlik KPI’larında 30 kontrolün 30’u geçti.',
      cost: 'Session JVM belleğinde: backend yeniden başlarsa herkes çıkış yapar; ikinci kopya için Spring Session veya sticky session gerekir. bcrypt bilerek yavaş: giriş süresinin çoğu bu.',
      src: 'identity/internal/SecurityConfig.java · LoginThrottle.java · course/api/AccessControl.java',
    },
    metric: { label: 'Güvenlik varsayılanları', rows: [['Account lockout', 'kapalı (0)', '5 hata / 15 dk'], ['Session timeout', '28 800 s', '7 200 s'], ['En kısa parola', '8', '12']] },
    fixes: [
      ['Account lockout varsayılanda kapalı (lockoutthreshold = 0): parola sınırsız denenebilir.', 'LoginThrottle: 15 dakikada 5 hatalı giriş → hesap 15 dakika kilitli.', 'identity/internal/LoginThrottle.java'],
      ['Session 8 saat açık kalır; en kısa parola 8 karakter.', 'Session 2 saat, girişte session id yenilenir (session fixation koruması). Parola en az 12 karakter ve 1 rakam, bcrypt ile saklanır.', 'SecurityConfig.java · IdentityProperties.java'],
      ['Yetki her sayfada elle sorulur: require_login(), is_enrolled(), has_capability(). Biri unutulursa açık kalır.', 'Tüm modüller tek arayüze sorar: AccessControl. CapabilityDefaultsTest her yetkinin varsayılanını Moodle’ın rol şablonlarıyla karşılaştırır.', 'course/api/AccessControl.java · CapabilityDefaultsTest.java'],
    ],
    blocks: {
      moodle: [['auth/*', 'b-auth'], ['sesskey', 'b-sesskey'], ['accesslib', 'b-accesslib']],
      fig: [['Filter chain', 'b-chain'], ['LoginThrottle', 'b-throttle'], ['AccessControl', 'b-acl']],
    },
  },
  {
    id: 'app',
    name: 'Uygulama modülleri',
    q: 'İş kuralları nerede, modüller birbirine nasıl bağlı?',
    moodle: {
      tech: ['PHP monolit', '63 plugin türü', 'global fonksiyonlar', 'callback / hook'],
      how: 'Her şey tek PHP uygulaması. Plugin’ler birbirini global fonksiyonlarla çağırır: grade_update() (lib/gradelib.php), is_enrolled() (lib/enrollib.php). Kapsamdaki 5 alan 165 493 PHP satırı.',
      issue: 'Modül sınırını denetleyen derleyici ya da araç yok; herhangi bir dosya herhangi bir fonksiyonu çağırabilir. En karmaşık fonksiyonların CCN’i 31–107.',
      src: 'core_component::get_plugin_types() → 63 · docs/kpi/maintainability.md',
    },
    fig: {
      tech: ['Java 21', 'Spring Modulith 1.4.14', 'Timefold Solver 1.35.0'],
      how: 'Modüler monolit: tek dağıtım birimi, 7 modül. Her modülde api/ (dışa açık arayüzler) ve internal/ (gizli) paketleri. ModularityTest → ApplicationModules.verify(): başka modülün internal sınıfına erişim ya da cycle olursa CI kırılır. Dependency’ler tek yönlü (cycle yok). planning modülü yeni: Timefold kısıt çözücüyle dönem dönem ders planı.',
      why: 'ADR-0001: statik tip ve derleyici AI’ın yazdığı koddaki hataların bir kısmını çalışmadan önce yakalar (Multi-SWE-bench: Java %23,44, TypeScript %11,61). 5 kişi ve 7 hafta için mikroservis altyapısı yerine monolith first.',
      cost: 'Java daha uzun yazılır; uygulama tek parça ölçeklenir, bir modül ayrı dağıtılamaz. Backend ve frontend iki ayrı dil.',
      src: 'backend/src/test/java/com/figlms/ModularityTest.java · docs/adr/0001-language-and-architecture.md',
    },
    metric: { label: 'Kalite (lizard, JaCoCo/PCOV)', rows: [['En yüksek fonksiyon CCN', '31–107', '14 (CI ≤ 15)'], ['Satır kapsamı (modül başına)', '%24–60', '%86–94 (CI ≥ 80)']] },
    fixes: [
      ['Modül sınırı yok: herhangi bir dosya herhangi bir global fonksiyonu çağırabilir.', 'Her modülde api/ ve internal/ paketleri. ModularityTest başka modülün internal sınıfına erişimi ve cycle’ı yakalar, CI’ı kırar.', 'ModularityTest.java (Spring Modulith verify)'],
      ['Karmaşık ve az test edilmiş kod: en karmaşık fonksiyon CCN 31–107, satır kapsamı %24–60.', 'CI sınırı CCN ≤ 15 ve kapsam ≥ %80. Ölçülen: en yüksek CCN 14, kapsam %86–94.', 'docs/kpi/maintainability.md'],
      ['Açık hatalar: MDL-87490 (taslağa geri alınan teslim ek deneme hakkı veriyor), MDL-85503 (kategori görünümü kayıtlı derslerin kategorilerini gizliyor).', 'İkisi de düzeltildi. BugFixGoldenMasterTest hatayı Moodle’da, düzeltmeyi Fig’de aynı senaryoyla gösterir.', 'docs/bugs/MDL-87490.md · docs/bugs/MDL-85503.md'],
      ['Yeniden yazımın riski: davranış sessizce değişebilir.', 'Golden master: 48 korunan kural × 4 senaryo (normal, sınır, geçersiz, yetkisiz) = 192; hepsi Moodle ile aynı sonucu veriyor.', 'tests/golden-master'],
    ],
    blocks: {
      moodle: [['auth', 'm-identity'], ['course', 'm-course'], ['completion', 'm-advising'], ['mod/assign', 'm-assignment'], ['grade', 'm-grading'], ['filestorage', 'm-files'], ['57 tür daha', 'm-other']],
      fig: [['identity', 'f-identity'], ['course', 'f-course'], ['advising', 'f-advising'], ['assignment', 'f-assignment'], ['grading', 'f-grading'], ['files', 'f-files'], ['planning', 'm-planning']],
    },
  },
  {
    id: 'data',
    name: 'Veri erişimi',
    q: 'Kod veritabanıyla nasıl konuşuyor, şema nasıl değişiyor?',
    moodle: {
      tech: ['DML ($DB)', 'XMLDB install.xml', 'upgrade.php', 'MUC cache'],
      how: 'Global $DB (moodle_database): get_record(), get_records_sql(). Aynı kod 5 VTYS’de çalışır. Şema her plugin’in db/install.xml dosyasında, değişiklikler db/upgrade.php adımlarında. MUC (dosya, request, session cache) tekrar eden sorguları keser.',
      issue: 'Şema 63 plugin türüne dağılmış; bir tablonun sahibi ve onu kimin okuduğu tek bakışta görülmüyor.',
      src: 'Ölçüm: ders sayfası 38 SQL, not defteri 62 SQL',
    },
    fig: {
      tech: ['Spring JDBC (JdbcClient)', 'Elle yazılmış SQL', 'Flyway V1–V12', 'HikariCP'],
      how: 'Her modülün kendi repository sınıfı var ve yalnız kendi tablolarına SQL yazar (10 repository, 0 @Entity). Şema Flyway’le sürümlü: V1…V12, uygulama açılırken uygulanır. Yalnız PostgreSQL. Uygulama düzeyinde cache yok.',
      why: 'SQL okunur, doğrudan EXPLAIN edilir; ORM’in gizli sorguları yok. Şema değişikliği kodla aynı PR’da incelenir.',
      cost: 'Cache olmadığı için ekran başına daha çok sorgu var. GET /api/course/courses/{c}/access 25 yetkinin her biri için kullanıcı, kayıt ve rolü ayrı soruyor (N+1). Tek sorguya indirilebilir. Not: ADR-0001 Spring Data JPA diyor, kod JDBC kullanıyor.',
      src: 'Ölçüm: ders sayfası 96 SQL, not defteri 122 SQL · course/internal/CourseController.java (access)',
    },
    metric: { label: 'Ekran başına SQL statement (ölçüm)', rows: [['Ders sayfası', '38', '96'], ['Ödev sayfası', '100', '111'], ['Not defteri', '62', '122']] },
    fixes: [
      ['Şema her plugin’in install.xml ve upgrade.php dosyalarına dağılmış; değişikliğin tamamı tek yerde görülmüyor.', 'Flyway V1–V12: her şema değişikliği numaralı bir SQL dosyası, kodla aynı PR’da incelenir, açılışta uygulanır.', 'backend/src/main/resources/db/migration'],
      ['Sorgular $DB soyutlamasının arkasında; 5 VTYS için ortak SQL.', 'Elle yazılmış SQL, yalnız PostgreSQL: doğrudan okunur ve EXPLAIN edilir.', '10 repository, 0 @Entity'],
      ['Moodle’da MUC cache tekrar eden yetki sorgularını keser.', 'Henüz çözülmedi: Fig’de cache yok, GET /courses/{c}/access 25 yetkinin her biri için ayrı sorgu atıyor (N+1). Tek sorguya indirilebilir.', 'course/internal/CourseController.java', 'open'],
    ],
    blocks: {
      moodle: [['$DB (DML)', 'b-dml'], ['MUC', 'b-muc'], ['XMLDB', 'b-xmldb']],
      fig: [['JdbcClient', 'b-jdbc'], ['Flyway', 'b-flyway'], ['HikariCP', 'b-hikari']],
    },
  },
  {
    id: 'storage',
    name: 'Veritabanı ve dosyalar',
    q: 'Veri ve yüklenen dosyalar nerede, nasıl saklanıyor?',
    moodle: {
      tech: ['PostgreSQL 17.12', '499 tablo (mdl_)', 'moodledata/filedir', 'SHA-1'],
      how: 'Tüm plugin’ler tek veritabanını paylaşır: 499 tablo, hepsi mdl_ önekli. Dosya bilgisi mdl_files’ta (component, filearea, itemid, contenthash); içerik moodledata/filedir/ab/cd/<sha1> altında. Dosyayı pluginfile.php, sahibi plugin’in erişim callback’ine sorarak verir.',
      issue: 'Tablolar arasında sahiplik sınırı yok; her plugin her tabloya yazabilir.',
      src: 'Sorgu: information_schema.tables (499)',
    },
    fig: {
      tech: ['PostgreSQL 17.12', '36 tablo + flyway', '/data/files', 'SHA-256'],
      how: 'Ayrı veritabanı: 36 tablo, önekler modülü gösterir: idn_, crs_, adv_, asg_, grd_, fil_, pln_. Dosya içeriği SHA-256 ile adlandırılır (/data/files/ab/cd/<hash>): önce geçici dosyaya akıtılır, sonra atomik taşınır; aynı içerik bir kez saklanır. İndirme GET /api/files/{id}, FileAccessPolicy ile. Dosya başına 20 MB, request başına 100 MB.',
      why: 'Tablo öneki ile modül sınırı veride de görünür. SHA-1’de bilinçli çakışma üretilebildiği için SHA-256. Moodle verisi infra/migration aracıyla taşınır ve doğrulanır.',
      cost: 'Dosyalar tek makinenin diskinde (Docker volume); yedek ve çoğaltma ayrıca kurulmalı.',
      src: 'backend/src/main/resources/db/migration · files/internal/ContentStore.java',
    },
    metric: { label: 'Tablo sayısı', unit: '', moodle: 499, fig: 36, note: 'Moodle’ın tamamı; Fig yalnız 6 alt sistem + planlama' },
    fixes: [
      ['499 tablo tek havuzda; her plugin her tabloya yazabilir, sahiplik görünmez.', 'Tablo öneki modülü gösterir (idn_, crs_, grd_ …). Her modülün repository’si internal pakette; başka modül o tablolara ancak modülün api’si üzerinden ulaşır.', '*/internal/*Repository.java · ModularityTest'],
      ['Dosya içeriği SHA-1 ile adlandırılıyor; SHA-1’de bilinçli çakışma üretilebiliyor.', 'SHA-256; içerik önce geçici dosyaya akıtılır, sonra atomik taşınır; aynı içerik bir kez saklanır. Dosya 20 MB, request 100 MB sınırı.', 'files/internal/ContentStore.java'],
    ],
    blocks: {
      moodle: [['mdl_* (499)', 'b-mdl'], ['filedir (SHA-1)', 'b-filedir']],
      fig: [['36 tablo, modül önekli', 'b-figdb'], ['files (SHA-256)', 'b-figfiles']],
    },
  },
  {
    id: 'runtime',
    name: 'Çalışma ortamı ve arka plan',
    q: 'Hangi süreçler çalışıyor, request dışında iş yapan kim?',
    moodle: {
      tech: ['moodle', 'moodle-cron', 'moodle-db', 'Docker Compose'],
      how: 'Üç konteyner. moodle-cron her dakika admin/cli/cron.php çalıştırır: scheduled task’lar, adhoc görevler, bildirim gönderimi. Olaylar (events) observer’lara gider; ağır işler kuyruğa (adhoc task) atılır.',
      issue: 'Cron her dakika CPU’yu kullanır; ölçümlerde dalgalanmanın bir kaynağı (docs/kpi/performance.md).',
      src: 'infra/docker-compose.yml',
    },
    fig: {
      tech: ['fig-frontend', 'fig-backend', 'fig-db', 'çok aşamalı Docker'],
      how: 'Üç konteyner. Imajlar çok aşamalı: node:22-alpine → nginx:1.27-alpine, temurin:21-jdk → temurin:21-jre. Healthcheck’ler: pg_isready, /actuator/health. Scheduled job yok (0 @Scheduled): işler request içinde, aynı transaction’da yapılır (ör. teslimde tamamlama kaydı).',
      why: 'Kapsamdaki akışların hiçbiri gecikmeli iş gerektirmiyor; senkron akış test etmeyi ve hata ayıklamayı kolaylaştırıyor.',
      cost: 'E-posta, bildirim ve toplu işler yok; gerekirse kuyruk ya da @Scheduled eklenmeli.',
      src: 'infra/docker-compose.yml · backend/Dockerfile · frontend/Dockerfile',
    },
    fixes: [
      ['moodle-cron her dakika çalışıyor; ölçümlerde dalgalanmanın bir kaynağı.', 'Scheduled job yok: kapsamdaki işler request içinde, aynı transaction’da yapılır (ör. teslimde tamamlama kaydı).', 'docs/kpi/performance.md · 0 @Scheduled'],
      ['Moodle’ın bildirim ve e-posta gönderimi cron’a bağlı.', 'Henüz yok: Fig’de bildirim ve e-posta gönderilmiyor; gerekirse kuyruk ya da @Scheduled eklenmeli.', 'Kapsam kararı', 'open'],
    ],
    blocks: {
      moodle: [['moodle', 'b-c-moodle'], ['moodle-cron', 'b-c-cron'], ['moodle-db', 'b-c-mdb']],
      fig: [['fig-frontend', 'b-c-ffront'], ['fig-backend', 'b-c-fback'], ['fig-db', 'b-c-fdb']],
    },
  },
];

// Phases of each flow. "layer" is the layer the request is in at that moment, on both sides.
export const FLOWS = [
  {
    id: 'login',
    name: 'Giriş',
    measured: true,
    phases: [
      { layer: 'client', moodle: 'GET /login/index.php formu (logintoken içerir), sonra form POST edilir.', fig: 'Login.tsx → api.ts: POST /api/identity/login, JSON body, X-Requested-With başlığı.' },
      { layer: 'gate', moodle: 'Apache → login/index.php → config.php → lib/setup.php (tüm çekirdek yüklenir).', fig: 'nginx /api/ → proxy_pass fig-backend:8080 → DispatcherServlet → AccountController.login.' },
      { layer: 'security', moodle: 'logintoken doğrulanır → authenticate_user_login() → manual auth → password_verify() ($6$).', fig: 'AuthenticationManager → DaoAuthenticationProvider → bcrypt; LoginThrottle lockout’u denetlenir, başarı olayı sayacı sıfırlar.' },
      { layer: 'data', moodle: '$DB->get_record(user); complete_user_login() son giriş zamanını yazar, user_loggedin olayı logstore_standard_log’a eklenir.', fig: 'DatabaseUserDetailsService: SELECT … FROM idn_user; AccountRepository.findByUsername.' },
      { layer: 'storage', moodle: 'Session dosyası moodledata/sessions’a yazılır, mdl_sessions satırı güncellenir.', fig: 'Session id yenilenir (fixation koruması), SecurityContext HttpSession’a; Set-Cookie: JSESSIONID, XSRF-TOKEN.' },
      { layer: 'client', moodle: '303 → /login/index.php?testsession=N → 303 → /my/ (194 589 B HTML).', fig: '200 {username, fullName, …} (93 B), sonra 4 GET: /me, /my-courses, /approvals, /announcements.' },
    ],
    result: { moodle: { req: 3, bytes: 197593, ms: 166.0, sql: 58 }, fig: { req: 5, bytes: 939, ms: 101.0, sql: 22 } },
  },
  {
    id: 'course',
    name: 'Ders sayfası',
    measured: true,
    phases: [
      { layer: 'client', moodle: 'Tıklama → tam sayfa: GET /course/view.php?id=2.', fig: 'Router /courses/CS101; Course.tsx iki çağrıyı paralel atar, sonra ödev listesini ister.' },
      { layer: 'gate', moodle: 'course/view.php → lib/setup.php.', fig: 'GET /api/course/courses/CS101 · /access · /api/assignment/courses/CS101/assignments.' },
      { layer: 'security', moodle: 'require_login($course): kayıt ve görünürlük; her düğme için has_capability().', fig: 'Session → SecurityContext; AccessControl.requireCourseAccess(); /access 25 yetkiyi tek tek dener.' },
      { layer: 'app', moodle: 'course_get_format() → modinfo (get_fast_modinfo) → bölümler ve etkinlikler.', fig: 'CourseService, assignment modülü course.api.CourseCatalog’dan dersi alır (yalnız api paketi).' },
      { layer: 'data', moodle: '38 SQL; modinfo ve bağlamlar MUC’tan gelir.', fig: '96 SQL; çoğu /access çağrısından: 25 yetkinin her biri için ayrı sorgu (N+1).' },
      { layer: 'client', moodle: 'Mustache ile HTML üretilir: 175 138 B.', fig: '3 JSON response, toplam 1 153 B; React ekrana çizer.' },
    ],
    result: { moodle: { req: 1, bytes: 175138, ms: 86.4, sql: 38 }, fig: { req: 3, bytes: 1153, ms: 52.8, sql: 96 } },
  },
  {
    id: 'submit',
    name: 'Ödev teslimi (dosya)',
    measured: false,
    phases: [
      { layer: 'client', moodle: 'Dosya seçici: POST /repository/repository_ajax.php?action=upload → kullanıcının taslak alanına (user/draft).', fig: 'AssignmentPage.tsx: POST /api/assignment/assignments/{id}/submission, multipart (dosyalar + metin) ve X-XSRF-TOKEN.' },
      { layer: 'gate', moodle: 'Form POST /mod/assign/view.php action=savesubmission, sesskey ve taslak itemid ile.', fig: 'nginx client_max_body_size 100m → Spring multipart (dosya başına 20 MB).' },
      { layer: 'security', moodle: 'require_sesskey(), mod/assign:submit yetkisi, teslim tarihleri.', fig: 'CsrfFilter; SubmissionService: kayıtlı mı, ASSIGN_SUBMIT var mı, not kilitli mi (GradebookService.isLocked).' },
      { layer: 'app', moodle: 'assign::save_submission() → assignsubmission_file plugin’i → file_save_draft_area_files().', fig: '@Transactional save → FileStore.store() (files.api); submit → durum submitted; kural SUBMIT ise CompletionService (advising.api).' },
      { layer: 'storage', moodle: 'İçerik filedir/ab/cd/<sha1>, satır mdl_files; mdl_assign_submission güncellenir.', fig: 'ContentStore: geçici dosya → SHA-256 → atomik taşıma; fil_file ve asg_submission satırları.' },
      { layer: 'runtime', moodle: 'submission_updated olayı → observer’lar; bildirimler adhoc görevle, cron’da gönderilir.', fig: 'Arka plan işi yok: tamamlama kaydı aynı transaction’da yazılır. Bildirim yok.' },
    ],
    result: null,
  },
  {
    id: 'grader',
    name: 'Not defteri',
    measured: true,
    phases: [
      { layer: 'client', moodle: 'GET /grade/report/grader/index.php?id=2 (öğretmen).', fig: 'Gradebook.tsx: GET /access ve GET /api/grading/courses/CS101/report.' },
      { layer: 'security', moodle: 'require_capability(gradereport/grader:view).', fig: 'AccessControl.has(GRADE_VIEW_ALL), yoksa 403.' },
      { layer: 'app', moodle: 'grade_report_grader: kalemler, kategoriler, toplamlar, düzenleme kontrolleri.', fig: 'GradeReports.graderReport: öğrenciler (usersWithRole), kalemler, ağırlıklı ortalama (GradeCalculator).' },
      { layer: 'data', moodle: '62 SQL.', fig: '122 SQL (/access dahil).' },
      { layer: 'client', moodle: 'HTML tablo: 220 967 B.', fig: 'JSON: 1 506 B + /access 600 B.' },
    ],
    result: { moodle: { req: 1, bytes: 220967, ms: 112.6, sql: 62 }, fig: { req: 2, bytes: 2106, ms: 53.4, sql: 122 } },
  },
];

export const SUMMARY = {
  title: 'Moodle 5.3.1 → Fig LMS',
  scope: 'Fig LMS, Moodle’ın 6 alt sistemini (kimlik, ders ve kayıt, danışmanlık, ödev, not, dosya) yeniden yazar ve bir yeni modül (çalışma planı) ekler. Moodle’ın geri kalanı (forum, sınav, mesajlaşma, …) kapsam dışı.',
  facts: [
    ['48', 'korunan iş kuralı'],
    ['192', 'golden master senaryosu, Moodle ile aynı sonuç'],
    ['87', 'REST endpoint'],
    ['7', 'modül, CI’da sınır denetimi'],
  ],
  perf: 'Yük testi (2026-12-08, 100 kullanıcı, p95): giriş 1 797 → 121 ms, not ekranı 221 → 34 ms (k6).',
};

// Full names for the tooltip, and which Moodle area each Fig module replaces.
export const FULL = {
  'm-identity': 'auth/*, login/, admin/roles, user/, lib/accesslib.php',
  'm-course': 'course/, enrol/* (13 kayıt yöntemi), lib/enrollib.php, lib/modinfolib.php',
  'm-advising': 'availability/, completion/, lib/completionlib.php',
  'm-assignment': 'mod/assign (3 teslim, 4 geri bildirim subplugin’i)',
  'm-grading': 'grade/, lib/grade, lib/gradelib.php (7 rapor, 4 dışa, 3 içe aktarma)',
  'm-files': 'lib/filestorage, lib/filelib.php, repository/* (23)',
  'm-other': 'Kapsam dışı 57 plugin türü: forum, sınav, mesaj, rozet, yapay zekâ, …',
  'f-identity': 'identity: giriş, roller, yetkiler (Moodle auth + accesslib)',
  'f-course': 'course: ders, kategori, kayıt, bölüm, grup (Moodle course + enrol)',
  'f-advising': 'advising: ön koşul, tamamlama, danışman onayı, kredi sınırı (Moodle availability + completion)',
  'f-assignment': 'assignment: tarihler, dosya teslimi, geç teslim, taslak (Moodle mod/assign)',
  'f-grading': 'grading: not kalemleri, ağırlıklı ortalama, raporlar (Moodle grade)',
  'f-files': 'files: SHA-256 içerik deposu, erişim politikası (Moodle filestorage)',
  'm-planning': 'planning: Timefold ile dönem planı (Moodle’da yok, yeni modül)',
};
