"""Static scan of Moodle PHP code: which of our six modules uses which, and which tables each module touches.

Counted as a use of module X by a file of module Y (Y != X):
  - a call to a global function defined at the top level of a file of X: ``name(`` not preceded by
    ``->``, ``::``, ``$``, ``\\`` or ``function``;
  - a reference to a class defined in X: ``new``, ``extends``, ``implements``, ``instanceof``, ``Name::``,
    a fully qualified ``\\ns\\Name`` or a ``use ns\\Name;`` import;
  - ``require``/``include`` of a file under X through ``$CFG->dirroot``.
Comments are removed first; string literals are removed before looking for calls and class names, but
``require`` paths and table names are read from them (``$DB->method('table'`` and ``{table}`` in SQL).
A name counts as a table only if a ``db/install.xml`` under the scanned root defines it, so placeholders
such as ``{NAME}`` and column names such as ``$DB->sql_like('fullname'`` are not counted.
Names defined in more than one module are ambiguous and not counted. Files under ``tests/`` are skipped.
Calls to functions defined outside the six modules (Moodle's core ``lib/``) are counted in ``core_calls``.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict
from pathlib import Path

MOODLE_MODULES: dict[str, list[str]] = {
    "identity": ["auth/", "login/", "user/", "lib/accesslib.php", "lib/authlib.php"],
    "course": ["course/", "enrol/", "lib/enrollib.php", "lib/modinfolib.php"],
    "advising": ["availability/", "completion/", "lib/completionlib.php"],
    "assignment": ["mod/assign/"],
    "grading": ["grade/", "lib/gradelib.php", "lib/grade/"],
    "files": ["repository/", "lib/filelib.php", "lib/filestorage/"],
}

# First match wins. Course-owned tables that start with "user" come before the identity rule,
# and completion tables before the course rule.
_TABLE_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("assignment", ("assign",)),
    ("grading", ("grade_", "grading_", "gradingform_", "gradepenalty_", "scale")),
    ("advising", ("course_completion", "course_modules_completion", "availability")),
    ("course", ("user_enrolments", "enrol", "groups", "groupings")),
    ("identity", ("user", "role", "context", "capabilities", "sessions")),
    ("course", ("course",)),
    ("files", ("files", "repository")),
]


def table_owner(table: str) -> str | None:
    for module, prefixes in _TABLE_RULES:
        if table.startswith(prefixes):
            return module
    return None


_STRING = re.compile(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"", re.S)
_HEREDOC = re.compile(r"<<<\s*['\"]?(\w+)['\"]?\n.*?\n\s*\1\b", re.S)
_TOP_FUNCTION = re.compile(r"^function\s+&?\s*([A-Za-z_]\w*)\s*\(", re.M)
_NAMESPACE = re.compile(r"^namespace\s+([\w\\]+)\s*;", re.M)
_CLASS_DEF = re.compile(r"^\s*(?:(?:abstract|final|readonly)\s+)*(?:class|interface|trait|enum)\s+([A-Za-z_]\w*)", re.M)
_CALL = re.compile(r"(?<![>:$\\\w])(?<!function )([A-Za-z_]\w*)\s*\(")
_CLASS_REF = re.compile(r"\b(?:new|extends|implements|instanceof)\s+(\\?[A-Za-z_][\w\\]*)|(\\?[A-Za-z_][\w\\]*)::")
_FQN_REF = re.compile(r"(?<![\w\\])\\([A-Za-z_]\w*(?:\\[A-Za-z_]\w*)+)")
_USE = re.compile(r"^use\s+([\w\\]+)(?:\s+as\s+\w+)?\s*;", re.M)
_REQUIRE = re.compile(r"\b(?:require|include)(?:_once)?\s*\(?\s*\$CFG->dirroot\s*\.\s*['\"](/[^'\"]+)['\"]")
_DML_TABLE = re.compile(r"\$DB->\w+\(\s*['\"](\w+)['\"]")
_SQL_TABLE = re.compile(r"\{(\w+)\}")
_INSTALL_TABLE = re.compile(r"<TABLE\s+NAME=\"(\w+)\"")


def known_tables(root: Path) -> set[str]:
    """Every table named in a db/install.xml under root (Moodle's schema files)."""
    return {t for f in Path(root).rglob("db/install.xml") for t in _INSTALL_TABLE.findall(f.read_text("utf-8", "replace"))}


def _strip_comments(src: str) -> str:
    def blank(m: re.Match) -> str:
        text = m.group(0)
        if text.startswith(("'", '"')):
            return text
        return re.sub(r"[^\n]", " ", text)

    # Strings first in the alternation so that "//" or "#" inside a string is not taken as a comment.
    return re.sub(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|/\*.*?\*/|//[^\n]*|#(?!\[)[^\n]*", blank, src, flags=re.S)


def _strip_strings(src: str) -> str:
    src = _HEREDOC.sub(" ", src)
    return _STRING.sub("''", src)


def _module_of(rel: str, modules: dict[str, list[str]]) -> str | None:
    for module, paths in modules.items():
        for p in paths:
            if (p.endswith("/") and rel.startswith(p)) or rel == p:
                return module
    return None


def _php_files(root: Path):
    for path in sorted(root.rglob("*.php")):
        rel = path.relative_to(root).as_posix()
        if "/tests/" in f"/{rel}":
            continue
        yield rel, path.read_text(encoding="utf-8", errors="replace")


def extract_moodle(root: Path, modules: dict[str, list[str]]) -> dict:
    schema = known_tables(Path(root))
    if not schema:
        raise FileNotFoundError(f"no db/install.xml under {root}: cannot tell tables from other names")
    files = []  # (rel, owner or "core", comment-free source, string-free source)
    func_owner: dict[str, set[str]] = defaultdict(set)
    class_owner: dict[str, set[str]] = defaultdict(set)  # short legacy names and fully qualified names
    for rel, src in _php_files(Path(root)):
        owner = _module_of(rel, modules) or "core"
        no_comments = _strip_comments(src)
        code = _strip_strings(no_comments)
        files.append((rel, owner, no_comments, code))
        for name in _TOP_FUNCTION.findall(code):
            func_owner[name.lower()].add(owner)
        ns = _NAMESPACE.search(code)
        for name in _CLASS_DEF.findall(code):
            class_owner[(f"{ns.group(1)}\\{name}" if ns else name).lower()].add(owner)

    def unique(owners: set[str]) -> str | None:
        return next(iter(owners)) if len(owners) == 1 else None

    edge_count: Counter = Counter()
    edge_examples: dict[tuple[str, str], Counter] = defaultdict(Counter)
    tables: dict[str, Counter] = {m: Counter() for m in modules}
    core_calls: Counter = Counter({m: 0 for m in modules})

    def hit(src_mod: str, dst_mod: str | None, example: str) -> None:
        if dst_mod and dst_mod != src_mod and dst_mod != "core":
            edge_count[(src_mod, dst_mod)] += 1
            edge_examples[(src_mod, dst_mod)][example] += 1

    for rel, owner, no_comments, code in files:
        if owner == "core":
            continue
        for path in _REQUIRE.findall(no_comments):
            target = path.lstrip("/")
            hit(owner, _module_of(target, modules), target)
        for t in _DML_TABLE.findall(no_comments) + _SQL_TABLE.findall(no_comments):
            if t in schema:
                tables[owner][t] += 1
        for name in _CALL.findall(code):
            dst = unique(func_owner.get(name.lower(), set()))
            if dst == "core":
                core_calls[owner] += 1
            else:
                hit(owner, dst, f"{name}()")
        imported = set()
        for fqn in _USE.findall(code):
            dst = unique(class_owner.get(fqn.lower(), set()))
            imported.add(fqn.rsplit("\\", 1)[-1].lower())
            hit(owner, dst, fqn.rsplit("\\", 1)[-1])
        for fqn in _FQN_REF.findall(code):
            hit(owner, unique(class_owner.get(fqn.lower(), set())), fqn.rsplit("\\", 1)[-1])
        for a, b in _CLASS_REF.findall(code):
            name = (a or b).lstrip("\\")
            if "\\" in name or name.lower() in imported or name.lower() in {"self", "static", "parent"}:
                continue
            hit(owner, unique(class_owner.get(name.lower(), set())), name)

    edges = [
        {"from": s, "to": d, "count": n, "examples": [e for e, _ in edge_examples[(s, d)].most_common(3)]}
        for (s, d), n in sorted(edge_count.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    return {
        "edges": edges,
        "tables": {m: dict(sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))) for m, c in tables.items()},
        "core_calls": dict(core_calls),
    }
