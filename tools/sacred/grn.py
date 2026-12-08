"""Decodificador de modelos y animaciones Granny 1.2b (.GRN) de Sacred Gold.

Implementación propia. La estructura de los bloques se dedujo del archivo y se contrastó con la
documentación del formato que hay en el cliente libre de Ultima Online (proyecto Iris), que usa
la misma versión de Granny.

Cada .GRN dentro de models.pak lleva una cabecera de Sacred de 0x4A8 bytes, 2 bytes de relleno
(0xCCCC) y después el archivo Granny: 64 bytes de magia, una cabecera de secciones y secciones con
un árbol de bloques (tipo 0xCA5Exxxx, offset relativo a la sección, número de descendientes).
"""
import os
import struct
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pak import Pak  # noqa: E402

SACRED_HDR = 0x4A8


MAGIC = bytes.fromhex('2a3039041846')


def read_entry(pak, i):
    """Devuelve (nombre, bytes Granny) de la entrada i de models.pak.

    Cabecera de Sacred: nombre (32 bytes), u32 tamaño del Granny en 0x28. El Granny empieza
    en 0x100 (entradas tipo 65) o en 0x4AA (tipo 64, con relleno 0xCCCC): se localiza por su magia.
    """
    flags, off, size = pak.entries[i]
    pak.f.seek(off)
    blob = pak.f.read(size + 0x4B0)
    name = blob[:32].split(b'\0')[0].decode('latin1')
    gsize = struct.unpack_from('<I', blob, 0x28)[0]
    start = blob.find(MAGIC, 0x30, 0x600)
    if start < 0:
        raise ValueError('sin magia Granny: ' + name)
    return name, blob[start:start + gsize]


class Node:
    __slots__ = ('t', 'o', 'kids')

    def __init__(self, t, o):
        self.t, self.o, self.kids = t, o, []

    def find(self, t):
        for k in self.kids:
            if k.t == t:
                yield k

    def walk(self):
        yield self
        for k in self.kids:
            yield from k.walk()


