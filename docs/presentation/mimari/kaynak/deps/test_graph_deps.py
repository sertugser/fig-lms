from pathlib import Path

from graph_deps import fig_graph, moodle_graph

FIX = Path(__file__).parent / "fixtures" / "graph"


def _edges(g):
    return {(e["from"], e["to"]) for e in g["edges"]}


def _layer(g):
    return {n["id"]: n["layer"] for n in g["nodes"]}


def test_fig_endpoint_flows_down_to_tables():
    g = fig_graph(FIX / "fig", {"f": ["GET /api/a/things/7"]})
    assert _layer(g) == {
        "GET /api/a/things/{id}": 0, "AController": 1, "AService": 2, "BLookup": 2, "DefaultBLookup": 2,
        "ARepository": 3, "BRepository": 3, "a_thing": 4, "a_part": 4, "b_x": 4}
    assert _edges(g) == {
        ("GET /api/a/things/{id}", "AController"), ("AController", "AService"), ("AService", "ARepository"),
        ("AService", "BLookup"), ("BLookup", "DefaultBLookup"), ("DefaultBLookup", "BRepository"),
        ("ARepository", "a_thing"), ("ARepository", "a_part"), ("BRepository", "b_x")}
    assert g["stats"]["layer_skips"] == 0


def test_fig_unused_endpoint_left_out():
    g = fig_graph(FIX / "fig", {"f": ["GET /api/a/things/7"]})
    assert "POST /api/a/things" not in _layer(g)


def test_moodle_entry_script_reaches_libs_db_and_tables():
    g = moodle_graph(FIX / "moodle", {"f": ["GET /entry/view.php?id=1"]})
    assert _layer(g) == {
        "GET /entry/view.php": 0, "entry/view.php": 1, "lib/other.php": 2, "lib/thelib.php": 2,
        "$DB": 3, "assign": 4, "user": 4}
    e = _edges(g)
    assert ("lib/other.php", "lib/thelib.php") in e      # libraries call each other
    assert ("entry/view.php", "assign") in e             # the page script queries a table itself
    assert ("lib/thelib.php", "user") in e and ("lib/thelib.php", "$DB") in e
    assert g["stats"]["layer_skips"] >= 1


def test_flows_are_tagged():
    g = fig_graph(FIX / "fig", {"f": ["GET /api/a/things/7"]})
    assert all(n["flows"] == ["f"] for n in g["nodes"])


def test_fig_follows_only_the_methods_the_request_calls():
    g = fig_graph(FIX / "fig", {"f": ["GET /api/a/things/7"]})
    assert "CService" not in _layer(g) and "c_y" not in _layer(g)
    assert ("AController", "AService") in _edges(g)
    via = {(e["from"], e["to"]): e["via"] for e in g["edges"]}
    assert via[("AController", "AService")] == ["service.find()"]
