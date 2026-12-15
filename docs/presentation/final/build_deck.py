"""Build the final deck from slides.py.

python build_deck.py [--pdf]  →  fig-lms-final-sunum.pptx (and .pdf)

Layout: every content slide is split down the middle, Moodle 5.3.1 on the left (orange) and Fig LMS on the right
(teal), so a problem and its solution sit on the same line. A tracker on top shows the section and which of the
five problems from slide 4 are solved so far.

Images: img/sehir.png and img/graf.png come from the 3D pages (mimari/kaynak/test/shots.spec.ts); the two
interface stills and the two videos are cut here from videolar-1080p with OpenCV and ffmpeg (imageio-ffmpeg).
The 3D pages sit next to the deck, so their links are bare file names and work as long as the folder travels whole.
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

import cv2
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

from slides import SOLVED_ON, num

HERE = Path(__file__).resolve().parent
VIDEOS = HERE.parent / "videolar-1080p"
CACHE = HERE / ".build"

INK, MUTED, FAINT, LINE = "0F172A", "475569", "94A3B8", "CBD5E1"
MOODLE, FIG, MISS = "B45309", "0F766E", "B91C1C"
MOODLE_TINT, FIG_TINT = "FBF1E8", "E9F5F2"
MOODLE_ON_DARK, FIG_ON_DARK, DARK_TEXT, DARK_MUTED = "F7941D", "2CC8B4", "E2E8F0", "94A3B8"
FONT, MONO, SYMBOL_FONT = "Calibri", "Consolas", "Segoe UI Symbol"
SYMBOLS = "①②③④⑤✓✗→"

SW, SH = 13.333, 7.5
MID, M = SW / 2, 0.6
TOP, BOT = 1.9, 6.95          # the split zone
LX, RX, HW = M, MID + 0.45, MID - 0.45 - M   # left and right content x, half content width
SECTIONS = ("Sorun", "Çözüm", "Kanıt")
SECTION_COLOR = {"Sorun": MOODLE, "Çözüm": FIG, "Kanıt": FIG}


def rgb(hex_: str) -> RGBColor:
    return RGBColor.from_string(hex_)


# --- drawing helpers -------------------------------------------------------------------------------

def text(slide, x, y, w, h, runs, size=16, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
         font=FONT, name=None, line_spacing=None, space=0.35):
    """A text box. `runs` is a string, or a list of paragraphs, each a string or a list of (text, opts)."""
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        box.name = name
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    paras = runs if isinstance(runs, list) else [runs]
    for i, para in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        if line_spacing:
            p.line_spacing = line_spacing
        if i:
            p.space_before = Pt(size * space)
        for t, opts in ([(para, {})] if isinstance(para, str) else para):
            _run(p, t, opts, size, color, bold, font)
    return box


def _run(p, t, opts, size, color, bold, font):
    # symbols get a font that has them; the rest of the run keeps the body font
    for part in re.split(f"([{SYMBOLS}])", t):
        if not part:
            continue
        r = p.add_run()
        r.text = part
        f = r.font
        f.name = SYMBOL_FONT if part in SYMBOLS and part != "→" else opts.get("font", font)
        f.size = Pt(opts.get("size", size))
        f.bold = opts.get("bold", bold)
        f.color.rgb = rgb(opts.get("color", color))


def rect(slide, x, y, w, h, fill, name=None):
    shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.fill.solid()
    shp.fill.fore_color.rgb = rgb(fill)
    shp.line.fill.background()
    shp.shadow.inherit = False
    if name:
        shp.name = name
    return shp


def circle(slide, cx, cy, d, label, fill=None, line=None, color=INK, size=12, name=None, bold=True):
    shp = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(cx - d / 2), Inches(cy - d / 2), Inches(d), Inches(d))
    shp.shadow.inherit = False
    if fill:
        shp.fill.solid()
        shp.fill.fore_color.rgb = rgb(fill)
    else:
        shp.fill.background()
    if line:
        shp.line.color.rgb = rgb(line)
        shp.line.width = Pt(1.25)
    else:
        shp.line.fill.background()
    tf = shp.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    _run(p, label, {}, size, color, bold, FONT)
    if name:
        shp.name = name
    return shp


def hline(slide, x, y, w, color=LINE):
    ln = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x), Inches(y), Inches(x + w), Inches(y))
    ln.line.color.rgb = rgb(color)
    ln.line.width = Pt(0.75)
    return ln


def link_button(slide, x, y, label, target, w=2.9):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(0.46))
    shp.adjustments[0] = 0.5
    shp.fill.solid()
    shp.fill.fore_color.rgb = rgb(INK)
    shp.line.fill.background()
    shp.shadow.inherit = False
    shp.name = "live-link"
    shp.click_action.hyperlink.address = target
    tf = shp.text_frame
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    _run(p, "▶  " + label, {}, 13, "FFFFFF", True, FONT)


def picture(slide, path, x, y, h, crop=(0, 0, 0, 0)):
    """A picture `h` inches tall, cropped by (left, top, right, bottom) fractions; returns its width."""
    pic = slide.shapes.add_picture(str(HERE / path), Inches(x), Inches(y))
    left, top, right, bottom = crop
    pic.crop_left, pic.crop_top, pic.crop_right, pic.crop_bottom = left, top, right, bottom
    ratio = (pic.image.size[0] * (1 - left - right)) / (pic.image.size[1] * (1 - top - bottom))
    pic.height, pic.width = Inches(h), Inches(h * ratio)
    return h * ratio


# --- media -----------------------------------------------------------------------------------------

def _ffmpeg() -> str:
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


# The 1080p demo videos have a title on top and the two systems side by side below it; this keeps only the two
# screens (Moodle left, Fig right) and drops the burnt-in labels, which the slide replaces with its own.
CROP_Y, CROP_H = 304, 592
# The video cut also keeps the band under each screen that appears when that side's flow is done
# ("AKIŞ 8,9 SN'DE TAMAMLANDI"), so the audience sees how long each flow took from start to end.
VIDEO_CROP_H = 666


def side_by_side(src: str, poster_at: float | None = None) -> tuple[Path, Path, float]:
    """The two-screen cut of a demo video, its poster frame (default: the last second) and its height / width ratio."""
    full = (HERE / src).resolve()
    CACHE.mkdir(exist_ok=True)
    out = CACHE / f"{full.stem}-{VIDEO_CROP_H}.mp4"
    if not out.exists() or out.stat().st_mtime < full.stat().st_mtime:
        subprocess.run([_ffmpeg(), "-y", "-loglevel", "error", "-i", str(full),
                        "-vf", f"crop=1920:{VIDEO_CROP_H}:0:{CROP_Y},scale=1600:-2", "-an", "-c:v", "libx264",
                        "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)],
                       check=True)
    cap = cv2.VideoCapture(str(out))
    w, h, n, fps = (cap.get(p) for p in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT,
                                         cv2.CAP_PROP_FRAME_COUNT, cv2.CAP_PROP_FPS))
    cap.set(cv2.CAP_PROP_POS_MSEC, (poster_at if poster_at is not None else max(0.0, n / fps - 0.6)) * 1000)
    ok, frame = cap.read()
    cap.release()
    assert ok, out
    poster = CACHE / f"{full.stem}-poster.png"
    cv2.imwrite(str(poster), frame)
    return out, poster, h / w


def make_ui_images() -> None:
    """img/arayuz-moodle.png and img/arayuz-fig.png: the same course list screen in both systems (last frame)."""
    cap = cv2.VideoCapture(str(VIDEOS / "2-derse-kayit.mp4"))
    cap.set(cv2.CAP_PROP_POS_MSEC, cap.get(cv2.CAP_PROP_FRAME_COUNT) / cap.get(cv2.CAP_PROP_FPS) * 1000 - 600)
    ok, frame = cap.read()
    cap.release()
    assert ok
    band = frame[CROP_Y:CROP_Y + CROP_H]
    cv2.imwrite(str(HERE / "img" / "arayuz-moodle.png"), band[:, 0:953])
    cv2.imwrite(str(HERE / "img" / "arayuz-fig.png"), band[:, 967:1920])


def movie(slide, src, y, w, poster_at=None):
    clip, poster, ratio = side_by_side(src, poster_at)
    return slide.shapes.add_movie(str(clip), Inches(MID - w / 2), Inches(y), Inches(w), Inches(w * ratio),
                                  poster_frame_image=str(poster), mime_type="video/mp4"), w * ratio


# --- frame -----------------------------------------------------------------------------------------

def tracker(slide, d):
    """Section progress on the left, the five problems on the right (open: orange ring, solved: teal)."""
    flow = []
    for i, sec in enumerate(SECTIONS, 1):
        on = d["section"] == sec
        flow.append((f"{i}  {sec.upper()}", {"color": SECTION_COLOR[sec] if on else FAINT, "bold": on}))
        if i < 3:
            flow.append(("     ", {}))
    text(slide, M, 0.32, 6, 0.3, [flow], size=11, name="tracker")
    if 4 <= d["no"] <= 14:
        x = SW - M - 0.13
        for k in range(5, 0, -1):
            solved = SOLVED_ON[k] <= d["no"]
            circle(slide, x, 0.45, 0.27, str(k), fill=FIG if solved else None, line=None if solved else MOODLE,
                   color="FFFFFF" if solved else MOODLE, size=10, name="tracker")
            x -= 0.36
        text(slide, x - 1.25, 0.36, 1.2, 0.2, "SORUNLAR", size=9, color=FAINT, bold=True, align=PP_ALIGN.RIGHT,
             name="tracker")


def frame(prs, d, zone="split", left="MOODLE 5.3.1", right="FIG LMS", bottom=BOT):
    """zone: "split" (Moodle | Fig halves), "moodle" or "fig" (one tint), or None."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb("FFFFFF")
    tracker(slide, d)
    text(slide, M, 0.74, SW - 2 * M, 1.05, d["title"], size=28, bold=True, name="title", line_spacing=0.92)
    if zone == "split":
        rect(slide, 0, TOP, MID, bottom - TOP, MOODLE_TINT, name="half-moodle")
        rect(slide, MID, TOP, SW - MID, bottom - TOP, FIG_TINT, name="half-fig")
        text(slide, LX, TOP + 0.17, HW, 0.25, left, size=11, bold=True, color=MOODLE, name="side")
        text(slide, RX, TOP + 0.17, HW, 0.25, right, size=11, bold=True, color=FIG, name="side")
    elif zone:
        rect(slide, 0, TOP, SW, bottom - TOP, MOODLE_TINT if zone == "moodle" else FIG_TINT, name="zone")
    text(slide, M, 7.1, 2, 0.25, f"{d['no']} / 15", size=10, color=FAINT, name="page")
    text(slide, SW - M - 6, 7.08, 6, 0.25, " · ".join(d["people"]), size=11, color=MUTED, align=PP_ALIGN.RIGHT,
         name="people")
    slide.notes_slide.notes_text_frame.text = d["notes"] + "\n\nKaynak: " + " · ".join(d["sources"])
    return slide


