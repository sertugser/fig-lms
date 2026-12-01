import json
import sys
from collections import Counter
from pathlib import Path

folder = Path(sys.argv[1])
data = json.loads((folder / "metrics.json").read_text(encoding="utf-8"))

contrast = Counter()
targets = {}
unnamed = Counter()
sizes = Counter()
radii = Counter()
shadows = Counter()
titles = Counter()
overflow = {}
headings = {}

for name, m in data.items():
    for item in m["contrast"]:
        contrast[(item["element"], item["ratio"], item["need"])] += 1
    for item in m["targets"]:
        targets.setdefault((item["element"], item["width"], item["height"]), []).append(name)
    for item in m["unnamed"]:
        unnamed[item] += 1
    sizes.update(m["sizes"])
    radii.update(m["radii"])
    shadows.update(m["shadows"])
    titles[m["title"]] += 1
    if m["overflow"] > 0:
        overflow[name] = m["overflow"]
    if m["h1"] != 1 or m["skippedHeadings"] or m["mainLandmarks"] != 1:
        headings[name] = (m["h1"], m["headings"], m["skippedHeadings"], m["mainLandmarks"])

print("states measured:", len(data))
print("titles:", dict(titles))
print("overflow:", overflow)
print("contrast failures:", len(contrast))
for (element, ratio, need), count in contrast.most_common(40):
    print(f"  {ratio} < {need}  x{count}  {element}")
print("targets under 44px:", len(targets))
for (element, width, height), names in sorted(targets.items(), key=lambda kv: -len(kv[1]))[:45]:
    print(f"  {width}x{height}  x{len(names)}  {element}  e.g. {names[0]}")
print("unnamed controls:", dict(unnamed))
print("headings/landmarks (h1 count, levels, skipped, main):")
for name, value in headings.items():
    if name.endswith("-desktop"):
        print("  ", name, value)
print("font sizes:", len(sizes), sorted(sizes.items(), key=lambda kv: float(kv[0][:-2])))
print("radii:", len(radii), radii.most_common())
print("shadows:", len(shadows), shadows.most_common())
