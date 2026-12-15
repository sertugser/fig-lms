"""Layered backend graph for the same four screens in both systems, read from the code.

Layers, top to bottom: 0 HTTP request, 1 entry point (Moodle page script / Fig controller),
2 business logic, 3 data access, 4 tables.

Fig LMS: the request is matched to its ``@...Mapping`` method, and from there method by method: a call
``field.method(...)`` on an injected Spring bean or ``api`` interface, ``Type.method(...)``, or a call to another
method of the same class. An interface method leads to the same method of the bean that implements it. Classes
whose SQL names a table are the data-access layer; a node's tables come from the SQL in the methods visited.

Moodle: the request's page script and the files it reaches directly: ``require`` targets and the files that
define the functions and classes it uses. Calls between those files are edges too. Any file that calls
``$DB->`` gets an edge to ``$DB`` (lib/dml), and an edge to every table it names itself; a table counts only
if a ``db/install.xml`` defines it. Only one step from the page script is followed, so the Moodle graph is a
lower bound.

``layer_skips`` counts edges that jump over at least one layer (for example a page script naming a table).
"""
from __future__ import annotations

import re
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

from moodle_deps import (_CALL, _CLASS_DEF, _CLASS_REF, _DML_TABLE, _FQN_REF, _NAMESPACE, _SQL_TABLE,
                         _TOP_FUNCTION, _USE, MOODLE_MODULES, _module_of, _php_files, _strip_comments,
                         _strip_strings, known_tables)

FIG_TABLE_PREFIX = {"idn_": "identity", "crs_": "course", "adv_": "advising", "asg_": "assignment",
                    "grd_": "grading", "fil_": "files", "pln_": "planning"}
_MOODLE_TABLE_OWNER = None  # filled lazily from moodle_deps.table_owner


class _Graph:
    def __init__(self):
        self.nodes: dict[str, dict] = {}
        self.edges: dict[tuple[str, str], dict] = {}

    def node(self, nid: str, layer: int, flow: str, **extra) -> None:
        n = self.nodes.setdefault(nid, {"id": nid, "layer": layer, "flows": set(), **extra})
        n["flows"].add(flow)

    def edge(self, a: str, b: str, flow: str, via: str | None = None) -> None:
        if a == b:
            return
        e = self.edges.setdefault((a, b), {"from": a, "to": b, "flows": set(), "via": []})
        e["flows"].add(flow)
        if via and via not in e["via"] and len(e["via"]) < 3:
            e["via"].append(via)

    def result(self) -> dict:
        layer = {k: n["layer"] for k, n in self.nodes.items()}
        nodes = sorted(({**n, "flows": sorted(n["flows"])} for n in self.nodes.values()),
                       key=lambda n: (n["layer"], n.get("module") or "~", n["id"]))
        edges = sorted(({**e, "flows": sorted(e["flows"])} for e in self.edges.values()),
                       key=lambda e: (layer[e["from"]], e["from"], e["to"]))
        skips = sum(1 for e in edges if layer[e["to"]] - layer[e["from"]] > 1)
        up = sum(1 for e in edges if layer[e["to"]] < layer[e["from"]])
        per_layer = [sum(1 for n in nodes if n["layer"] == i) for i in range(5)]
        return {"nodes": nodes, "edges": edges,
                "stats": {"nodes": len(nodes), "edges": len(edges), "layer_skips": skips, "upward": up,
                          "per_layer": per_layer}}


def _request(req: str) -> tuple[str, str]:
    method, url = req.split(" ", 1)
    return method.upper(), urlsplit(url).path


# ---------------------------------------------------------------- Fig LMS