def seam(slide, cy, label="→", d=0.42):
    circle(slide, MID, cy, d, label, fill="FFFFFF", line=LINE, color=FIG, size=15, name="seam")


# --- slides ----------------------------------------------------------------------------------------

def s1(prs, d):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(INK)
    text(s, M, 1.5, 11, 0.5, [[("Moodle 5.3.1", {"color": MOODLE_ON_DARK}), ("   →   ", {"color": DARK_MUTED}),
                               ("Fig LMS", {"color": FIG_ON_DARK})]], size=24, bold=True)
    text(s, M, 2.3, 11.6, 2.1, d["title"], size=40, bold=True, color="FFFFFF", name="title", line_spacing=0.95)
    text(s, M, 4.55, 11, 0.4, d["subtitle"], size=18, color=DARK_MUTED)
    text(s, M, 5.3, 11, 0.45, " · ".join(d["people"]), size=20, bold=True, color=DARK_TEXT, name="people")
    flow = [("Akış   ", {"color": DARK_MUTED})]
    for i, sec in enumerate(SECTIONS, 1):
        flow += [("   →   ", {"color": DARK_MUTED})] if i > 1 else []
        flow.append((f"{i} · {sec}", {"color": MOODLE_ON_DARK if sec == "Sorun" else FIG_ON_DARK, "bold": True}))
    text(s, M, 6.45, 11, 0.4, [flow], size=16)
    s.notes_slide.notes_text_frame.text = d["notes"] + "\n\nKaynak: " + " · ".join(d["sources"])


