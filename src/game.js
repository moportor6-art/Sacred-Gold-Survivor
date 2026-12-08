/**
 * @module game
 * Bucle de juego del modo survivor (0.1): héroe, oleadas, combate básico, experiencia y niveles.
 */
import { CONFIG, xpToNext } from './config.js';
import { HERO, MONSTERS, monsterScale, pickWeighted, waveAt } from './data.js';
import { Corpse, FloatText, Monster, Player, XpOrb } from './entities.js';
import { SpatialHash } from './spatial-hash.js';
import { loadSprite, quality } from './sprites.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return d;
}

export class Game {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {import('./input.js').InputManager} input
     * @param {object} opts { aspect, onGameOver(stats), onLevelUp(level), haptics }
     */
    constructor(canvas, input, opts = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.input = input;
        this.opts = opts;
        this.player = new Player(opts.aspect || 'cuero');
        this.monsters = [];
        this.corpses = [];
        this.orbs = [];
        this.texts = [];
        this.grid = new SpatialHash(64);
        this.time = 0;
        this.kills = 0;
        this.spawnT = 0;
        this.eliteT = {};
        this.paused = false;
        this.over = false;
        this.zoom = 1;
        this.cam = { x: 0, y: 0 };
        this.ground = null;
        this.fps = 0;
        this._fpsAcc = 0;
        this._fpsN = 0;
        this._loadGround();
        this.resize();
    }

