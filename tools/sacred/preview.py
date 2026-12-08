"""Vista previa de un modelo con animaciones: hoja de frames (PNG) y GIF animado.

Uso: python3 -I preview.py <PAK dir> <MODELO.GRN> <ANIM1.GRN,ANIM2.GRN,...> <salida sin extensión>
     [--yaw 250] [--frames 8] [--size 240] [--sin-piezas 0,3]
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Models, Anim, parts, pose, skin, bone_names  # noqa: E402
from render import render  # noqa: E402
from tex import Pak as TexPak, index as tex_index, decode  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pakdir')
    ap.add_argument('model')
    ap.add_argument('anims')
    ap.add_argument('out')
    ap.add_argument('--yaw', type=float, default=250)
    ap.add_argument('--pitch', type=float, default=35)
    ap.add_argument('--frames', type=int, default=8)
    ap.add_argument('--size', type=int, default=240)
    ap.add_argument('--sin-piezas', default='')
    a = ap.parse_args()

    M = Models(os.path.join(a.pakdir, 'models.pak'))
    T = TexPak(os.path.join(a.pakdir, 'texture.pak'))
    TI = tex_index(T)
    g = M.load(a.model)
    bones, names = g.bones(), bone_names(g)
    drop = {int(x) for x in a.sin_piezas.split(',') if x}
    ps = [p for k, p in enumerate(parts(g)) if k not in drop]
    tx = {p['tex']: np.asarray(decode(T, TI[p['tex']]), np.float32) / 255 for p in ps if p['tex'] in TI}
    allv = np.concatenate([p['verts'] for p in ps])
    scale = 0.7 * a.size / max(np.ptp(allv[:, 2]), 0.75 * np.ptp(allv[:, :2], axis=0).max())
    center = np.array([(allv[:, 0].min() + allv[:, 0].max()) / 2, (allv[:, 1].min() + allv[:, 1].max()) / 2, 0.0])
    anims = a.anims.split(',')
    sheet = Image.new('RGBA', (a.frames * a.size, len(anims) * a.size), (48, 44, 40, 255))
    d = ImageDraw.Draw(sheet)
    gif = []
    for r, an in enumerate(anims):
        A = Anim(M.load(an))
        for c in range(a.frames):
            S = pose(bones, names, A, A.length * c / a.frames)
            posed = [dict(p, verts=skin(p, S)) for p in ps]
            im = render(posed, tx, yaw=a.yaw, pitch=a.pitch, size=a.size, scale=scale, center=center, ss=2)
            sheet.alpha_composite(im, (c * a.size, r * a.size))
            fr = Image.new('RGBA', (a.size, a.size), (48, 44, 40, 255))
            fr.alpha_composite(im)
            gif.append(fr.convert('RGB'))
        d.text((4, r * a.size + 4), an, fill=(255, 255, 255, 255))
    sheet.convert('RGB').save(a.out + '.png')
    gif[0].save(a.out + '.gif', save_all=True, append_images=gif[1:], duration=90, loop=0)


if __name__ == '__main__':
    main()
