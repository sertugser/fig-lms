from pathlib import Path
from unittest.mock import ANY

from moodle_deps import extract_moodle, table_owner

FIX = Path(__file__).parent / "fixtures" / "moodle"
AB = {"a": ["a/"], "b": ["b/"]}


def test_counts_function_class_and_require_edges():
    r = extract_moodle(FIX, AB)
    assert r["edges"] == [{"from": "b", "to": "a", "count": 3, "examples": ANY}]
    assert set(r["edges"][0]["examples"]) == {"a_fn()", "AThing", "a/lib.php"}


def test_ignores_comments_strings_and_methods():
    r = extract_moodle(FIX, {"a": ["a/"], "b": ["b/y.php"]})
    assert r["edges"] == []


def test_self_calls_not_edges():
    r = extract_moodle(FIX, {"a": ["a/"]})
    assert r["edges"] == []


def test_tables_from_dml_and_sql():
    r = extract_moodle(FIX, AB)
    assert r["tables"]["b"] == {"assign": 1, "grade_items": 1, "user": 1}


def test_only_tables_defined_in_install_xml():
    # {NAME}, {1} and the column in $DB->sql_like('fullname', ...) are not tables
    r = extract_moodle(FIX, AB)
    assert not {"NAME", "1", "fullname"} & set(r["tables"]["b"])


def test_core_calls_counted_separately():
    r = extract_moodle(FIX, AB)
    assert r["core_calls"]["b"] == 1


def test_table_owner():
    assert table_owner("assign_submission") == "assignment"
    assert table_owner("grade_items") == "grading"
    assert table_owner("course_completions") == "advising"
    assert table_owner("user_enrolments") == "course"
    assert table_owner("role_assignments") == "identity"
    assert table_owner("files") == "files"
    assert table_owner("config") is None
    assert table_owner("gradingform_rubric") == "grading"
    assert table_owner("gradepenalty_duedate") == "grading"
    assert table_owner("groupings") == "course"