def s2(prs, d):
    s = frame(prs, d, right="FIG LMS · JAVA PAKETİ")
    y0, h = 2.42, 0.56
    for i, (name, dirs, pkg, owner) in enumerate(d["rows"]):
        y = y0 + i * h
        if i:
            hline(s, LX, y - 0.08, HW)
            hline(s, RX, y - 0.08, HW)
        text(s, LX, y, 2.2, 0.4, name, size=16, bold=True)
        text(s, LX + 2.25, y + 0.03, HW - 2.25, 0.4, dirs or "Moodle'da yok", size=13,
             font=MONO if dirs else FONT, color=MOODLE if dirs else FAINT)
        text(s, MID - 0.15, y, 0.3, 0.4, "→", size=15, color=FAINT, align=PP_ALIGN.CENTER)
        text(s, RX, y + 0.02, 3.6, 0.4, [[("com.figlms.", {"color": FAINT}), (pkg, {"color": FIG, "bold": True})]
                                         + ([("   yeni modül", {"font": FONT, "size": 12, "color": FIG})]
                                            if dirs is None else [])], size=14, font=MONO)
        text(s, SW - M - 1.6, y + 0.02, 1.6, 0.4, owner, size=14, color=MUTED, align=PP_ALIGN.RIGHT)
    text(s, LX, 6.5, HW, 0.35, d["footnote"], size=12, color=MUTED)


