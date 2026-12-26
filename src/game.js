/**
 * @module game
 * Bucle de juego del modo survivor: héroe, oleadas, golpe básico, combat arts con regeneración y
 * runas, experiencia y elección al subir de nivel.
 */
import {
    MAX_LEVEL,
    COMBAT_ARTS,
    autoCombo,
    caStats,
    comboStats,
    levelUpChoices,
    runeTarget
} from './combatarts.js';
import { CONFIG, xpToNext } from './config.js';
import { HERO, MONSTERS, monsterScale, pickWeighted, waveAt } from './data.js';
import { Blade, Burst, Ring, RuneDrop } from './effects.js';
import { Corpse, FloatText, Monster, Player, XpOrb } from './entities.js';
import { SpatialHash } from './spatial-hash.js';
import { loadSprite, quality, setShadows } from './sprites.js';
import { World } from './world.js';

const TAU = Math.PI * 2;
const RUNE_CHANCE = 0.012;

function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return d;
}

const iconCache = {};
export function caIcon(id) {
    if (!iconCache[id] && typeof Image !== 'undefined') {
        const img = new Image();
        img.src = `./assets/sacred/icons/${id}.webp`;
        iconCache[id] = img;
    }
    return iconCache[id];
}

export class Game {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {import('./input.js').InputManager} input
     * @param {object} opts { aspect, onGameOver(stats), onLevelUp(choices), haptics, audio,
     *     gfx: { renderScale, shadows, damageNumbers, effects }, showFps }
     */
    constructor(canvas, input, opts = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.input = input;
        this.opts = opts;
        this.player = new Player(opts.aspect || 'cuero');
        this.player.bonus = { hp: 0, dmg: 1, speed: 1 };
        this.player.applyLevel();
        this.player.arts = { ...HERO.startArts };
        this.player.combos = [[], []];
        this.player.comboCd = [0, 0];
        this.gfx = {
            renderScale: 1,
            shadows: true,
            damageNumbers: true,
            effects: 'altos',
            ...(opts.gfx || {})
        };
        setShadows(this.gfx.shadows);
        this.monsters = [];
        this.corpses = [];
        this.orbs = [];
        this.runes = [];
        this.texts = [];
        this.fx = [];
        this.blades = [];
        this.grid = new SpatialHash(64);
        this.time = 0;
        this.kills = 0;
        this.spawnT = 0;
        this.eliteT = {};
        this.paused = false;
        this.choosing = false;
        this.pendingLevels = 0;
        this.over = false;
        this.zoom = 1;
        this.cam = { x: 0, y: 0 };
        this.ground = null;
        this.fps = 0;
        this._fpsAcc = 0;
        this._fpsN = 0;
        this._loadGround();
        // arena con bordes, rocas y lava (nueva en cada partida)
        this.world = new World({ seed: (Math.random() * 1e9) | 0 });
        World.loadArt(quality())
            .then((a) => (this.world.art = a))
            .catch((e) => console.warn('[world] arte', e));
        for (const id of Object.keys(COMBAT_ARTS)) caIcon(id);
        this.resize();
    }

    /** Precarga los sprites (pantalla de carga). */
    static preload(aspect, onProgress) {
        const jobs = [
            ['chars', `${HERO.id}-${aspect}`],
            ...Object.keys(MONSTERS).map((m) => ['monsters', m])
        ];
        let done = 0;
        return Promise.all(
            jobs.map(([k, id]) =>
                loadSprite(k, id).finally(() => {
                    done++;
                    onProgress?.(done / jobs.length);
                })
            )
        );
    }

    _loadGround() {
        const img = new Image();
        img.onload = () => {
            this.ground = this.ctx.createPattern(img, 'repeat');
            this.groundScale = quality() === 'ultra' ? 0.5 : 1;
        };
        img.src = `./assets/sacred/${quality()}/ground/pasto.webp`;
    }

