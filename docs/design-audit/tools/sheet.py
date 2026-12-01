import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

folder = Path(sys.argv[1])
output = Path(sys.argv[2])
label = sys.argv[3]
names = sys.argv[4].split(",")
columns = int(sys.argv[5])
width = int(sys.argv[6])
limit = int(sys.argv[7]) if len(sys.argv) > 7 else 2000

try:
    font = ImageFont.truetype("arialbd.ttf", 16)
except OSError:
    font = ImageFont.load_default()

tiles = []
for name in names:
    image = Image.open(folder / f"{name}-{label}.jpg").convert("RGB")
    height = round(image.height * width / image.width)
    image = image.resize((width, height), Image.LANCZOS)
    if image.height > limit:
        image = image.crop((0, 0, width, limit))
    tile = Image.new("RGB", (width, image.height + 26), (40, 40, 40))
    ImageDraw.Draw(tile).text((6, 4), name, font=font, fill=(255, 255, 255))
    tile.paste(image, (0, 26))
    tiles.append(tile)

rows = [tiles[i : i + columns] for i in range(0, len(tiles), columns)]
total_height = sum(max(t.height for t in row) + 10 for row in rows)
sheet = Image.new("RGB", (columns * (width + 10), total_height), (120, 120, 120))
y = 0
for row in rows:
    x = 0
    for tile in row:
        sheet.paste(tile, (x, y))
        x += width + 10
    y += max(t.height for t in row) + 10
output.parent.mkdir(parents=True, exist_ok=True)
sheet.save(output, quality=85)
print(output, sheet.size)