def s3(prs, d):
    s = frame(prs, d)
    for x, (big, label), color in ((LX, d["moodle"], MOODLE), (RX, d["fig"], FIG)):
        text(s, x, 2.4, HW, 0.75, [[(big, {"size": 46, "bold": True, "color": color}),
                                    ("   " + label, {"size": 15, "color": MUTED})]], anchor=MSO_ANCHOR.BOTTOM)
    # crop to the two cities; the gap between them (x = 1500 of 2048 px) lands on the seam
    w = picture(s, d["image"], 0, 3.2, 3.65, crop=(0, 400 / 1800, 0, 320 / 1800))
    s.shapes[-1].left = Inches(MID - w * 1500 / 2048)
    right = MID - w * 1500 / 2048 + w + 0.25
    text(s, right, 4.3, SW - M - right, 1.2, d["caption"], size=12, color=MUTED)
    link_button(s, SW - M - 2.9, 6.3, *d["link"])


def s4(prs, d):
    s = frame(prs, d, zone="moodle")
    y0, h = 2.12, 0.94
    for i, (sym, name, desc, ref, who) in enumerate(d["problems"]):
        y = y0 + i * h
        if i:
            hline(s, M, y - 0.12, SW - 2 * M, color="E8D5C4")
        text(s, M, y - 0.06, 0.6, 0.6, sym, size=30, color=MOODLE)
        text(s, M + 0.75, y, 3.3, 0.7, name, size=18, bold=True)
        text(s, M + 4.15, y + 0.02, 5.75, 0.75, desc, size=15)
        text(s, SW - M - 2.2, y + 0.02, 2.2, 0.75, [[(ref, {"font": MONO, "size": 11, "color": MOODLE})],
                                                    [(who, {"size": 13, "color": MUTED})]],
             align=PP_ALIGN.RIGHT, space=0.2)


def s5(prs, d):
    s = frame(prs, d, left="MOODLE 5.3.1 · ÖLÇTÜK (22–23 KASIM)", right="FIG LMS · HEDEF")
    y0, h = 2.55, 1.07
    for i, (cat, kpis, metric, value, target, who) in enumerate(d["rows"]):
        y = y0 + i * h
        if i:
            hline(s, LX, y - 0.2, HW)
            hline(s, RX, y - 0.2, HW)
        text(s, LX, y, 3.3, 0.8, [[(cat, {"size": 19, "bold": True})], [(f"{metric} · {kpis}",
                                                                         {"size": 12, "color": MUTED})]], space=0.15)
        text(s, LX + 3.2, y - 0.02, HW - 3.2, 0.6, value, size=28, bold=True, color=MOODLE, align=PP_ALIGN.RIGHT)
        seam(s, y + 0.3)
        text(s, RX, y - 0.02, 3.6, 0.6, target, size=28, bold=True, color=FIG)
        text(s, SW - M - 1.6, y + 0.1, 1.6, 0.4, who, size=14, color=MUTED, align=PP_ALIGN.RIGHT)


