# Roadmap hasta la 1.0 — Sacred Gold Survivor

Fangame **sin ánimo de lucro** que fusiona **Sacred Gold** (Sacred + Underworld) con el estilo
de **Vampire Survivors**. Android (APK) y Windows (EXE).

**Filosofía:** poco y sólido antes que mucho a medias. Cada versión deja el juego jugable.
**Orden:** primero sacar los recursos (lo más riesgoso) → núcleo survivor → presentación →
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

## Fase 0 · Sacar los recursos (lo más riesgoso, va primero)

### 0.01 · Inventario ❌
- ❌ Analizar los `.pak` y las carpetas del juego (mundo, scripts, cinemáticas, música)
- ❌ Ver si vienen comprimidos o cifrados y qué se puede extraer
- ❌ Lista de combat arts y habilidades reales por héroe → confirmar las ramas de clase

### 0.02 · Extractor de sprites ❌
- ❌ Héroes, monstruos, NPCs y efectos, por dirección y animación
- ❌ Revisar si el equipo se ve en el héroe o si es un solo sprite

### 0.03 · Upscaling ❌
- ❌ Escalado con IA frame a frame, cuidando contorno y transparencia
- ❌ Sin parpadeo entre frames; pipeline automático y repetible
- ❌ Atlas listos para *Alta* y *Ultra*

### 0.04 · Audio y video ❌
- ❌ Cinemáticas a `.webm`/`.mp4`
- ❌ Música y voces a `.ogg`

### 0.05 · Textos ❌
- ❌ Diálogos, quests y textos a JSON (en español si el juego lo trae)

## Fase 1 · Núcleo survivor

### 0.1 · Motor ❌
- ❌ Un héroe (Gladiador), oleadas, XP y subida de nivel
- ❌ Combat arts con recarga por tiempo y subida con runas
- ❌ Controles táctiles y de PC; APK y EXE automáticos

### 0.15 · Combos y movimiento ❌
- ❌ Sistema de combos (hasta 4 combat arts en un ataque)
- ❌ Combat arts de salto y teletransporte con los 5 filtros de seguridad

### 0.2 · Los 8 héroes y las clases ❌
- ❌ Los 8 héroes con sus habilidades y combat arts originales
- ❌ Cambios de clase en los niveles 20, 40 y 60+ (32 clases)
- ❌ Equipar lo mejor y auto-asignar puntos según la clase

### 0.25 · Monturas y herrero ❌
- ❌ Monturas con su velocidad y ataque propios
- ❌ Herrero con engarces y objetos de set

### 0.3 · Enemigos y crossover técnico ❌
- ❌ Enemigos originales por región y jefes
- ❌ Botín solo usable por la clase
- ❌ Formato de datos compartido con el D2

## Fase 2 · Presentación

### 0.4 · Menús ❌
- ❌ Menú principal, selector de héroe, guardar y salir
- ❌ Opciones gráficas (FPS, resolución, Alta/Ultra)
- ❌ Dificultades Bronce, Plata, Oro, Platino y Niobio

### 0.5 · Ambiente ❌
- ❌ Cinemáticas de intro y final
- ❌ Música por región
- ❌ Ciclo de día y noche que afecta a los enemigos

## Fase 3 · Arenas de Ancaria

La historia completa se juega en el modo clásico (después de la 1.0). Aquí el survivor se
centra en arenas y jefes.

### 0.6 – 0.7 · Regiones ❌
- ❌ Regiones de Ancaria como arenas, cada una con sus enemigos, ambiente y música
- ❌ Jefes de región

### 0.8 · Jefe final ❌
- ❌ El demonio de Sakkara como arena final, con su cinemática

## Fase 4 · Underworld

### 0.85 – 0.9 · Arenas de Underworld ❌
- ❌ Regiones y jefes de Underworld como arenas (los héroes ya están desde la 0.2)

## Fase 5 · Cierre

### 0.95 · Pulido ❌
- ❌ Balance, rendimiento y pruebas en Android y Windows

### 1.0 · Versión final ❌

## Después de la 1.0 estable

### 1.x · Modo historia clásico ❌
Un modo aparte que se juega como el Sacred original, no como survivor:
- ❌ Ancaria como mundo abierto continuo, explorable, con sus pueblos y mazmorras
- ❌ Combate clásico (sin oleadas), con NPCs, misiones secundarias, mercaderes y herrero
- ❌ Campaña completa de Sacred y luego de Underworld, con sus cinemáticas
- ❌ Comparte héroes, clases, objetos y partidas guardadas con el modo survivor
- ❌ **Flecha guía**: lo que más confundía de estos juegos era no saber a dónde ir.
  - Una flecha junto al héroe apunta al siguiente objetivo de la historia, **en orden**, con la distancia
  - Sigue el camino real (puentes, puertas, cuevas), no la línea recta que choca con una montaña
  - Al cumplir un paso, cambia sola al siguiente; el objetivo también se marca en el minimapa
  - Se puede fijar en una misión secundaria y volver a la principal cuando quieras
  - Se puede apagar en Opciones para explorar libre
- ❌ **Pueblo seguro como base**: los dos modos quedan unidos dentro del mundo, sin saltar al menú.
  - Un pueblo seguro (sin enemigos) donde aparece el héroe; ahí están el mercader, el herrero y el cofre
  - Un **NPC del modo survivor** en el pueblo: al hablarle se elige arena y dificultad y se entra
    directo; al terminar (o morir) se vuelve al pueblo con lo ganado
  - Al acabar la campaña, el héroe sigue en el pueblo: el juego no termina, sigue con el survivor,
    las dificultades altas y las misiones secundarias
  - Las arenas del survivor se desbloquean al llegar a su región en la historia
- ❌ Más adelante, ese mismo NPC (u otro a su lado) abre el **portal del crossover** con el D2

### Crossover ❌
- ❌ Modo crossover con D2 Resurrected Survivor (cuando los dos estén en 1.0)

---

**Riesgo principal:** si los `.pak` vienen cifrados o en un formato raro, la Fase 0 tarda más.
Por eso es lo primero.
