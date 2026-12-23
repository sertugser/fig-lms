"""Checks on the general method deck: python -m pytest test_deck.py"""
import re

import pytest
from pptx import Presentation
from pptx.util import Emu

import build_deck

SYSTEM_NAMES = re.compile(r"moodle|fig[ -]?lms|\bMDL-|gradebook|\bLMS\b", re.I)


@pytest.fixture(scope="module")
def prs(tmp_path_factory):
    return Presentation(build_deck.build(tmp_path_factory.mktemp("deck") / "deck.pptx"))


def slide_text(slide):
    out = []
    for sh in slide.shapes:
        if sh.has_text_frame:
            out.append(sh.text_frame.text)
        if sh.has_table:
            out += [c.text_frame.text for row in sh.table.rows for c in row.cells]
    return "\n".join(out)


def spoken(slide):
    return slide.notes_slide.notes_text_frame.text


def test_every_slide_has_a_title_without_a_period(prs):
    titles = [s.shapes.title.text_frame.text for s in prs.slides]
    assert len(titles) == 11 and len(set(titles)) == 11
    assert all(t and not t.endswith(".") for t in titles)


def test_the_modernized_system_is_never_named(prs):
    for i, s in enumerate(prs.slides, 1):
        found = SYSTEM_NAMES.findall(slide_text(s) + "\n" + spoken(s))
        assert not found, f"slide {i}: {found}"


def test_sources_are_in_the_notes_only(prs):
    for i, s in enumerate(prs.slides, 1):
        assert "Kaynak:" in spoken(s), i
        assert "Kaynak:" not in slide_text(s), i


def test_no_placeholder_is_left(prs):
    for s in prs.slides:
        assert "@@" not in spoken(s)
        for sh in s.shapes:
            if sh.has_table:
                assert all(c.text_frame.text.strip() not in ("", "?") for r in sh.table.rows for c in r.cells)


def test_the_talk_fits_fifteen_minutes(prs):
    minutes = [float(re.search(r"Süre: ([\d,]+) dakika", spoken(s)).group(1).replace(",", ".")) for s in prs.slides]
    assert sum(minutes) <= 15


def test_shapes_stay_on_the_slide(prs):
    for i, s in enumerate(prs.slides, 1):
        for sh in s.shapes:
            assert sh.left >= 0 and sh.top >= 0, (i, sh.name)
            assert sh.left + sh.width <= prs.slide_width + Emu(1000), (i, sh.name)
            assert sh.top + sh.height <= prs.slide_height, (i, sh.name)
