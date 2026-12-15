"""Checks for the final deck (python build_deck.py → fig-lms-final-sunum.pptx)."""
from pathlib import Path

import pytest
from pptx import Presentation
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.util import Emu

from slides import GRAPH, PERF, SLIDES, SOLVED_ON, cyclic_pairs, perf_rows, REPO

HERE = Path(__file__).resolve().parent
OUT = HERE / ".build" / "test-deck.pptx"
SYMBOLS = "①②③④⑤"


@pytest.fixture(scope="module")
def prs():
    from build_deck import build
    OUT.parent.mkdir(exist_ok=True)
    build(SLIDES, OUT)
    return Presentation(OUT)


def named(slide, name):
    return [sh for sh in slide.shapes if sh.name == name]


def all_text(slide, skip=("tracker",)):
    return "\n".join(sh.text_frame.text for sh in slide.shapes if sh.has_text_frame and sh.name not in skip)


def test_fifteen_slides_with_the_titles_from_slides_py(prs):
    assert len(prs.slides) == 15
    assert [named(s, "title")[0].text_frame.text for s in prs.slides] == [d["title"] for d in SLIDES]
    assert all(not d["title"].endswith(".") for d in SLIDES)


def test_sources_are_in_the_notes_not_on_the_slide(prs):
    for d, s in zip(SLIDES, prs.slides):
        notes = s.notes_slide.notes_text_frame.text
        assert "Kaynak: " in notes and d["sources"], d["no"]
        assert "Kaynak" not in all_text(s), d["no"]
        assert 60 <= len(d["notes"].split()) <= 150, (d["no"], len(d["notes"].split()))


def test_content_slides_are_split_moodle_left_fig_right(prs):
    for d, s in zip(SLIDES, prs.slides):
        if d["no"] in (1, 4, 12, 15):
            continue
        left, right = named(s, "half-moodle"), named(s, "half-fig")
        assert left and right, d["no"]
        assert left[0].left == 0 and right[0].left == left[0].width == prs.slide_width // 2, d["no"]


def test_problem_numbers_are_defined_once_and_closed_once(prs):
    text4 = all_text(prs.slides[3])
    assert all(sym in text4 for sym in SYMBOLS)
    closed = {}
    for i, s in enumerate(prs.slides, 1):
        if i == 4:
            continue
        t = all_text(s)
        for k, sym in enumerate(SYMBOLS, 1):
            assert t.count(sym) == t.count(f"{sym} çözüldü"), (i, sym)
            if sym in t:
                closed[k] = i
    assert closed == SOLVED_ON


def test_tracker_turns_each_problem_teal_from_the_slide_that_solves_it(prs):
    for i in (4, 9, 14):
        dots = [sh for sh in named(prs.slides[i - 1], "tracker") if sh.shape_type == 1 and sh.has_text_frame
                and sh.text_frame.text in "12345"]
        solved = {int(sh.text_frame.text) for sh in dots if sh.fill.type == 1}
        assert len(dots) == 5
        assert solved == {k for k, at in SOLVED_ON.items() if at <= i}, i


def test_links_open_the_3d_pages_next_to_the_deck(prs):
    want = {3: "mimari-2-kod-sehri.html", 7: "mimari-1-katmanlar.html", 8: "mimari-3-backend-graf.html"}
    for i, s in enumerate(prs.slides, 1):
        targets = [sh.click_action.hyperlink.address for sh in s.shapes if sh.click_action.hyperlink.address]
        assert targets == ([want[i]] if i in want else []), i
        if i in want:
            assert (HERE / targets[0]).is_file(), targets[0]


def test_videos_show_both_systems_side_by_side(prs):
    import cv2
    for no in (10, 13):
        s = prs.slides[no - 1]
        videos = [r for r in s.part.rels.values() if r.reltype in (RT.VIDEO, RT.MEDIA)]
        assert videos and all(not r.is_external for r in videos), no
        movie = [sh for sh in s.shapes if sh.shape_type == 16 or sh.name.startswith("Movie")][0]
        # the video straddles the seam, so the Moodle screen is on the Moodle half
        assert abs((movie.left + movie.width / 2) - prs.slide_width / 2) < Emu(20000), no
        assert movie.width / movie.height > 2.5, no
    src = next(d["video"] for d in SLIDES if d["no"] == 10)
    cap = cv2.VideoCapture(str(HERE / ".build" / (Path(src).stem + ".mp4")))
    assert cap.get(cv2.CAP_PROP_FRAME_WIDTH) == 1600


def test_numbers_come_from_the_data_files():
    assert cyclic_pairs("fig") == 0 < cyclic_pairs("moodle")
    assert GRAPH["fig"]["stats"]["layer_skips"] < GRAPH["moodle"]["stats"]["layer_skips"]
    rows = perf_rows((REPO / "docs" / "kpi" / "performance.md").read_text("utf-8"))
    assert ("PERF-01", 240.8, 99.9) in rows and ("PERF-02", 112.0, 13.7) in rows and len(rows) == 6
    assert rows == PERF
    assert "2,4 ila 13 kat" in SLIDES[12]["title"]
