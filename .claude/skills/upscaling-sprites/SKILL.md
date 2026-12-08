---
name: upscaling-sprites
description: Escalar con IA (Real-ESRGAN por CPU) tandas de sprites de Sacred con transparencia limpia y sin parpadeo, y empaquetarlas en atlas WebP. Usar en cada tanda nueva de sprites.
---

# Upscaling de sprites

Método probado en el D2 (`tools/d2/upscale.py` y `tools/d2/pack.py` del repo
D2-Resurrected-Survivor): copiarlos a `tools/sacred/` y adaptar solo la entrada.

## Método

1. **Modelo:** Real-ESRGAN x4 anime 6B (`RealESRGAN_x4plus_anime_6B.pth`), por CPU con PyTorch.
   Se descarga de los releases de GitHub de xinntao/Real-ESRGAN (GitHub sí está permitido).
2. **Color y transparencia por separado:**
   - El color se escala con el modelo sobre un fondo neutro.
   - La transparencia (alfa) se escala aparte con bicúbica + umbral suave, para que no salgan
     halos ni bordes sucios.
3. **x4 y luego bajar a x2 con Lanczos:** queda más nítido que un x2 directo.
4. **Mezcla con el original** (`BLEND≈0.25` con Lanczos) para conservar la textura de Sacred y
   evitar el "look plástico".
5. **Recorte (trim)** de cada frame y guardar el desplazamiento respecto a los pies.

## Antiparpadeo

- Mismo modelo, misma mezcla y mismo fondo para todos los frames de una animación.
- Comprobar: montaje de los frames de una dirección uno al lado del otro y mirarlo con Read.
  Si un frame cambia de tono o de contorno, revisar ese frame.

## Lotes

- Procesar por entidad; saltar los PNG que ya existen en la salida (se puede retomar).
- Lotes cortos que terminen en primer plano (los procesos en segundo plano se cortan al
  acabar la respuesta). Usar timeout largo.

## Empaquetado

- `pack.py` → atlas WebP (máx. 4096×4096, calidad 88) + un JSON por entidad:
  `{ id, name, scale, anims: { modo: { fps, dirs, n, sheets, frames } } }`.
- *Alta* = original (x1) y *Ultra* = escalado (x2); los dos atlas conviven y la opción gráfica
  elige cuál cargar.
