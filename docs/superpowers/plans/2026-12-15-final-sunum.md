# Final sunumu ve birleşik mimari sayfası: uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Hedef:**
- Final sunumu: A akışında 15 slaytlık bir PowerPoint ve PDF'i.
- Katman sayfası (`mimari-1-katmanlar.html`): gerçek koddan çıkarılmış modül bağımlılık okları ve modülden tabloya inen çizgiler eklenecek.

**Mimari:**
- **3B sayfaların kaynağı:** şu an yalnız geçici klasörde duruyor, repoya taşınacak (`docs/presentation/mimari/kaynak/`).
- **Bağımlılık verisi:** iki Python betiği üretiyor.
  - Moodle: PHP kaynağı statik olarak taranır.
  - Fig: Spring Modulith çıktısı ve repository sınıflarındaki SQL kullanılır.
  - Sonuç `deps.json` olarak yazılır ve katman sayfası bunu okur.
- **Sunum:** python-pptx ile bir içerik dosyasından (`slides.py`) üretilir. Ekran görüntülerini Playwright, performans grafiğini matplotlib üretir.

**Teknolojiler:**
- Python 3.11, pytest 9, matplotlib 3.10, python-pptx (kurulacak).
- three.js 0.187 ve esbuild (mevcut `package.json`), @playwright/test.
- PDF dışa aktarımı için PowerPoint COM.

**Tasarım belgesi:** `docs/superpowers/specs/2026-12-15-final-sunum-design.md`

## Genel kısıtlar

- Bütün slayt ve sayfa metinleri Türkçe. Terim kullanılabilir, ama her terim slaytta bir kez açıklanır.
- Slayt başlığı tam bir cümle olur. Slaytta bir görsel ve en fazla bir öne çıkan sayı bulunur; ayrıntı konuşmacı notuna yazılır.
- Sayılar yalnız şu belgelerden alınır: `docs/report/final-report.md`, `docs/kpi/*.md`, `docs/kpi/performance/side-by-side-2026-12-08/`. Bağımlılık sayıları ise `deps.json`'dan. Sayı içeren her slaytın altında kaynağı yazar.
- Renkler 3B sayfalarla aynı: Moodle turuncu `#F7941D`, Fig turkuaz `#2CC8B4`. Slayt oranı 16:9.
- Sorunlar yalnız 4. slaytta ①–⑤ diye numaralanır. Sonraki slaytlar yalnız numarayla bağlanır, sorunu yeniden anlatmaz.
- Oklar elle çizilmez. Her ok ve çizgi `deps.json`'daki bir kayıttan gelir.
- 3B sayfalar internetsiz çalışan tek HTML dosyası olarak kalır.
- Commit yalnız kullanıcı onay verince yapılır. Bu yüzden görevlerde commit adımı yok, hepsi son görevde toplu.

## Dikkat edilecek noktalar (Review focus)

1. **Sunum başka bilgisayarda ya da internetsiz açılırsa:** slayttaki 3B sayfa bağlantıları göreli yol olmalı ve dosyaya gerçekten varmalı. Videolar dosyanın içine gömülü olmalı, dışarıya bağlantı olmamalı. Bunu Görev 6'daki `test_links_and_media` denetler.
2. **Moodle taramasında yanlış ok çıkması:** yorumlardaki ve metinlerdeki fonksiyon adları ile `->metot(` çağrıları bağlantı sayılmamalı. Bunu Görev 2'deki `test_ignores_comments_strings_and_methods` denetler.
3. **Oklar açıkken katman değiştirmek ya da Esc'e basmak:** sayfa tutarlı kalmalı. Esc odağı kaldırır ama oklar açık kalır. Modül olmayan bir kutu seçilince modül odağı kalkar. Bunu Görev 4'teki `odak ve esc` testi denetler.
4. **Projeksiyonda 1280×720 çözünürlük:** panel ve etiketler taşmamalı. Görev 4'te bu çözünürlükte ekran görüntüsü alınıp gözle kontrol edilir.
5. **`deps.json` boş ya da bozuksa:** sayfa çökmemeli. Bağlantılar düğmesi devre dışı kalmalı ve yanında "veri yok" yazmalı. Bunu Görev 4'teki `veri yoksa düğme kapalı` testi denetler.

