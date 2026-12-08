"""Render por OpenGL sin pantalla (EGL + Mesa llvmpipe) para el pre-render masivo.

Misma interfaz que render.py (rasterizador numpy, que queda como referencia), pero decenas de
veces más rápido. Proyección ortográfica, z-buffer, texturas con mipmaps, luz suave por cara,
descarte por alfa y supermuestreo.

Requiere: pip install moderngl ; apt install libegl1 libgl1-mesa-dri
"""
import numpy as np
from PIL import Image

import moderngl

from render import camera

_ctx = None
_prog = None
_tex_cache = {}
_fbo_cache = {}

VS = """
#version 330
in vec3 in_pos;
in vec2 in_uv;
in float in_shade;
out vec2 v_uv;
out float v_shade;
void main() {
    gl_Position = vec4(in_pos, 1.0);
    v_uv = in_uv;
    v_shade = in_shade;
}
"""
FS = """
#version 330
uniform sampler2D tex;
uniform int has_tex;
in vec2 v_uv;
in float v_shade;
out vec4 color;
void main() {
    vec4 c = has_tex == 1 ? texture(tex, v_uv) : vec4(0.7, 0.7, 0.7, 1.0);
    if (c.a < 0.35) discard;
    color = vec4(c.rgb * v_shade, 1.0);
}
"""


def ctx():
    global _ctx, _prog
    if _ctx is None:
        _ctx = moderngl.create_standalone_context(backend='egl')
        _prog = _ctx.program(vertex_shader=VS, fragment_shader=FS)
    return _ctx


def gl_texture(name, arr):
    """arr: HxWx4 float 0..1 (fila 0 = arriba de la imagen). Se guarda tal cual: la V de Sacred
    va hacia abajo, igual que las filas de la imagen."""
    key = (name, arr.shape)
    t = _tex_cache.get(key)
    if t is None:
        c = ctx()
        data = (np.clip(arr, 0, 1) * 255).astype(np.uint8)
        t = c.texture((arr.shape[1], arr.shape[0]), 4, data.tobytes())
        t.build_mipmaps()
        t.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR)
        t.repeat_x = t.repeat_y = True
        t.anisotropy = 8.0
        _tex_cache[key] = t
    return t


def render(parts, textures, yaw=0.0, pitch=30.0, size=256, scale=None, center=None, ss=3,
           light=(-0.4, -0.6, 0.7), ambient=0.55, anchor=(0.5, 0.72)):
    c = ctx()
    R = camera(yaw, pitch)
    S = size * ss
    allv = np.concatenate([p['verts'] for p in parts])
    if center is None:
        center = np.array([(allv[:, 0].min() + allv[:, 0].max()) / 2,
                           (allv[:, 1].min() + allv[:, 1].max()) / 2, 0.0])
    if scale is None:
        scale = 0.8 * size / np.ptp(allv, axis=0).max()
    L = np.array(light, float)
    L /= np.linalg.norm(L)
    fbo = _fbo_cache.get(S)
    if fbo is None:  # se reutiliza: liberar el FBO no libera sus renderbuffers
        fbo = _fbo_cache[S] = c.simple_framebuffer((S, S), components=4)
    fbo.use()
    c.enable(moderngl.DEPTH_TEST)
    c.disable(moderngl.CULL_FACE)
    fbo.clear(0, 0, 0, 0, depth=1.0)
    # profundidad: normalizar al rango del modelo
    cv_all = (allv - center) @ R.T
    zmin, zmax = cv_all[:, 2].min() - 1, cv_all[:, 2].max() + 1
    for p in parts:
        v = p['verts']
        tri = p['tris']
        cv = (v - center) @ R.T
        x = (cv[:, 0] * scale / size - (anchor[0] - 0.5)) * 2
        y = -(cv[:, 1] * scale / size + (anchor[1] - 0.5)) * 2
        z = (cv[:, 2] - zmin) / (zmax - zmin) * 2 - 1
        P = np.stack([x, y, z], 1)[tri]                       # (M,3,3)
        wv = v[tri]
        n = np.cross(wv[:, 1] - wv[:, 0], wv[:, 2] - wv[:, 0])
        nn = np.linalg.norm(n, axis=1)
        nn[nn == 0] = 1
        shade = ambient + (1 - ambient) * np.abs((n / nn[:, None]) @ L)
        uv = p['uv'].reshape(-1, 2)
        data = np.hstack([P.reshape(-1, 3), uv, np.repeat(shade, 3)[:, None]]).astype('f4')
        vbo = c.buffer(data.tobytes())
        vao = c.vertex_array(_prog, [(vbo, '3f 2f 1f', 'in_pos', 'in_uv', 'in_shade')])
        arr = textures.get(p['tex'])
        if arr is not None:
            gl_texture(p['tex'], arr).use(0)
            _prog['tex'].value = 0
            _prog['has_tex'].value = 1
        else:
            _prog['has_tex'].value = 0
        vao.render(moderngl.TRIANGLES)
        vao.release()
        vbo.release()
    raw = fbo.read(components=4)
    img = Image.frombytes('RGBA', (S, S), raw).transpose(Image.FLIP_TOP_BOTTOM)
    if ss > 1:
        img = img.resize((size, size), Image.LANCZOS)
    return img
