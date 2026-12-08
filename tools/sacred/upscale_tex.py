"""Texturas de Sacred escaladas con IA (Real-ESRGAN x4 anime 6B, CPU) para la calidad *Ultra*.

Mismo método que el D2 (red RRDB reutilizada de tools/d2/upscale.py): x4 con el modelo y bajada a
x2 con Lanczos, mezcla con el original para conservar la textura, alfa escalada aparte.
Diferencia: las texturas de un modelo 3D se repiten (UV fuera de 0..1), así que se rellena el
borde envolviendo la imagen (wrap) y no se recorta nada.

Uso: python3 -I upscale_tex.py <modelo.pth> <texture.pak> <salida_dir> NOMBRE.TGA [...]
Se puede retomar: salta las texturas que ya existen en la salida.
"""
import os
import sys
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import Pak, index, decode  # noqa: E402

BLEND = float(os.environ.get('SACRED_BLEND', '0.2'))
torch.set_num_threads(max(1, os.cpu_count() or 1))


class RDB(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        self.conv1 = nn.Conv2d(nf, gc, 3, 1, 1)
        self.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1)
        self.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        self.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1)
        self.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        x1 = self.lrelu(self.conv1(x))
        x2 = self.lrelu(self.conv2(torch.cat((x, x1), 1)))
        x3 = self.lrelu(self.conv3(torch.cat((x, x1, x2), 1)))
        x4 = self.lrelu(self.conv4(torch.cat((x, x1, x2, x3), 1)))
        x5 = self.conv5(torch.cat((x, x1, x2, x3, x4), 1))
        return x5 * 0.2 + x


class RRDB(nn.Module):
    def __init__(self, nf, gc=32):
        super().__init__()
        self.rdb1 = RDB(nf, gc)
        self.rdb2 = RDB(nf, gc)
        self.rdb3 = RDB(nf, gc)

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    def __init__(self, nb=6, nf=64, scale=4):
        super().__init__()
        self.scale = scale
        self.conv_first = nn.Conv2d(3 * (4 if scale == 2 else 1), nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB(nf) for _ in range(nb)])
        self.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, True)

    def forward(self, x):
        if self.scale == 2:
            x = F.pixel_unshuffle(x, 2)
        feat = self.conv_first(x)
        feat = feat + self.conv_body(self.body(feat))
        feat = self.lrelu(self.conv_up1(F.interpolate(feat, scale_factor=2, mode='nearest')))
        feat = self.lrelu(self.conv_up2(F.interpolate(feat, scale_factor=2, mode='nearest')))
        return self.conv_last(self.lrelu(self.conv_hr(feat)))


def load_model(path):
    sd = torch.load(path, map_location='cpu', weights_only=True)
    sd = sd.get('params_ema', sd.get('params', sd))
    nb = len({k.split('.')[1] for k in sd if k.startswith('body.')})
    scale = 2 if sd['conv_first.weight'].shape[1] == 12 else 4
    m = RRDBNet(nb=nb, scale=scale)
    m.native = scale
    m.load_state_dict(sd, strict=True)
    m.eval()
    return m


def load_model(path):
    sd = torch.load(path, map_location='cpu', weights_only=True)
    sd = sd.get('params_ema', sd.get('params', sd))
    nb = len({k.split('.')[1] for k in sd if k.startswith('body.')})
    scale = 2 if sd['conv_first.weight'].shape[1] == 12 else 4
    m = RRDBNet(nb=nb, scale=scale)
    m.native = scale
    m.load_state_dict(sd, strict=True)
    m.eval()
    return m


@torch.no_grad()
def upscale(model, im, factor=2, pad=8, tile=256):
    arr = np.asarray(im.convert('RGBA')).astype(np.float32) / 255.0
    h, w = arr.shape[:2]
    rgb = np.pad(arr[..., :3], ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
    ns = model.native
    out = np.zeros((rgb.shape[0] * ns, rgb.shape[1] * ns, 3), np.float32)
    # por bloques para no agotar memoria en texturas grandes
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            y0, x0 = y, x
            y1, x1 = min(y + tile, h) + 2 * pad, min(x + tile, w) + 2 * pad
            t = torch.from_numpy(np.ascontiguousarray(rgb[y0:y1, x0:x1])).permute(2, 0, 1)[None]
            o = model(t).clamp(0, 1)[0].permute(1, 2, 0).numpy()
            out[(y0 + pad) * ns:(y1 - pad) * ns, (x0 + pad) * ns:(x1 - pad) * ns] = \
                o[pad * ns:(y1 - y0 - pad) * ns, pad * ns:(x1 - x0 - pad) * ns]
    out = out[pad * ns:(pad + h) * ns, pad * ns:(pad + w) * ns]
    W, H = w * factor, h * factor
    big = Image.fromarray((out * 255 + 0.5).astype(np.uint8))
    if factor != ns:
        big = big.resize((W, H), Image.LANCZOS)
    if BLEND > 0:
        big = Image.blend(big, im.convert('RGB').resize((W, H), Image.LANCZOS), BLEND)
    res = big.convert('RGBA')
    res.putalpha(im.getchannel('A').resize((W, H), Image.BICUBIC))
    return res


def main():
    model_path, pak, out = sys.argv[1:4]
    names = sys.argv[4:]
    os.makedirs(out, exist_ok=True)
    model = load_model(model_path)
    p = Pak(pak)
    idx = index(p)
    for n in names:
        dst = os.path.join(out, os.path.splitext(n)[0] + '.png')
        if os.path.exists(dst) or n not in idx:
            continue
        t = time.time()
        im = decode(p, idx[n])
        upscale(model, im).save(dst)
        print('%-40s %4dx%-4d %.1fs' % (n, im.size[0], im.size[1], time.time() - t), flush=True)


if __name__ == '__main__':
    main()
