"""Iconos de combat arts sacados de los atlas GUI_SPELLxx.TGA de Sacred (rejilla 4x4 de 64 px:
columnas = iconos, fila 0 = normal). Se guardan a 128 px escalados con IA.

Uso: python3 -I icons.py <texture.pak> <modelo.pth> <salida_dir>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import Pak, index, decode  # noqa: E402

# id de combat art -> (atlas, columna)
GLADIATOR = {
    'ataque': ('GUI_SPELL08.TGA', 2),
    'golpe_multiple': ('GUI_SPELL08.TGA', 3),
    'golpe_duro': ('GUI_SPELL08.TGA', 1),
    'patada': ('GUI_SPELL10.TGA', 3),
    'salto': ('GUI_SPELL07.TGA', 0),
    'hojas': ('GUI_SPELL07.TGA', 2),
    'quebrantahuesos': ('GUI_SPELL09.TGA', 1),
    'puno': ('GUI_SPELL09.TGA', 0),
    'pavor': ('GUI_SPELL08.TGA', 0),
    'valor': ('GUI_SPELL09.TGA', 3),
    'dagas': ('GUI_SPELL09.TGA', 2),
}


def main():
    pak, model_path, out = sys.argv[1:4]
    from upscale_tex import load_model, upscale
    os.makedirs(out, exist_ok=True)
    p = Pak(pak)
    idx = index(p)
    model = load_model(model_path)
    sheets = {}
    for cid, (atlas, col) in GLADIATOR.items():
        if atlas not in sheets:
            sheets[atlas] = decode(p, idx[atlas])
        icon = sheets[atlas].crop((col * 64, 0, col * 64 + 64, 64))
        upscale(model, icon).save(os.path.join(out, cid + '.webp'), 'WEBP', quality=90)
        print(cid)


if __name__ == '__main__':
    main()