---

### Görev 1: 3B sayfaların kaynağını repoya taşı

**Dosyalar:**
- Oluştur: `docs/presentation/mimari/kaynak/` altında `build.py`, `package.json`, `package-lock.json`, `shared/`, `v1/`, `v2/`. Hepsi geçici klasördeki `arch/web/` ve `arch/tools/package*.json` dosyalarından kopyalanır, `node_modules` hariç.
- Oluştur: `docs/presentation/mimari/kaynak/README.md`. Nasıl derleneceğini ve verinin nereden geldiğini anlatan 10 satırlık bir not.
- Değiştir: `.gitignore`. `docs/presentation/mimari/kaynak/node_modules/` eklenir.

**Arayüzler:**
- Üretir: `python build.py v1|v2` komutu çıktıyı `docs/presentation/mimari/` klasörüne yazar. Çıktı yolu `build.py` içinde bu klasöre sabitlenir.
- Üretir: esbuild'e verilen alias `--alias:three=./node_modules/three` olarak değişir.

- [ ] **Adım 1:** Dosyaları kopyala. `build.py` içindeki yolları kaynak klasörüne göre göreli yap.
- [ ] **Adım 2:** `npm ci` çalıştır. Hatasız bitmeli.
- [ ] **Adım 3:** `python build.py v1 && python build.py v2` çalıştır, ardından `git diff --stat docs/presentation/mimari/*.html` ile karşılaştır. Beklenen: iki HTML dosyası öncekiyle aynı (fark yok). Fark çıkarsa esbuild sürümü ya da yol farkı düzeltilir.

### Görev 2: Moodle bağımlılık çıkarıcı

**Dosyalar:**
- Oluştur: `docs/presentation/mimari/kaynak/deps/moodle_deps.py`
- Test: `docs/presentation/mimari/kaynak/deps/test_moodle_deps.py` ve fixture klasörü `deps/fixtures/moodle/`

**Arayüzler:**
- Üretir:
  - `MOODLE_MODULES: dict[str, list[str]]`
  - `table_owner(table: str) -> str | None`
  - `extract_moodle(root: Path, modules: dict[str, list[str]]) -> dict`
  - Dönüş biçimi:
    ```
    {"edges": [{"from", "to", "count", "examples": [str, ≤3]}],
     "tables": {module: {table: count}},
     "core_calls": {module: int}}
    ```
- Modül eşlemesi (yollar Moodle kök klasörüne göre):
  ```python
  MOODLE_MODULES = {
    "identity":   ["auth/", "login/", "user/", "lib/accesslib.php", "lib/authlib.php"],
    "course":     ["course/", "enrol/", "lib/enrollib.php", "lib/modinfolib.php"],
    "advising":   ["availability/", "completion/", "lib/completionlib.php"],
    "assignment": ["mod/assign/"],
    "grading":    ["grade/", "lib/gradelib.php", "lib/grade/"],
    "files":      ["repository/", "lib/filelib.php", "lib/filestorage/"],
  }
  ```
- Tablo sahipliği (önek kuralları, ilk eşleşen kazanır):
  - `assign` → assignment
  - `grade_`, `grading_`, `scale` → grading
  - `course_completion`, `course_modules_completion`, `availability` → advising
  - `user`, `role`, `context`, `capabilities`, `sessions` → identity
  - `course`, `enrol`, `user_enrolments`, `groups` → course
  - `files`, `repository` → files
  - Diğerleri `None` (çekirdek).

