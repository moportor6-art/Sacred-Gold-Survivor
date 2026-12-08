/**
 * @module data
 * Héroes, monstruos y oleadas de la 0.1. Los valores de combate son provisionales: el sistema
 * de Sacred (combat arts con recarga, runas, atributos) llega en las 0.11–0.14.
 */

export const HERO = {
    id: 'gladiador',
    name: 'Gladiador',
    aspects: ['piel', 'cuero', 'metal', 'set'],
    hp: 120,
    damage: 24, // golpe básico
    attackRange: 62, // alcance del golpe (píxeles de juego)
    attackArc: 2.6, // radianes: barre un arco frente al héroe
    attackTime: 0.5, // lo que dura un golpe (la animación se acelera para durar esto)
    attackCooldown: 0.2, // pausa entre golpes
    regen: 0.9, // vida por segundo
    startArts: { ataque: 1 } // combat arts con las que empieza
};

/** Monstruos (id = carpeta del sprite). radius en píxeles de juego; attackTime = segundos que dura su golpe. */
export const MONSTERS = {
    lobo: {
        name: 'Lobo',
        hp: 26,
        damage: 5,
        speed: 96,
        radius: 22,
        xp: 1,
        range: 34,
        attackTime: 0.8
    },
    zombi: {
        name: 'Zombi',
        hp: 48,
        damage: 9,
        speed: 46,
        radius: 14,
        xp: 2,
        range: 30,
        attackTime: 1.1
    },
    esqueleto: {
        name: 'Esqueleto guerrero',
        hp: 40,
        damage: 10,
        speed: 70,
        radius: 14,
        xp: 2,
        range: 34,
        attackTime: 0.9
    },
    orco: {
        name: 'Orco guerrero',
        hp: 70,
        damage: 13,
        speed: 76,
        radius: 17,
        xp: 3,
        range: 36,
        attackTime: 0.95
    },
    ogro: {
        name: 'Ogro',
        hp: 320,
        damage: 26,
        speed: 52,
        radius: 34,
        xp: 15,
        range: 52,
        attackTime: 1.3,
        elite: true
    }
};

/**
 * Oleadas por minuto. `every`: segundos entre tandas; `pack`: monstruos por tanda;
 * `mix`: pesos de cada monstruo. A partir del último tramo, todo escala con el tiempo.
 */
export const WAVES = [
    { from: 0, every: 2.4, pack: 2, mix: { lobo: 1 } },
    { from: 60, every: 2.0, pack: 4, mix: { lobo: 2, zombi: 2 } },
    { from: 120, every: 1.8, pack: 5, mix: { lobo: 1, zombi: 2, esqueleto: 2 } },
    {
        from: 180,
        every: 1.6,
        pack: 6,
        mix: { zombi: 1, esqueleto: 2, orco: 2 },
        elite: { ogro: 45 }
    },
    {
        from: 300,
        every: 1.3,
        pack: 7,
        mix: { lobo: 1, esqueleto: 2, orco: 3 },
        elite: { ogro: 30 }
    },
    {
        from: 480,
        every: 1.1,
        pack: 8,
        mix: { lobo: 2, esqueleto: 2, orco: 3, zombi: 1 },
        elite: { ogro: 20 }
    }
];

/** Tramo de oleada vigente en el segundo `t`. */
export function waveAt(t) {
    let w = WAVES[0];
    for (const x of WAVES) if (t >= x.from) w = x;
    return w;
}

/** Multiplicador de vida/daño de los monstruos con el tiempo (+8 % por minuto). */
export function monsterScale(t) {
    return 1 + 0.08 * Math.floor(t / 60);
}

/** Elige un monstruo según los pesos de `mix` con un número `r` en [0, 1). */
export function pickWeighted(mix, r) {
    const entries = Object.entries(mix);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let x = r * total;
    for (const [id, w] of entries) {
        if ((x -= w) < 0) return id;
    }
    return entries[entries.length - 1][0];
}

/** Mejora automática por nivel (pequeña: el grueso del poder viene de las combat arts). */
export function levelBonus(level) {
    return {
        maxHp: 120 + (level - 1) * 8,
        damage: 24 * (1 + 0.06 * (level - 1)),
        attackRange: 62 + Math.min(20, (level - 1) * 1.5)
    };
}
