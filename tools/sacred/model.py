"""Modelo listo para dibujar: une mallas, materiales, texturas y esqueleto de un .GRN."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from grn import Granny, read_entry, bone_names, anim_bone_names, mat  # noqa: E402
from pak import Pak  # noqa: E402


class Models:
    def __init__(self, models_pak):
        self.p = Pak(models_pak)
        self.idx = {}
        for i in self.p.used():
            self.p.f.seek(self.p.entries[i][1])
            self.idx[self.p.f.read(32).split(b'\0')[0].decode('latin1').upper()] = i

    def load(self, name):
        return Granny(read_entry(self.p, self.idx[name.upper()])[1])


def parts(g):
    """Lista de piezas: dict(verts Nx3, tris Mx3, uv Mx3x2, tex, weights, mesh)."""
    meshes = g.meshes()
    mats = g.material_textures()
    tps = g.texture_polys()
    # El índice de malla de los materiales no sigue el orden del archivo: se empareja por número
    # de polígonos (y por rango de UV si hay empate).
    need = {}
    for mi, _, pl in tps:
        a = need.setdefault(mi, [0, 0])
        a[0] += len(pl)
        a[1] = max(a[1], int(pl[:, 1:].max()) + 1)
    free = list(range(len(meshes)))
    remap = {}
    for mi, (nf, nuv) in sorted(need.items()):
        cand = [k for k in free if len(meshes[k]['faces']) == nf and len(meshes[k]['uv']) >= nuv]
        if not cand:
            cand = [k for k in free if len(meshes[k]['faces']) >= nf]
        remap[mi] = cand[0]
        free.remove(cand[0])
    out = []
    for mi, mat_i, polys in tps:
        m = meshes[remap[mi]]
        faces = m['faces'][polys[:, 0], :3]
        uv = m['uv'][polys[:, 1:4]]
        out.append({'mesh': mi, 'verts': m['points'], 'tris': faces, 'uv': uv,
                    'tex': mats[mat_i - 1] if 0 < mat_i <= len(mats) else None,
                    'weights': m['weights']})
    return out


def rest_world(bones):
    """Matrices mundo de la pose de reposo (convención de filas)."""
    W = [None] * len(bones)
    for i, b in enumerate(bones):
        local = mat(b['q'], b['t'])
        par = b['parent']
        W[i] = local if par == i else local @ W[par]
    return W
