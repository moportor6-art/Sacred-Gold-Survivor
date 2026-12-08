"""Rasterizador por software (numpy) para pre-renderizar los modelos 3D de Sacred a sprites.

Proyección ortográfica con cámara isométrica, z-buffer, textura con filtrado bilineal,
luz direccional suave y supermuestreo (se dibuja a escala `ss` y se reduce con Lanczos).
"""
import numpy as np
VFLIP = False  # en Sacred la V de las UV va hacia abajo (sin invertir)
from PIL import Image


def load_tex(path):
    im = Image.open(path).convert('RGBA')
    return np.asarray(im, dtype=np.float32) / 255.0


def sample(tex, u, v):
    h, w = tex.shape[:2]
    x = (u % 1.0) * w - 0.5
    vv = v % 1.0
    y = ((1.0 - vv) if VFLIP else vv) * h - 0.5
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    fx = (x - x0)[:, None]
    fy = (y - y0)[:, None]
    x0 %= w
    y0 %= h
    x1 = (x0 + 1) % w
    y1 = (y0 + 1) % h
    c = (tex[y0, x0] * (1 - fx) * (1 - fy) + tex[y0, x1] * fx * (1 - fy) +
         tex[y1, x0] * (1 - fx) * fy + tex[y1, x1] * fx * fy)
    return c


def camera(yaw_deg, pitch_deg):
    """Matriz 3x3 mundo (Z arriba) -> cámara (x derecha, y abajo en pantalla, z profundidad)."""
    a = np.radians(yaw_deg)
    b = np.radians(pitch_deg)
    rz = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    # vista: x = eje X, arriba = Z, la cámara mira hacia +Y inclinada `pitch` hacia abajo
    view = np.array([[1, 0, 0],
                     [0, -np.sin(b), -np.cos(b)],
                     [0, np.cos(b), -np.sin(b)]])
    return view @ rz


def render(parts, textures, yaw=0.0, pitch=30.0, size=256, scale=None, center=None, ss=3,
           light=(-0.4, -0.6, 0.7), ambient=0.55):
    """parts: [{'verts' Nx3 (ya deformados), 'tris' Mx3, 'uv' Mx3x2, 'tex'}]
    Devuelve imagen RGBA de size x size, y el punto de los pies en píxeles."""
    R = camera(yaw, pitch)
    S = size * ss
    allv = np.concatenate([p['verts'] for p in parts])
    if center is None:
        center = np.array([(allv[:, 0].min() + allv[:, 0].max()) / 2,
                           (allv[:, 1].min() + allv[:, 1].max()) / 2, 0.0])
    if scale is None:
        ext = np.ptp(allv, axis=0).max()
        scale = 0.8 * size / ext
    color = np.zeros((S, S, 4), np.float32)
    zbuf = np.full((S, S), np.inf, np.float32)
    L = np.array(light, np.float64)
    L /= np.linalg.norm(L)
    for p in parts:
        tex = textures.get(p['tex'])
        cv = (p['verts'] - center) @ R.T
        sx = cv[:, 0] * scale * ss + S / 2
        sy = cv[:, 1] * scale * ss + S * 0.72
        sz = cv[:, 2]
        wv = p['verts']
        for t, (i0, i1, i2) in enumerate(p['tris']):
            x = np.array([sx[i0], sx[i1], sx[i2]])
            y = np.array([sy[i0], sy[i1], sy[i2]])
            area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(area) < 1e-9:
                continue
            xmin = max(int(np.floor(x.min())), 0)
            xmax = min(int(np.ceil(x.max())), S - 1)
            ymin = max(int(np.floor(y.min())), 0)
            ymax = min(int(np.ceil(y.max())), S - 1)
            if xmin > xmax or ymin > ymax:
                continue
            gx, gy = np.meshgrid(np.arange(xmin, xmax + 1) + 0.5, np.arange(ymin, ymax + 1) + 0.5)
            w0 = ((x[1] - gx) * (y[2] - gy) - (x[2] - gx) * (y[1] - gy)) / area
            w1 = ((x[2] - gx) * (y[0] - gy) - (x[0] - gx) * (y[2] - gy)) / area
            w2 = 1 - w0 - w1
            inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
            if not inside.any():
                continue
            w0, w1, w2 = w0[inside], w1[inside], w2[inside]
            px, py = gx[inside].astype(int), gy[inside].astype(int)
            z = w0 * sz[i0] + w1 * sz[i1] + w2 * sz[i2]
            closer = z < zbuf[py, px]
            if not closer.any():
                continue
            w0, w1, w2, px, py, z = w0[closer], w1[closer], w2[closer], px[closer], py[closer], z[closer]
            n = np.cross(wv[i1] - wv[i0], wv[i2] - wv[i0])
            nn = np.linalg.norm(n)
            shade = ambient + (1 - ambient) * abs(np.dot(n / nn, L)) if nn > 0 else 1.0
            if tex is not None:
                uv = p['uv'][t]
                u = w0 * uv[0, 0] + w1 * uv[1, 0] + w2 * uv[2, 0]
                v = w0 * uv[0, 1] + w1 * uv[1, 1] + w2 * uv[2, 1]
                c = sample(tex, u, v)
            else:
                c = np.tile([0.7, 0.7, 0.7, 1.0], (len(px), 1)).astype(np.float32)
            keep = c[:, 3] > 0.35
            if not keep.any():
                continue
            px, py, z, c = px[keep], py[keep], z[keep], c[keep]
            zbuf[py, px] = z
            color[py, px, :3] = c[:, :3] * shade
            color[py, px, 3] = 1.0
    img = Image.fromarray((np.clip(color, 0, 1) * 255).astype(np.uint8), 'RGBA')
    if ss > 1:
        img = img.resize((size, size), Image.LANCZOS)
    return img
