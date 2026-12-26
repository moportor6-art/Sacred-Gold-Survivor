# Inventario de recursos de Sacred Gold (0.01)

Instalación recibida: 13 partes `.rar` (2,6 GB descomprimido, 354 archivos). Nada está cifrado.

## Formato común de los `.pak`

| Campo | Detalle |
| --- | --- |
| Cabecera | 256 bytes: magia de 3 letras + versión (1 byte), `u32` número de entradas |
| Tabla | Desde `0x100`, 12 bytes por entrada: `u32` tipo/flags, `u32` offset absoluto, `u32` tamaño |
| Entradas vacías | tamaño 0 |

Lector: `tools/sacred/pak.py`.

## Archivos

| Archivo | Magia | Tamaño | Entradas | Qué contiene | Estado |
| --- | --- | --- | --- | --- | --- |
| `PAK/texture.pak` | TEX v3 | 821 MB | 25 534 | Todas las texturas (`.TGA`): pieles de héroes y monstruos, GUI, tiles ISO, minimapa, efectos | ✅ Decodificado (`tex.py`) |
| `PAK/models.pak` | MDL v3 | 414 MB | 4 993 | **Modelos 3D y animaciones** en formato Granny 1.2b (`.GRN`, RAD Game Tools, 3ds Max 4) | ✅ Decodificado (`grn.py`, `model.py`) |
| `PAK/MOTIONS.PAK` | MHP v1 | 0,6 MB | 3 423 | Datos de movimiento (curvas en `float`) | ❌ Por investigar |
| `PAK/sound.pak` | SND v1 | 382 MB | 6 602 | Efectos y voces en WAV PCM 16 bits 44,1 kHz | ✅ Legible tal cual |
| `PAK/tiles.pak` | ISO v3 | 6,5 MB | 90 132 | Definición de tiles: registros de 64 bytes = nombre del atlas `ISO*.TGA` + índice del rombo (18 por atlas); sin datos de paso (estarán en `World/sectors`) | 🟡 Leído en la 0.13; el mapa real para el modo clásico (1.1) |
| `PAK/mixed.pak` | MIX | 14 MB | 32 096 | Mezclas de tiles del suelo (`MIX*`) | ❌ Para el modo clásico (1.1) |
| `PAK/Creature.pak`, `Weapon.pak`, `Items*.pak` | CIF/WPN/ITM | — | — | Tablas de datos (criaturas, armas, objetos), no son archivos | ❌ Por investigar |
| `PAK/sndProfiles.pak` | SPF | 1,5 MB | — | Perfiles de sonido: nombre + ranuras de 8 índices `u16` a `sound.pak` (criaturas: 0 ataque, 1 dolor, 2 muerte) | ✅ Tanda 0.12 (`audio.py`) |
| `World/*.PAK`, `sectors.*` | OBJ/TRG | — | — | Objetos del mundo, triggers y sectores | ❌ Para el modo clásico |
| `bin/*.bin` | — | 120 MB | — | Balance, sets, mercenarios, scripts de NPC por héroe | ❌ |
| `scripts/us/global.res` | — | 2,7 MB | — | Todos los textos del juego (inglés) | ❌ Para la 0.05/1.3 |
| `Templates/Hero00-07.ptx` | — | — | 8 | Plantillas de los 8 héroes | ❌ |
| `mp3/` | MP3 | 382 MB | 173 | Música y ambientes por región (día/noche) | ✅ Listo para usar (pasar a `.ogg` si hace falta) |
| `movie/` | WMV | 109 MB | 10 | Intro, outro, actos 1–4, intro/outro de Underworld | ✅ Convertibles a `.webm` |

## Texturas (`texture.pak`)

Cabecera de cada entrada (`0x50` bytes): nombre (32 bytes), `u16` ancho, `u16` alto, `u8` tipo,
`u32` tamaño de datos. El tamaño de la tabla del `.pak` cuenta solo los datos.

| Tipo | Formato | Cantidad |
| --- | --- | --- |
| 4 | zlib → ARGB4444 (16 bits) | 25 307 |
| 6 | BGRA8 sin comprimir | 227 |

Verificado visualmente con `DEMO_SCREEN01`, `GLADIATOR_BODY`, `GLADIATOR_HEAD` y `GUI_CHAR_01`:
colores y transparencia correctos. Las pieles de los héroes son de 512×512 o 512×256.

