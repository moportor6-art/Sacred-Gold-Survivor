# Roadmap hasta la 1.0 — Sacred Gold Survivor

Fangame **sin ánimo de lucro** que fusiona **Sacred Gold** (Sacred + Underworld) con el estilo
de **Vampire Survivors**. Android (APK) y Windows (EXE).

**Filosofía:** poco y sólido antes que mucho a medias. Cada versión deja el juego jugable.
**Orden:** recursos mínimos (lo más riesgoso) → núcleo survivor → héroes y clases → mundo survivor → presentación →
arenas de Ancaria → Underworld → 1.0 → modo historia clásico → crossover con D2 Resurrected Survivor.

**Base técnica:** la misma que el D2 (HTML5 Canvas + JavaScript sin dependencias, Electron
para Windows, Capacitor para Android y el actualizador rápido sin reinstalar la APK). Usar la
misma base es lo que hace posible el crossover.

Leyenda: ✅ hecho · ❌ pendiente

---

## Qué hace distinto a Sacred (y por qué importa)

| Sacred | En el survivor |
| --- | --- |
| No hay maná: las combat arts se **recargan por tiempo** | Ritmo de "lanzar → recargar → encadenar"; nada de quedarse sin recursos |
| Las combat arts se aprenden y suben con **runas** | Las runas son el botín estrella y la forma de mejorar ataques |
| **Combos**: hasta 4 combat arts en un solo ataque | La "evolución de armas" del juego: se crean combos propios |
| **Monturas** | Montado: más velocidad y ataque distinto |
| **8 héroes** (6 de Sacred + Enano y Demonesa de Underworld) | Disponibles desde la 0.2, no al final |
| Dificultades **Bronce → Plata → Oro → Platino → Niobio** | Las mismas cinco |
| Ancaria: **mundo abierto con día y noche** | La historia va por regiones conectadas; la noche cambia a los enemigos |
| Herrero con engarces y objetos de set | Igual que en el original |

## Reglas fijas de diseño

- **Siempre sprites originales** extraídos del juego, escalados con IA; nunca sustitutos.
- **Calidad gráfica:** *Alta* = sprites originales · *Ultra* = escalados con IA y estables.
- **Saltos y teletransportes sí, pero seguros.** Antes de mover al héroe:
  1. El destino se recorta a los límites del mapa (borde válido más cercano).
  2. Si cae en pared, árbol o agua, busca el punto libre más cercano en la misma dirección.
  3. En los saltos se revisa el trayecto: si hay obstáculo, el salto se corta ahí.
  4. Si no hay destino válido, se cancela sin gastar la recarga.
  5. La arena tiene bordes duros como seguro final.

  Si funciona bien, el módulo se pasa al D2.
- **Clases al estilo Lineage 2** (ver abajo).
- **Equipar lo mejor** y **auto-asignar puntos** respetando la clase elegida (como en el D2).
- **Botín solo usable** por tu clase.
- Antes de cada fase grande, respaldo; al terminar, pruebas. Cada versión se sube a `main`.
- Nada de anuncios, donaciones ni ventas.

## Clases al estilo Lineage 2

En Sacred cada héroe puede acceder a **15 habilidades** pero solo consigue **8** (2 al inicio y
las demás en los niveles 3, 6, 12, 20, 30 y 50), y se usan **hasta 5 combat arts** a la vez.
Elegir 8 de 15 ya es una build, así que se convierte en cambios de clase:

| Nivel | Qué pasa |
| --- | --- |
| 1 – 19 | **Clase base**, universal: ataque básico + 1–2 combat arts |
| 20 | **Primer cambio de clase:** se elige una de las 2 ramas. Fija qué combat arts y habilidades se pueden tomar |
| 40 | **Segundo cambio:** especialización dentro de la rama, con combat arts propias y una pasiva fuerte |
| 60+ | **Despertar:** un combo exclusivo de la clase |

8 héroes × 2 ramas × 2 especializaciones = **32 clases**, todas con el repertorio original de cada héroe.

Ramas propuestas (se confirman con las combat arts reales de los archivos en la 0.01):

| Héroe | Rama A | Rama B |
| --- | --- | --- |
| Gladiador | Arma a dos manos | Espada y escudo |
| Serafín | Combate cuerpo a cuerpo | Magia de luz |
| Mago de batalla | Fuego / tierra | Hielo / aire |
| Elfa del bosque | Arquera | Magia de la naturaleza |
| Elfo oscuro | Trampas | Ninja / veneno |
| Vampiresa | Forma vampira | Caballero (forma humana) |
| Enano | Armas de fuego | Martillo / cuerpo a cuerpo |
| Demonesa | Forma demoníaca | Hechicería |