- [ ] **Adım 1: Başarısız testleri yaz.** Fixture iki sahte modül içerir: `a/` ve `b/`.
  - `a/lib.php`: `function a_fn() {}` ve `class AThing {}` tanımlar.
  - `b/x.php`: `a_fn();`, `new AThing();` ve `require_once($CFG->dirroot.'/a/lib.php');` satırlarını içerir. Ayrıca `$DB->get_record('assign', ...)` ve `"SELECT * FROM {grade_items}"` var.
  ```python
  def test_counts_function_class_and_require_edges():
      r = extract_moodle(FIX, {"a": ["a/"], "b": ["b/"]})
      assert r["edges"] == [{"from": "b", "to": "a", "count": 3, "examples": ANY}]
  def test_ignores_comments_strings_and_methods():
      # b/y.php: "// a_fn();", "/* new AThing */", "'a_fn()'", "$o->a_fn();"
      r = extract_moodle(FIX, {"a": ["a/"], "b": ["b/y.php"]})
      assert r["edges"] == []
  def test_self_calls_not_edges():
      # a/use.php calls a_fn() → no a→a edge
  def test_tables_from_dml_and_sql():
      assert r["tables"]["b"] == {"assign": 1, "grade_items": 1}
  def test_table_owner():
      assert table_owner("assign_submission") == "assignment"
      assert table_owner("grade_items") == "grading"
      assert table_owner("course_completions") == "advising"
      assert table_owner("user_enrolments") == "course"
      assert table_owner("config") is None
  ```
- [ ] **Adım 2:** `python -m pytest deps/test_moodle_deps.py -q` çalıştır. Beklenen: 5 test FAIL (`ImportError`).
- [ ] **Adım 3: Uygula.**
  - Önce yorumlar ve metin sabitleri boşlukla değiştirilir.
  - Her modülün dosyalarından üst düzey `function` ve `class` adları dizinlenir.
  - Başka bir modülün dosyasında şunlar sayılır: `(?<![>:$\w])name\s*\(` biçiminde fonksiyon çağrıları, `new|extends|instanceof|::` ile kullanılan sınıf adları, ve `require|include` ile o modülün yoluna yapılan başvurular.
  - Tablo adları `\$DB->\w+\(\s*'(\w+)'` ve `\{(\w+)\}` desenlerinden toplanır.
  - Hiçbir modüle ait olmayan dosyalarda tanımlı fonksiyonlara yapılan çağrılar `core_calls`'a sayılır.
- [ ] **Adım 4:** Testleri tekrar çalıştır. Beklenen: 5 passed.
- [ ] **Adım 5: Gerçek Moodle'da çalıştır.** Önce `git clone --depth 1 -b v5.3.1 https://github.com/moodle/moodle.git` ile Moodle'ı geçici klasöre indir. Sonra `python -c "…extract_moodle(…)"` ile özet yazdır. Beklenen:
  - 6 modül arasında en az bir kenar var.
  - Her modülün `tables` sözlüğü boş değil.
  - Örnek çağrılar elle bakıldığında gerçek çağrı. En az 5 tanesi kaynakta açılıp doğrulanır.

### Görev 3: Fig bağımlılıkları ve `deps.json`

**Dosyalar:**
- Oluştur: `docs/presentation/mimari/kaynak/deps/fig_deps.py`
- Oluştur: `docs/presentation/mimari/kaynak/deps/build_deps.py`
- Test: `docs/presentation/mimari/kaynak/deps/test_fig_deps.py`
- Oluştur (çıktı): `docs/presentation/mimari/kaynak/v1/deps.json`

**Arayüzler:**
- Tüketir: Görev 2'deki `extract_moodle` ve `MOODLE_MODULES`, `v2/modulith.json` (7 modül, 15 bağlantı).
- Üretir:
  - `FIG_PREFIX = {"identity": "idn_", "course": "crs_", "advising": "adv_", "assignment": "asg_", "grading": "grd_", "files": "fil_", "planning": "pln_"}`
  - `extract_fig(java_root: Path, modulith: dict) -> dict`. Moodle ile aynı biçimi döndürür; `examples` alanında, bağlanan modülün `api` paketinden kullanılan sınıf adları bulunur.
  - `deps.json`:
    ```
    {"moodle": {...}, "fig": {...},
     "meta": {"moodle_ref": "v5.3.1", "fig_ref": "<git sha>", "generated": "<tarih>",
              "method": "<metin>"}}
    ```
- Komut: `python deps/build_deps.py --moodle <yol> --backend backend/src/main/java --out v1/deps.json`