## Hallazgo clave: los personajes son 3D, no sprites

Sacred dibuja el mundo en 2D isométrico, pero **héroes, monstruos y animales son modelos 3D con
esqueleto** (`Bip01` de 3ds Max), con la armadura en piezas separadas y una animación por `.GRN`.
Ejemplo del Gladiador: `GLADIATOR.GRN` (cuerpo), piezas como `GLAD_SA5_BODY.GRN` o
`GLADIATOR_HELMET_METAL.GRN`, y animaciones como `GLAD_RUN_1H`, `GLAD_IDLE_BH`, `GLAD_DYING_A`,
`GLAD_ATTACK_STAB_A`, `GLAD_HORSE_RIDE`, `GLAD_SPECIAL_MULTI_2H`.

Cada `.GRN` dentro de `models.pak` lleva una cabecera de Sacred (nombre y, en `0x28`, el tamaño
del Granny) y después el archivo Granny 1.2b **sin comprimir**, que empieza en `0x100` (entradas de
tipo 65) o en `0x4AA` (tipo 64). Se localiza por su magia `2A 30 39 04 18 46`.

Estructura Granny 1 (decodificador propio en `tools/sacred/grn.py`, contrastado con el cliente
libre de Ultima Online "Iris", que usa la misma versión):

| Bloque | Contenido |
| --- | --- |
| `0200` | Tabla de textos (nombres de huesos, mallas, texturas) |
| `0F03/0F00` | Objetos clave→valor (`__ObjectName`, `__FileName`) |
| `0601` | Malla: `0801` puntos, `0802` normales, `0803` UV (puede haber varios juegos: se usa el primero), `0702` pesos, `0901` triángulos |
| `0507/0506` | Esqueleto: padre, traslación y cuaternión de cada hueso |
| `0C0A` | Vínculos peso→hueso |
| `0301` / `0D00` | Texturas y materiales (material → textura) |
| `0E02/0E06` | Por (malla, material): triángulos con sus índices de UV |
| `1204` | Animación por hueso: tiempos y claves de traslación y rotación |

Detalles que importan para animar:

- Cada hueso (`0506`) guarda padre, traslación, cuaternión **y una matriz 3×3 de escala/cizalla**.
  Los Biped de Sacred (sobre todo los cuadrúpedos) usan mucha escala; sin ella el esqueleto no
  encaja con la malla. Local = escala · rotación, luego traslación; se hereda del padre.
- Animaciones (`1204`) en dos codificaciones: con claves (tiempos y claves de traslación,
  rotación y escala 3×3) y "horneada" (frames de 68 B: tiempo, traslación, cuaternión, escala).
- La jerarquía de la animación puede diferir del modelo (en la animación `Bip01` cuelga de
  `__Root`, en el modelo de `Root`): al animar se usa la jerarquía de la animación.

Las UV van con la V hacia abajo (sin invertir). El índice de malla de los materiales no sigue el
orden del archivo; se empareja por número de polígonos.

## Tandas extraídas

| Versión | Qué | Dónde |
| --- | --- | --- |
| 0.01 | Muestras de texturas (GUI, Gladiador, Mago) para validar el formato | fuera del repo |
| 0.02 | Gladiador, lobo y murciélago renderizados en pose de reposo | `docs/img/0.02-modelos.png` |
| 0.03 | Gladiador y lobo con 5 animaciones (quieto, correr, atacar, golpe, morir) | `docs/img/0.03-*.png` |
| 0.04 | Gladiador (4 aspectos) y 5 monstruos pre-renderizados en 16 direcciones, *Alta* y *Ultra*; 15 texturas escaladas con IA | `assets/sacred/` |

## Tanda 0.13 · Obstáculos de la arena

- Rocas: 238 rombos completos de 100×50 de los atlas de acantilados `ISO623–655` (`tools/sacred/obstacles.py`), agrupados por atlas para que cada roca tenga un tono parejo.
- Lava: los 50 cuadros animados `A_LAVA00–49.TGA` (128×128, sin costuras). También existe `A_SCHWEFEL00–19` (azufre) para más adelante.
- Ultra: las mismas texturas escaladas con IA (x2) recortando los mismos rombos 3 px hacia dentro para evitar costuras.
- No hay agua en losetas: las texturas turquesa de `ISO4xxx` son hielo y cristal.
