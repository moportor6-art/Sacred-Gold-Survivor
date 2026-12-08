"""Texturas de texture.pak (Sacred Gold) -> PNG.

Cada entrada: 0x50 bytes de cabecera + datos.
  0x00 nombre (32 bytes, .TGA)   0x20 u16 ancho   0x22 u16 alto   0x24 u8 tipo   0x25 u32 tamaño de datos
  tipo 4: zlib -> ARGB4444 (16 bits)       tipo 6: BGRA8 sin comprimir
El tamaño de la tabla del .pak cuenta solo los datos, no la cabecera.

Uso: python3 -I tex.py <texture.pak> <salida> [prefijo ...]
"""
import os
import struct
import sys
import zlib

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pak import Pak  # noqa: E402

HDR = 0x50


def index(p):
    out = {}
    for i in p.used():
        p.f.seek(p.entries[i][1])
        out[p.f.read(32).split(b'\0')[0].decode('latin1')] = i
    return out


def decode(p, i):
    flags, off, size = p.entries[i]
    p.f.seek(off)
    d = p.f.read(HDR + size)
    w, h = struct.unpack_from('<HH', d, 32)
    typ = d[36]
    body = d[HDR:]
    if typ == 4:
        raw = zlib.decompress(body)
        a = np.frombuffer(raw[:w * h * 2], dtype='<u2').reshape(h, w)
        ch = [((a >> s) & 15) * 17 for s in (8, 4, 0, 12)]
        return Image.fromarray(np.dstack(ch).astype('uint8'), 'RGBA')
    if typ == 6:
        im = np.frombuffer(body[:w * h * 4], dtype='uint8').reshape(h, w, 4)[:, :, [2, 1, 0, 3]]
        return Image.fromarray(np.ascontiguousarray(im), 'RGBA')
    raise ValueError('tipo de textura desconocido %d' % typ)


if __name__ == '__main__':
    p = Pak(sys.argv[1])
    out = sys.argv[2]
    pref = tuple(sys.argv[3:])
    os.makedirs(out, exist_ok=True)
    idx = index(p)
    n = 0
    for name, i in sorted(idx.items()):
        if pref and not name.startswith(pref):
            continue
        dst = os.path.join(out, os.path.splitext(name)[0] + '.png')
        if os.path.exists(dst):
            continue
        decode(p, i).save(dst)
        n += 1
    print('texturas:', n)
