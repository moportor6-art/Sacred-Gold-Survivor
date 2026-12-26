/**
 * @module combatarts
 * Combat arts del Gladiador (las 11 originales de Sacred, nombres y descripciones sacados de
 * scripts/us/global.res y traducidos). Adaptadas al survivor:
 *  - Sin maná: cada una tiene su tiempo de regeneración y se lanza sola cuando está lista y
 *    tiene a quién golpear.
 *  - Las runas suben su nivel (1–10): más daño, área y duración, y regeneración algo más corta.
 *  - Hasta 5 equipadas a la vez.
 *  - Salto atronador salta de verdad hacia el enemigo (0.13) pasando por los 5 filtros de
 *    movimiento seguro de world.js; si no hay sitio donde caer, no se lanza ni gasta la recarga.
 */

export const MAX_SLOTS = 5;
export const MAX_LEVEL = 10;

/**
 * kind: cómo elige objetivo y qué hace.
 *   target  -> monstruo más cercano dentro de `reach`
 *   area    -> todos alrededor del héroe dentro de `radius` (necesita al menos uno cerca)
 *   missile -> proyectil hacia el más cercano dentro de `reach`
 *   buff    -> efecto sobre el héroe (se lanza si hay monstruos a menos de 220)
 * dmg: multiplicador del daño base del héroe. hitAt: momento del golpe (fracción de la animación).
 */
export const COMBAT_ARTS = {
    ataque: {
        name: 'Ataque',
        desc: 'Una serie rápida de rodillazos, codazos y puñetazos contra un enemigo.',
        anim: 'atq',
        time: 0.75,
        cd: 3.5,
        kind: 'target',
        reach: 70,
        dmg: 0.75,
        hits: 3,
        hitAt: 0.35
    },
    golpe_multiple: {
        name: 'Golpe múltiple',
        desc: 'Golpea a la vez a todos los enemigos que tiene alrededor.',
        anim: 'mhit',
        time: 0.9,
        cd: 6,
        kind: 'area',
        radius: 95,
        dmg: 1.3,
        push: 18,
        hitAt: 0.45
    },
    golpe_duro: {
        name: 'Golpe duro',
        desc: 'Un golpe muy fuerte y concentrado que manda a más de uno al otro barrio.',
        anim: 'hhit',
        time: 0.8,
        cd: 6.5,
        kind: 'target',
        reach: 72,
        dmg: 4,
        push: 60,
        hitAt: 0.55
    },
    patada: {
        name: 'Patada de combate',
        desc: 'Patea al enemigo con tanta fuerza que sale despedido hacia atrás y se tambalea.',
        anim: 'kick',
        time: 0.6,
        cd: 4.5,
        kind: 'target',
        reach: 64,
        dmg: 1.6,
        push: 130,
        stun: 0.6,
        hitAt: 0.45
    },
    salto: {
        name: 'Salto atronador',
        desc: 'Salta hacia el enemigo y al caer hace temblar el suelo: los de alrededor sufren daño y quedan aturdidos. Puede saltar por encima de la lava, nunca a través de las rocas.',
        anim: 'jump',
        time: 1.0,
        cd: 10,
        kind: 'area',
        leap: 300, // salta hacia el enemigo más cercano a esta distancia
        radius: 120,
        dmg: 1.8,
        stun: 1.2,
        hitAt: 0.62
    },
    hojas: {
        name: 'Hojas arrojadizas',
        desc: 'Lanza su arma contra un enemigo lejano y le causa mucho daño al impactar.',
        anim: 'wurf',
        time: 0.55,
        cd: 3.2,
        kind: 'missile',
        reach: 380,
        dmg: 2.4,
        speed: 520,
        splash: 40,
        hitAt: 0.5
    },
    quebrantahuesos: {
        name: 'Quebrantahuesos',
        desc: 'Levanta a un enemigo sobre su cabeza y lo estrella contra el suelo: queda aturdido un momento.',
        anim: 'bbr',
        time: 1.3,
        cd: 9,
        kind: 'target',
        reach: 66,
        dmg: 3.4,
        stun: 2,
        splash: 55,
        hitAt: 0.7
    },
    puno: {
        name: 'Puño de los dioses',
        desc: 'Un puñetazo descomunal que daña gravemente al objetivo y a los que están a su lado.',
        anim: 'fist',
        time: 0.75,
        cd: 8,
        kind: 'target',
        reach: 70,
        dmg: 3,
        splash: 75,
        push: 40,
        hitAt: 0.55
    },
    pavor: {
        name: 'Pavor',
        desc: 'Impone tanto respeto que los enemigos cercanos retroceden y huyen unos segundos.',
        anim: 'awe',
        time: 0.9,
        cd: 14,
        kind: 'area',
        radius: 150,
        dmg: 0.4,
        push: 90,
        fear: 3,
        hitAt: 0.5
    },
    valor: {
        name: 'Valor heroico',
        desc: 'Un aura brillante de ansia de combate que aumenta su ataque y su defensa.',
        anim: 'cast',
        time: 0.9,
        cd: 24,
        kind: 'buff',
        buff: 'valor',
        duration: 10,
        hitAt: 0.5
    },
    dagas: {
        name: 'Mirada de dagas',
        desc: 'Un aura de espinas: quien se acerca demasiado recibe heridas y sale empujado.',
        anim: 'cast',
        time: 0.9,
        cd: 22,
        kind: 'buff',
        buff: 'dagas',
        duration: 12,
        radius: 70,
        dmg: 0.45,
        hitAt: 0.5
    }
};

