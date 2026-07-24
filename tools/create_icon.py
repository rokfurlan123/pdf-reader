#!/usr/bin/env python3

from pathlib import Path

from PIL import Image, ImageDraw


root = Path(__file__).resolve().parents[1]
output = root / "assets" / "PdfReader.ico"
output.parent.mkdir(parents=True, exist_ok=True)

image = Image.new("RGBA", (256, 256), (26, 78, 69, 255))
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((0, 0, 255, 255), radius=48, fill=(26, 78, 69, 255))
draw.polygon(
    [(62, 38), (151, 38), (194, 81), (194, 218), (62, 218)],
    fill=(255, 253, 247, 255),
)
draw.polygon([(151, 38), (151, 83), (194, 83)], fill=(216, 231, 223, 255))
for y, right in ((116, 166), (145, 166), (174, 145)):
    draw.line((91, y, right, y), fill=(213, 99, 50, 255), width=14)

image.save(
    output,
    format="ICO",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64),
           (128, 128), (256, 256)],
)
print(output)
