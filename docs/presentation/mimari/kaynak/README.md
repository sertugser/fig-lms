# 3B mimari sayfalarının kaynağı

Bu klasör üç sayfayı üretir ve sunumun yanına, `docs/presentation/final/` klasörüne yazar: `mimari-1-katmanlar.html`, `mimari-2-kod-sehri.html` ve `mimari-3-backend-graf.html`. Üçü de internetsiz açılan tek dosyadır; sunumdaki düğmeler onları dosya adıyla açar.

```bash
cd docs/presentation/mimari/kaynak
npm ci                      # three.js ve esbuild
python build.py             # üçünü birden; ya da: python build.py v3
```

Yazı tipleri `frontend/node_modules/@fontsource-variable` klasöründen alınır, bu yüzden önce `frontend/` içinde de `npm ci` çalışmış olmalı.

| Dosya | İçerik | Nereden geldi |
|---|---|---|
| `v1/data.js`, `v1/tech.js` | Katmanlar, teknoloji kartları, istek akışları | Kod ve `docs/` belgeleri, elle yazıldı, her kartta kaynak dosya yazar |
| `v3/graph.json` | Backend grafı: dört ekranın isteği, entry point → business logic → data access → tablolar | `deps/build_graph.py` (Moodle `v5.3.1` kaynağı, `backend/src/main/java` ve `v2/trace.json`) |
| `v2/city.json` | Kod şehri (dosya başına satır ve karmaşıklık) | CodeCharta `ccsh unifiedparser`, Moodle `v5.3.1` ve Fig |
| `v2/modulith.json` | Fig modülleri ve bağımlılıkları | Spring Modulith `Documenter` |
| `v2/trace.json` | İstek izi (istek, bayt, SQL sayıları) | Çalışan iki sistemde ölçüldü, 2026-12-14 |