    resize() {
        const dpr =
            Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR) * (this.gfx?.renderScale || 1);
        const w = Math.round(this.canvas.clientWidth * dpr);
        const h = Math.round(this.canvas.clientHeight * dpr);
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.zoom = h / CONFIG.VIEW_HEIGHT;
    }

    setGfx(g) {
        Object.assign(this.gfx, g);
        setShadows(this.gfx.shadows);
    }

    sfx(name, opts) {
        this.opts.audio?.play(name, opts);
    }

    get viewW() {
        return this.canvas.width / this.zoom;
    }

    get viewH() {
        return this.canvas.height / this.zoom;
    }

    // ------------------------------------------------------------------ lógica

    update(dt) {
        if (this.paused || this.over || this.choosing) return;
        dt = Math.min(dt, 1 / 20);
        this.time += dt;
        this._updatePlayer(dt);
        this._spawn(dt);
        this.grid.insertAll(this.monsters);
        this._updateMonsters(dt);
        this._updateBlades(dt);
        this._updatePickups(dt);
        for (const list of [this.corpses, this.texts, this.fx]) for (const e of list) e.update(dt);
        this.corpses = this.corpses.filter((c) => !c.remove);
        this.texts = this.texts.filter((t) => !t.remove);
        this.fx = this.fx.filter((f) => !f.remove);
        this.cam.x = this.player.x;
        this.cam.y = this.player.y;
        if (this.player.dead && this.player.anim.done && !this.over) {
            this.over = true;
            this.opts.onGameOver?.({
                time: this.time,
                kills: this.kills,
                level: this.player.level
            });
        }
        if (this.pendingLevels > 0 && !this.player.dead) this._offerLevelUp();
    }

    _updatePlayer(dt) {
        const p = this.player;
        p.t += dt;
        p.anim.update(dt);
        p.invuln = Math.max(0, p.invuln - dt);
        p.flash = Math.max(0, p.flash - dt);
        p.attackCd = Math.max(0, p.attackCd - dt);
        for (const id of Object.keys(p.artCd)) p.artCd[id] = Math.max(0, p.artCd[id] - dt);
        for (let k = 0; k < p.comboCd.length; k++) p.comboCd[k] = Math.max(0, p.comboCd[k] - dt);
        for (const id of Object.keys(p.buffs)) p.buffs[id] = Math.max(0, p.buffs[id] - dt);
        if (p.dead) return;
        p.hp = Math.min(p.maxHp, p.hp + HERO.regen * dt);
        if (p.buffs.dagas > 0) this._thorns(dt);

        const mv = this.input.getMoveVector();
        const moving = mv.x !== 0 || mv.y !== 0;
        const busy = p.attacking || p.casting;
        const speed = CONFIG.PLAYER_SPEED * p.speedMul * (busy ? 0.55 : 1);
        const leap = p.casting?.leap;
        if (leap) {
            // en el aire: trayectoria ya validada por safeDest (los 5 filtros)
            const f = Math.max(
                0,
                Math.min(1, (p.anim.progress - 0.12) / (p.casting.stats.hitAt - 0.12))
            );
            p.x = leap.fx + (leap.tx - leap.fx) * f;
            p.y = leap.fy + (leap.ty - leap.fy) * f;
            p.z = Math.sin(f * Math.PI) * leap.h;
            p.invuln = Math.max(p.invuln, f < 1 ? 0.05 : 0);
            this.world.clamp(p);
        } else {
            p.z = 0;
            this.world.move(p, mv.x * speed * dt, mv.y * speed * dt, p.radius);
        }

        if (p.casting) {
            const c = p.casting;
            if (!c.fired && p.anim.progress >= c.stats.hitAt) {
                c.fired = true;
                this._fireArt(c);
            }
            if (p.anim.done) {
                if (!c.fired) this._fireArt(c);
                p.casting = null;
                if (c.combo) this._nextComboStep(c);
            }
            return;
        }
        if (p.attacking) {
            const a = p.anim.anim('a1');
            const ev = a?.event ?? Math.floor((a?.n || 10) / 2);
            if (!p.attackHit && p.anim.frame >= ev) {
                p.attackHit = true;
                this._playerStrike();
            }
            if (p.anim.done) {
                p.attacking = false;
                p.attackCd = HERO.attackCooldown / p.speedMul;
            }
            return;
        }
        if (this._tryArt()) return;
        // golpe básico automático al monstruo más cercano a tiro
        const t = this.grid.findNearest(p.x, p.y, p.attackRange + 30);
        if (t && p.attackCd <= 0) {
            p.anim.face(t.x - p.x, t.y - p.y);
            p.anim.playFor('a1', HERO.attackTime / p.speedMul);
            p.attacking = true;
            p.attackHit = false;
            this.sfx('golpe_aire', { volume: 0.35, maxVoices: 1, minGap: 0.2 });
        } else if (moving) {
            p.anim.face(mv.x, mv.y);
            p.anim.play('rn');
        } else {
            p.anim.play('nu');
        }
    }

    /** Objetivo válido para una combat art (o true si es de área/buff y hay a quién afectar). */
    _artTarget(s) {
        const p = this.player;
        if (s.kind === 'target' || s.kind === 'missile')
            return this.grid.findNearest(p.x, p.y, s.reach + 20);
        if (s.kind === 'area' && s.leap) return this.grid.findNearest(p.x, p.y, s.leap);
        if (s.kind === 'area') return this.grid.findNearest(p.x, p.y, s.radius * 0.8) ? true : null;
        if (s.kind === 'buff') return this.grid.findNearest(p.x, p.y, 220) ? true : null;
        return null;
    }

    /** Empieza una combat art. Devuelve false si no se puede (salto sin sitio donde caer). */
    _startArt(id, target, combo = null) {
        const p = this.player;
        const s = caStats(id, p.arts[id]);
        let leap = null;
        if (s.leap && target && target !== true) {
            const dx = target.x - p.x;
            const dy = target.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d > target.radius + 40) {
                // caer junto al enemigo, no encima
                const stop = d - (target.radius + p.radius) * 0.8;
                const dest = this.world.safeDest(
                    p.x,
                    p.y,
                    p.x + (dx / d) * stop,
                    p.y + (dy / d) * stop,
                    {
                        jump: true,
                        r: p.radius,
                        minDist: 40
                    }
                );
                if (!dest) return false; // filtro 4: sin destino válido no se lanza
                leap = {
                    fx: p.x,
                    fy: p.y,
                    tx: dest.x,
                    ty: dest.y,
                    h: 40 + Math.hypot(dest.x - p.x, dest.y - p.y) * 0.18
                };
            }
        }
        if (target && target !== true) p.anim.face(target.x - p.x, target.y - p.y);
        const t = (combo ? s.time * 0.85 : s.time) / p.speedMul;
        p.anim.playFor(s.anim, t);
        p.casting = {
            id,
            stats: s,
            target: target === true ? null : target,
            fired: false,
            combo,
            leap
        };
        return true;
    }

    /** Lanza el primer combo listo y, si no, la primera combat art lista que tenga objetivo. */
    _tryArt() {
        const p = this.player;
        for (let k = 0; k < p.combos.length; k++) {
            if (p.comboCd[k] > 0) continue;
            const cs = comboStats(p.combos[k], p.arts);
            if (!cs.valid) continue;
            const target = this._artTarget(caStats(cs.ids[0], p.arts[cs.ids[0]]));
            if (!target) continue;
            if (!this._startArt(cs.ids[0], target, { k, step: 0, ids: cs.ids, bonus: cs.bonus }))
                continue;
            p.comboCd[k] = cs.cd;
            this.texts.push(new FloatText(p.x, p.y - 104, `¡Combo ${k + 1}!`, '#ffb347', 16));
            this.sfx('heroe_grito', { volume: 0.6, maxVoices: 1, minGap: 1.2 });
            return true;
        }
        for (const id of Object.keys(p.arts)) {
            if ((p.artCd[id] || 0) > 0) continue;
            const target = this._artTarget(caStats(id, p.arts[id]));
            if (!target) continue;
            if (!this._startArt(id, target)) continue;
            p.artCd[id] = caStats(id, p.arts[id]).cd;
            this.sfx('heroe_grito', { volume: 0.5, maxVoices: 1, minGap: 2.5 });
            return true;
        }
        return false;
    }

    /** Siguiente golpe del combo (si queda a quién golpear). */
    _nextComboStep(c) {
        const step = c.combo.step + 1;
        if (step >= c.combo.ids.length || this.player.dead) return;
        const id = c.combo.ids[step];
        const s = caStats(id, this.player.arts[id]);
        const target = this._artTarget(s) || (s.kind === 'area' && !s.leap ? true : null);
        if (!target) return;
        if (!this._startArt(id, target, { ...c.combo, step })) {
            // el salto no tiene dónde caer: se lo salta y sigue con el resto del combo
            this._nextComboStep({ combo: { ...c.combo, step } });
        }
    }

    _hit(m, amount, color = '#f4ead2', size = 14) {
        if (m.dead) return;
        const crit = Math.random() < 0.08;
        const dmg = Math.round(amount * (0.85 + Math.random() * 0.3) * (crit ? 2 : 1));
        if (this.gfx.damageNumbers) {
            this.texts.push(
                new FloatText(
                    m.x,
                    m.y - m.radius * 3.2,
                    String(dmg),
                    crit ? '#ffd24a' : color,
                    crit ? size + 4 : size
                )
            );
        }
        if (m.hurt(dmg)) this._kill(m);
        else this.sfx(m.id + '_dolor', { volume: 0.35, maxVoices: 2, minGap: 0.25 });
    }

    _fireArt(c) {
        const p = this.player;
        const s = c.stats;
        const base = p.damage * p.damageMul * s.dmg * (c.combo ? c.combo.bonus : 1);
        this.sfx(s.dmg >= 3 ? 'golpe_fuerte' : 'golpe_puno', {
            volume: 0.7,
            maxVoices: 2,
            minGap: 0.08
        });
        const near = (x, y, r) =>
            this.grid
                .queryRect(x, y, r + 40)
                .filter((m) => !m.dead && Math.hypot(m.x - x, m.y - y) - m.radius <= r);
        if (s.kind === 'buff') {
            p.buffs[s.buff] = s.duration;
            this.fx.push(
                new Ring(p.x, p.y, 90, s.buff === 'valor' ? '255,210,110' : '200,220,255', 0.6, 5)
            );
            this.texts.push(new FloatText(p.x, p.y - 100, COMBAT_ARTS[c.id].name, '#ffe9a8', 15));
            return;
        }
        if (s.kind === 'missile') {
            const t =
                c.target && !c.target.dead ? c.target : this.grid.findNearest(p.x, p.y, s.reach);
            if (!t) return;
            this.blades.push(
                new Blade(p.x, p.y, t.x - p.x, t.y - p.y, s.speed, s.reach + 60, (m, b) => {
                    this._hit(m, base);
                    if (this.gfx.effects === 'altos') this.fx.push(new Burst(b.x, b.y - 30));
                    if (s.splash)
                        for (const o of near(b.x, b.y, s.splash))
                            if (o !== m) this._hit(o, base * 0.5);
                })
            );
            return;
        }
        if (s.kind === 'area') {
            this.fx.push(
                new Ring(
                    p.x,
                    p.y,
                    s.radius * 2,
                    c.id === 'pavor' ? '200,170,255' : '233,195,106',
                    0.5,
                    6
                )
            );
            for (const m of near(p.x, p.y, s.radius)) {
                this._hit(m, base);
                if (s.push) m.push(m.x - p.x, m.y - p.y, s.push);
                if (s.stun) m.stun(s.stun);
                if (s.fear) m.fearT = Math.max(m.fearT, m.def.elite ? s.fear * 0.3 : s.fear);
            }
            return;
        }
        // objetivo único (con salpicadura opcional)
        let t = c.target;
        if (!t || t.dead || Math.hypot(t.x - p.x, t.y - p.y) - t.radius > s.reach + 25) {
            t = this.grid.findNearest(p.x, p.y, s.reach + 25);
        }
        if (!t) return;
        const hits = s.hits || 1;
        for (let i = 0; i < hits; i++) this._hit(t, base);
        if (this.gfx.effects === 'altos')
            this.fx.push(new Burst(t.x, t.y - 30, s.dmg >= 3 ? 40 : 26));
        if (s.push) t.push(t.x - p.x, t.y - p.y, s.push);
        if (s.stun) t.stun(s.stun);
        if (s.splash) {
            this.fx.push(new Ring(t.x, t.y, s.splash * 2, '233,195,106', 0.4, 4));
            for (const o of near(t.x, t.y, s.splash)) {
                if (o === t) continue;
                this._hit(o, base * 0.5);
                if (s.push) o.push(o.x - t.x, o.y - t.y, s.push * 0.6);
            }
        }
    }

    /** Mirada de dagas: daña y empuja a quien se acerca. */
    _thorns(dt) {
        const p = this.player;
        p._thornT = (p._thornT || 0) - dt;
        if (p._thornT > 0) return;
        p._thornT = 0.5;
        const s = caStats('dagas', p.arts.dagas || 1);
        for (const m of this.grid.queryRect(p.x, p.y, s.radius + 40)) {
            if (m.dead || Math.hypot(m.x - p.x, m.y - p.y) - m.radius > s.radius) continue;
            this._hit(m, p.damage * s.dmg, '#cfe0ff', 12);
            m.push(m.x - p.x, m.y - p.y, 25);
        }
    }

    _playerStrike() {
        const p = this.player;
        const facing = Math.atan2(p.anim.dir.y, p.anim.dir.x);
        const reach = p.attackRange;
        for (const m of this.grid.queryRect(p.x, p.y, reach + 40)) {
            if (m.dead) continue;
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const d = Math.hypot(dx, dy) - m.radius;
            if (d > reach) continue;
            if (Math.abs(angleDiff(Math.atan2(dy, dx), facing)) > HERO.attackArc / 2 && d > 12)
                continue;
            this._hit(m, p.damage * p.damageMul);
            if (!m.dead) m.push(dx, dy, 10);
            this.sfx('golpe_arma', { volume: 0.5, maxVoices: 2, minGap: 0.06 });
        }
    }

    _kill(m) {
        this.kills++;
        this.sfx(m.id + '_muerte', { volume: 0.55, maxVoices: 3, minGap: 0.07 });
        this.corpses.push(new Corpse(m));
        this.orbs.push(new XpOrb(m.x, m.y, m.def.xp));
        if (m.def.elite || Math.random() < RUNE_CHANCE)
            this.runes.push(new RuneDrop(m.x + 12, m.y + 6));
    }

    _spawn(dt) {
        const w = waveAt(this.time);
        this.spawnT -= dt;
        if (this.spawnT <= 0 && this.monsters.length < CONFIG.MAX_ENEMIES) {
            this.spawnT = w.every;
            const extra = Math.floor(this.time / 120);
            for (let i = 0; i < w.pack + extra; i++)
                this._spawnOne(pickWeighted(w.mix, Math.random()));
        }
        for (const [id, every] of Object.entries(w.elite || {})) {
            this.eliteT[id] = (this.eliteT[id] ?? every * 0.5) - dt;
            if (this.eliteT[id] <= 0) {
                this.eliteT[id] = every;
                this._spawnOne(id);
            }
        }
    }

    /** Punto libre justo fuera de la pantalla (dentro de la arena y sin rocas ni lava). */
    _ringPoint(r) {
        const p = this.player;
        const rx = this.viewW / 2 + CONFIG.SPAWN_MARGIN;
        const ry = this.viewH / 2 + CONFIG.SPAWN_MARGIN;
        const w = this.world;
        for (let i = 0; i < 30; i++) {
            const a = Math.random() * TAU;
            const k = 1 + (i > 15 ? Math.random() * 0.6 : 0);
            const x = p.x + Math.cos(a) * rx * k;
            const y = p.y + Math.sin(a) * ry * k;
            if (Math.abs(x) > w.halfW - w.margin - r || Math.abs(y) > w.halfH - w.margin - r)
                continue;
            if (w.free(x, y, r)) return { x, y };
        }
        return null;
    }

    _spawnOne(id) {
        const pt = this._ringPoint(MONSTERS[id]?.radius ?? 20);
        if (!pt) return;
        this.monsters.push(new Monster(id, pt.x, pt.y, monsterScale(this.time)));
    }

    /** Persigue rodeando rocas y lava: si el camino recto está bloqueado, prueba en diagonal. */
    _chase(m, ux, uy, dist) {
        const w = this.world;
        const r = m.radius * 0.6;
        if (w.move(m, ux * dist, uy * dist, r) && w.free(m.x, m.y, r)) {
            if (Math.random() < 0.01) m.detour = 0;
            return;
        }
        const side = m.detour || (Math.random() < 0.5 ? 1 : -1);
        for (const ang of [0.8, 1.4, 2.1]) {
            const a = ang * side;
            const c = Math.cos(a);
            const s = Math.sin(a);
            const dx = (ux * c - uy * s) * dist;
            const dy = (ux * s + uy * c) * dist;
            if (w.free(m.x + dx, m.y + dy, r)) {
                m.x += dx;
                m.y += dy;
                m.detour = side;
                return;
            }
        }
        m.detour = -side;
    }

    _updateMonsters(dt) {
        const p = this.player;
        const w = this.world;
        for (const m of this.monsters) {
            if (m.dead) continue;
            const sx = m.x;
            const sy = m.y;
            m.t += dt;
            m.anim.update(dt);
            m.flash = Math.max(0, m.flash - dt);
            // empuje con rozamiento
            m.x += m.kx * dt;
            m.y += m.ky * dt;
            const fr = Math.exp(-9 * dt);
            m.kx *= fr;
            m.ky *= fr;
            const dx = p.x - m.x;
            const dy = p.y - m.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (m.state === 'stun') {
                m.stunT -= dt;
                if (m.stunT <= 0) {
                    m.state = 'chase';
                    m.anim.play('rn');
                }
            } else if (m.fearT > 0) {
                m.fearT -= dt;
                m.state = 'chase';
                m.anim.face(-dx, -dy);
                m.anim.play('rn');
                this._chase(m, -dx / dist, -dy / dist, m.speed * 0.9 * dt);
            } else if (m.state === 'stagger') {
                m.stateT -= dt;
                if (m.stateT <= 0) {
                    m.state = 'chase';
                    m.anim.play('rn');
                }
            } else if (m.state === 'attack') {
                const a = m.anim.anim('a1');
                const ev = a?.event ?? Math.floor((a?.n || 10) / 2);
                if (!m.hitDone && m.anim.frame >= ev) {
                    m.hitDone = true;
                    if (dist <= m.def.range + p.radius + 12 && !p.dead) {
                        if (p.hurt(Math.round(m.damage))) {
                            this.opts.haptics?.hurt();
                            this.sfx('heroe_dolor', { volume: 0.6, maxVoices: 1, minGap: 0.7 });
                            this.texts.push(
                                new FloatText(
                                    p.x,
                                    p.y - 70,
                                    '-' + Math.round(m.damage),
                                    '#ff6b5b',
                                    14
                                )
                            );
                        }
                    }
                }
                if (m.anim.done) {
                    m.state = 'chase';
                    m.anim.play('rn');
                }
            } else {
                m.anim.face(dx, dy);
                if (dist <= m.def.range + p.radius && !p.dead) {
                    m.state = 'attack';
                    m.hitDone = false;
                    m.anim.playFor('a1', m.def.attackTime);
                    this.sfx(m.id + '_ataque', { volume: 0.4, maxVoices: 2, minGap: 0.35 });
                } else if (!p.dead) {
                    this._chase(m, dx / dist, dy / dist, m.speed * dt);
                    m.anim.play('rn');
                } else {
                    m.anim.play('nu');
                }
            }
            // separación entre monstruos
            for (const o of this.grid.queryRect(m.x, m.y, m.radius * 2)) {
                if (o === m || o.dead) continue;
                const ox = m.x - o.x;
                const oy = m.y - o.y;
                const d = Math.hypot(ox, oy);
                const min = (m.radius + o.radius) * CONFIG.SEPARATION;
                if (d > 0 && d < min) {
                    const push = ((min - d) / d) * 0.5;
                    m.x += ox * push;
                    m.y += oy * push;
                }
            }
            // que no se metan dentro del héroe
            const pd = Math.hypot(m.x - p.x, m.y - p.y);
            const pmin = (m.radius + p.radius) * 0.9;
            if (pd > 0 && pd < pmin) {
                m.x = p.x + ((m.x - p.x) / pd) * pmin;
                m.y = p.y + ((m.y - p.y) / pd) * pmin;
            }
            // reciclar los que se quedaron muy lejos
            if (pd > Math.max(this.viewW, this.viewH) * 1.3) {
                const pt = this._ringPoint(m.radius);
                if (pt) {
                    m.x = pt.x;
                    m.y = pt.y;
                }
            } else if (!w.free(m.x, m.y, m.radius * 0.5)) {
                // un empujón o la separación lo metió en roca o lava: vuelve a donde estaba
                m.x = sx;
                m.y = sy;
                if (!w.free(m.x, m.y, m.radius * 0.5)) {
                    m.kx = m.ky = 0;
                }
            }
            w.clamp(m);
        }
        this.monsters = this.monsters.filter((m) => !m.dead);
    }

    _updateBlades(dt) {
        const find = (x, y) => {
            for (const m of this.grid.queryRect(x, y, 40))
                if (!m.dead && Math.hypot(m.x - x, m.y - y) < m.radius + 10) return m;
            return null;
        };
        for (const b of this.blades) b.update(dt, find);
        this.blades = this.blades.filter((b) => !b.remove);
    }

    _updatePickups(dt) {
        const p = this.player;
        for (const o of this.orbs) {
            o.t += dt;
            const dx = p.x - o.x;
            const dy = p.y - o.y;
            const d = Math.hypot(dx, dy);
            if (d < CONFIG.PICKUP_RADIUS) o.pulled = true;
            if (o.pulled && !p.dead) {
                const s = (CONFIG.MAGNET_SPEED * dt) / Math.max(d, 1);
                o.x += dx * Math.min(1, s);
                o.y += dy * Math.min(1, s);
                if (d < 14) {
                    o.remove = true;
                    this._gainXp(o.value);
                }
            }
        }
        this.orbs = this.orbs.filter((o) => !o.remove);
        for (const r of this.runes) {
            r.t += dt;
            if (!p.dead && Math.hypot(p.x - r.x, p.y - r.y) < 34) {
                r.remove = true;
                this._takeRune();
            }
        }
        this.runes = this.runes.filter((r) => !r.remove);
    }

    _takeRune() {
        const p = this.player;
        const id = runeTarget(p.arts);
        if (!id) {
            this._gainXp(xpToNext(p.level));
            return;
        }
        p.arts[id] = Math.min(MAX_LEVEL, (p.arts[id] || 0) + 1);
        this.opts.audio?.jingle('runa');
        this._maybeAutoCombo();
        const txt =
            p.arts[id] === 1
                ? `Runa: aprendes ${COMBAT_ARTS[id].name}`
                : `Runa: ${COMBAT_ARTS[id].name} nivel ${p.arts[id]}`;
        this.texts.push(new FloatText(p.x, p.y - 110, txt, '#8affc0', 16));
        this.fx.push(new Ring(p.x, p.y, 80, '138,255,192', 0.6, 4));
    }

    _gainXp(v) {
        const p = this.player;
        p.xp += v;
        while (p.xp >= xpToNext(p.level)) {
            p.xp -= xpToNext(p.level);
            p.level++;
            const before = p.maxHp;
            p.applyLevel();
            p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - before) + p.maxHp * 0.25);
            this.texts.push(new FloatText(p.x, p.y - 95, `¡Nivel ${p.level}!`, '#ffd24a', 20));
            this.opts.haptics?.levelUp();
            this.opts.audio?.jingle('nivel');
            this.pendingLevels++;
        }
    }

    _offerLevelUp() {
        if (!this.opts.onLevelUp) {
            this.pendingLevels = 0;
            return;
        }
        this.choosing = true;
        this.opts.onLevelUp(levelUpChoices(this.player.arts), this.player);
    }

    /** Al tener 2 combat arts de golpe, el primer combo se arma solo (se puede editar en Pausa). */
    _maybeAutoCombo() {
        const p = this.player;
        if (p.combos[0].length) return;
        const auto = autoCombo(p.arts);
        if (auto.length >= 2) {
            p.combos[0] = auto;
            this.texts.push(
                new FloatText(p.x, p.y - 125, '¡Combo listo! (edítalo en Pausa)', '#ffb347', 15)
            );
        }
    }

    /** Aplica la opción elegida al subir de nivel. */
    choose(choice) {
        const p = this.player;
        if (choice.type === 'learn' || choice.type === 'rune') {
            p.arts[choice.id] = choice.level;
            this._maybeAutoCombo();
        } else if (choice.id === 'vida') {
            p.bonus.hp += 20;
            p.applyLevel();
            p.hp = p.maxHp;
        } else if (choice.id === 'fuerza') {
            p.bonus.dmg *= 1.1;
            p.applyLevel();
        } else if (choice.id === 'destreza') {
            p.bonus.speed *= 1.08;
            p.applyLevel();
        }
        this.pendingLevels = Math.max(0, this.pendingLevels - 1);
        this.choosing = false;
    }

    // ------------------------------------------------------------------ dibujo

    render(dt = 0) {
        this.resize();
        const ctx = this.ctx;
        const z = this.zoom;
        const W = this.canvas.width;
        const H = this.canvas.height;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#2b2a1c';
        ctx.fillRect(0, 0, W, H);
        const ox = W / 2 - this.cam.x * z;
        const oy = H / 2 - this.cam.y * z;
        if (this.ground) {
            const gs = z * this.groundScale;
            ctx.setTransform(gs, 0, 0, gs, ox, oy);
            ctx.fillStyle = this.ground;
            const x0 = (this.cam.x - this.viewW / 2) / this.groundScale;
            const y0 = (this.cam.y - this.viewH / 2) / this.groundScale;
            ctx.fillRect(
                x0 - 4,
                y0 - 4,
                this.viewW / this.groundScale + 8,
                this.viewH / this.groundScale + 8
            );
        }
        ctx.setTransform(z, 0, 0, z, ox, oy);
        this.world.draw(ctx, this.cam, this.viewW, this.viewH, dt);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        for (const c of this.corpses) c.render(ctx);
        for (const o of this.orbs) o.render(ctx);
        for (const r of this.runes) r.render(ctx);
        for (const f of this.fx) if (f instanceof Ring) f.render(ctx);
        const actors = this.monsters.slice();
        actors.push(this.player);
        actors.sort((a, b) => a.y - b.y);
        for (const a of actors) a.render(ctx);
        for (const b of this.blades) b.render(ctx);
        for (const f of this.fx) if (!(f instanceof Ring)) f.render(ctx);
        for (const t of this.texts) t.render(ctx);

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        this._hud(ctx, W, H);
        if (dt > 0) {
            this._fpsAcc += dt;
            this._fpsN++;
            if (this._fpsAcc >= 0.5) {
                this.fps = Math.round(this._fpsN / this._fpsAcc);
                this._fpsAcc = 0;
                this._fpsN = 0;
            }
        }
    }

    _hud(ctx, W, H) {
        const p = this.player;
        const s = Math.max(1, H / 720);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(0, 0, W, 8 * s);
        ctx.fillStyle = '#d8a93a';
        ctx.fillRect(0, 0, (W * p.xp) / xpToNext(p.level), 8 * s);

        ctx.font = `${Math.round(18 * s)}px Antiqua, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        const mm = String(Math.floor(this.time / 60)).padStart(2, '0');
        const ss = String(Math.floor(this.time % 60)).padStart(2, '0');
        ctx.strokeText(`${mm}:${ss}`, W / 2, 32 * s);
        ctx.fillStyle = '#f4ead2';
        ctx.fillText(`${mm}:${ss}`, W / 2, 32 * s);

        ctx.textAlign = 'left';
        const lvl = `Nivel ${p.level}`;
        ctx.strokeText(lvl, 14 * s, 32 * s);
        ctx.fillStyle = '#ffd24a';
        ctx.fillText(lvl, 14 * s, 32 * s);
        const k = `Muertes: ${this.kills}`;
        ctx.strokeText(k, 14 * s, 56 * s);
        ctx.fillStyle = '#f4ead2';
        ctx.fillText(k, 14 * s, 56 * s);

        // vida
        const bw = Math.min(420 * s, W * 0.5);
        const bh = 16 * s;
        const bx = W / 2 - bw / 2;
        const by = H - bh - 16 * s;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(bx - 3, by - 3, bw + 6, bh + 6);
        const g = ctx.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, '#e0533f');
        g.addColorStop(1, '#7c1a12');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, (bw * p.hp) / p.maxHp, bh);
        ctx.strokeStyle = '#b08a3e';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 3, by - 3, bw + 6, bh + 6);
        ctx.font = `${Math.round(13 * s)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, W / 2, by + bh - 3 * s);

        // combat arts equipadas (icono, regeneración y nivel)
        const ids = Object.keys(p.arts);
        const size = 46 * s;
        const gap = 8 * s;
        const nc = p.combos.filter((c) => comboStats(c, p.arts).valid).length;
        const total = (ids.length + nc) * size + (ids.length + nc - 1) * gap + nc * 6 * s;
        let x = W / 2 - total / 2;
        const y = by - size - 12 * s;
        for (const id of ids) {
            const img = caIcon(id);
            if (img?.complete && img.naturalWidth) ctx.drawImage(img, x, y, size, size);
            const cd = p.artCd[id] || 0;
            if (cd > 0) {
                const full = caStats(id, p.arts[id]).cd;
                ctx.fillStyle = 'rgba(0,0,0,0.6)';
                ctx.beginPath();
                ctx.moveTo(x + size / 2, y + size / 2);
                ctx.arc(
                    x + size / 2,
                    y + size / 2,
                    size / 2,
                    -Math.PI / 2,
                    -Math.PI / 2 + TAU * (cd / full)
                );
                ctx.closePath();
                ctx.fill();
            }
            ctx.font = `bold ${Math.round(12 * s)}px Georgia, serif`;
            ctx.textAlign = 'right';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#000';
            ctx.strokeText(String(p.arts[id]), x + size - 2, y + size - 3);
            ctx.fillStyle = '#ffe9a8';
            ctx.fillText(String(p.arts[id]), x + size - 2, y + size - 3);
            x += size + gap;
        }

        // combos (marco dorado, icono de su primera parte y nº de golpes)
        for (let k = 0; k < p.combos.length; k++) {
            const cs = comboStats(p.combos[k], p.arts);
            if (!cs.valid) continue;
            const cx = x + 6 * s;
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(cx - 3, y - 3, size + 6, size + 6);
            const img = caIcon(cs.ids[0]);
            if (img?.complete && img.naturalWidth) ctx.drawImage(img, cx, y, size, size);
            const cd = p.comboCd[k];
            if (cd > 0) {
                ctx.fillStyle = 'rgba(0,0,0,0.6)';
                ctx.beginPath();
                ctx.moveTo(cx + size / 2, y + size / 2);
                ctx.arc(
                    cx + size / 2,
                    y + size / 2,
                    size / 2,
                    -Math.PI / 2,
                    -Math.PI / 2 + TAU * (cd / cs.cd)
                );
                ctx.closePath();
                ctx.fill();
            }
            ctx.strokeStyle = '#ffb347';
            ctx.lineWidth = 2.5 * s;
            ctx.strokeRect(cx - 3, y - 3, size + 6, size + 6);
            ctx.font = `bold ${Math.round(12 * s)}px Georgia, serif`;
            ctx.textAlign = 'left';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#000';
            ctx.strokeText(`C${k + 1}×${cs.ids.length}`, cx + 2, y + 12 * s);
            ctx.fillStyle = '#ffb347';
            ctx.fillText(`C${k + 1}×${cs.ids.length}`, cx + 2, y + 12 * s);
            x += size + gap + 6 * s;
        }

        if (this.opts.showFps) {
            ctx.textAlign = 'right';
            ctx.font = `${Math.round(12 * s)}px monospace`;
            ctx.fillStyle = '#9f9';
            ctx.fillText(`${this.fps} FPS · ${this.monsters.length} enemigos`, W - 12 * s, 76 * s);
        }
    }
}
