"""Builds the final presentation package: one folder and two zips to send to the team.

    python docs/presentation/paket.py

Output (all git-ignored, rebuilt every time):
    docs/presentation/fig-lms-final-sunum/          the folder itself
    docs/presentation/fig-lms-final-sunum.zip       everything, with the six 1080p videos (~180 MB)
    docs/presentation/fig-lms-final-sunum-videosuz.zip   the same without 2-videolar (fits in an e-mail)
"""
import shutil
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
NAME = 'fig-lms-final-sunum'
OUT = HERE / NAME

# folder in the package -> files from docs/presentation. The deck links to the three 3D pages by file name,
# so they stay in the same folder as the pptx.
CONTENT = {
    '1-sunum-ve-mimari': ['final/fig-lms-final-sunum.pptx', 'final/fig-lms-final-sunum.pdf',
                          'final/mimari-1-katmanlar.html', 'final/mimari-2-kod-sehri.html',
                          'final/mimari-3-backend-graf.html'],
    '2-videolar': sorted(str(p.relative_to(HERE)) for p in (HERE / 'videolar-1080p').glob('*.mp4')),
    '3-canli-demo': ['demo-notlari/gorsel-rehber.html', 'demo-notlari/demo-rehberi-akis-2-ve-5.txt',
                     'demo-notlari/demo-baslat.cmd', 'demo-notlari/demo-baslat.ps1', 'demo-notlari/sifirla.sh',
                     'demo-notlari/sifirla-moodle.php', 'demo-notlari/sifirla-fig.sql'],
}

README = """FIG LMS - FİNAL SUNUMU PAKETİ
=============================

1-sunum-ve-mimari/
    fig-lms-final-sunum.pptx    asıl sunum (15 slayt; 10. ve 13. slayttaki iki video dosyanın içinde)
    fig-lms-final-sunum.pdf     aynı slaytlar, videosuz
    mimari-1-katmanlar.html     3B: eski ve yeni mimari katman katman (7. slayttaki düğme açar)
    mimari-2-kod-sehri.html     3B: iki kod tabanı şehir olarak (3. slayt)
    mimari-3-backend-graf.html  3B: backend bağımlılık grafı (8. slayt)
    Bu beş dosya aynı klasörde kalmalı: slayttaki düğmeler 3B sayfaları dosya adıyla açar.
    3B sayfalar internetsiz açılır: çift tıkla, tarayıcıda açılır.

2-videolar/          (yalnız videolu zip'te)
    Altı akışın eski ve yeni sistemde yan yana 1080p kayıtları:
    1 giriş, 2 derse kayıt, 3 not görüntüleme, 4 ödev ekleme ve teslim, 5 ön koşul kontrolü, 6 çalışma planı.

3-canli-demo/
    gorsel-rehber.html          Akış 2 (derse kayıt) ve Akış 5 (ön koşul) adım adım, işaretli ekran
                                görüntüleriyle: nereye tıklanır, ne gösterilir, ne söylenir.
    demo-rehberi-akis-2-ve-5.txt  aynısı metin olarak, sorular ve iki sistemin özellikleriyle.
    demo-baslat.cmd ve diğerleri  canlı demoyu tek tıkla hazırlar. ANCAK repo içinden çalışır, bu
                                pakettekiler yalnız kopya. Canlı demo için:
                                  1. Docker Desktop, Git for Windows ve Chrome kurulu olsun.
                                  2. Repoyu çek ve dala geç:  git fetch  ve  git switch docs/final-presentation
                                  3. docs\\presentation\\demo-notlari\\demo-baslat.cmd dosyasına çift tıkla.
                                     (İlk sefer iki sistemi kurar: ~10 dakika, internet gerekir.)

Bu paketin her şeyi GitHub'da da var (dal: docs/final-presentation). Paketi yeniden üretmek için:
    python docs/presentation/paket.py
"""


def build() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    for folder, files in CONTENT.items():
        (OUT / folder).mkdir(parents=True)
        for f in files:
            shutil.copy2(HERE / f, OUT / folder / Path(f).name)
    (OUT / 'BENIOKU.txt').write_text(README, encoding='utf-8-sig', newline='\r\n')
    for zname, skip in ((f'{NAME}.zip', None), (f'{NAME}-videosuz.zip', '2-videolar')):
        with zipfile.ZipFile(HERE / zname, 'w', zipfile.ZIP_DEFLATED) as z:
            for p in sorted(OUT.rglob('*')):
                rel = p.relative_to(HERE)
                if p.is_file() and not (skip and rel.parts[1] == skip):
                    # videos and the pptx are already compressed: storing them is as small and much faster
                    stored = p.suffix in ('.mp4', '.pptx', '.jpg', '.png')
                    z.write(p, rel.as_posix(), zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED)
        print(f'{zname}: {(HERE / zname).stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    build()