- [ ] **Adım 1: Başarısız testleri yaz.**
  ```python
  def test_edges_from_modulith():
      r = extract_fig(JAVA, MODULITH)
      assert len(r["edges"]) == 15
      assert {"from": "assignment", "to": "files"} <= keys(r["edges"])
  def test_every_module_uses_only_its_own_tables():
      r = extract_fig(JAVA, MODULITH)
      for m, tables in r["tables"].items():
          assert tables and all(t.startswith(FIG_PREFIX[m]) for t in tables), m
  def test_examples_are_api_classes():
      e = edge(r, "assignment", "course")
      assert e["examples"] and all(x[0].isupper() for x in e["examples"])
  ```
  Testler gerçek `backend/src/main/java` üzerinde çalışır. İkinci test, tasarım belgesindeki "her modül yalnız kendi tablolarını kullanır" iddiasını doğrudan kontrol eder. Test düşerse iddia yanlış demektir: bu durumda belge ve sayfa metni düzeltilir, test değiştirilmez.
- [ ] **Adım 2:** `python -m pytest deps/test_fig_deps.py -q` çalıştır. Beklenen: FAIL (`ImportError`).
- [ ] **Adım 3: Uygula.**
  - Tablolar: her modülün `internal/` paketindeki Java dosyalarında `(FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)` deseni aranır.
  - Örnekler: `import com.figlms.<hedef>.api.<Sınıf>` satırlarından toplanır.
- [ ] **Adım 4:** Testleri tekrar çalıştır. Beklenen: 3 passed. Ardından `build_deps.py` çalıştırılır ve `v1/deps.json` yazılır.

### Görev 4: Katman sayfasına bağlantılar

**Dosyalar:**
- Oluştur: `docs/presentation/mimari/kaynak/v1/deps-view.js`
- Değiştir: `v1/main.js`, `v1/style.css`, `v1/data.js`. `data.js`'e Görev 2'deki modül eşlemesini anlatan kısa bir "yöntem" metni, `SUMMARY` içine eklenir.
- Test: `docs/presentation/mimari/kaynak/test/deps.spec.ts` ve `playwright.config.ts`. `@playwright/test` geliştirme bağımlılığı olarak eklenir. Test, derlenmiş `../mimari-1-katmanlar.html` dosyasını `file://` ile açar.

**Arayüzler:**
- Tüketir: `v1/deps.json` (Görev 3), `main.js` içindeki `keyMesh[key] = { mesh, side, layer }`, mevcut `selectBlock(key)` ve `renderBlock()`.
- Blok anahtarı eşlemesi:
  - Moodle: `m-identity`, `m-course`, `m-advising`, `m-assignment`, `m-grading`, `m-files`
  - Fig: `f-identity`, `f-course`, `f-advising`, `f-assignment`, `f-grading`, `f-files`
  - Fig'in planning modülü için mevcut anahtar `m-planning`. Bu anahtar aynen kullanılır, yeniden adlandırılmaz.
  - Tablolar: Moodle'da `b-mdl`, Fig'de `b-figdb`.
- Üretir:
  - `createDepsView(scene: THREE.Scene, keyMesh: object, deps: object) -> { setVisible(on: boolean), focus(key: string|null), update(dt: number), counts(): {moodle: number, fig: number} }`
  - Hata ayıklama için `window.__deps = { counts, visible: () => boolean }`.
  - Panelde `renderModuleDeps(key) -> string` HTML'i üretir. Bölümleri: "Kimi çağırıyor", "Kim onu çağırıyor", "Kullandığı tablolar". Her satırda sayı ve en çok 3 örnek bulunur.

- [ ] **Adım 1: Başarısız testleri yaz.**
  ```ts
  test('açılışta oklar kapalı', ...)          // __deps.visible() === false
  test('Bağlantılar düğmesi okları açar', ...) // click → counts().fig === 15, counts().moodle === deps.moodle.edges.length
  test('modüle tıklayınca panel', ...)        // selectBlock('f-assignment') → panel has 'Kimi çağırıyor', 'course', 'files'; 'Kullandığı tablolar' has 'asg_'
  test('odak ve esc', ...)                    // focus f-assignment, Esc → panel back to layer, __deps.visible() still true
  test('veri yoksa düğme kapalı', ...)         // page built with empty deps → button disabled, text 'veri yok', no pageerror
  test('sayfa hatası yok', ...)                // collects pageerror across all above
  ```
  "Veri yoksa" testi için `build.py`'ye `--deps <yol>` seçeneği eklenir ve test boş bir `{}` ile ayrı bir derleme kullanır.
