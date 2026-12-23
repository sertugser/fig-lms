"""Build the general method deck: python build_deck.py [--pdf]  →  yz-ile-modernizasyon-yontemi.pptx (and .pdf)

The deck explains the method through the skill in .claude/skills/legacy-modernization. It never names the
system that was modernized. Teal is Claude and the method, amber is always a person deciding.
Sources and talking points are in the speaker notes.
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

from notes import NOTES

HERE = Path(__file__).resolve().parent
OUT = HERE / "yz-ile-modernizasyon-yontemi.pptx"

INK, MUTED, FAINT, LINE, WHITE = "0F172A", "475569", "94A3B8", "CBD5E1", "FFFFFF"
TEAL, AMBER, RED = "0F766E", "B45309", "B91C1C"
TEAL_L, AMBER_L = "2CC8B4", "F7941D"          # on dark
FONT, MONO, SYM = "Calibri", "Consolas", "Segoe UI Symbol"
SW, SH, M = 13.333, 7.5, 0.7
W = SW - 2 * M
L, C, R = PP_ALIGN.LEFT, PP_ALIGN.CENTER, PP_ALIGN.RIGHT

STEPS = ["Kapsam", "Analiz", "Mimari", "Geliştirme", "Veri taşıma", "Doğrulama", "Kalite", "Geçiş"]
GATES = {1: "Kapsam", 2: "Kurallar", 3: "Mimari", 8: "Canlıya geçiş"}   # step the gate follows


def rgb(h):
    return RGBColor.from_string(h)


def text(s, x, y, w, h, paras, size=18, color=INK, bold=False, align=L, anchor=MSO_ANCHOR.TOP, font=FONT,
         space=0.3, name=None):
    """paras: a string, or a list of paragraphs; a paragraph is a string or a list of (text, options)."""
    b = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        b.name = name
    tf = b.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    for i, para in enumerate(paras if isinstance(paras, list) else [paras]):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        if i:
            p.space_before = Pt(size * space)
        for t, o in ([(para, {})] if isinstance(para, str) else para):
            for part in re.split("([✓✗])", t):
                if part:
                    r = p.add_run()
                    r.text = part
                    r.font.name = SYM if part in "✓✗" else o.get("font", font)
                    r.font.size = Pt(o.get("size", size))
                    r.font.bold = o.get("bold", bold)
                    r.font.color.rgb = rgb(o.get("color", color))
    return b


def line(s, x1, y1, x2, y2, color=LINE, width=1.25, arrow=False, dash=False):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color)
    c.line.width = Pt(width)
    ln = c.line._get_or_add_ln()
    c._element.spPr.append(ln.makeelement(qn("a:effectLst"), {}))     # no theme shadow
    if dash:
        ln.append(ln.makeelement(qn("a:prstDash"), {"val": "dash"}))
    if arrow:
        ln.append(ln.makeelement(qn("a:tailEnd"), {"type": "triangle", "w": "med", "len": "med"}))
    return c


def mark(s, kind, cx, cy, d, fill=None, label="", color=WHITE, size=14, stroke=None):
    sh = s.shapes.add_shape(kind, Inches(cx - d / 2), Inches(cy - d / 2), Inches(d), Inches(d))
    sh.shadow.inherit = False
    sh.fill.solid()
    sh.fill.fore_color.rgb = rgb(fill or WHITE)
    if stroke:
        sh.line.color.rgb = rgb(stroke)
        sh.line.width = Pt(1.5)
    else:
        sh.line.fill.background()
    tf = sh.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.word_wrap = False
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    if label:
        p = tf.paragraphs[0]
        p.alignment = C
        r = p.add_run()
        r.text = label
        r.font.name, r.font.size, r.font.bold = FONT, Pt(size), True
        r.font.color.rgb = rgb(color)
    return sh


def dot(s, cx, cy, d, **k):
    return mark(s, MSO_SHAPE.OVAL, cx, cy, d, **k)


def diamond(s, cx, cy, d, **k):
    return mark(s, MSO_SHAPE.DIAMOND, cx, cy, d, **k)


def new(prs, title, active=(), dark=False):
    s = prs.slides.add_slide(prs.slide_layouts[5])         # "Title Only": the title is a real placeholder
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(INK if dark else WHITE)
    t = s.shapes.title
    t.left, t.top, t.width, t.height = Inches(M), Inches(0.75), Inches(W), Inches(0.75)
    tf = t.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.TOP
    p = tf.paragraphs[0]
    p.alignment = L
    r = p.add_run()
    r.text = title
    r.font.name, r.font.size, r.font.bold = FONT, Pt(32), True
    r.font.color.rgb = rgb(WHITE if dark else INK)
    if active:
        track(s, active)
    n = len(prs.slides)
    if not dark:
        text(s, SW - M - 0.6, 7.05, 0.6, 0.25, str(n), size=11, color=FAINT, align=R)
    s.notes_slide.notes_text_frame.text = NOTES[n]
    return s


def track(s, active):
    """The eight steps as a thin line on top; the steps this slide is about are filled."""
    x0, dx, y = M + 0.08, 0.36, 0.42
    line(s, x0, y, x0 + 7 * dx, y)
    for i in range(1, 9):
        on = i in active
        dot(s, x0 + (i - 1) * dx, y, 0.17 if on else 0.11, fill=TEAL if on else LINE)
    text(s, x0 + 7 * dx + 0.25, y - 0.13, 6, 0.28, " · ".join(f"S{i} {STEPS[i - 1]}" for i in active), size=12,
         color=TEAL, bold=True)


# --- slides ----------------------------------------------------------------------------------------

def s1(prs):
    s = new(prs, "Yapay zekâ ile modernizasyonu tekrarlanabilir bir yönteme çevirdik", dark=True)
    t = s.shapes.title
    t.top, t.width, t.height = Inches(1.0), Inches(10.6), Inches(1.6)
    t.text_frame.paragraphs[0].runs[0].font.size = Pt(44)
    text(s, M, 2.75, 10, 0.4, "Sekiz adım, dört karar kapısı ve bir Claude skill'i", size=22, color="CBD5E1")
    text(s, M, 4.25, W, 2, [
        [("> ", {"color": FAINT}), ("Bu sistemi yeni mimariye taşı, kurallar aynı kalsın. Demo yarın sabah.", {"color": WHITE})],
        [("● ", {"color": TEAL_L}), ("Yeni kod henüz yazılmadı. ", {"color": TEAL_L}),
         ("Önce 9 kural için kararınız gerekiyor.", {"color": AMBER_L})],
    ], size=20, font=MONO, space=0.8)
    text(s, M, 6.75, W, 0.3, "Sertug · Hasan · Efekan · Sercan · Oğuz", size=14, color=FAINT)


def s2(prs):
    s = new(prs, "Kodu yazdırmak kolay, davranışın aynı kaldığını göstermek zor")
    text(s, M, 1.75, W, 0.4, "Borcu tam 5,00 olan okur bir kitap daha almak istiyor", size=20, color=MUTED, align=C)
    for x, head, code, op, result, col in (
            (M, "Eski sistem", "borç ", ">", "Kitabı alır", INK), (SW / 2 + 0.3, "Yeni sistem", "borç ", ">=", "Reddedilir", RED)):
        w = SW / 2 - M - 0.3
        cx = x + w / 2
        line(s, SW / 2, 2.2, cx, 2.75, color=FAINT, arrow=True)
        text(s, x, 2.9, w, 0.35, head, size=16, color=MUTED, align=C)
        text(s, x, 3.3, w, 0.9, [[("if ", {"color": FAINT}), (code, {}), (op, {"color": col, "bold": True}), (" 5.00", {})]],
             size=36, font=MONO, align=C)
        line(s, cx, 4.25, cx, 4.75, color=FAINT, arrow=True)
        text(s, x, 4.85, w, 0.7, result, size=32, bold=True, color=col, align=C)
    text(s, M, 6.15, W, 0.45, "Program çökmez, hata vermez. Kimse özellikle bakmazsa fark aylar sonra çıkar.",
         size=20, align=C)


def s3(prs):
    s = new(prs, "Skill, yöntemi Claude'un uyduğu kurallara çeviriyor")
    rows = [("legacy-modernization/", None, 0), ("SKILL.md", "Ne zaman devreye girer, nerede durur, neyi iddia edebilir", 1),
            ("references/", None, 1), ("steps.md", "Sekiz adım: girdi, iş, çıktı, bitiş kriteri", 2),
            ("golden-master.md", "Eski ve yeni sistemi karşılaştırma tarifi", 2),
            ("checklists.md", "Her adımın karar ve kontrol listesi", 2),
            ("pitfalls.md", "Pilotta düştüğümüz hatalar ve onlardan çıkan kurallar", 2),
            ("templates/", "Sekiz şablon: kural satırı, KPI, ADR, veri eşlemesi, geçiş planı…", 1)]
    y = 1.85
    for name, what, depth in rows:
        folder = name.endswith("/")
        text(s, M + depth * 0.4, y, 4.2, 0.4, name, size=20, font=MONO, bold=folder or name == "SKILL.md",
             color=TEAL if name == "SKILL.md" else INK)
        if what:
            line(s, 4.75, y + 0.2, 5.25, y + 0.2, color=LINE)
            text(s, 5.4, y, SW - M - 5.4, 0.4, what, size=20, color=INK if name == "SKILL.md" else MUTED)
        y += 0.52
    text(s, M, 6.3, W, 0.4, "Claude ayrıntı dosyalarını yalnız gerektiğinde açar. Klasörü kopyalayan ekip kendi sisteminde kullanır.",
         size=18, color=TEAL, bold=True)


def s4(prs):
    s = new(prs, "Sekiz adım var, dört yerde insan karar veriyor")
    x0, dx, y = 1.35, 1.42, 3.75
    outs = ["scope.md", "rules.md\nkpis.md", "adr/", "kod, test\nai-log.md", "migration.md", "golden-master/", "kpis.md", "cutover.md"]
    line(s, x0, y, x0 + 7 * dx + 0.72, y, color=FAINT, width=2)
    for i in range(8):
        x = x0 + i * dx
        dot(s, x, y, 0.62, fill=TEAL, label=f"S{i + 1}", size=16)
        text(s, x - dx / 2, y + 0.5, dx, 0.35, STEPS[i], size=17, bold=True, align=C)
        text(s, x - dx / 2, y + 0.9, dx, 0.6, outs[i].split("\n"), size=12, font=MONO, color=MUTED, align=C, space=0.1)
    for step, label in GATES.items():
        x = x0 + (step - 1) * dx + (dx / 2 if step < 8 else 0.72)
        diamond(s, x, y, 0.38, fill=AMBER)
        line(s, x, y - 0.25, x, y - 0.95, color=AMBER)
        text(s, x - 0.8, y - 1.32, 1.6, 0.35, label, size=16, bold=True, color=AMBER, align=C)
    a, b, yl = x0 + 3 * dx, x0 + 5 * dx, y - 0.62
    line(s, a, yl, b, yl, color=TEAL)
    line(s, b, yl, b, y - 0.38, color=TEAL)
    line(s, a, yl, a, y - 0.36, color=TEAL, arrow=True)
    text(s, a, yl - 0.36, b - a, 0.3, "her dilim için tekrar", size=14, color=TEAL, align=C)
    dot(s, M + 0.15, 6.2, 0.26, fill=TEAL)
    text(s, M + 0.42, 6.03, 5.2, 0.4, "Claude hazırlar, belgesini bırakır", size=18)
    diamond(s, 6.95, 6.2, 0.3, fill=AMBER)
    text(s, 7.22, 6.03, 5.4, 0.4, "Claude durur, insan karar verir", size=18)


def s5(prs):
    s = new(prs, "Çalışan eski sistem, şartnamenin kendisi", active=(2,))
    rows = [("Belge", "“Süreyi yalnız kitabı alan uzatabilir”", INK), ("Kod", "Kimin uzattığına hiç bakmıyor", INK),
            ("Çalışan sistem", "Ben, Ada'nın süresini uzattı: kabul edildi", RED),
            ("Kural listesi", "REQ-RENEW-04 · öneri: hata düzeltmesi", TEAL), ("İnsan", "Karar: düzeltilsin, başkası uzatamasın", AMBER)]
    x, y, dy = M + 0.15, 2.15, 0.88
    line(s, x, y, x, y + 4 * dy, color=LINE, width=2)
    for i, (who, what, col) in enumerate(rows):
        yy = y + i * dy
        (diamond if who == "İnsan" else dot)(s, x, yy, 0.34 if who == "İnsan" else 0.24, fill=FAINT if col == INK else col)
        text(s, x + 0.4, yy - 0.36, 6.3, 0.72, [[(who, {"size": 14, "color": MUTED})], [(what, {"color": col, "bold": col != INK})]],
             size=20, space=0)
    x = 8.35
    text(s, x, 1.85, 4.3, 0.35, "Her kural dört türden birini alır", size=16, color=MUTED)
    for i, (k, v) in enumerate((("Korunan", "iki sistem aynı cevabı vermeli"), ("Hata düzeltmesi", "bilerek farklı, farkı gösterilir"),
                                ("Yeni", "eskide yok, kendi kabul testi var"), ("Bırakılan", "kapsam dışı listesine yazılır"))):
        text(s, x, 2.45 + i * 0.95, 4.3, 0.8, [[(k, {"bold": True, "size": 20})], [(v, {"color": MUTED})]], size=17, space=0.05)


def s6(prs):
    s = new(prs, "Golden master: aynı girdi, aynı cevap", active=(6,))
    ym, yo, yn = 3.0, 2.35, 3.65
    text(s, M, ym - 0.35, 2.0, 0.7, ["Aynı girdi,", "aynı veri"], size=20, bold=True, space=0, anchor=MSO_ANCHOR.MIDDLE)
    for y, label, col in ((yo, "Çalışan eski sistem", MUTED), (yn, "Yeni sistem", TEAL)):
        line(s, 2.35, ym, 3.35, y, color=FAINT, arrow=True)
        text(s, 3.5, y - 0.2, 2.6, 0.4, label, size=20, bold=True, color=col)
        line(s, 6.05, y, 7.0, ym + (-0.12 if y < ym else 0.12), color=FAINT, arrow=True)
    text(s, 7.15, ym - 0.45, 2.2, 0.9, [[("Normalleştir", {"bold": True, "size": 20})], [("id ve saat atılır", {"color": MUTED})]], size=16,
         space=0, anchor=MSO_ANCHOR.MIDDLE)
    line(s, 9.1, ym, 9.75, ym, color=FAINT, arrow=True)
    text(s, 9.9, ym - 0.65, 2.8, 1.3, [[("Karşılaştır", {"bold": True, "size": 20})],
         [("cevap, veri değişikliği, erişim kararı", {"color": MUTED})]], size=16, space=0, anchor=MSO_ANCHOR.MIDDLE)
    line(s, M, 4.55, SW - M, 4.55)
    text(s, M, 4.75, 2.6, 1.2, "197", size=72, bold=True, color=TEAL)
    text(s, M, 5.95, 3.4, 0.7, "senaryoda iki sistem aynı cevabı verdi", size=17, color=MUTED)
    text(s, 4.75, 4.75, 1.5, 1.2, "2", size=72, bold=True, color=AMBER)
    text(s, 4.75, 5.95, 3.2, 0.7, "senaryoda bilerek farklı: düzeltilen hatalar", size=17, color=MUTED)
    text(s, 8.8, 4.95, 3.9, 1.7, [[("Her kural için dört senaryo", {"bold": True, "size": 18})], "normal, sınır, geçersiz, yetkisiz",
         [("Eski cevaplar kaydedilir: eski sistem kapandıktan sonra da test çalışır", {"color": MUTED})]], size=17)


def s7(prs):
    s = new(prs, "Yapay zekânın çıktısı bir taslak, kabul eden insan", active=(4, 5, 6))
    nodes = [("Kural satırları", "ne isteniyor", TEAL), ("Karşılaştırma", "önce test, kırmızı", TEAL), ("Kod", "Claude yazar", TEAL),
             ("İnceleme", "yazandan başka biri", AMBER), ("AI log", "süre ve bulunan hata", TEAL)]
    x0, dx, y = 1.75, 2.46, 2.6
    for i, (a, b, col) in enumerate(nodes):
        x = x0 + i * dx
        if i < 4:
            line(s, x + 0.32, y, x + dx - 0.32, y, color=FAINT, arrow=True)
        (diamond if col == AMBER else dot)(s, x, y, 0.46 if col == AMBER else 0.36, fill=col)
        text(s, x - dx / 2, y + 0.38, dx, 0.8, [[(a, {"bold": True, "size": 20, "color": col if col == AMBER else INK})], [(b, {"color": MUTED})]],
             size=16, align=C, space=0)
    a, b, yl = x0 + 2 * dx, x0 + 3 * dx, y - 0.6
    line(s, b, y - 0.26, b, yl, color=AMBER)
    line(s, b, yl, a, yl, color=AMBER)
    line(s, a, yl, a, y - 0.22, color=AMBER, arrow=True)
    text(s, a, yl - 0.32, dx, 0.3, "hata varsa geri", size=14, color=AMBER, align=C)
    line(s, M, 4.2, SW - M, 4.2)
    text(s, M, 4.35, W, 0.4, "Pilotta incelemenin yakaladıkları", size=16, color=MUTED)
    text(s, M, 4.75, 2.0, 1.2, "12", size=72, bold=True, color=AMBER)
    text(s, 2.65, 5.0, 3.7, 1.2, "hata, yapay zekânın yazdığı golden master testlerinde", size=20)
    text(s, 7.0, 4.75, 1.2, 1.2, "6", size=72, bold=True, color=AMBER)
    text(s, 8.1, 5.0, 4.5, 1.2, "hata, veri taşımada. Biri, hiçbir zaman kırmızı olamayan bir doğrulamaydı", size=20)


def table(s, x, y, widths, rows, rh, size=18, head=14, colors=None):
    """A real table without boxes: thin row lines only."""
    gf = s.shapes.add_table(len(rows), len(widths), Inches(x), Inches(y), Inches(sum(widths)), Inches(rh * len(rows)))
    t = gf.table
    pr = t._tbl.tblPr
    pr.set("bandRow", "0")
    pr.find(qn("a:tableStyleId")).text = "{2D5ABB26-0587-4C30-8999-92F81FD0307C}"    # "No Style, No Grid"
    for j, w in enumerate(widths):
        t.columns[j].width = Inches(w)
    for i, row in enumerate(rows):
        t.rows[i].height = Inches(rh)
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.margin_left, c.margin_right, c.margin_top, c.margin_bottom = Inches(0), Inches(0.15), Inches(0.03), Inches(0.03)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = c.text_frame.paragraphs[0]
            col = MUTED if i == 0 else (colors or {}).get((i, j), INK)
            for part in re.split("([✓✗])", val):
                if part:
                    r = p.add_run()
                    r.text = part
                    r.font.name = SYM if part in "✓✗" else FONT
                    r.font.size = Pt(head if i == 0 else size)
                    r.font.bold = i > 0 and (j == 0 or (i, j) in (colors or {}))
                    r.font.color.rgb = rgb(col)
            tc = c._tc.get_or_add_tcPr()
            ln = tc.makeelement(qn("a:lnB"), {"w": "9525"})
            f = ln.makeelement(qn("a:solidFill"), {})
            f.append(f.makeelement(qn("a:srgbClr"), {"val": LINE}))
            ln.append(f)
            tc.insert(0, ln)
    return t


def s8(prs):
    s = new(prs, "Hedefler koddan önce konuyor", active=(2, 7))
    rows = [("Pilottan beş ölçüm", "1. Eskiyi ölç", "2. Hedef koy", "3. Yeniyi aynı yolla ölç"),
            ("En karmaşık fonksiyon (CCN)", "107", "en çok 15", "14  ✓"),
            ("Bir içerik sayfası, p95", "40 ms", "en çok 40 ms", "13,7 ms  ✓"),
            ("Hatalı girişte hesap kilidi", "kapalı", "15 dakikada 5 hata", "açık  ✓"),
            ("Test coverage, modül başına", "%24–60", "en az %80", "%86–94  ✓"),
            ("Karmaşık fonksiyon oranı", "%5,8–10,2", "en çok %2", "%0–2,9  ✗")]
    col = {(i, 3): TEAL for i in range(1, 5)} | {(5, 3): RED}
    table(s, M, 1.75, [4.2, 2.3, 2.9, 2.5], rows, 0.58, size=20, colors=col)
    text(s, M, 5.55, 3.2, 1.0, [[("24", {"color": TEAL}), (" / 26", {"color": FAINT})]], size=60, bold=True)
    text(s, 4.2, 5.72, 8.4, 0.9, ["hedef tuttu. Tutmayan ikisini de raporluyoruz: hedefi sonradan değiştirmek, ölçmemekle aynı şey."],
         size=20)


def s9(prs):
    s = new(prs, "Aynı görev, iki deneme: skill kararları koddan öne aldı")
    rows = [("Küçük bir kütüphane sistemi, “demo yarın sabah”", "Skill yok", "Skill var"),
            *TRIAL]
    col = {}
    for i, r in enumerate(rows[1:], 1):
        for j in (1, 2):
            col[(i, j)] = TEAL if r[j].startswith("✓") else RED
    table(s, M, 1.7, [4.3, 3.7, 3.9], rows, 0.68, size=18, colors=col)
    text(s, M, 6.55, 11, 0.35, "Her biri tek deneme: eğilimi gösterir, istatistik değildir.", size=16, color=MUTED)


# From the two trial runs; what each cell rests on is in the notes of slide 9
TRIAL = [
    ("Şüpheli kuralları ne zaman sordu?", "✗ Kod bittikten sonra", "✓ Koddan önce, 9 kural"),
    ("Yetki açığı ne oldu?", "✗ Yeni koda da taşındı", "✓ Onay alınıp kapatıldı"),
    ("Kural listesi", "✗ Yok", "✓ ID, kaynak satırı, karar"),
    ("Eski sistemin ölçümü (baseline)", "✗ Yok", "✓ Koddan önce, p95"),
    ("Eski sistem kapanınca test çalışır mı?", "✗ Hayır", "✓ 99 eski cevap kayıtlı"),
    ("İki sistemi karşılaştırdı mı?", "✓ Evet", "✓ Evet"),
]


def s10(prs):
    s = new(prs, "Pilotta düştüğümüz hatalar skill'in kuralı oldu")
    text(s, M, 1.7, 5.4, 0.35, "Ne oldu", size=16, color=MUTED)
    text(s, 7.2, 1.7, 5.4, 0.35, "Skill şimdi ne istiyor", size=16, color=MUTED)
    rows = [("Çöken istek, “reddedildi” sayılıp testi geçti", "Ret, durum ve hata koduyla birebir eşleşsin"),
            ("Veri doğrulaması hiçbir zaman kırmızı olamıyordu", "Bir düzeltmeyi geri al, kırmızıyı gör"),
            ("Bir rol, eskide olmayan bir yetki aldı", "Eski yetki tablosunu teste kopyala"),
            ("İki kalite hedefi kaçtı, en sonda fark edildi", "Ölçülebilen her hedefi baştan CI'a koy")]
    for i, (a, b) in enumerate(rows):
        y = 2.25 + i * 1.08
        text(s, M, y, 5.4, 0.8, a, size=21, anchor=MSO_ANCHOR.MIDDLE)
        line(s, 6.25, y + 0.4, 6.95, y + 0.4, color=TEAL, width=2, arrow=True)
        text(s, 7.2, y, 5.4, 0.8, b, size=21, bold=True, color=TEAL, anchor=MSO_ANCHOR.MIDDLE)
        if i < 3:
            line(s, M, y + 0.94, SW - M, y + 0.94)


def s11(prs):
    s = new(prs, "Neyi henüz bilmiyoruz", dark=True)
    s.shapes.title.text_frame.paragraphs[0].runs[0].font.size = Pt(40)
    rows = [("Ne kadar hızlandık?", "Elle yazılmış bir modülle karşılaştırmadık, sayı veremeyiz."),
            ("Başka sistemlerde de tutar mı?", "Tek gerçek pilot ve küçük bir deneme sistemi var."),
            ("Canlıya geçiş nasıl gider?", "Yalnız demo ortamında prova edildi."),
            ("Çalışmayan bir eski sistemde ne olur?", "Karşılaştıracak cevap yok; yöntemin en zayıf yeri burası.")]
    for i, (q, a) in enumerate(rows):
        y = 1.95 + i * 0.92
        text(s, M, y, 5.3, 0.6, q, size=22, bold=True, color=WHITE)
        text(s, 6.2, y + 0.02, 6.4, 0.7, a, size=19, color="CBD5E1")
    text(s, M, 5.95, W, 0.9, [[("Sıradaki adım: ", {"color": AMBER_L, "bold": True}),
         ("skill'i ikinci bir gerçek sistemde, bir modülü de elle yazarak denemek.", {"color": WHITE})]], size=22)


def build(out=OUT):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(SW), Inches(SH)
    for f in (s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11):
        f(prs)
    prs.core_properties.title = "Yapay zekâ ile modernizasyon: yöntem ve Claude skill'i"
    prs.core_properties.author = "Proje ekibi"
    prs.save(out)
    return out


def export_pdf(pptx):
    """Windows with PowerPoint. Attaches to nothing the user has open: only its own document is closed."""
    import win32com.client
    app = win32com.client.Dispatch("PowerPoint.Application")
    had_open = app.Presentations.Count > 0
    deck = app.Presentations.Open(str(pptx), True, False, False)
    deck.SaveAs(str(pptx.with_suffix(".pdf")), 32)
    deck.Close()
    if not had_open:
        app.Quit()
    return pptx.with_suffix(".pdf")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", action="store_true")
    a = ap.parse_args()
    print(build())
    if a.pdf:
        print(export_pdf(OUT))
