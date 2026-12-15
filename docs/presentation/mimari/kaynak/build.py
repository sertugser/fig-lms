"""Builds docs/presentation/final/mimari-{1-katmanlar,2-kod-sehri,3-backend-graf}.html: one self-contained file each (JS bundle, CSS and fonts inline, no network).

Usage: npm ci, then python build.py [v1|v2|v3]."""
import argparse, base64, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
TOOLS = HERE
FONTS = os.path.join(REPO, "frontend", "node_modules", "@fontsource-variable")
OUT = os.path.join(REPO, "docs", "presentation", "final")  # next to the deck, so its links need only the file name


def font(rel):
    with open(os.path.join(FONTS, rel), "rb") as f:
        return "data:font/woff2;base64," + base64.b64encode(f.read()).decode()


def build(version, target):
    src = os.path.join(HERE, version)
    bundle = os.path.join(OUT, f"{version}.bundle.js")
    esbuild = os.path.join(TOOLS, "node_modules", ".bin", "esbuild.cmd")
    subprocess.run([esbuild, os.path.join(src, "main.js"), "--bundle", "--format=iife", "--minify", "--target=es2020",
                    "--loader:.json=json", f"--outfile={bundle}", "--log-level=warning",
                    f"--alias:three={os.path.join(TOOLS, 'node_modules', 'three')}"],
                   check=True, cwd=TOOLS)
    css = open(os.path.join(HERE, "shared", "base.css"), encoding="utf-8").read()
    css = (css.replace("__FONT_BRICO_LATIN__", font(r"bricolage-grotesque\files\bricolage-grotesque-latin-wght-normal.woff2"))
              .replace("__FONT_BRICO_EXT__", font(r"bricolage-grotesque\files\bricolage-grotesque-latin-ext-wght-normal.woff2"))
              .replace("__FONT_ATK_LATIN__", font(r"atkinson-hyperlegible-next\files\atkinson-hyperlegible-next-latin-wght-normal.woff2"))
              .replace("__FONT_ATK_EXT__", font(r"atkinson-hyperlegible-next\files\atkinson-hyperlegible-next-latin-ext-wght-normal.woff2")))
    css += "\n" + open(os.path.join(src, "style.css"), encoding="utf-8").read()
    js = open(bundle, encoding="utf-8").read().replace("</script", "<\\/script")
    html = open(os.path.join(src, "index.html"), encoding="utf-8").read()
    html = html.replace("/*__CSS__*/", css).replace("/*__JS__*/", js)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w", encoding="utf-8") as f:
        f.write(html)
    os.remove(bundle)
    print(target, round(os.path.getsize(target) / 1024), "KB")


names = {"v1": "mimari-1-katmanlar.html", "v2": "mimari-2-kod-sehri.html", "v3": "mimari-3-backend-graf.html"}
ap = argparse.ArgumentParser()
ap.add_argument("versions", nargs="*", choices=[[], *names], default=[])
ap.add_argument("--out", help="output file (one version only)")
a = ap.parse_args()
for v in a.versions or names:
    build(v, os.path.abspath(a.out) if a.out else os.path.join(OUT, names[v]))
