/**
 * @module main
 * Arranque: pantalla de carga, menú, opciones, pausa, fin de partida y bucle de juego.
 */
import { AudioEngine } from './audio.js';
import { COMBAT_ARTS, COMBO_MAX, autoCombo, caStats, comboStats, comboable } from './combatarts.js';
import { Game } from './game.js';
import { HapticEngine } from './haptics.js';
import { InputManager } from './input.js';
import { loadBest, loadSettings, saveBest, saveSettings } from './settings.js';
import { setQuality } from './sprites.js';
import { Updater } from './updater.js';

const $ = (id) => document.getElementById(id);
const screens = ['loading', 'title', 'options', 'combos', 'pause', 'gameover', 'levelup'];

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
const audio = new AudioEngine();

let settings = loadSettings();
window.__sg = {
    get game() {
        return game;
    }
}; // para pruebas automáticas

function applyVolumes() {
    audio.setVolumes({
        master: settings.master / 100,
        music: settings.music / 100,
        sfx: settings.sfx / 100,
        mute: settings.mute
    });
}

const gfxOf = (st) => ({
    renderScale: st.renderScale,
    shadows: st.shadows,
    damageNumbers: st.damageNumbers,
    effects: st.effects
});
const FIGHT = ['lucha1', 'lucha2', 'lucha3'];
let game = null;
let optionsReturn = 'title';
let last = 0;

function fmtTime(t) {
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

function renderBest() {
    const b = loadBest();
    $('best').textContent =
        b.time > 0
            ? `Mejor partida: ${fmtTime(b.time)} · nivel ${b.level} · ${b.kills} muertes`
            : '';
}

async function preload() {
    show('loading');
    setQuality(settings.quality);
    $('loadingFill').style.width = '0%';
    $('loadingText').textContent =
        settings.quality === 'ultra' ? 'Cargando (Ultra)…' : 'Cargando (Alta)…';
    try {
        await Game.preload(
            settings.aspect,
            (p) => ($('loadingFill').style.width = `${Math.round(p * 100)}%`)
        );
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
        audio,
        gfx: gfxOf(settings),
        showFps: settings.showFps,
        onLevelUp: (choices, player) => showLevelUp(choices, player),
        onGameOver: (run) => {
            const best = saveBest(run);
            $('goStats').textContent =
                `Sobreviviste ${fmtTime(run.time)} · nivel ${run.level} · ${run.kills} muertes`;
            $('goBest').textContent =
                `Récord: ${fmtTime(best.time)} · nivel ${best.level} · ${best.kills} muertes`;
            $('btnPause').hidden = true;
            haptics.gameOver();
            audio.playMusic('muerte', { loop: false });
            show('gameover');
        }
    });
    audio.playMusic(FIGHT[Math.floor(Math.random() * FIGHT.length)], { playlist: FIGHT });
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
            const tag =
                c.type === 'learn'
                    ? '<span class="tag learn">Nueva combat art</span>'
                    : `<span class="tag">Runa · nivel ${c.level}</span>`;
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
    audio.pauseMusic(on);
    show(on ? 'pause' : null);
}

function toMenu() {
    game = null;
    $('btnPause').hidden = true;
    renderBest();
    audio.playMusic('menu');
    show('title');
}

// ---------------------------------------------------------------- opciones
// Cada control lleva data-opt con el nombre del ajuste; data-num / data-bool dicen cómo leer el valor.
const optRoot = $('options');
const RELOAD = new Set(['quality', 'aspect']); // cambian los sprites: hay que recargar
let needsReload = false;

function syncOptions() {
    for (const seg of optRoot.querySelectorAll('.seg[data-opt]')) {
        const v = String(settings[seg.dataset.opt]);
        for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === v);
    }
    for (const r of optRoot.querySelectorAll('input[type=range][data-opt]'))
        r.value = settings[r.dataset.opt];
}

function setOption(key, value) {
    if (settings[key] === value) return;
    if (RELOAD.has(key)) needsReload = true;
    settings = saveSettings({ [key]: value });
    if (['master', 'music', 'sfx', 'mute'].includes(key)) {
        applyVolumes();
        if (key === 'sfx' || key === 'master')
            audio.play('golpe_arma', { volume: 0.6, minGap: 0.15 });
    }
    if (game) {
        game.opts.showFps = settings.showFps;
        game.setGfx(gfxOf(settings));
        if (key === 'renderScale') game.resize();
    }
    syncOptions();
}

for (const seg of optRoot.querySelectorAll('.seg[data-opt]')) {
    seg.addEventListener('click', (e) => {
        const raw = e.target.closest('button')?.dataset.v;
        if (raw === undefined) return;
        const v = 'num' in seg.dataset ? Number(raw) : 'bool' in seg.dataset ? raw === 'true' : raw;
        setOption(seg.dataset.opt, v);
    });
}
for (const r of optRoot.querySelectorAll('input[type=range][data-opt]')) {
    r.addEventListener('input', () => setOption(r.dataset.opt, Number(r.value)));
}
for (const t of $('optTabs').querySelectorAll('button')) {
    t.addEventListener('click', () => {
        for (const o of $('optTabs').querySelectorAll('button')) o.classList.toggle('on', o === t);
        for (const tab of optRoot.querySelectorAll('.tab'))
            tab.hidden = tab.dataset.tab !== t.dataset.tab;
    });
}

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

