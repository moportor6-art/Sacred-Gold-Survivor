"""Suelo de las arenas: patrón isométrico sin costuras hecho con losetas originales de Sacred.

Las texturas ISO*.TGA de texture.pak son atlas de losetas en rombo de 100x50. Se recortan las
losetas completas y se colocan en rejilla isométrica, envolviendo los bordes para que el patrón
se repita sin costuras.

Uso: python3 -I ground.py <texture.pak> <salida.png> ISO607.TGA [ISO3707.TGA ...] [--semilla 3]
"""
import os
import random
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import Pak, index, decode  # noqa: E402

TW, TH = 100, 50


def diamonds(im):
    a = np.asarray(im)
    mask = (a[..., 3] > 200) & ~(a[..., :3].min(-1) > 235)
    lab, _ = ndimage.label(mask)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if w >= 99 and h >= 48 and (lab[sl] == i).sum() > 0.45 * TW * TH:
            crop = a[sl].copy()
            crop[..., 3] = np.where(lab[sl] == i, 255, 0)
            out.append(Image.fromarray(crop, 'RGBA'))
    return out


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    seed = int(sys.argv[sys.argv.index('--semilla') + 1]) if '--semilla' in sys.argv else 3
    pak, out, names = args[0], args[1], args[2:]
    p = Pak(pak)
    idx = index(p)
    tiles = []
    for n in names:
        tiles += diamonds(decode(p, idx[n]))
    rnd = random.Random(seed)
    W, H = TW * 10, TH * 10
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for r in range(-1, H // (TH // 2) + 1):
        for c in range(-1, W // TW + 1):
            t = rnd.choice(tiles)
            x = c * TW + (r % 2) * (TW // 2) - TW // 2
            y = r * (TH // 2) - TH // 2
            for dx in (-W, 0, W):
                for dy in (-H, 0, H):
                    img.alpha_composite(t, (x + dx, y + dy)) if -TW < x + dx < W and -TH < y + dy < H else None
    bg = Image.new('RGBA', (W, H), tuple(int(v) for v in np.asarray(tiles[0])[..., :3].reshape(-1, 3).mean(0)) + (255,))
    bg.alpha_composite(img)
    bg.convert('RGB').save(out)
    print('losetas', len(tiles), '->', out)


if __name__ == '__main__':
    main()