    /** Precarga los sprites (pantalla de carga). */
    static preload(aspect, onProgress) {
        const jobs = [['chars', `${HERO.id}-${aspect}`], ...Object.keys(MONSTERS).map((m) => ['monsters', m])];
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
        const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);
        const w = Math.round(this.canvas.clientWidth * dpr);
        const h = Math.round(this.canvas.clientHeight * dpr);
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.zoom = h / CONFIG.VIEW_HEIGHT;
    }

    get viewW() {
        return this.canvas.width / this.zoom;
    }

    get viewH() {
        return this.canvas.height / this.zoom;
    }

    // ------------------------------------------------------------------ lógica

    update(dt) {
        if (this.paused || this.over) return;
        dt = Math.min(dt, 1 / 20);
        this.time += dt;
        this._updatePlayer(dt);
        this._spawn(dt);
        this.grid.insertAll(this.monsters);
        this._updateMonsters(dt);
        this._updateOrbs(dt);
        for (const c of this.corpses) c.update(dt);
        for (const t of this.texts) t.update(dt);
        this.corpses = this.corpses.filter((c) => !c.remove);
        this.texts = this.texts.filter((t) => !t.remove);
        this.cam.x = this.player.x;
        this.cam.y = this.player.y;
        if (this.player.dead && this.player.anim.done && !this.over) {
            this.over = true;
            this.opts.onGameOver?.({ time: this.time, kills: this.kills, level: this.player.level });
        }
    }

    _updatePlayer(dt) {
        const p = this.player;
        p.anim.update(dt);
        p.invuln = Math.max(0, p.invuln - dt);
        p.flash = Math.max(0, p.flash - dt);
        p.attackCd = Math.max(0, p.attackCd - dt);
        if (p.dead) return;
        p.hp = Math.min(p.maxHp, p.hp + HERO.regen * dt);

        const mv = this.input.getMoveVector();
        const moving = mv.x !== 0 || mv.y !== 0;
        const slow = p.attacking ? 0.55 : 1;
        p.x += mv.x * CONFIG.PLAYER_SPEED * slow * dt;
        p.y += mv.y * CONFIG.PLAYER_SPEED * slow * dt;

        if (p.attacking) {
            const a = p.anim.anim('a1');
            const ev = a?.event ?? Math.floor((a?.n || 10) / 2);
            if (!p.attackHit && p.anim.frame >= ev) {
                p.attackHit = true;
                this._playerStrike();
            }
            if (p.anim.done) {
                p.attacking = false;
                p.attackCd = HERO.attackCooldown;
            }
        } else {
            // ataque automático al monstruo más cercano a tiro
            const t = this.grid.findNearest(p.x, p.y, p.attackRange + 30);
            if (t && p.attackCd <= 0) {
                p.target = t;
                p.anim.face(t.x - p.x, t.y - p.y);
                p.anim.playFor('a1', HERO.attackTime);
                p.attacking = true;
                p.attackHit = false;
            } else if (moving) {
                p.anim.face(mv.x, mv.y);
                p.anim.play('rn');
            } else {
                p.anim.play('nu');
            }
        }
    }

    _playerStrike() {
        const p = this.player;
        const facing = Math.atan2(p.anim.dir.y, p.anim.dir.x);
        const reach = p.attackRange;
        let hits = 0;
        for (const m of this.grid.queryRect(p.x, p.y, reach + 40)) {
            if (m.dead) continue;
            const dx = m.x - p.x;
            const dy = m.y - p.y;
            const d = Math.hypot(dx, dy) - m.radius;
            if (d > reach) continue;
            if (Math.abs(angleDiff(Math.atan2(dy, dx), facing)) > HERO.attackArc / 2 && d > 12) continue;
            const crit = Math.random() < 0.08;
            const dmg = Math.round(p.damage * (0.85 + Math.random() * 0.3) * (crit ? 2 : 1));
            hits++;
            this.texts.push(new FloatText(m.x, m.y - m.radius * 3.2, String(dmg), crit ? '#ffd24a' : '#f4ead2', crit ? 18 : 14));
            if (m.hurt(dmg)) this._kill(m);
            else {
                // empujón
                const k = 10 / Math.max(1, Math.hypot(dx, dy));
                if (!m.def.elite) {
                    m.x += dx * k;
                    m.y += dy * k;
                }
            }
        }
        return hits;
    }

    _kill(m) {
        this.kills++;
        this.corpses.push(new Corpse(m));
        this.orbs.push(new XpOrb(m.x, m.y, m.def.xp));
    }

    _spawn(dt) {
        const w = waveAt(this.time);
        this.spawnT -= dt;
        if (this.spawnT <= 0 && this.monsters.length < CONFIG.MAX_ENEMIES) {
            this.spawnT = w.every;
            const extra = Math.floor(this.time / 120);
            for (let i = 0; i < w.pack + extra; i++) this._spawnOne(pickWeighted(w.mix, Math.random()));
        }
        for (const [id, every] of Object.entries(w.elite || {})) {
            this.eliteT[id] = (this.eliteT[id] ?? every * 0.5) - dt;
            if (this.eliteT[id] <= 0) {
                this.eliteT[id] = every;
                this._spawnOne(id);
            }
        }
    }

    _spawnOne(id) {
        const a = Math.random() * TAU;
        const rx = this.viewW / 2 + CONFIG.SPAWN_MARGIN;
        const ry = this.viewH / 2 + CONFIG.SPAWN_MARGIN;
        const x = this.player.x + Math.cos(a) * rx;
        const y = this.player.y + Math.sin(a) * ry;
        this.monsters.push(new Monster(id, x, y, monsterScale(this.time)));
    }

    _updateMonsters(dt) {
        const p = this.player;
        for (const m of this.monsters) {
            if (m.dead) continue;
            m.anim.update(dt);
            m.flash = Math.max(0, m.flash - dt);
            const dx = p.x - m.x;
            const dy = p.y - m.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (m.state === 'stagger') {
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
                            this.texts.push(new FloatText(p.x, p.y - 70, '-' + Math.round(m.damage), '#ff6b5b', 14));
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
                } else if (!p.dead) {
                    m.x += (dx / dist) * m.speed * dt;
                    m.y += (dy / dist) * m.speed * dt;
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
                const a = Math.random() * TAU;
                m.x = p.x + Math.cos(a) * (this.viewW / 2 + CONFIG.SPAWN_MARGIN);
                m.y = p.y + Math.sin(a) * (this.viewH / 2 + CONFIG.SPAWN_MARGIN);
            }
        }
        this.monsters = this.monsters.filter((m) => !m.dead);
    }

    _updateOrbs(dt) {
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
    }

    _gainXp(v) {
        const p = this.player;
        p.xp += v;
        while (p.xp >= xpToNext(p.level)) {
            p.xp -= xpToNext(p.level);
            p.level++;
            const before = p.maxHp;
            p.applyLevel();
            p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - before) + p.maxHp * 0.3);
            this.texts.push(new FloatText(p.x, p.y - 95, `¡Nivel ${p.level}!`, '#ffd24a', 20));
            this.opts.haptics?.levelUp();
            this.opts.onLevelUp?.(p.level);
        }
    }

    // ------------------------------------------------------------------ dibujo

    render(dt = 0) {
        this.resize();
        const ctx = this.ctx;
        const z = this.zoom;
        const W = this.canvas.width;
        const H = this.canvas.height;
        // suelo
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
            ctx.fillRect(x0 - 4, y0 - 4, this.viewW / this.groundScale + 8, this.viewH / this.groundScale + 8);
        }
        ctx.setTransform(z, 0, 0, z, ox, oy);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        for (const c of this.corpses) c.render(ctx);
        for (const o of this.orbs) o.render(ctx);
        // actores ordenados por profundidad (y)
        const actors = this.monsters.slice();
        actors.push(this.player);
        actors.sort((a, b) => a.y - b.y);
        for (const a of actors) a.render(ctx);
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
        // barra de experiencia arriba
        const xpw = W;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(0, 0, xpw, 8 * s);
        ctx.fillStyle = '#d8a93a';
        ctx.fillRect(0, 0, (xpw * p.xp) / xpToNext(p.level), 8 * s);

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

        // vida abajo al centro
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
        ctx.font = `${Math.round(13 * s)}px Antiqua, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, W / 2, by + bh - 3 * s);

        if (this.opts.showFps) {
            ctx.textAlign = 'right';
            ctx.font = `${Math.round(12 * s)}px monospace`;
            ctx.fillStyle = '#9f9';
            ctx.fillText(`${this.fps} FPS · ${this.monsters.length} enemigos`, W - 12 * s, 56 * s);
        }
    }
}