_JAVA_COMMENT = re.compile(r'"(?:\\.|[^"\\])*"|/\*.*?\*/|//[^\n]*', re.S)
_JAVA_STRING = re.compile(r'"(?:\\.|[^"\\])*"')
_BEAN = re.compile(r"^@(?:Service|Component|Repository|RestController|Controller)\b", re.M)
_INTERFACE = re.compile(r"\binterface\s+([A-Z]\w*)")
_IMPLEMENTS = re.compile(r"\bclass\s+\w+[^{]*?\bimplements\s+([\w\s,.<>]+?)\s*\{")
_FIELD = re.compile(r"^\s*(?:private|protected|public)?\s*(?:final\s+)?([A-Z]\w*)(?:<[^;=()]*>)?\s+([a-z]\w*)\s*;", re.M)
_PREFIX = re.compile(r'@RequestMapping\(\s*(?:value\s*=\s*|path\s*=\s*)?"([^"]*)"\s*\)\s*(?:@[^\n]*\n\s*)*(?:public\s+)?(?:final\s+)?class\b')
_MAPPING = re.compile(r'@(Get|Post|Put|Delete|Patch)Mapping(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?"([^"]*)"[^)]*\))?')
_SQL_TABLE_FIG = re.compile(r"\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z]+_[a-z_]+)", re.I)
_MEMBER_CALL = re.compile(r"\b([a-z]\w*)\.([a-z]\w*)\s*\(")
_IDENT = re.compile(r"\b([A-Z]\w*)\b")
_METHOD_DECL = re.compile(r"(?:^|\n)[ \t]*(?:(?:public|protected|private|static|final|synchronized|default)\s+)*"
                          r"(?:<[^>]+>\s+)?[\w<>\[\],.? ]*?\b([a-zA-Z_]\w*)\s*\([^;{}]*\)\s*(?:throws\s+[\w.,\s]+)?\{")
_STATIC_CALL = re.compile(r"\b([A-Z]\w*)\.([a-z]\w*)\s*\(")
_BARE_CALL = re.compile(r"(?<![.\w])([a-z]\w*)\s*\(")
_KEYWORDS = {"if", "for", "while", "switch", "catch", "return", "new", "synchronized", "super", "this"}


def _block(text: str, start: int) -> str:
    """The text of the brace block that opens at or after ``start``."""
    i = text.index("{", start)
    depth = 0
    for j in range(i, len(text)):
        depth += {"{": 1, "}": -1}.get(text[j], 0)
        if depth == 0:
            return text[i:j + 1]
    return text[i:]


class _FigClass:
    def __init__(self, path: Path, root: Path):
        raw = path.read_text(encoding="utf-8")
        self.name = path.stem
        parts = path.relative_to(root).parts  # com/figlms/<module>/<api|internal>/X.java
        self.module = parts[2] if len(parts) > 3 else None
        self.api = len(parts) > 4 and parts[3] == "api"
        self.text = _JAVA_COMMENT.sub(lambda m: m.group(0) if m.group(0).startswith('"') else " ", raw)
        self.code = _JAVA_STRING.sub('""', self.text)
        self.bean = bool(_BEAN.search(self.code))
        self.interface = self.api and bool(_INTERFACE.search(self.code)) and not self.bean
        m = _IMPLEMENTS.search(self.code)
        self.implements = [s.strip().split("<")[0].split(".")[-1] for s in m.group(1).split(",")] if m else []
        self.fields = {name: typ for typ, name in _FIELD.findall(self.code)}
        self.tables = sorted({t.lower() for t in _SQL_TABLE_FIG.findall(self.text)}, key=self.text.lower().index)
        self.controller = "Controller" in self.name and self.bean
        self.methods: dict[str, list[str]] = defaultdict(list)
        for m in _METHOD_DECL.finditer(self.text):
            if m.group(1) not in _KEYWORDS:
                self.methods[m.group(1)].append(_block(self.text, m.end() - 1))


def _calls(c: _FigClass, body: str, eligible: dict) -> list[tuple[str, str, str]]:
    """(class, method, example) for every call in ``body`` to an eligible class or to ``c`` itself."""
    out = []
    code = _JAVA_STRING.sub('""', body)
    for field, method in _MEMBER_CALL.findall(code):
        typ = c.fields.get(field)
        if typ in eligible:
            out.append((typ, method, f"{field}.{method}()"))
    for typ, method in _STATIC_CALL.findall(code):
        if typ in eligible or typ == c.name:
            out.append((typ, method, f"{typ}.{method}()"))
    for method in _BARE_CALL.findall(code):
        if method in c.methods and method not in _KEYWORDS:
            out.append((c.name, method, f"{method}()"))
    return out


