"""Obstáculos de las arenas (0.13): rombos de roca y lava animada, originales de Sacred.

- Rocas: rombos completos de 100x50 de los atlas de acantilados ISO6xx de texture.pak.
- Lava: los 50 cuadros animados A_LAVA00..49 (128x128, se repiten sin costuras).
Ultra usa las mismas texturas escaladas con IA (upscale_tex.py, x2) y recorta los mismos rombos.

Uso: python3 -I obstacles.py <texture.pak> <dir_x2> <assets/sacred>
Salida: <assets>/{alta,ultra}/world/{rocas.webp, lava.webp, world.json}
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import Pak, index, decode  # noqa: E402

ROCKS = [623, 624, 626, 628, 631, 632, 636, 645, 646, 648, 649, 651, 652, 654, 655]
LAVA = ['A_LAVA%02d.TGA' % i for i in range(50)]
COLS = 16


def boxes(im):
    """Rombos completos: (slice, máscara) de cada uno."""
    a = np.asarray(im)
    mask = (a[..., 3] > 200) & ~(a[..., :3].min(-1) > 235)
    lab, _ = ndimage.label(mask)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if w >= 99 and h >= 48 and (lab[sl] == i).sum() > 0.45 * 100 * 50:
            out.append((sl, lab[sl] == i))
    return out


def diamond_mask(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return (np.abs(x + 0.5 - w / 2) / (w / 2) + np.abs(y + 0.5 - h / 2) / (h / 2)) <= 1.02


def main():
    pak, dir2x, assets = sys.argv[1:4]
    p = Pak(pak)
    idx = index(p)
    for q, s in (('alta', 1), ('ultra', 2)):
        tw, th = 100 * s, 50 * s
        dm = diamond_mask(tw, th)
        tiles = []
        groups = []  # [inicio, cantidad] por atlas: un mismo acantilado usa un solo atlas (tono parejo)
        for n in ROCKS:
            groups.append([len(tiles), 0])
            src = decode(p, idx['ISO%d.TGA' % n])
            big = src if s == 1 else Image.open(os.path.join(dir2x, 'ISO%d.png' % n)).convert('RGBA')
            for sl, _ in boxes(src):
                # recorte metido 3 px (1x) hacia dentro: el borde del rombo trae restos del vecino
                # transparente, sobre todo tras escalar con IA, y dejaba costuras claras
                i = 3
                box = ((sl[1].start + 2 * i) * s, (sl[0].start + i) * s, (sl[1].stop - 2 * i) * s, (sl[0].stop - i) * s)
                t = big.crop(box).resize((tw, th), Image.LANCZOS)
                a = np.asarray(t).copy()
                a[..., 3] = np.where(dm, 255, 0)
                tiles.append(Image.fromarray(a, 'RGBA'))
                groups[-1][1] += 1
        rows = (len(tiles) + COLS - 1) // COLS
        atlas = Image.new('RGBA', (COLS * tw, rows * th))
        for k, t in enumerate(tiles):
            atlas.paste(t, ((k % COLS) * tw, (k // COLS) * th))
        out = os.path.join(assets, q, 'world')
        os.makedirs(out, exist_ok=True)
        atlas.save(os.path.join(out, 'rocas.webp'), quality=90, method=6)
        ls = 128 * s
        strip = Image.new('RGB', (ls * len(LAVA), ls))
        for k, n in enumerate(LAVA):
            im = decode(p, idx[n]) if s == 1 else Image.open(os.path.join(dir2x, n[:-4] + '.png'))
            strip.paste(im.convert('RGB').resize((ls, ls), Image.LANCZOS), (k * ls, 0))
        strip.save(os.path.join(out, 'lava.webp'), quality=88, method=6)
        meta = {'scale': s, 'tw': tw, 'th': th, 'cols': COLS, 'rocks': len(tiles), 'groups': groups,
                'lavaFrames': len(LAVA), 'lavaSize': ls}
        json.dump(meta, open(os.path.join(out, 'world.json'), 'w'))
        print(q, meta)


if __name__ == '__main__':
    main()
