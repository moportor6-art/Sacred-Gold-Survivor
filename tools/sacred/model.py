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


def mesh_order(g, meshes=None, tps=None):
    """Granny usa un orden propio de mallas (el de materiales y vínculos de huesos), distinto del
    orden del archivo. Devuelve {indice_granny: indice_en_archivo}, emparejando por polígonos."""
    meshes = meshes or g.meshes()
    tps = tps if tps is not None else g.texture_polys()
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
    return remap


def mesh_ties(g, remap):
    """Por malla del archivo: lista de huesos del esqueleto a los que apuntan sus pesos."""
    out = {}
    for k, c3 in enumerate(g.all(0x0C03)):
        ties = [g.u(n.o) for n in c3.walk() if n.t == 0x0C0A]
        if k in remap:
            out[remap[k]] = ties
    return out


def parts(g):
    """Lista de piezas: dict(verts Nx3, tris Mx3, uv Mx3x2, tex, weights, ties, mesh)."""
    meshes = g.meshes()
    mats = g.material_textures()
    tps = g.texture_polys()
    remap = mesh_order(g, meshes, tps)
    ties = mesh_ties(g, remap)
    out = []
    for mi, mat_i, polys in tps:
        m = meshes[remap[mi]]
        faces = m['faces'][polys[:, 0], :3]
        uv = m['uv'][polys[:, 1:4]]
        out.append({'mesh': remap[mi], 'verts': m['points'], 'tris': faces, 'uv': uv,
                    'tex': mats[mat_i - 1] if 0 < mat_i <= len(mats) else None,
                    'weights': m['weights'], 'ties': ties.get(remap[mi], [])})
    return out


def rest_world(bones):
    """Matrices mundo de la pose de reposo (convención de filas)."""
    W = [None] * len(bones)
    for i, b in enumerate(bones):
        local = mat(b['q'], b['t'], b.get('s'))
        par = b['parent']
        W[i] = local if par == i else local @ W[par]
    return W


def quat_slerp(a, b, f):
    d = np.dot(a, b)
    if d < 0:
        b, d = -b, -d
    if d > 0.9995:
        r = a + f * (b - a)
    else:
        th = np.arccos(d)
        r = (np.sin((1 - f) * th) * a + np.sin(f * th) * b) / np.sin(th)
    return r / np.linalg.norm(r)


def track_at(times, keys, t, quat=False):
    if len(keys) == 0:
        return None
    if len(keys) == 1 or t <= times[0]:
        return keys[0]
    if t >= times[-1]:
        return keys[-1]
    i = int(np.searchsorted(times, t) - 1)
    f = (t - times[i]) / max(times[i + 1] - times[i], 1e-9)
    if quat:
        return quat_slerp(keys[i], keys[i + 1], f)
    return keys[i] + f * (keys[i + 1] - keys[i])


class Anim:
    """Animación (.GRN de animación) aplicable a cualquier modelo por nombre de hueso."""

    def __init__(self, g):
        names = anim_bone_names(g)
        # Jerarquía propia de la animación (p. ej. Bip01 cuelga de __Root, no de Root como en el modelo)
        ab, abn = g.bones(), bone_names(g)
        self.parent = {abn[i]: abn[b['parent']] for i, b in enumerate(ab) if b['parent'] != i}
        self.tracks = {}
        self.length = 0.0
        for nm, a in zip(names, g.anims()):
            if nm is None:
                continue
            self.tracks[nm] = a
            if len(a['tt']):
                self.length = max(self.length, float(a['tt'][-1]))
            if len(a['qt']):
                self.length = max(self.length, float(a['qt'][-1]))


def pose_world(bones, names, anim=None, t=0.0, in_place=True):
    """Matrices mundo de cada hueso en el instante t (los animados usan la jerarquía de la animación)."""
    idx = {n: i for i, n in enumerate(names)}
    W = [None] * len(bones)

    def world(i):
        if W[i] is not None:
            return W[i]
        b = bones[i]
        q, tr, sc = b['q'], b['t'], b.get('s')
        par = b['parent'] if b['parent'] != i else None
        nm = names[i]
        if anim is not None and nm in anim.tracks:
            a = anim.tracks[nm]
            qq = track_at(a['qt'], a['q'], t, quat=True)
            tt = track_at(a['tt'], a['t'], t)
            ss = track_at(a['st'], a['s'], t) if len(a.get('s', ())) else None
            if qq is not None:
                q = qq
            if tt is not None:
                tr = np.array(tt, dtype=float)
                if in_place and nm == 'Bip01':
                    tr = tr.copy()
                    tr[:2] = 0.0
            if ss is not None:
                sc = ss
            pn = anim.parent.get(nm)
            par = idx.get(pn, par) if pn is not None else None
        local = mat(q, tr, sc)
        W[i] = local if par is None else local @ world(par)
        return W[i]

    for i in range(len(bones)):
        world(i)
    return W


def pose(bones, names, anim=None, t=0.0, in_place=True):
    """Matrices de deformación por hueso: inv(reposo) · animada (convención de filas)."""
    rest = rest_world(bones)
    W = pose_world(bones, names, anim, t, in_place)
    return [np.linalg.inv(rest[i]) @ W[i] for i in range(len(bones))]


class Piece:
    """Un .GRN (cuerpo o pieza de equipo) con su esqueleto propio, listo para posarse sobre el
    esqueleto de otro modelo (por nombre de hueso)."""

    def __init__(self, g, tex_map=None, drop=()):
        self.bones = g.bones()
        self.names = bone_names(g)
        self.inv_rest = [np.linalg.inv(m) for m in rest_world(self.bones)]
        tex_map = tex_map or {}
        self.parts = []
        for k, p in enumerate(parts(g)):
            if k in drop:
                continue
            p = dict(p)
            p['tex'] = tex_map.get(p['tex'], p['tex'])
            self.parts.append(p)

    def posed(self, world_by_name):
        mats = []
        for i, n in enumerate(self.names):
            w = world_by_name.get(n)
            mats.append(self.inv_rest[i] @ w if w is not None else np.eye(4))
        return [dict(p, verts=skin(p, mats)) for p in self.parts]


class Character:
    """Cuerpo + piezas de equipo; el esqueleto del cuerpo manda."""

    def __init__(self, body, pieces=()):
        self.body = body
        self.pieces = [body] + list(pieces)

    def frame(self, anim=None, t=0.0):
        W = pose_world(self.body.bones, self.body.names, anim, t)
        wbn = {n: W[i] for i, n in enumerate(self.body.names)}
        out = []
        for pc in self.pieces:
            out += pc.posed(wbn)
        return out


def skin(part, skinmats):
    """Vértices deformados de una pieza (vectorizado)."""
    v = part['verts']
    ws, ties = part['weights'], part['ties']
    if not ws or not ties:
        return v
    cache = part.get('_skin')
    if cache is None:
        K = max(len(w) for w in ws)
        idx = np.zeros((len(ws), K), np.int32)
        wt = np.zeros((len(ws), K), np.float64)
        for k, wl in enumerate(ws):
            for j, (b, w) in enumerate(wl):
                idx[k, j] = ties[b] if b < len(ties) else 0
                wt[k, j] = w
        cache = part['_skin'] = (idx, wt)
    idx, wt = cache
    mats = np.stack(skinmats)                       # (B,4,4)
    vh = np.hstack([v, np.ones((len(v), 1))])       # (N,4)
    out = np.zeros((len(v), 4))
    for j in range(idx.shape[1]):
        out += wt[:, j:j + 1] * np.einsum('ni,nij->nj', vh, mats[idx[:, j]])
    return out[:, :3]
