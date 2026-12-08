---
name: publicar-version
description: Cerrar y publicar una versión de Sacred Gold Survivor (pruebas, roadmap, versión, manifiesto, push a main, release) y escribir el mensaje final al usuario. Usar al terminar cualquier versión del roadmap.
---

# Publicar una versión

## Antes de empezar una fase grande

- Respaldo: `git tag respaldo-<versión> && git push origin respaldo-<versión>`.

## Al terminar la versión

1. **Pruebas:** `npm test` y probar el juego en el navegador (`npm start`), con captura
   revisada con Read. No publicar con pruebas fallando.
2. **Versión:** `package.json` → `version` con el número del roadmap (0.01, 0.1, 0.11…).
   Subir `nativeVersion` solo si cambia algo nativo (plugins de Capacitor, permisos), porque
   eso obliga a reinstalar la APK; si no, el actualizador basta.
3. **Notas:** `update/notes.txt` con 3–6 líneas en español de lo nuevo, para jugadores.
4. **Manifiesto:** `node tools/make-manifest.js` (el actualizador descarga solo lo cambiado).
5. **Roadmap:** marcar con ✅ lo hecho y dejar ❌ lo pendiente en `docs/ROADMAP.md`.
6. **Commit y push a `main`**, y etiqueta `v<versión>` para que GitHub Actions compile la APK
   y el EXE y cree el release.

## Mensaje final al usuario (en español)

- Qué trae la versión (breve).
- **Enlace al release de GitHub**. No mandar APK/EXE/zip por el chat: actualiza con el
  actualizador del juego.
- **Qué falta**: lo pendiente de esta versión (si quedó algo) y cuál es la siguiente.