def s6(prs, d):
    split_bottom = 4.7
    s = frame(prs, d, left="MOODLE 5.3.1 · CEVAP", right="FIG LMS · CEVAP", bottom=split_bottom)
    rule_id, rule = d["rule"]
    for x, color in ((LX, MOODLE), (RX, FIG)):
        text(s, x, 2.42, HW, 0.3, [[(rule_id, {"font": MONO, "size": 12, "color": color, "bold": True}),
                                    ("   " + rule, {"size": 12, "color": MUTED})]])
        text(s, x, 2.9, HW, 1.5, d["snippet"].split("\n"), size=15, font=MONO, color=INK, space=0.05)
    seam(s, 3.45, "=", d=0.56)
    text(s, MID - 0.6, 3.8, 1.2, 0.3, "AYNI", size=12, bold=True, color=FIG, align=PP_ALIGN.CENTER)
    n = len(d["steps"])
    w = (SW - 2 * M) / n
    for i, (step, detail) in enumerate(d["steps"]):
        x = M + i * w
        circle(s, x + 0.2, 5.15, 0.4, str(i + 1), fill=FIG, color="FFFFFF", size=14)
        text(s, x + 0.5, 4.98, w - 0.6, 0.35, step, size=15, bold=True)
        text(s, x + 0.5, 5.36, w - 0.7, 0.7, detail, size=12, color=MUTED)
        if i < n - 1:
            text(s, x + w - 0.3, 5.0, 0.3, 0.3, "→", size=15, color=FAINT)
    text(s, M, 6.4, SW - 2 * M, 0.35, d["footnote"], size=13, color=INK)


def s7(prs, d):
    s = frame(prs, d)
    y0, h = 2.4, 0.6
    for i, (layer, old, new) in enumerate(d["rows"]):
        y = y0 + i * h
        if i:
            hline(s, LX, y - 0.11, HW)
            hline(s, RX, y - 0.11, HW)
        text(s, LX, y, 1.55, 0.4, layer, size=14, bold=True, color=MUTED)
        text(s, LX + 1.6, y, HW - 1.6, 0.45, old, size=14)
        text(s, MID - 0.15, y - 0.02, 0.3, 0.4, "→", size=15, color=FAINT, align=PP_ALIGN.CENTER)
        text(s, RX, y, HW, 0.45, new, size=14, bold=layer == "Uygulama", color=FIG if layer == "Uygulama" else INK)
    label, why = d["why"]
    text(s, RX, 6.12, HW, 0.8, [[(label + ": ", {"bold": True, "color": FIG}), (why, {})]], size=12)
    link_button(s, LX, 6.3, *d["link"])


def s8(prs, d):
    s = frame(prs, d)
    for x, stats, color in ((LX, d["moodle"], MOODLE), (RX, d["fig"], FIG)):
        for k, (big, label) in enumerate(stats):
            text(s, x + k * 2.8, 2.3, 2.7, 0.8, [[(big, {"size": 36, "bold": True, "color": color})],
                                                  [(label, {"size": 12, "color": MUTED})]], space=0)
    # the page draws Moodle on the left and Fig on the right, so its centre goes on the seam
    w = picture(s, d["image"], 0, 3.1, 3.25, crop=(0, 380 / 1800, 0, 540 / 1800))
    s.shapes[-1].left = Inches(MID - w / 2)
    link_button(s, LX, 6.42, *d["link"])
    text(s, MID + w / 2 + 0.2, 4.2, SW - M - MID - w / 2 - 0.2, 2.0, d["solved"], size=13, color=FIG, bold=True)


