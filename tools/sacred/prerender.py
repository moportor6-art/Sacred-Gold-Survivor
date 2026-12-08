"""Pre-render de los modelos 3D de Sacred a sprites en 16 direcciones, empaquetados como el D2.

Para cada entidad (y aspecto de armadura) de entities.json y cada modo de animación:
  render (OpenGL sin pantalla) -> recorte -> atlas WebP + sprite.json (formato de D2)

Calidades:
  alta  = texturas originales, sprites a escala 1
  ultra = texturas escaladas con IA (upscale_tex.py), sprites a escala 2 (el doble de píxeles)

Uso:
  python3 -I prerender.py <PAK dir> <salida assets/sacred> --calidad alta|ultra
         [--texdir stage/tex2x] [--solo gladiador,lobo] [--lista-texturas]

Direcciones como el D2: 0 = Sur y en sentido horario (1 = Sur-suroeste … 4 = Oeste … 8 = Norte).
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import Models, Anim, Piece, Character, pose_world  # noqa: E402
from render_gl import render  # noqa: E402
from tex import Pak as TexPak, index as tex_index, decode  # noqa: E402

DIRS = 16
LOOPS = {'nu', 'rn'}  # animaciones en bucle; el resto se muestrea de principio a fin
PITCH = 35.0
HERO_PX = 80          # altura aproximada del héroe en píxeles de juego (escala 1)
REF_HEIGHT = 77.6     # altura del Gladiador en unidades del modelo
ANCHOR = (0.5, 0.64)  # pies en el lienzo de render
MAX_SHEET = 4096


def forward_vector(body, anim):
    """Hacia dónde mira el modelo (plano XY). Cuadrúpedos: de la pelvis a la cabeza;
    bípedos: de los talones a las puntas de los pies."""
    W = pose_world(body.bones, body.names, anim, 0.0)
    pos = {n: W[i][3, :3] for i, n in enumerate(body.names)}
    f = None
    if 'Bip01 Head' in pos and 'Bip01 Pelvis' in pos:
        hp = (pos['Bip01 Head'] - pos['Bip01 Pelvis'])[:2]
        if np.linalg.norm(hp) > 10:
            f = hp
    if f is None:
        toes = [pos[n] for n in ('Bip01 L Toe0', 'Bip01 R Toe0') if n in pos]
        feet = [pos[n] for n in ('Bip01 L Foot', 'Bip01 R Foot') if n in pos]
        f = (np.mean(toes, 0) - np.mean(feet, 0))[:2] if toes and feet else np.array([0.0, -1.0])
    n = np.linalg.norm(f)
    return f / n if n > 1e-6 else np.array([0.0, -1.0])


def yaw_for_dir(d, fwd):
    a = math.radians(90 + d * 360.0 / DIRS)
    dx, dy = math.cos(a), math.sin(a)          # pantalla, y hacia abajo
    target = math.atan2(-dy, dx)                # en el mundo, +Y se aleja de la cámara
    return math.degrees(target - math.atan2(fwd[1], fwd[0]))


def trim(im):
    bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    return bb


def pack(frames, out_dir, base, quality):
    """frames: {(dir, i): (PIL recortada, ox, oy)} -> hojas WebP y tabla de frames."""
    items = sorted(frames.items(), key=lambda kv: -kv[1][0].size[1])
    sheets, placed = [], {}
    cur = None
    x = y = shelf = 0
    for key, (im, ox, oy) in items:
        w, h = im.size
        if cur is None or x + w > MAX_SHEET:
            x, y, shelf = 0, y + shelf, 0
        if cur is None or y + h > MAX_SHEET:
            cur = []
            sheets.append(cur)
            x = y = shelf = 0
        cur.append((x, y, im))
        placed[key] = [len(sheets) - 1, x, y, w, h, ox, oy]
        x += w + 1
        shelf = max(shelf, h + 1)
    names = []
    for si, sh in enumerate(sheets):
        W = max(px + im.size[0] for px, py, im in sh)
        H = max(py + im.size[1] for px, py, im in sh)
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for px, py, im in sh:
            img.paste(im, (px, py))
        name = '%s_%d.webp' % (base, si)
        img.save(os.path.join(out_dir, name), 'WEBP', quality=quality, method=6, alpha_quality=90)
        names.append(name)
    return names, placed


def entity_variants(cfg):
    asp = cfg.get('aspects')
    if not asp:
        return [('', [])]
    return [('-' + k, v) for k, v in asp.items()]


def collect_textures(M, cfg):
    names = set()
    for _, pieces in entity_variants(cfg):
        g = M.load(cfg['body'])
        names |= {p['tex'] for p in Piece(g, cfg.get('tex'), cfg.get('drop', ())).parts}
        for grn, tmap in pieces:
            names |= {p['tex'] for p in Piece(M.load(grn), tmap).parts}
    return names


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pakdir')
    ap.add_argument('out')
    ap.add_argument('--calidad', default='alta', choices=['alta', 'ultra'])
    ap.add_argument('--texdir', default='')
    ap.add_argument('--solo', default='')
    ap.add_argument('--webp', type=int, default=88)
    ap.add_argument('--lista-texturas', action='store_true')
    a = ap.parse_args()

    cfgs = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'entities.json')))
    cfgs = {k: v for k, v in cfgs.items() if not k.startswith('_')}
    if a.solo:
        cfgs = {k: v for k, v in cfgs.items() if k in a.solo.split(',')}
    M = Models(os.path.join(a.pakdir, 'models.pak'))
    if a.lista_texturas:
        allt = set()
        for cfg in cfgs.values():
            allt |= collect_textures(M, cfg)
        print(' '.join(sorted(t for t in allt if t)))
        return

    T = TexPak(os.path.join(a.pakdir, 'texture.pak'))
    TI = tex_index(T)
    scale = 2 if a.calidad == 'ultra' else 1
    ppu = HERO_PX * scale / (REF_HEIGHT * math.cos(math.radians(PITCH)))
    tex_cache = {}

    def texture(name):
        if name not in tex_cache:
            arr = None
            if a.calidad == 'ultra' and a.texdir:
                p = os.path.join(a.texdir, os.path.splitext(name)[0] + '.png')
                if os.path.exists(p):
                    arr = np.asarray(Image.open(p).convert('RGBA'), np.float32) / 255
            if arr is None and name in TI:
                arr = np.asarray(decode(T, TI[name]), np.float32) / 255
            tex_cache[name] = arr
        return tex_cache[name]

    root = os.path.join(a.out, a.calidad)
    index_path = os.path.join(root, 'index.json')
    index = json.load(open(index_path)) if os.path.exists(index_path) else {}
    for eid, cfg in cfgs.items():
        body = Piece(M.load(cfg['body']), cfg.get('tex'), cfg.get('drop', ()))
        anims = {m: (Anim(M.load(f)), n) for m, (f, n) in cfg['anims'].items()}
        fwd = forward_vector(body, anims.get('rn', next(iter(anims.values())))[0])
        allv = np.concatenate([p['verts'] for p in body.parts])
        # punto de los pies: centro (XY) del cuerpo en el primer frame de "quieto"
        A0 = anims.get('nu', next(iter(anims.values())))[0]
        v0 = np.concatenate([p['verts'] for p in Character(body).frame(A0, 0.0)])
        center = np.array([(v0[:, 0].min() + v0[:, 0].max()) / 2, (v0[:, 1].min() + v0[:, 1].max()) / 2, 0.0])
        ext = np.ptp(allv, axis=0).max()
        size = int(math.ceil(ext * ppu * 2.3 / 8) * 8)
        for suffix, pieces in entity_variants(cfg):
            ch = Character(body, [Piece(M.load(g), tm) for g, tm in pieces])
            tid = eid + suffix
            od = os.path.join(root, cfg['kind'], tid)
            os.makedirs(od, exist_ok=True)
            out = {'id': tid, 'name': cfg['name'] + (' (' + suffix[1:] + ')' if suffix else ''),
                   'scale': scale, 'anims': {}}
            for mode, (A, n) in anims.items():
                frames = {}
                for d in range(DIRS):
                    yaw = yaw_for_dir(d, fwd)
                    for i in range(n):
                        t = A.length * i / max(n - 1, 1) if mode not in LOOPS else A.length * i / n
                        ps = ch.frame(A, t)
                        tx = {p['tex']: texture(p['tex']) for p in ps if p['tex']}
                        tx = {k: v for k, v in tx.items() if v is not None}
                        im = render(ps, tx, yaw=yaw, pitch=PITCH, size=size, scale=ppu,
                                    center=center, ss=2, anchor=ANCHOR)
                        bb = trim(im)
                        if bb is None:
                            continue
                        ax, ay = size * ANCHOR[0], size * ANCHOR[1]
                        frames[(d, i)] = (im.crop(bb).copy(), int(round(bb[0] - ax)), int(round(bb[1] - ay)))
                sheets, placed = pack(frames, od, mode, a.webp)
                table = [[placed.get((d, i)) for i in range(n)] for d in range(DIRS)]
                fps = round(n / A.length, 2) if A.length > 0 else 10
                out['anims'][mode] = {'fps': fps, 'event': (n // 2 if mode == 'a1' else None),
                                      'dirs': DIRS, 'n': n, 'sheets': sheets, 'frames': table}
                print(a.calidad, tid, mode, len(frames), 'frames', len(sheets), 'hojas', flush=True)
            with open(os.path.join(od, 'sprite.json'), 'w') as f:
                json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
            lst = index.setdefault(cfg['kind'], [])
            if tid not in lst:
                lst.append(tid)
                lst.sort()
    with open(index_path, 'w') as f:
        json.dump(index, f, ensure_ascii=False)


if __name__ == '__main__':
    main()