/** Valores efectivos de una combat art en un nivel (runas). */
export function caStats(id, level) {
    const d = COMBAT_ARTS[id];
    const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
    return {
        ...d,
        dmg: (d.dmg || 0) * (1 + 0.2 * l),
        radius: d.radius ? d.radius * (1 + 0.04 * l) : undefined,
        splash: d.splash ? d.splash * (1 + 0.04 * l) : undefined,
        duration: d.duration ? d.duration * (1 + 0.05 * l) : undefined,
        stun: d.stun ? d.stun * (1 + 0.05 * l) : undefined,
        cd: d.cd * Math.max(0.6, 1 - 0.03 * l)
    };
}

/** Lo que aporta un buff activo. */
export const BUFFS = {
    valor: { damage: 1.4, defense: 0.7 }, // daño x1,4 · daño recibido x0,7
    dagas: {}
};

/**
 * Opciones al subir de nivel: hasta 3 entre aprender (si quedan espacios), subir runas y, si no
 * queda nada, mejoras de atributos. `rnd` = función aleatoria [0,1).
 */
export function levelUpChoices(learned, rnd = Math.random) {
    const pool = [];
    const ids = Object.keys(COMBAT_ARTS);
    const slotsFree = Object.keys(learned).length < MAX_SLOTS;
    for (const id of ids) {
        if (learned[id]) {
            if (learned[id] < MAX_LEVEL) pool.push({ type: 'rune', id, level: learned[id] + 1 });
        } else if (slotsFree) pool.push({ type: 'learn', id, level: 1 });
    }
    // barajar
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const out = pool.slice(0, 3);
    const stats = [
        {
            type: 'stat',
            id: 'vida',
            name: 'Vitalidad',
            desc: '+20 de vida máxima y curación completa.'
        },
        { type: 'stat', id: 'fuerza', name: 'Fuerza', desc: '+10 % de daño.' },
        {
            type: 'stat',
            id: 'destreza',
            name: 'Destreza',
            desc: '+8 % de velocidad de ataque y de movimiento.'
        }
    ];
    while (out.length < 3) out.push(stats[out.length % stats.length]);
    return out;
}

/** Runa encontrada: sube una combat art equipada o, si hay hueco, enseña una nueva. */
export function runeTarget(learned, rnd = Math.random) {
    const up = Object.keys(learned).filter((id) => learned[id] < MAX_LEVEL);
    const fresh = Object.keys(COMBAT_ARTS).filter((id) => !learned[id]);
    const canLearn = Object.keys(learned).length < MAX_SLOTS && fresh.length > 0;
    if (canLearn && (up.length === 0 || rnd() < 0.35))
        return fresh[Math.floor(rnd() * fresh.length)];
    if (up.length) return up[Math.floor(rnd() * up.length)];
    return null;
}

// ---------------------------------------------------------------- combos (0.12)
// Como en Sacred: se encadenan de 2 a 4 combat arts en un solo ataque. El combo tiene su propia
// regeneración (la suma de las de sus partes, algo rebajada) y cada parte pega más fuerte.

export const MAX_COMBOS = 2;
export const COMBO_MAX = 4;

/** ¿Puede ir esta combat art en un combo? (los buffs no) */
export function comboable(id) {
    return !!COMBAT_ARTS[id] && COMBAT_ARTS[id].kind !== 'buff';
}

/** Regeneración y bonificación de un combo con las combat arts aprendidas `learned`. */
export function comboStats(list, learned) {
    const ids = list.filter((id) => learned[id] && comboable(id));
    const cd = ids.reduce((s, id) => s + caStats(id, learned[id]).cd, 0) * 0.8;
    return { ids, cd, bonus: 1 + 0.15 * Math.max(0, ids.length - 1), valid: ids.length >= 2 };
}

/** Combo automático: las combat arts de golpe más fuertes que se tengan (hasta 4). */
export function autoCombo(learned) {
    return Object.keys(learned)
        .filter(comboable)
        .sort(
            (a, b) =>
                caStats(b, learned[b]).dmg * (COMBAT_ARTS[b].hits || 1) -
                caStats(a, learned[a]).dmg * (COMBAT_ARTS[a].hits || 1)
        )
        .slice(0, COMBO_MAX);
}
