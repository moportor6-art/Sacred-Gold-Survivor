"""Comprobación visual de un sprite.json: un frame de cada dirección colocado sobre su punto de pies.

Uso: python3 -I check_atlas.py <dir del sprite> <modo> <frame> <salida.png>
"""
import json
import os
import sys

from PIL import Image, ImageDraw

d, mode, fi, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
sp = json.load(open(os.path.join(d, 'sprite.json')))
an = sp['anims'][mode]
sheets = [Image.open(os.path.join(d, s)) for s in an['sheets']]
cell = 0
for row in an['frames']:
    for f in row:
        if f:
            cell = max(cell, abs(f[5]) + f[3], abs(f[6]) + f[4])
cell = int(cell * 1.2)
img = Image.new('RGBA', (cell * 8, cell * 2), (48, 44, 40, 255))
dr = ImageDraw.Draw(img)
for di in range(an['dirs']):
    f = an['frames'][di][fi % an['n']]
    cx, cy = (di % 8) * cell + cell // 2, (di // 8) * cell + int(cell * 0.7)
    dr.ellipse((cx - 12, cy - 5, cx + 12, cy + 5), outline=(90, 200, 90, 255))
    if f:
        s, x, y, w, h, ox, oy = f
        img.alpha_composite(sheets[s].crop((x, y, x + w, y + h)), (cx + ox, cy + oy))
    dr.text((cx - cell // 2 + 4, cy - int(cell * 0.7) + 4), str(di), fill=(255, 255, 255, 255))
img.convert('RGB').save(out)
