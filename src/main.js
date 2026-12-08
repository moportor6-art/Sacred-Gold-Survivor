/**
 * @module main
 * Arranque: pantalla de carga, menú, opciones, pausa, fin de partida y bucle de juego.
 */
import { COMBAT_ARTS, caStats } from './combatarts.js';
import { Game } from './game.js';
import { HapticEngine } from './haptics.js';
import { InputManager } from './input.js';
import { loadBest, loadSettings, saveBest, saveSettings } from './settings.js';
import { setQuality } from './sprites.js';
import { Updater } from './updater.js';

const $ = (id) => document.getElementById(id);
const screens = ['loading', 'title', 'options', 'pause', 'gameover', 'levelup'];

function show(id) {
    for (const s of screens) $(s).hidden = s !== id;
}

const canvas = $('gameCanvas');
const input = new InputManager();
input.attach(window);
input.attachJoystick($('joystickBase'), $('joystickKnob'), {
    zone: $('gameContainer'),
    ignore: (x, y, target) => !!target.closest?.('button, .screen:not([hidden]), .overlay')
});
const haptics = new HapticEngine({ vibration: true });
const updater = new Updater();

let settings = loadSettings();
let game = null;
let optionsReturn = 'title';
let last = 0;

function fmtTime(t) {
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

function renderBest() {
    const b = loadBest();
    $('best').textContent = b.time > 0 ? `Mejor partida: ${fmtTime(b.time)} · nivel ${b.level} · ${b.kills} muertes` : '';
}

async function preload() {
    show('loading');
    setQuality(settings.quality);
    $('loadingFill').style.width = '0%';
    $('loadingText').textContent = settings.quality === 'ultra' ? 'Cargando (Ultra)…' : 'Cargando (Alta)…';
    try {
        await Game.preload(settings.aspect, (p) => ($('loadingFill').style.width = `${Math.round(p * 100)}%`));
    } catch (e) {
        console.warn('[main] carga', e);
        $('loadingText').textContent = 'Error al cargar los gráficos: ' + e.message;
        throw e;
    }
}

function startGame() {
    show(null);
    $('btnPause').hidden = false;
    game = new Game(canvas, input, {
        aspect: settings.aspect,
        haptics,
        showFps: settings.showFps,
        onLevelUp: (choices, player) => showLevelUp(choices, player),
        onGameOver: (run) => {
            const best = saveBest(run);
            $('goStats').textContent = `Sobreviviste ${fmtTime(run.time)} · nivel ${run.level} · ${run.kills} muertes`;
            $('goBest').textContent = `Récord: ${fmtTime(best.time)} · nivel ${best.level} · ${best.kills} muertes`;
            $('btnPause').hidden = true;
            haptics.gameOver();
            show('gameover');
        }
    });
    canvas.focus();
}

const STAT_ICONS = { vida: '❤', fuerza: '⚔', destreza: '➶' };

function showLevelUp(choices, player) {
    $('luLevel').textContent = player.level;
    const box = $('luCards');
    box.innerHTML = '';
    for (const c of choices) {
        const b = document.createElement('button');
        b.className = 'card';
        if (c.type === 'stat') {
            b.innerHTML = `<div class="stat-icon">${STAT_ICONS[c.id] || '+'}</div><b>${c.name}</b><p>${c.desc}</p>`;
        } else {
            const ca = COMBAT_ARTS[c.id];
            const s = caStats(c.id, c.level);
            const tag = c.type === 'learn' ? '<span class="tag learn">Nueva combat art</span>' : `<span class="tag">Runa · nivel ${c.level}</span>`;
            b.innerHTML = `<img src="./assets/sacred/icons/${c.id}.webp" alt="" />${tag}<b>${ca.name}</b><p>${ca.desc}</p><p class="dim">Regeneración: ${s.cd.toFixed(1)} s</p>`;
        }
        b.addEventListener('click', () => {
            show(null);
            game?.choose(c);
            canvas.focus();
        });
        box.appendChild(b);
    }
    show('levelup');
    box.firstChild?.focus();
}

function pause(on) {
    if (!game || game.over || game.choosing) return;
    game.paused = on;
    show(on ? 'pause' : null);
}

function toMenu() {
    game = null;
    $('btnPause').hidden = true;
    renderBest();
    show('title');
}

// ---------------------------------------------------------------- opciones
function syncSeg(id, value) {
    for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === value);
}

function syncOptions() {
    syncSeg('optQuality', settings.quality);
    syncSeg('optAspect', settings.aspect);
    syncSeg('optFps', settings.showFps ? 'si' : 'no');
}

function bindSeg(id, fn) {
    $(id).addEventListener('click', (e) => {
        const v = e.target.dataset?.v;
        if (!v) return;
        fn(v);
        syncOptions();
    });
}

let needsReload = false;
bindSeg('optQuality', (v) => {
    if (v !== settings.quality) needsReload = true;
    settings = saveSettings({ quality: v });
});
bindSeg('optAspect', (v) => {
    if (v !== settings.aspect) needsReload = true;
    settings = saveSettings({ aspect: v });
});
bindSeg('optFps', (v) => {
    settings = saveSettings({ showFps: v === 'si' });
    if (game) game.opts.showFps = settings.showFps;
});

function openOptions(from) {
    optionsReturn = from;
    needsReload = false;
    syncOptions();
    show('options');
}

$('btnOptions').addEventListener('click', () => openOptions('title'));
$('btnPauseOptions').addEventListener('click', () => openOptions('pause'));
$('btnOptionsBack').addEventListener('click', async () => {
    if (needsReload) {
        // la calidad o la armadura cambian los sprites: se recargan y, si había partida, se vuelve al menú
        game = null;
        $('btnPause').hidden = true;
        await preload();
        toMenu();
        return;
    }
    show(optionsReturn);
});

// ---------------------------------------------------------------- botones
$('btnPlay').addEventListener('click', startGame);
$('btnRetry').addEventListener('click', startGame);
$('btnMenu').addEventListener('click', toMenu);
$('btnPause').addEventListener('click', () => pause(true));
$('btnResume').addEventListener('click', () => pause(false));
$('btnQuit').addEventListener('click', toMenu);
$('btnUpdate').addEventListener('click', () => updater.check({ silent: false }));
input.onTogglePause = () => {
    if (game && !game.over) pause(!game.paused);
};
document.addEventListener('visibilitychange', () => {
    if (document.hidden && game && !game.over && !game.paused) pause(true);
});

// ---------------------------------------------------------------- bucle
function frame(now) {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    input.pollGamepad?.();
    if (game) {
        game.update(dt);
        game.render(dt);
    }
    requestAnimationFrame(frame);
}

(async function boot() {
    try {
        const m = await (await fetch('./update/manifest.json', { cache: 'no-store' })).json();
        $('versionLabel').textContent = 'versión ' + (m.label || m.version);
    } catch {
        $('versionLabel').textContent = '';
    }
    await preload();
    toMenu();
    requestAnimationFrame(frame);
    setTimeout(() => updater.check({ silent: true }), 2500);
})();