- [ ] **Adım 2:** `npx playwright test` çalıştır. Beklenen: testler FAIL.
- [ ] **Adım 3: Uygula.**
  - **Yatay oklar:** uygulama katmanındaki iki blok arasında `QuadraticBezierCurve3` + `TubeGeometry` ile çizilir, ucuna koni şeklinde ok başı konur. Kalınlık `0.02 + 0.06 * count / maxCount`.
  - **Dikey çizgiler:** modül bloğundan tablo bloğuna düz tüp çizilir. Moodle'da kendi tablolarına giden çizgi turuncu, başka modüllerin tablolarına giden çizgi kırmızı ve kesikli olur. Fig'de turkuazdır.
  - **Düğme:** bağlantı düğmesi mevcut sekme çubuğunun sağına eklenir.
  - **Odak:** `focus(key)` bağlanmayan okları `0.1` opaklığa düşürür.
  - **Panel:** `renderBlock()` modül anahtarlarında, teknoloji kartının altına `renderModuleDeps` çıktısını ekler.
- [ ] **Adım 4:** Testleri tekrar çalıştır. Beklenen: 6 passed.
- [ ] **Adım 5: Gözle kontrol.** 1920×1080 ve 1280×720 çözünürlükte iki ekran görüntüsü al: oklar açık ve `f-assignment` seçili. Beklenen:
  - Panel ve etiketler taşmıyor.
  - Moodle tarafı Fig tarafından belirgin biçimde daha yoğun görünüyor.

### Görev 5: Slayt görselleri

**Dosyalar:**
- Oluştur: `docs/presentation/final/chart.py` ve testi `docs/presentation/final/test_chart.py`
- Oluştur: `docs/presentation/final/shots.spec.ts`. Görev 4'teki Playwright yapılandırması kullanılır.
- Oluştur (çıktı):
  - `docs/presentation/final/img/perf.png`
  - `img/sehir.png`
  - `img/katman.png`
  - `img/katman-baglanti.png`

**Arayüzler:**
- Üretir: `parse_perf(md: str) -> list[tuple[str, float, float]]` → `(kpi, moodle_p95, fig_p95)`. Veri `docs/kpi/performance.md` içindeki "New system and Moodle on the same machine" tablosundan okunur.
- Üretir: `render_perf(rows, out: Path) -> None`. Yatay çubuk grafik çizer: Moodle turuncu, Fig turkuaz, değerler çubukların üstünde.

- [ ] **Adım 1: Başarısız test yaz.**
  ```python
  def test_parse_perf():
      rows = parse_perf(Path("docs/kpi/performance.md").read_text("utf-8"))
      assert ("PERF-01", 240.8, 99.9) in rows
      assert ("PERF-02", 112.0, 13.7) in rows
      assert len(rows) == 6
  ```
- [ ] **Adım 2:** Testi çalıştır. Beklenen: FAIL.
- [ ] **Adım 3:** `parse_perf` ve `render_perf`'i uygula. Ardından `python chart.py` ile `img/perf.png` dosyasını üret.
- [ ] **Adım 4:** Testi tekrar çalıştır. Beklenen: PASS. `perf.png` açılıp gözle kontrol edilir.
- [ ] **Adım 5:** `npx playwright test shots.spec.ts` ile 1920×1080 çözünürlükte üç ekran görüntüsü al:
  - Şehir genel görünümü.
  - Katmanlar, uygulama katmanı seçili.
  - Bağlantılar açık ve `f-assignment` seçili.

### Görev 6: Sunum dosyası

**Dosyalar:**
- Oluştur: `docs/presentation/final/slides.py`. Yalnız içerik bulunur, düzen yoktur.
- Oluştur: `docs/presentation/final/build_deck.py`
- Test: `docs/presentation/final/test_deck.py`
- Oluştur (çıktı): `docs/presentation/final/fig-lms-final-sunum.pptx`

