/**
 * @module config
 * Constantes del juego (0.1). Las unidades son "píxeles de juego": un sprite de calidad Alta
 * mide lo mismo en píxeles de juego; los de Ultra tienen el doble de píxeles y se dibujan a 0,5.
 */
export const CONFIG = {
    // Vista: altura del mundo visible en píxeles de juego (el lienzo se escala a la pantalla)
    VIEW_HEIGHT: 500,
    MAX_DPR: 2,

    // Jugador
    PLAYER_SPEED: 135,
    PLAYER_RADIUS: 16,
    PICKUP_RADIUS: 70,
    MAGNET_SPEED: 420,
    INVULN_AFTER_HIT: 0.35,

    // Enemigos
    MAX_ENEMIES: 160,
    SPAWN_MARGIN: 90, // fuera de la vista
    SEPARATION: 0.9,

    // Cadáveres
    CORPSE_LIFE: 4,

    // Progresión
    XP_BASE: 8,
    XP_EXP: 1.45
};

/** XP necesaria para pasar del nivel `lvl` al siguiente. */
export function xpToNext(lvl) {
    return Math.round(CONFIG.XP_BASE * Math.pow(lvl, CONFIG.XP_EXP));
}