---

## Cómo se trabaja cada versión

- **Versiones pequeñas:** cada una se puede probar sola. Si algo falla, se ve en esa versión y
  no cinco después.
- **Recursos por tandas:** solo se extrae y escala lo que necesita la versión siguiente. El
  pipeline se prueba con poco material antes de pasarle todo el juego.
- **Procesos largos en lotes cortos:** el escalado con IA va por CPU, así que se hace por tandas
  que se pueden retomar donde se quedaron.
- **Tamaño del repo:** sprites en atlas WebP; las cinemáticas, comprimidas o como descarga
  aparte en el release (GitHub no acepta archivos de más de 100 MB).
- Antes de cada fase, respaldo (etiqueta en git); al terminar cada versión, pruebas y subida a `main`.

---

## Fase 0 · Recursos mínimos (lo más riesgoso, va primero)

### 0.01 · Inventario ✅
- ✅ Analizar todos los `.pak` y carpetas: formato, compresión y qué contiene cada uno (`docs/INVENTARIO.md`)
- ✅ Lector de `.pak` y decodificador de texturas
- ✅ Decidido: pre-render de los modelos 3D a sprites (opción A)
- ✅ Lista de combat arts del Gladiador (0.11); las de los demás héroes, con su tanda en la 0.2/0.21
- ✅ Plan de extracción: qué tanda va en cada versión

### 0.02 · Modelos 3D (prueba) ✅
Los personajes de Sacred son modelos 3D (Granny 1.2b), no sprites: se pre-renderizan a sprites
(decisión "A": ligero en Android, misma base que el D2).
- ✅ Decodificador propio de `.GRN` (`tools/sacred/grn.py`): mallas, UV, materiales, esqueleto, pesos y pistas de animación
- ✅ Rasterizador propio con texturas y supermuestreo (`tools/sacred/render.py`)
- ✅ Gladiador, lobo y murciélago renderizados con sus texturas (`docs/img/0.02-modelos.png`)
- ❌ Elegir la textura correcta del torso del Gladiador (hay varias versiones; va con los "aspectos" de la 0.04)

### 0.03 · Animaciones (prueba) ✅
- ✅ Decodificar los `.GRN` de animación (las dos codificaciones: con claves y "horneada") y aplicarlos al esqueleto con escala de Biped (`tools/sacred/model.py`)
- ✅ Gladiador quieto, corriendo, atacando, recibiendo golpe y muriendo (`docs/img/0.03-gladiador.png`)
- ✅ Lobo con las mismas 5 animaciones (`docs/img/0.03-lobo.png`)
- ✅ Vista previa de cualquier modelo + animaciones en PNG y GIF (`tools/sacred/preview.py`)

### 0.04 · Pre-render y texturas con IA (prueba) ✅
- ✅ Texturas escaladas con IA (Real-ESRGAN, mismo método que el D2, con borde envolvente para que no haya costuras): `tools/sacred/upscale_tex.py`
- ✅ Render por OpenGL sin pantalla (~20 veces más rápido que el rasterizador): `tools/sacred/render_gl.py`
- ✅ Pre-render en 16 direcciones (0 = Sur, sentido horario, como el D2) con cámara isométrica a 35°: `tools/sacred/prerender.py` + `entities.json`
- ✅ Atlas WebP + `sprite.json` en el **mismo formato que el D2** para *Alta* (texturas originales, escala 1) y *Ultra* (texturas IA, escala 2): `assets/sacred/`
- ✅ Gladiador con 4 aspectos de armadura (piel, cuero, metal, set) y 5 monstruos (lobo, orco, esqueleto, zombi, ogro), cada uno con quieto, correr, atacar, golpe y muerte
- ✅ Piezas de equipo como modelos aparte, posadas sobre el esqueleto del cuerpo (base para equipo visible por capas más adelante)
- ❌ El torso del Gladiador sin armadura sigue con manchas grises (la textura del juego no encaja con esa malla); con cualquier armadura no se ve
- ❌ Armas en la mano (son modelos aparte; van con el equipo en la 0.14)

## Fase 1 · Núcleo survivor

### 0.1 · Motor jugable ✅
- ✅ Motor survivor propio sobre la base técnica del D2 (Canvas, entrada, actualizador, Electron, Capacitor)
- ✅ Gladiador (4 armaduras) con golpe automático en arco; 5 monstruos con persecución, ataque, tambaleo y muerte con cadáver
- ✅ Oleadas por minuto (lobos → zombis → esqueletos → orcos, ogros como élite), XP, niveles y récord
- ✅ Suelo de hierba con losetas originales de Sacred; menú con la pantalla de carga original y la fuente del juego
- ✅ Opciones: calidad Alta/Ultra, armadura, FPS
- ✅ Controles táctiles (joystick flotante), teclado y mando; APK y EXE automáticos con GitHub Actions
- ✅ Actualizador rápido desde el primer día