class Granny:
    def __init__(self, data):
        self.d = data
        self.roots = []
        n = self.u(0x44)
        for k in range(n):
            o = 0x60 + k * 20
            S = self.u(o + 8)
            self.roots += self._section(S)
        self._index()

    # -- lectura básica
    def u(self, o):
        return struct.unpack_from('<I', self.d, o)[0]

    def us(self, o, n):
        return struct.unpack_from('<%dI' % n, self.d, o)

    def fs(self, o, n):
        return struct.unpack_from('<%df' % n, self.d, o)

    def _section(self, S):
        n = self.u(S)
        ents = [struct.unpack_from('<III', self.d, S + 16 + k * 12) for k in range(n)]
        pos = 0

        def rec(end):
            nonlocal pos
            out = []
            while pos < end:
                t, off, c = ents[pos]
                pos += 1
                nd = Node(t & 0xFFFF, S + off)
                nd.kids = rec(pos + c)
                out.append(nd)
            return out
        return rec(len(ents))

    def all(self, t):
        for r in self.roots:
            for nd in r.walk():
                if nd.t == t:
                    yield nd

    # -- índices de bloques: final de un bloque = inicio del siguiente bloque con datos
    def _index(self):
        offs = sorted({nd.o for r in self.roots for nd in r.walk()} | {len(self.d)})
        self._offs = offs

    def end_of(self, o):
        import bisect
        i = bisect.bisect_right(self._offs, o)
        return self._offs[i] if i < len(self._offs) else len(self.d)

    # -- textos y objetos (nombres de huesos, texturas…)
    def strings(self):
        out = []
        for nd in self.all(0x0200):
            n = self.u(nd.o)
            p = nd.o + 8
            lst = []
            for _ in range(n):
                e = self.d.index(b'\0', p)
                lst.append(self.d[p:e].decode('latin1'))
                p = e + 1
            out.append(lst)
        return out

    def objects(self):
        objs = []
        for root in self.all(0x0F03):
            for ob in root.find(0x0F00):
                kv = {}
                for kl in ob.find(0x0F05):
                    for key in kl.find(0x0F01):
                        k = self.u(key.o)
                        for vl in key.find(0x0F06):
                            for val in vl.find(0x0F02):
                                kv[k] = self.u(val.o + 4)
                objs.append(kv)
        return objs

    # -- mallas
    def meshes(self):
        out = []
        for m in self.all(0x0601):
            blk = {}
            for nd in m.walk():
                blk.setdefault(nd.t, nd.o)  # si hay varios juegos de UV, el primero es el que usan los materiales
            pts_o, nrm_o, tex_o = blk.get(0x0801), blk.get(0x0802), blk.get(0x0803)
            wt_o, pol_o, id_o = blk.get(0x0702), blk.get(0x0901), blk.get(0x0F04)
            mesh = {'id': self.u(id_o) if id_o is not None else 0}
            E = self.end_of
            mesh['points'] = np.array(self.fs(pts_o, (E(pts_o) - pts_o) // 12 * 3), 'f4').reshape(-1, 3)
            mesh['normals'] = np.array(self.fs(nrm_o, (E(nrm_o) - nrm_o) // 12 * 3), 'f4').reshape(-1, 3)
            uv = np.array(self.fs(tex_o + 4, (E(tex_o) - tex_o - 4) // 12 * 3), 'f4').reshape(-1, 3)
            mesh['uv'] = uv[:, :2]
            weights = []
            if wt_o is not None:
                n = self.u(wt_o)
                p = wt_o + 12
                for _ in range(n):
                    k = self.u(p)
                    p += 4
                    ws = []
                    for _ in range(k):
                        b, w = struct.unpack_from('<If', self.d, p)
                        ws.append((b, w))
                        p += 8
                    weights.append(ws)
            mesh['weights'] = weights
            npol = (E(pol_o) - pol_o) // 24
            mesh['faces'] = np.array(self.us(pol_o, npol * 6), 'i4').reshape(-1, 6)
            out.append(mesh)
        return out

    # -- materiales: (malla, material) -> lista de polígonos con índices de UV
    def texture_polys(self):
        """[(indice_malla, indice_material_1based, array Nx4 [poligono, uv0, uv1, uv2])]"""
        out = []
        for e2 in self.all(0x0E02):
            mi, mat_i = self.us(e2.o, 2)
            e6 = next(e2.find(0x0E06))
            n = self.u(e6.o)
            stride = (self.end_of(e6.o) - e6.o - 4) // n if n else 16
            p = e6.o + 4
            polys = []
            for _ in range(n):
                if stride >= 28:
                    w = self.us(p, 7)
                    polys.append((w[0], w[2], w[4], w[6]))
                else:
                    polys.append(self.us(p, 4))
                p += stride
            out.append((mi, mat_i, np.array(polys, 'i4')))
        return out

    def material_textures(self):
        """Nombre de textura (.TGA de texture.pak) de cada material, en orden (índice 1-based)."""
        objs = self.objects()
        text = self.strings()[-1]
        key = text.index('__ObjectName')
        tex_names = []
        for t in self.all(0x0301):
            oid = self.u(next(t.find(0x0F04)).o)
            tex_names.append(text[objs[oid - 1][key]].upper() + '.TGA')
        mats = []
        for m in self.all(0x0D00):
            ti = self.u(next(m.find(0x0D03)).o + 4)
            mats.append(tex_names[ti - 1] if 0 < ti <= len(tex_names) else None)
        return mats

    # -- esqueleto
    def bones(self):
        out = []
        for nd in self.all(0x0506):
            parent = self.u(nd.o)
            t = self.fs(nd.o + 4, 3)
            q = self.fs(nd.o + 16, 4)
            sc = np.array(self.fs(nd.o + 32, 9)).reshape(3, 3)  # escala/cizalla (Biped la usa mucho)
            out.append({'parent': parent, 't': np.array(t), 'q': np.array(q), 's': sc})
        return out

    def bone_ties(self):
        return [self.u(nd.o) for nd in self.all(0x0C0A)]

    def bone_objptrs(self):
        a = next(self.all(0x0C02), None)
        b = next(self.all(0x0C05), None)
        if a is None or b is None:
            return []
        return list(self.us(a.o, (b.o - a.o) // 4))

    def bone_objects(self):
        out = []
        for b in self.all(0x0B00):
            for o in b.find(0x0F04):
                out.append(self.u(o.o))
        return out

    # -- animaciones
    def anims(self, baked_dt=0.05375):
        """Pistas por hueso. Hay dos codificaciones:
        - con claves: id, 5 desconocidos, nº de claves (traslación, rotación, escala), 4 desconocidos,
          tiempos de cada pista y luego claves (12 B traslación, 16 B cuaternión, 36 B escala 3x3)
        - "horneada" (id, 0, 0, ...): frames de 68 B desde id+12: tiempo, traslación,
          cuaternión y escala 3x3."""
        out = []
        for nd in self.all(0x1204):
            o = nd.o
            bid = self.u(o)
            w = self.us(o, 4)
            if w[1] == 0 and w[2] == 0:
                n = (self.end_of(o) - o - 12) // 68
                arr = np.array(self.fs(o + 12, n * 17)).reshape(-1, 17)
                times = arr[:, 0]
                out.append({'id': bid, 'tt': times, 'qt': times, 'st': times, 't': arr[:, 1:4],
                            'q': arr[:, 4:8], 's': arr[:, 8:17].reshape(-1, 3, 3)})
                continue
            nt, nq, nu = self.us(o + 24, 3)
            p = o + 52
            tt = self.fs(p, nt); p += 4 * nt
            qt = self.fs(p, nq); p += 4 * nq
            st = self.fs(p, nu); p += 4 * nu
            tr = np.array(self.fs(p, nt * 3)).reshape(-1, 3); p += 12 * nt
            qs = np.array(self.fs(p, nq * 4)).reshape(-1, 4); p += 16 * nq
            ss = np.array(self.fs(p, nu * 9)).reshape(-1, 3, 3)
            out.append({'id': bid, 'tt': np.array(tt), 'qt': np.array(qt), 'st': np.array(st),
                        't': tr, 'q': qs, 's': ss})
        return out


def bone_names(g):
    """Nombre de cada hueso del esqueleto, en orden."""
    strs = g.strings()
    text = strs[-1] if strs else []
    objs = g.objects()
    key = text.index('__ObjectName') if '__ObjectName' in text else None
    ptrs, bobj = g.bone_objptrs(), g.bone_objects()
    names = []
    for i in range(len(g.bones())):
        try:
            obj = bobj[ptrs[i] - 1]
            names.append(text[objs[obj - 1][key]])
        except (IndexError, KeyError, TypeError):
            names.append('hueso%d' % i)
    return names


def anim_bone_names(g):
    strs = g.strings()
    text = strs[-1] if strs else []
    objs = g.objects()
    key = text.index('__ObjectName') if '__ObjectName' in text else None
    bobj = g.bone_objects()
    out = []
    for a in g.anims():
        try:
            out.append(text[objs[bobj[a['id'] - 1] - 1][key]])
        except (IndexError, KeyError, TypeError):
            out.append(None)
    return out


def mat(q, t, s=None):
    """Transformación local (convención de filas): v' = v · S · R + t."""
    x, y, z, w = q
    m = np.eye(4)
    m[0, :3] = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)]
    m[1, :3] = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)]
    m[2, :3] = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]
    if s is not None:
        m[:3, :3] = np.asarray(s) @ m[:3, :3]
    m[3, :3] = t
    return m  # convención de filas: v' = v · M


if __name__ == '__main__':
    p = Pak(sys.argv[1])
    want = sys.argv[2].upper()
    for i in p.used():
        p.f.seek(p.entries[i][1])
        if p.f.read(32).split(b'\0')[0].decode('latin1') == want:
            name, data = read_entry(p, i)
            g = Granny(data)
            for m in g.meshes():
                print('malla', m['id'], 'puntos', len(m['points']), 'caras', len(m['faces']), 'uv', len(m['uv']))
            print('huesos', len(g.bones()), bone_names(g)[:8])
            print('texpolys', [len(t) for t in g.texture_polys()])
            print('anims', len(g.anims()))
            break