**Arayüzler:**
- Tüketir: Görev 5'teki `img/*.png` dosyaları, `docs/presentation/videolar-1080p/2-derse-kayit.mp4`, Görev 3'teki `deps.json` (slayt 8'deki ok sayıları buradan gelir).
- Üretir: `SLIDES: list[dict]`. Her eleman şu alanları içerir:
  ```
  {"no", "section": "Giriş|Sorun|Çözüm|Kanıt|Kapanış", "title", "body": list[str],
   "people": list[str], "image": str|None, "video": str|None, "link": str|None,
   "sources": list[str], "notes": str}
  ```
- Üretir: `build(slides, out: Path) -> None`

**İçerik:** `title`, `section` ve `people` değerleri tasarım belgesinin 5.1 tablosundan birebir alınır. Ayrıca:
- Slayt 3: `link="../mimari/mimari-2-kod-sehri.html"`, `image="img/sehir.png"`.
- Slayt 8: `link="../mimari/mimari-1-katmanlar.html"`, `image="img/katman-baglanti.png"`.
- Slayt 13: `video="../videolar-1080p/2-derse-kayit.mp4"`, `image="img/perf.png"`.

Her slaytın `notes` alanı 60–150 kelimelik bir konuşma metnidir; slaytta yazmayan %30'luk kısım buraya girer.

- [ ] **Adım 0:** `python -m pip install python-pptx` çalıştır. Ardından mevcut test sunumunun (`eski-yeni-moodle-test-karsilastirmasi.pptx`) tema yazı tiplerini oku; yeni sunum aynı yazı tiplerini kullanacak.
- [ ] **Adım 1: Başarısız testleri yaz.**
  ```python
  def test_fifteen_slides_with_spec_titles():
      prs = Presentation(OUT); assert len(prs.slides) == 15
      assert [title(s) for s in prs.slides] == [s["title"] for s in SLIDES]
  def test_notes_and_section_on_every_slide():
      for s in prs.slides: assert 60 <= words(notes(s)) <= 150 and section_label(s)
  def test_sources_on_number_slides():
      for d in SLIDES[2:14]: assert d["sources"]
  def test_problem_numbers_only_defined_once():
      # ①–⑤ appear with a description only on slide 4; elsewhere only the symbol plus "çözüldü"
  def test_links_and_media():
      # slides 3 and 8: hyperlink is relative and resolves to an existing file
      # slide 13: movie part embedded in the package (no external relationship)
  ```
- [ ] **Adım 2:** `python -m pytest docs/presentation/final/test_deck.py -q` çalıştır. Beklenen: FAIL.
- [ ] **Adım 3:** `slides.py` içeriğini yaz ve `build_deck.py`'yi uygula. Her slaytta şunlar bulunur:
  - Üstte bölüm etiketi.
  - Başlık.
  - Gövde (en fazla 4 satır).
  - Sağ altta kişi etiketleri.
  - Altta kaynak satırı.
- [ ] **Adım 4:** Testleri tekrar çalıştır. Beklenen: 5 passed.

### Görev 7: PDF, gözle kontrol ve teslim

**Dosyalar:**
- Değiştir: `build_deck.py`. `--pdf` seçeneği eklenir; PowerPoint COM ile `SaveAs(..., 32)` kullanır.
- Oluştur (çıktı): `docs/presentation/final/fig-lms-final-sunum.pdf`

- [ ] **Adım 1:** `python build_deck.py --pdf` çalıştır. Beklenen: 15 sayfalık bir PDF.
- [ ] **Adım 2: Gözle kontrol.** Her slaytın görüntüsünü PDF'ten çıkar ve tek tek bak. Kontrol listesi:
  - Taşan metin yok.
  - Başlıklar tek başına okunduğunda anlaşılıyor.
  - Aynı bilgi iki slaytta yok.
  - Kişi etiketleri doğru.
- [ ] **Adım 3:** Bütün testleri bir arada çalıştır: `pytest docs/presentation/mimari/kaynak/deps docs/presentation/final -q` ve `npx playwright test`. Beklenen: hepsi geçer.
- [ ] **Adım 4: Teslim.** Sunumu, PDF'i ve güncellenmiş katman sayfasını kullanıcıya gönder. Commit için onay iste. Onay gelirse:
  - Yeni bir dal aç: `docs/final-presentation`.
  - Yalnız bu planın dosyalarını ekle: `docs/presentation/final/`, `docs/presentation/mimari/`, `docs/superpowers/`, `.gitignore`.
  - Commit et.