### 0.11 · Combat arts ✅
- ✅ Las 11 combat arts reales del Gladiador (nombres y descripciones de `global.res`, iconos originales de los atlas `GUI_SPELL`) con su animación propia pre-renderizada: Ataque, Golpe múltiple, Golpe duro, Patada de combate, Salto atronador, Hojas arrojadizas, Quebrantahuesos, Puño de los dioses, Pavor, Valor heroico y Mirada de dagas
- ✅ Recarga por tiempo (sin maná): se lanzan solas cuando están listas y tienen objetivo
- ✅ Runas: caen de los élites (y a veces de cualquiera) y suben el nivel (1–10): más daño, área y duración y algo menos de regeneración
- ✅ Hasta 5 equipadas; al subir de nivel se elige entre 3 opciones (aprender, subir con runa o atributos)
- ✅ Efectos: aturdir, miedo, empujones, aura de espinas, aura de valor, arma arrojada
- ✅ Salto atronador con desplazamiento real (hecho en la 0.13)

### 0.12 · Combos ✅
- ✅ Hasta 2 combos de 2 a 4 combat arts encadenadas en un solo ataque (+15 % de daño por parte extra, golpes un 15 % más rápidos)
- ✅ Regeneración propia del combo (80 % de la suma de sus partes) y casilla dorada en el HUD
- ✅ El primer combo se arma solo al tener 2 combat arts de golpe; pantalla *Combos* en Pausa para editarlos (o *Automático*)
- ✅ Adelantado de la 0.41: opciones de gráficos (límite de FPS 30/60/120/144/sin límite, resolución interna, sombras, números de daño, efectos, mostrar FPS) y de sonido (general, música, efectos, silencio)
- ✅ Adelantado de la 0.43: música y efectos originales en `.ogg` (golpes, gritos del héroe, ataque/dolor/muerte de cada monstruo, música de menú, combate, muerte y jingles)

### 0.13 · Movimiento seguro ✅
- ✅ Arena con límites: rodeada de acantilados y con rocas y pozas de lava al azar en cada partida (rombos de roca de los atlas `ISO6xx` y lava animada `A_LAVA00–49` originales, Alta y Ultra)
- ✅ Módulo `world.js` con los 5 filtros: recorte a los límites, punto libre más cercano en la misma dirección, el salto se corta en la roca (la lava se sobrevuela), cancelar sin gastar la recarga y bordes duros
- ✅ Salto atronador salta de verdad hacia el enemigo y cae junto a él; héroe y monstruos rodean rocas y lava
- ✅ Pruebas automáticas de los 5 filtros en bordes, paredes y lava (`test/world.test.js`) y partida de prueba sin nadie dentro de una roca
- ❌ Agua: el agua de Sacred no viene en losetas (la pinta el motor); llegará con el mapa real del modo clásico (1.1). Mientras, la lava hace de líquido
- ❌ Teletransportes: el Gladiador no tiene; el módulo ya los admite (`safeDest` sin `jump`) para los héroes de la 0.2

### 0.14 · Atributos y equipo ❌
- ❌ Atributos, vida, regeneración y pociones al estilo Sacred
- ❌ Inventario, objetos con rareza y botín solo usable por la clase

## Fase 2 · Héroes y clases

### 0.2 · Tanda 1 de héroes ❌
- ❌ Extraer y escalar Serafín, Mago de batalla y Elfa del bosque
- ❌ Los 4 primeros (con el Gladiador) jugables con sus 2 ramas (cambio de clase al nivel 20)

### 0.21 · Tanda 2 de héroes ❌
- ❌ Extraer y escalar Elfo oscuro, Vampiresa, Enano y Demonesa
- ❌ Los 8 jugables con sus 2 ramas

### 0.22 · Especializaciones ❌
- ❌ Segundo cambio de clase al nivel 40 (16 especializaciones)

### 0.23 · Despertar ❌
- ❌ Combo exclusivo de cada clase al nivel 60+

### 0.24 · Automatismos ❌
- ❌ Equipar lo mejor y auto-asignar puntos según la clase (código reutilizado del D2)

## Fase 3 · Mundo survivor

### 0.3 · Enemigos ❌
- ❌ Extraer y escalar los monstruos por tandas de región
- ❌ Comportamientos y oleadas por tipo de enemigo

