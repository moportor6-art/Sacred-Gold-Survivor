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
| `PAK/models.pak` | MDL v3 | 414 MB | 4 993 | **Modelos 3D y animaciones** en formato Granny 1.2b (`.GRN`, RAD Game Tools, 3ds Max 4) | ❌ Comprimido, falta decodificador |
| `PAK/MOTIONS.PAK` | MHP v1 | 0,6 MB | 3 423 | Datos de movimiento (curvas en `float`) | ❌ Por investigar |
| `PAK/sound.pak` | SND v1 | 382 MB | 6 602 | Efectos y voces en WAV PCM 16 bits 44,1 kHz | ✅ Legible tal cual |
| `PAK/tiles.pak` | ISO v3 | 6,5 MB | 90 132 | Definición de tiles isométricos (apuntan a texturas `ISO*`) | ❌ Para el modo clásico (1.1) |
| `PAK/mixed.pak` | MIX | 14 MB | 32 096 | Mezclas de tiles del suelo (`MIX*`) | ❌ Para el modo clásico (1.1) |
| `PAK/Creature.pak`, `Weapon.pak`, `Items*.pak` | CIF/WPN/ITM | — | — | Tablas de datos (criaturas, armas, objetos), no son archivos | ❌ Por investigar |
| `PAK/sndProfiles.pak` | SPF | 1,5 MB | — | Perfiles de sonido | ❌ |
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

Cada `.GRN` dentro de `models.pak` lleva una cabecera propia (`0x4A8` bytes, con tamaño original y
tamaño comprimido) y después los datos de Granny comprimidos. Las herramientas de la comunidad
para estos archivos son programas de Windows o dependen de `granny2.dll` (propietaria), así que
hay que escribir un decodificador propio.

## Tandas extraídas

| Versión | Qué | Dónde |
| --- | --- | --- |
| 0.01 | Muestras de texturas (GUI, Gladiador, Mago) para validar el formato | fuera del repo |