def s9(prs, d):
    s = frame(prs, d)
    y0, h = 2.45, 1.5
    for i, (label, old, solved, new, proof) in enumerate(d["rows"]):
        y = y0 + i * h
        if i:
            hline(s, LX, y - 0.18, HW)
            hline(s, RX, y - 0.18, HW)
        mono_old = old.startswith("{")
        text(s, LX, y, HW, 0.3, label, size=15, bold=True)
        text(s, LX, y + 0.38, HW, 0.75, old.split("\n"), size=13 if mono_old else 15,
             font=MONO if mono_old else FONT, color=MOODLE, space=0.05)
        seam(s, y + 0.55)
        text(s, RX, y, HW, 0.3, solved, size=15, bold=True, color=FIG)
        text(s, RX, y + 0.38, HW, 0.75, new.split("\n"), size=13 if mono_old else 15,
             font=MONO if mono_old else FONT, color=FIG, space=0.05)
        text(s, RX, y + 1.02, HW, 0.25, proof, size=11, font=MONO, color=MUTED)


def s10(prs, d):
    s = frame(prs, d, bottom=6.35)
    text(s, LX, 2.4, HW, 0.4, d["moodle"], size=15, bold=True)
    text(s, RX, 2.4, HW, 0.4, d["fig"], size=15, bold=True, color=FIG)
    movie(s, d["video"], 2.9, 9.4)
    text(s, M, 6.48, SW - 2 * M, 0.45, d["footnote"], size=13, color=INK)


def s11(prs, d):
    s = frame(prs, d)
    for x, (big, sub, how, clicks), img, color in ((LX, d["moodle"], d["images"][0], MOODLE),
                                                   (RX, d["fig"], d["images"][1], FIG)):
        text(s, x, 2.38, HW, 0.75, [[(big, {"size": 42, "bold": True, "color": color}),
                                     ("   " + sub, {"size": 14, "color": MUTED})]], anchor=MSO_ANCHOR.BOTTOM)
        text(s, x, 3.2, HW, 0.5, how, size=14)
        picture(s, img, x, 3.72, 2.55)
        text(s, x, 6.4, HW, 0.4, clicks, size=16, bold=True, color=color)


def s12(prs, d):
    s = frame(prs, d, zone="fig")
    big, label, modules = d["golden"]
    text(s, LX, 2.15, HW, 0.9, [[(big, {"size": 48, "bold": True, "color": FIG})],
                                [(label, {"size": 15, "color": MUTED})]], space=0)
    top = max(n for _, n in modules)
    for i, (name, n) in enumerate(modules):
        y = 3.45 + i * 0.36
        text(s, LX, y, 1.4, 0.3, name, size=13)
        rect(s, LX + 1.45, y + 0.06, 3.3 * n / top, 0.2, FIG)
        text(s, LX + 1.55 + 3.3 * n / top, y, 0.6, 0.3, str(n), size=13, bold=True, color=FIG)
    big, label, body, limit = d["migration"]
    text(s, RX, 2.15, HW, 0.9, [[(big, {"size": 48, "bold": True, "color": FIG})],
                                [(label, {"size": 15, "color": MUTED})]], space=0)
    text(s, RX, 3.45, HW, 1.2, body, size=15)
    text(s, RX, 4.55, HW, 0.8, limit, size=14, color=MOODLE)
    text(s, M, 6.25, SW - 2 * M, 0.6, d["caught"], size=14, bold=True)


def s13(prs, d):
    s = frame(prs, d)
    _, vh = movie(s, d["video"], 2.42, 7.4)
    side = MID - 3.7 - M - 0.15
    text(s, LX, 2.5, side, 1.8, "Derse kayıt, aynı makine ve aynı tıklama", size=12, color=MUTED)
    text(s, SW - M - side, 2.5, side, 2.4, d["caption"], size=11, color=MUTED)
    y0 = 2.42 + vh + 0.12
    for i, (name, m, f) in enumerate(d["perf"]):
        y = y0 + i * 0.29
        text(s, LX, y, 2.4, 0.3, name, size=13)
        text(s, LX + 2.4, y, HW - 2.4, 0.3, f"{num(m)} ms", size=14, bold=True, color=MOODLE, align=PP_ALIGN.RIGHT)
        text(s, RX, y, 2.0, 0.3, f"{num(f)} ms", size=14, bold=True, color=FIG)
        text(s, SW - M - 2.0, y, 2.0, 0.3, f"{num(m / f)} kat", size=14, bold=True, color=FIG, align=PP_ALIGN.RIGHT)


