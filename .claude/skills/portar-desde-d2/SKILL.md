---
name: portar-desde-d2
description: Reutilizar la base y los sistemas de D2-Resurrected-Survivor en Sacred Gold Survivor. Usar al montar la 0.1 o al traer cualquier sistema del D2 (HUD, menús, inventario, actualizador, automatismos).
---

# Portar desde el D2

Repo fuente: `moportor6-art/D2-Resurrected-Survivor` (público). Clonar en
`/home/claude/moportor6-art/d2-resurrected-survivor` con `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1`.

## Qué se copia tal cual

- `index.html`, `styles.css`, `server.js`, `electron/`, `capacitor.config.json`,
  `tools/build-web.js`, `tools/make-manifest.js`, `tools/android-fullscreen.py`,
  `.github/workflows/build.yml`, `src/updater.js`, `src/storage.js`, `src/input.js`,
  `src/pool.js`, `src/spatial-hash.js`, `src/haptics.js`, `src/i18n.js`.
- Cambiar nombres e IDs: `appId` → `com.moportor6.sacredsurvivor`, `productName`, nombre de los
  artefactos (`Sacred-Gold-Survivor-${version}`), carpeta de guardado y URLs del actualizador.
  **Nunca** reutilizar el `appId` del D2 (se pisarían las instalaciones).

## Qué se adapta

| D2 | Sacred |
| --- | --- |
| Maná (`d2mana.js`) | Recarga por tiempo de combat arts + runas |
| Árbol de habilidades (`d2tree.js`) | 15 habilidades → 8 + cambios de clase (niveles 20/40/60) |
| Auto-asignar / equipar lo mejor | Igual, respetando la clase elegida |
| HUD y menús de D2 | Estilo de Sacred (extraer su UI) |
| Prohibido teleport | Permitido con los 5 filtros de seguridad |

## Crossover

Todo dato compartible (héroe, objeto, partida) va con el formato común definido en la 0.33.
Si el D2 tiene que cambiar para eso, se anota en el roadmap del D2 en vez de tocarlo desde aquí.

## Reglas

- Copiar código, no dependencias del D2 (cada repo es independiente).
- Al portar un archivo, borrar lo específico de D2 que no aplique; no dejar código muerto.
- Copiar también sus pruebas de `test/` cuando existan y adaptarlas.
