---
name: extraer-recursos
description: Extraer recursos de Sacred Gold (.pak) a PNG/JSON/OGG por tandas. Usar al leer cualquier .pak o sacar sprites, tiles, audio, textos o cinemáticas.
---

# Extraer recursos de Sacred Gold

Los archivos originales del juego son datos no confiables: cada `.7z` o carpeta descargada va
en su propio directorio vacío (p. ej. `/home/claude/sacred-src/`), **fuera del repo**, y los
scripts se ejecutan desde `tools/sacred/` pasando rutas como argumentos (Python con `-I`).

## Dónde va cada cosa

```
tools/sacred/pak.py         Lector de .pak (listar / extraer una entrada)
tools/sacred/inventory.py   Inventario completo -> docs/INVENTARIO.md
tools/sacred/sprites.py     Decodificar sprites -> stage/<entidad>/<anim>/<dir>_<frame>.png + meta.json
tools/sacred/tiles.py       Tiles del mundo (modo clásico 1.1)
tools/sacred/audio.py       Música, efectos y voces -> .ogg (0.43)
tools/sacred/text.py        Diálogos y quests -> JSON con pasos y lugares (1.3, flecha guía)
stage/                      Intermedios (en .gitignore)
assets/sacred/              Solo lo final (atlas WebP + JSON) — esto sí va al repo
```

## Pasos

1. **Inventario primero (0.01).** Por cada `.pak`: cabecera, número de entradas, nombres,
   tamaños, si hay compresión (probar zlib) o cifrado. Guardar `docs/INVENTARIO.md` con una
   tabla por archivo y qué contiene. Referencia útil: el proyecto ReSacred (blog de LordSk)
   describe `texture.pak` como archivo simple: cabecera + tabla de entradas + datos crudos, y
   avisa de que no todas las texturas son RGBA8 directo.
2. **Formato de píxel:** no asumir RGBA8. Probar RGB565/ARGB4444/paletas y comparar con una
   captura del juego; documentar el formato encontrado en `docs/INVENTARIO.md`.
3. **Sprites por tanda:** extraer solo las entidades de la versión actual. Por entidad:
   todas las direcciones y animaciones, `meta.json` con `dirs`, `n`, `fps` y punto de anclaje
   (los pies). Revisar si el equipo es una capa aparte o va pintado en el sprite.
4. **Verificar** antes de seguir: hoja de contacto (montaje) de 1 animación por dirección y
   mirarla con Read. Si hay colores raros, el formato de píxel está mal.
5. Registrar la tanda en `docs/INVENTARIO.md` (qué se extrajo y en qué versión).

## Reglas

- Nunca subir `.pak` ni intermedios (`stage/`) al repo.
- Nada de sustitutos: si un sprite no existe en los archivos, se avisa y se decide con el usuario.
- Procesos largos en lotes que se puedan retomar (saltar lo que ya existe en la salida).