// ---------------------------------------------------------------- combos
let comboSel = 0;
const icon = (id) =>
    `<img src="./assets/sacred/icons/${id}.webp" alt="${COMBAT_ARTS[id].name}" title="${COMBAT_ARTS[id].name}" />`;

function renderCombos() {
    const p = game.player;
    const rows = $('comboRows');
    rows.innerHTML = '';
    p.combos.forEach((list, k) => {
        const row = document.createElement('div');
        row.className = 'combo-row' + (k === comboSel ? ' sel' : '');
        const cs = comboStats(list, p.arts);
        let html = `<span class="label">Combo ${k + 1}</span>`;
        for (let i = 0; i < COMBO_MAX; i++) {
            html += `<div class="combo-slot" data-i="${i}">${list[i] ? icon(list[i]) : ''}</div>`;
        }
        html += `<span class="info">${cs.valid ? `${cs.ids.length} golpes · +${Math.round((cs.bonus - 1) * 100)} % daño<br>Regeneración ${cs.cd.toFixed(1)} s` : 'Necesita 2 combat arts'}</span>`;
        row.innerHTML = html;
        row.addEventListener('click', (e) => {
            const slot = e.target.closest('.combo-slot');
            if (slot && k === comboSel && list[+slot.dataset.i]) list.splice(+slot.dataset.i, 1);
            comboSel = k;
            renderCombos();
        });
        rows.appendChild(row);
    });
    const pal = $('comboPalette');
    pal.innerHTML = '';
    const cur = p.combos[comboSel];
    for (const id of Object.keys(p.arts).filter(comboable)) {
        const b = document.createElement('button');
        b.innerHTML = icon(id);
        b.disabled = cur.length >= COMBO_MAX;
        b.addEventListener('click', () => {
            if (cur.length < COMBO_MAX) cur.push(id);
            renderCombos();
        });
        pal.appendChild(b);
    }
    if (!pal.children.length)
        pal.innerHTML = '<p class="small dim">Aún no tienes combat arts de golpe.</p>';
}

$('btnCombos').addEventListener('click', () => {
    if (!game) return;
    renderCombos();
    show('combos');
});
$('btnComboAuto').addEventListener('click', () => {
    game.player.combos[comboSel] = autoCombo(game.player.arts);
    renderCombos();
});
$('btnComboClear').addEventListener('click', () => {
    game.player.combos[comboSel] = [];
    renderCombos();
});
$('btnComboBack').addEventListener('click', () => show('pause'));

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
// 30/60: requestAnimationFrame saltando cuadros. 120/144: temporizador propio (rAF se queda en la
// frecuencia de la pantalla). Sin límite: MessageChannel, que no tiene el mínimo de 4 ms de setTimeout.
const mc = new MessageChannel();
let loopId = 0;

function step(now) {
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    input.pollGamepad?.();
    if (game) {
        game.update(dt);
        game.render(dt);
    }
}

function startLoop() {
    const id = ++loopId;
    last = 0;
    const cap = settings.fpsCap;
    if (cap > 0 && cap <= 60) {
        const minDt = 1000 / cap - 1.5;
        let prev = 0;
        const raf = (now) => {
            if (id !== loopId) return;
            if (now - prev >= minDt) {
                prev = now;
                step(now);
            }
            requestAnimationFrame(raf);
        };
        requestAnimationFrame(raf);
    } else if (cap > 0) {
        const period = 1000 / cap;
        let next = performance.now();
        const tick = () => {
            if (id !== loopId) return;
            const now = performance.now();
            step(now);
            next = Math.max(next + period, now);
            setTimeout(tick, document.hidden ? 250 : Math.max(0, next - performance.now()));
        };
        tick();
    } else {
        mc.port1.onmessage = () => {
            if (id !== loopId) return;
            step(performance.now());
            if (document.hidden) setTimeout(() => mc.port2.postMessage(0), 250);
            else mc.port2.postMessage(0);
        };
        mc.port2.postMessage(0);
    }
}

let lastCap = null;
setInterval(() => {
    if (settings.fpsCap !== lastCap) {
        lastCap = settings.fpsCap;
        startLoop();
    }
}, 200);

(async function boot() {
    try {
        const m = await (await fetch('./update/manifest.json', { cache: 'no-store' })).json();
        $('versionLabel').textContent = 'versión ' + (m.label || m.version);
    } catch {
        $('versionLabel').textContent = '';
    }
    applyVolumes();
    audio.init();
    await preload();
    toMenu();
    lastCap = settings.fpsCap;
    startLoop();
    setTimeout(() => updater.check({ silent: true }), 2500);
})();
