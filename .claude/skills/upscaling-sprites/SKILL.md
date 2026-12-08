---
name: upscaling-sprites
description: Generar los sprites de Sacred (Alta y Ultra) - texturas escaladas con IA y pre-render de los modelos 3D en 16 direcciones a atlas WebP. Usar en cada tanda nueva de personajes o monstruos.
---

# Sprites de Sacred: texturas con IA + pre-render

En Sacred los personajes son modelos 3D (Granny), no sprites. La calidad sale de renderizarlos a
alta resolución con las texturas mejoradas, no de estirar sprites.

## Requisitos (una vez por sesión)

```bash
pip install --break-system-packages moderngl
pip install --break-system-packages torch --index-url https://download.pytorch.org/whl/cpu
apt-get install -y libegl1 libgl1-mesa-dri libegl-mesa0
curl -sL -o /home/claude/models/RealESRGAN_x4plus_anime_6B.pth \
  https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth
```

## Pasos para una tanda

1. **Añadir la entidad** en `tools/sacred/entities.json`: modelo del cuerpo, cambios de textura,
   piezas que no se dibujan, aspectos (piezas de equipo) y animaciones por modo
   (`nu` quieto, `rn` correr, `a1` ataque, `gh` golpe, `dt` muerte) con nº de frames.
   Para encontrar modelos y animaciones: nombres de `models.pak` (p. ej. `ORCW_*`, `SKLW_*`).
   Revisarla antes con `preview.py` (hoja PNG + GIF).
2. **Texturas con IA** (solo las que falten, se puede retomar):
   ```bash
   python3 -I prerender.py PAK /tmp/x --solo NUEVA --lista-texturas > /tmp/tex.txt
   python3 -I upscale_tex.py MODELO.pth PAK/texture.pak /home/claude/stage/tex2x $(cat /tmp/tex.txt)
   ```
   Wrap en los bordes (las texturas se repiten), x4 → Lanczos a x2, mezcla 20 % con el original.
3. **Pre-render** de las dos calidades:
   ```bash
   python3 -I prerender.py PAK /home/claude/stage/assets --calidad alta  --solo NUEVA
   python3 -I prerender.py PAK /home/claude/stage/assets --calidad ultra --solo NUEVA --texdir /home/claude/stage/tex2x
   ```
4. **Comprobar** direcciones y punto de los pies: `check_atlas.py <dir> rn 2 salida.png` y mirarlo
   con Read (0 = mira hacia abajo, 8 = de espaldas, 4 = izquierda, 12 = derecha).
5. Copiar `stage/assets/{alta,ultra}` a `assets/sacred/` y actualizar `docs/INVENTARIO.md`.

## Formato de salida (igual que el D2)

`assets/sacred/<calidad>/<chars|monsters>/<id>/sprite.json` + hojas WebP:
`{ id, name, scale, anims: { modo: { fps, event, dirs: 16, n, sheets, frames[dir][i] = [hoja, x, y, w, h, ox, oy] } } }`
con `ox/oy` = esquina superior izquierda respecto a los pies, en píxeles del atlas.
*Alta* = escala 1, *Ultra* = escala 2.

## Avisos

- El render es OpenGL sin pantalla (Mesa llvmpipe): reutilizar el FBO (liberarlo no libera sus
  renderbuffers y se agota la memoria).
- Las animaciones van en el sitio (`Bip01` sin desplazamiento XY).
- La orientación se calcula sola (cuadrúpedos: pelvis→cabeza; bípedos: talón→punta del pie).
