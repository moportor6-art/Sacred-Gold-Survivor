# Sacred Gold Survivor

Fangame **sin ánimo de lucro** que fusiona **Sacred Gold** (Sacred + Underworld) con el estilo de
**Vampire Survivors**. Para **Android** (APK) y **Windows** (EXE portátil), compilados solos con
GitHub Actions.

> Sacred y Sacred Underworld, sus personajes, monstruos y gráficos son propiedad de sus
> respectivos dueños. Este proyecto no tiene anuncios, ni donaciones, ni ventas, ni enlaces de
> pago de ningún tipo, y nunca los tendrá.

## Qué hay en la versión actual (0.1)

- El **Gladiador** con cuatro armaduras (piel, cuero, metal, set) contra oleadas de **lobos,
  zombis, esqueletos guerreros, orcos guerreros y ogros**.
- Personajes y monstruos sacados de los **modelos 3D originales** de Sacred y pre-renderizados en
  **16 direcciones** con sus animaciones (quieto, correr, atacar, golpe, muerte).
- Calidad **Alta** (texturas originales) o **Ultra** (texturas mejoradas con IA, doble resolución).
- Experiencia, niveles, récord, actualizador propio (descarga solo lo que cambia).

## Controles

| Acción | Teclado | Táctil | Mando |
| --- | --- | --- | --- |
| Moverse | WASD / flechas | Joystick (aparece donde tocas) | Stick izquierdo |
| Atacar | Automático | Automático | Automático |
| Pausa | Esc / P | Botón II | Start |

## Descargas

Cada versión deja en **Releases** la APK y el EXE. Dentro del juego, *Buscar actualizaciones*
baja solo los archivos que cambiaron.

## Estructura

```
index.html, styles.css, src/   El juego (HTML5 Canvas + JavaScript sin dependencias)
assets/sacred/                 Sprites pre-renderizados (alta/ultra), suelo y fondo del menú
tools/sacred/                  Extracción de Sacred: .pak, texturas, modelos Granny, animaciones,
                               texturas con IA, pre-render y suelo
electron/ · capacitor.config   Envoltorios de Windows y Android
docs/ROADMAP.md · INVENTARIO.md Plan por versiones y formato de los archivos de Sacred
```

## Probar en el PC

```bash
npm start        # http://localhost:3000
npm test
```

## Regenerar los gráficos

Necesitas la carpeta `PAK` de Sacred Gold. Pasos detallados en
`.claude/skills/upscaling-sprites/SKILL.md`; en resumen:

```bash
python3 -I tools/sacred/upscale_tex.py RealESRGAN_x4plus_anime_6B.pth PAK/texture.pak stage/tex2x $(python3 -I tools/sacred/prerender.py PAK x --lista-texturas)
python3 -I tools/sacred/prerender.py PAK assets/sacred --calidad alta
python3 -I tools/sacred/prerender.py PAK assets/sacred --calidad ultra --texdir stage/tex2x
```