def fig_graph(java_root: Path, flows: dict[str, list[str]]) -> dict:
    java_root = Path(java_root)
    classes = {c.name: c for c in (_FigClass(p, java_root) for p in sorted(java_root.rglob("*.java")))}
    eligible = {n: c for n, c in classes.items() if c.bean or c.interface}
    impls = defaultdict(list)
    for c in classes.values():
        for i in c.implements:
            if i in eligible and eligible[i].interface and c.bean:
                impls[i].append(c.name)

    endpoints = []  # (method, regex, template, controller, body)
    for c in classes.values():
        if not c.controller:
            continue
        m = _PREFIX.search(c.text)
        prefix = m.group(1) if m else ""
        for mm in _MAPPING.finditer(c.text):
            template = prefix + (mm.group(2) or "")
            rx = re.compile("^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(template)) + "$")
            endpoints.append((mm.group(1).upper(), rx, template, c, _block(c.text, mm.end())))

    def layer_of(c: _FigClass) -> int:
        return 3 if c.tables else 2

    g = _Graph()
    for flow, reqs in flows.items():
        for req in reqs:
            method, path = _request(req)
            hits = [e for e in endpoints if e[0] == method and e[1].match(path)]
            if not hits:
                raise ValueError(f"no Fig endpoint for {req}")
            _, _, template, ctl, body = max(hits, key=lambda e: len(re.sub(r"\{[^}]+\}", "", e[2])))
            ep = f"{method} {template}"
            g.node(ep, 0, flow, module=ctl.module, kind="endpoint")
            g.node(ctl.name, 1, flow, module=ctl.module, kind="controller")
            g.edge(ep, ctl.name, flow)
            todo = [(ctl.name, None, body)]
            seen = set()
            while todo:
                cname, method, given = todo.pop()
                if (cname, method) in seen:
                    continue
                seen.add((cname, method))
                c = classes[cname]
                if c is not ctl:
                    g.node(cname, layer_of(c), flow, module=c.module, kind="interface" if c.interface else "class")
                if c.interface:
                    for impl in impls[cname]:
                        g.edge(cname, impl, flow, f"{method}()")
                        todo.append((impl, method, None))
                    continue
                bodies = [given] if given is not None else c.methods.get(method, [])
                for b in bodies:
                    for dst, m, via in _calls(c, b, eligible):
                        if dst != cname:
                            g.edge(cname, dst, flow, via)
                        todo.append((dst, m, None))
                    for t in sorted({t.lower() for t in _SQL_TABLE_FIG.findall(b)}):
                        mod = next((mm for p, mm in FIG_TABLE_PREFIX.items() if t.startswith(p)), None)
                        g.node(t, 4, flow, module=mod, kind="table")
                        g.edge(cname, t, flow)
    return g.result()


# ---------------------------------------------------------------- Moodle

_REQ_PATH = re.compile(
    r"\b(?:require|include)(?:_once)?\s*\(?\s*(?:\$CFG->dirroot\s*\.\s*|__DIR__\s*\.\s*|dirname\(__FILE__\)\s*\.\s*)?"
    r"['\"]([^'\"]+\.php)['\"]")
_USES_DB = re.compile(r"\$DB->")


class _MoodleIndex:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.schema = known_tables(self.root)
        if not self.schema:
            raise FileNotFoundError(f"no db/install.xml under {root}")
        self.files: dict[str, tuple[str, str]] = {}
        self.funcs = defaultdict(set)
        self.classes = defaultdict(set)
        for rel, src in _php_files(self.root):
            nc = _strip_comments(src)
            code = _strip_strings(nc)
            self.files[rel] = (nc, code)
            for name in _TOP_FUNCTION.findall(code):
                self.funcs[name.lower()].add(rel)
            ns = _NAMESPACE.search(code)
            for name in _CLASS_DEF.findall(code):
                self.classes[(f"{ns.group(1)}\\{name}" if ns else name).lower()].add(rel)

    def _one(self, s: set[str]) -> str | None:
        return next(iter(s)) if len(s) == 1 else None

    def refs(self, rel: str) -> dict[str, str | None]:
        """Files ``rel`` uses -> one example (function or class name, or the required path)."""
        nc, code = self.files[rel]
        out: dict[str, str | None] = {}
        here = Path(rel).parent
        for p in _REQ_PATH.findall(nc):
            if p.endswith("config.php"):
                target = "lib/setup.php"
            elif p.startswith("/"):
                target = p.lstrip("/")
            else:
                target = (here / p).as_posix()
                parts = []
                for seg in target.split("/"):
                    if seg == "..":
                        parts and parts.pop()
                    elif seg not in ("", "."):
                        parts.append(seg)
                target = "/".join(parts)
            if target in self.files:
                out.setdefault(target, Path(target).name)
        for name in _CALL.findall(code):
            f = self._one(self.funcs.get(name.lower(), set()))
            if f:
                out.setdefault(f, f"{name}()")
        ns = _NAMESPACE.search(code)
        imported = {fqn.rsplit("\\", 1)[-1].lower(): fqn.lower() for fqn in _USE.findall(code)}
        names = [fqn for fqn in _USE.findall(code)] + _FQN_REF.findall(code)
        for a, b in _CLASS_REF.findall(code):
            n = (a or b).lstrip("\\")
            if n.lower() in {"self", "static", "parent"}:
                continue
            names.append(imported.get(n.lower()) or (f"{ns.group(1)}\\{n}" if ns and "\\" not in n else n))
        for n in names:
            f = self._one(self.classes.get(n.lower(), set())) or self._one(self.classes.get(n.split("\\")[-1].lower(), set()))
            if f:
                out.setdefault(f, n.split("\\")[-1])
        out.pop(rel, None)
        return out

    def tables(self, rel: str) -> list[str]:
        nc, _ = self.files[rel]
        seen = []
        for t in _DML_TABLE.findall(nc) + _SQL_TABLE.findall(nc):
            if t in self.schema and t not in seen:
                seen.append(t)
        return seen

    def uses_db(self, rel: str) -> bool:
        return bool(_USES_DB.search(self.files[rel][1]))


def moodle_graph(root: Path, flows: dict[str, list[str]], index: _MoodleIndex | None = None) -> dict:
    from moodle_deps import table_owner

    ix = index or _MoodleIndex(root)
    g = _Graph()
    mod = lambda rel: _module_of(rel, MOODLE_MODULES) or "core"
    for flow, reqs in flows.items():
        members = set()
        for req in reqs:
            method, path = _request(req)
            rel = path.strip("/")
            rel = rel + "/index.php" if not rel.endswith(".php") else rel
            if rel not in ix.files:
                raise ValueError(f"no Moodle page script for {req}")
            url = f"{method} /{rel}"
            g.node(url, 0, flow, module=mod(rel), kind="endpoint")
            g.node(rel, 1, flow, module=mod(rel), kind="page")
            g.edge(url, rel, flow)
            members.add(rel)
            for dst, via in ix.refs(rel).items():
                if dst.startswith("lib/dml/"):
                    continue
                g.node(dst, 2, flow, module=mod(dst), kind="file")
                g.edge(rel, dst, flow, via)
                members.add(dst)
        for rel in members:
            for dst, via in ix.refs(rel).items():
                if dst in members and g.nodes[dst]["layer"] >= 1:
                    g.edge(rel, dst, flow, via)
            if ix.uses_db(rel):
                g.node("$DB", 3, flow, module="core", kind="dml")
                g.edge(rel, "$DB", flow)
            for t in ix.tables(rel):
                g.node(t, 4, flow, module=table_owner(t) or "core", kind="table")
                g.edge(rel, t, flow)
    return g.result()