def s14(prs, d):
    s = frame(prs, d, left="MOODLE 5.3.1 · BAŞLANGIÇ", right="FIG LMS · SONUÇ")
    text(s, SW - M - 2.5, 2.0, 2.5, 0.6, d["score"], size=30, bold=True, color=FIG, align=PP_ALIGN.RIGHT)
    y0, h = 2.72, 0.66
    for i, (cat, count, before, after, met) in enumerate(d["rows"]):
        y = y0 + i * h
        if cat and i:
            hline(s, LX, y - 0.12, HW)
            hline(s, RX, y - 0.12, HW)
        text(s, LX, y, 1.9, 0.4, cat, size=15, bold=True)
        text(s, LX + 1.95, y + 0.02, HW - 1.95, 0.4, before, size=14, color=MOODLE)
        color = FIG if met else MISS
        text(s, RX, y, 4.3, 0.4, [[("✓  " if met else "✗  ", {"color": color}), (after, {})]], size=15,
             bold=True, color=color)
        text(s, SW - M - 1.0, y, 1.0, 0.4, count, size=15, bold=True, color=MUTED, align=PP_ALIGN.RIGHT)


def s15(prs, d):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(INK)
    text(s, M, 0.32, 6, 0.3, "KAPANIŞ", size=11, bold=True, color=DARK_MUTED, name="tracker")
    text(s, M, 0.74, SW - 2 * M, 1.05, d["title"], size=28, bold=True, color="FFFFFF", name="title",
         line_spacing=0.92)
    big, label, body = d["ai"]
    text(s, LX, 2.15, HW, 1.0, [[(big, {"size": 60, "bold": True, "color": FIG_ON_DARK}),
                                 ("   " + label, {"size": 18, "color": DARK_MUTED})]])
    text(s, LX, 3.25, HW - 0.3, 2.0, body, size=16, color=DARK_TEXT)
    text(s, RX, 2.3, HW, 0.4, "Açık konular", size=18, bold=True, color=MOODLE_ON_DARK)
    text(s, RX, 2.85, HW, 2.4, [[("—  " + item, {})] for item in d["open"]], size=16, color=DARK_TEXT, space=0.7)
    text(s, M, 5.75, SW - 2 * M, 0.6, "Teşekkürler · Sorular", size=30, bold=True, color="FFFFFF")
    text(s, M, 6.5, SW - 2 * M, 0.35, " · ".join(d["people"]), size=14, color=DARK_MUTED, name="people")
    s.notes_slide.notes_text_frame.text = d["notes"] + "\n\nKaynak: " + " · ".join(d["sources"])


RENDER = {1: s1, 2: s2, 3: s3, 4: s4, 5: s5, 6: s6, 7: s7, 8: s8, 9: s9, 10: s10, 11: s11, 12: s12, 13: s13,
          14: s14, 15: s15}


def build(slides, out: Path) -> None:
    make_ui_images()
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(SW), Inches(SH)
    for d in slides:
        RENDER[d["no"]](prs, d)
    prs.core_properties.title = "Fig LMS final sunumu"
    prs.core_properties.author = "Fig LMS ekibi"
    prs.save(out)


def export_pdf(pptx: Path) -> Path:
    """Save a PDF next to the deck with PowerPoint itself (Windows, PowerPoint installed)."""
    import win32com.client

    pdf = pptx.with_suffix(".pdf")
    app = win32com.client.Dispatch("PowerPoint.Application")
    try:
        deck = app.Presentations.Open(str(pptx), True, False, False)  # read-only, no window
        deck.SaveAs(str(pdf), 32)  # ppSaveAsPDF
        deck.Close()
    finally:
        app.Quit()
    return pdf


if __name__ == "__main__":
    import argparse

    from slides import SLIDES

    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--pdf", action="store_true", help="also save fig-lms-final-sunum.pdf with PowerPoint")
    args = ap.parse_args()
    target = HERE / "fig-lms-final-sunum.pptx"
    build(SLIDES, target)
    print(target, f"{target.stat().st_size / 1e6:.1f} MB")
    if args.pdf:
        print(export_pdf(target))