### 0.31 · Monturas ❌
- ❌ Monturas con su velocidad y ataque propios

### 0.32 · Herrero y sets ❌
- ❌ Engarces, objetos de set y runas como botín

### 0.33 · Datos compartidos ❌
- ❌ Formato común de héroes, objetos y partidas con el D2 (prepara el crossover)

## Fase 4 · Presentación

### 0.4 · Menú principal ❌
- ❌ Menú, selector de héroe, guardar y salir

### 0.41 · Opciones ❌
- ✅ FPS (con modo sin límite), resolución interna, *Alta*/*Ultra*, sombras, efectos y sonido (hecho en la 0.12)
- ❌ Controles: reasignar teclas y mando

### 0.42 · Dificultades ❌
- ❌ Bronce, Plata, Oro, Platino y Niobio

### 0.43 · Música y sonido ❌
- ✅ Música y efectos de combate a `.ogg` con perfiles de `sndProfiles.pak` (hecho en la 0.12)
- ❌ Voces de los héroes y NPC, música por región

### 0.44 · Cinemáticas ❌
- ❌ Extraer y comprimir intro y final; reproducirlas en el juego

### 0.45 · Día y noche ❌
- ❌ Ciclo de día y noche que cambia a los enemigos

## Fase 5 · Arenas de Ancaria

La historia completa se juega en el modo clásico (después de la 1.0). Aquí el survivor se
centra en arenas y jefes.

### 0.5 · Primeras regiones ❌
- ❌ Primeras regiones de Ancaria como arenas, con su ambiente y su jefe

### 0.51 · Regiones intermedias ❌

### 0.52 · Últimas regiones ❌

### 0.6 · Jefe final ❌
- ❌ El demonio de Sakkara como arena final, con su cinemática

## Fase 6 · Underworld

### 0.7 · Arenas de Underworld (parte 1) ❌
- ❌ Regiones y jefes de Underworld como arenas

### 0.71 · Arenas de Underworld (parte 2) y jefe final ❌

## Fase 7 · Cierre

### 0.8 · Balance ❌
- ❌ Daño, recargas, curva de nivel y botín de las 32 clases

### 0.9 · Rendimiento y pruebas ❌
- ❌ FPS con muchas entidades, pruebas en Android y Windows, partidas largas

### 1.0 · Versión estable ❌

---

## Después de la 1.0 · Modo historia clásico

Un modo aparte que se juega como el Sacred original, no como survivor. Comparte héroes, clases,
objetos y partidas con el modo survivor.

### 1.1 · Mundo y pueblo ❌
- ❌ Extraer los tiles del mundo y renderizar Ancaria como mundo abierto continuo
- ❌ **Pueblo seguro como base**, sin enemigos: mercader, herrero y cofre
- ❌ **NPC del modo survivor** en el pueblo: se elige arena y dificultad y se entra directo; al
  terminar (o morir) se vuelve al pueblo con lo ganado

### 1.2 · Exploración y combate clásico ❌
- ❌ Combate sin oleadas, NPCs, mercaderes y mazmorras

### 1.3 · Textos y quests ❌
- ❌ Extraer diálogos y quests a JSON, con la secuencia de pasos de cada misión y dónde ocurre

### 1.4 · Flecha guía ❌
Lo que más confundía de estos juegos era no saber a dónde ir.
- ❌ Una flecha junto al héroe apunta al siguiente objetivo de la historia, **en orden**, con la distancia
- ❌ Sigue el camino real (puentes, puertas, cuevas), no la línea recta que choca con una montaña
- ❌ Al cumplir un paso, cambia sola al siguiente; el objetivo también se marca en el minimapa
- ❌ Se puede fijar en una misión secundaria y volver a la principal cuando quieras
- ❌ Se puede apagar en Opciones para explorar libre

### 1.5 · Campaña de Sacred ❌
- ❌ Historia principal y misiones secundarias, con sus cinemáticas
- ❌ Las arenas del survivor se desbloquean al llegar a su región

### 1.6 · Campaña de Underworld ❌

### 1.7 · Después del final ❌
- ❌ Al acabar la campaña el héroe sigue en el pueblo: survivor, dificultades altas y secundarias

## Crossover

### 2.0 · Portal al D2 ❌
- ❌ Un NPC en el pueblo abre el portal del crossover con D2 Resurrected Survivor
  (cuando los dos estén en 1.0)

---

**Riesgo principal:** si los `.pak` vienen cifrados o en un formato raro, la Fase 0 tarda más.
Por eso es lo primero.
