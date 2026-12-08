/**
 * @module settings
 * Opciones guardadas en el dispositivo. El almacenamiento del navegador puede fallar o venir
 * vacío (modo privado, WebView recién instalada…): todo va protegido y con valores por defecto.
 */
const KEY = 'sgs_settings_v1';

export const DEFAULTS = {
    // gráficos
    quality: 'ultra', // 'alta' = texturas originales · 'ultra' = texturas con IA y doble resolución
    fpsCap: 60, // 30 · 60 · 120 · 144 · 0 = sin límite
    renderScale: 1, // resolución interna: 0,5 · 0,75 · 1
    shadows: true,
    damageNumbers: true,
    effects: 'altos', // 'altos' · 'bajos'
    showFps: false,
    // sonido (0–100)
    master: 80,
    music: 60,
    sfx: 80,
    mute: false,
    // personaje
    aspect: 'cuero' // aspecto de armadura del Gladiador
};

let cache = null;

export function loadSettings() {
    if (cache) return cache;
    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
        saved = {};
    }
    cache = { ...DEFAULTS, ...saved };
    return cache;
}

export function saveSettings(patch) {
    cache = { ...loadSettings(), ...patch };
    try {
        localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
        /* sin almacenamiento: se queda solo en memoria */
    }
    return cache;
}

const BEST_KEY = 'sgs_best_v1';

export function loadBest() {
    try {
        return (
            JSON.parse(localStorage.getItem(BEST_KEY) || 'null') || { time: 0, kills: 0, level: 1 }
        );
    } catch {
        return { time: 0, kills: 0, level: 1 };
    }
}

export function saveBest(run) {
    const best = loadBest();
    const next = {
        time: Math.max(best.time, run.time),
        kills: Math.max(best.kills, run.kills),
        level: Math.max(best.level, run.level)
    };
    try {
        localStorage.setItem(BEST_KEY, JSON.stringify(next));
    } catch {
        /* nada */
    }
    return next;
}
