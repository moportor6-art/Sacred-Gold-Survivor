/**
 * @module entities
 * Héroe, monstruos, cadáveres, orbes de experiencia y textos flotantes.
 */
import { CONFIG } from './config.js';
import { HERO, MONSTERS, levelBonus } from './data.js';
import { Animator, drawShadow } from './sprites.js';
import { drawAura, drawStun } from './effects.js';

export class Player {
    constructor(aspect) {
        this.x = 0;
        this.y = 0;
        this.radius = CONFIG.PLAYER_RADIUS;
        this.z = 0; // altura en los saltos
        this.level = 1;
        this.xp = 0;
        this.applyLevel();
        this.hp = this.maxHp;
        this.anim = new Animator('chars', `${HERO.id}-${aspect}`);
        this.attackCd = 0;
        this.attacking = false;
        this.attackHit = false;
        this.target = null;
        this.invuln = 0;
        this.flash = 0;
        this.dead = false;
        // combat arts: { id: nivel }, regeneración restante, lanzamiento en curso y buffs activos
        this.arts = {};
        this.artCd = {};
        this.casting = null;
        this.buffs = {};
        this.t = 0;
    }

    applyLevel() {
        const b = levelBonus(this.level);
        const bonus = this.bonus || { hp: 0, dmg: 1, speed: 1 };
        this.maxHp = b.maxHp + bonus.hp;
        this.damage = b.damage * bonus.dmg;
        this.attackRange = b.attackRange;
        this.speedMul = bonus.speed;
    }

    get damageMul() {
        return this.buffs.valor > 0 ? 1.4 : 1;
    }

    hurt(amount) {
        if (this.dead || this.invuln > 0) return false;
        if (this.buffs.valor > 0) amount *= 0.7;
        this.hp -= amount;
        this.invuln = CONFIG.INVULN_AFTER_HIT;
        this.flash = 0.25;
        if (this.hp <= 0) {
            this.hp = 0;
            this.dead = true;
            this.anim.playFor('dt', 1.6);
        }
        return true;
    }

    render(ctx) {
        drawShadow(ctx, this.x, this.y, 20);
        if (this.buffs.dagas > 0) drawAura(ctx, this.x, this.y, 'dagas', this.t);
        if (this.buffs.valor > 0) drawAura(ctx, this.x, this.y, 'valor', this.t);
        this.anim.draw(ctx, this.x, this.y - this.z, { flash: this.flash > 0 ? 0.6 : 0 });
    }
}

export class Monster {
    constructor(id, x, y, mult = 1) {
        const m = MONSTERS[id];
        this.id = id;
        this.def = m;
        this.x = x;
        this.y = y;
        this.radius = m.radius;
        this.maxHp = m.hp * mult;
        this.hp = this.maxHp;
        this.damage = m.damage * mult;
        this.speed = m.speed * (0.92 + Math.random() * 0.16);
        this.anim = new Animator('monsters', id);
        this.anim.play('rn');
        this.state = 'chase'; // chase | attack | stagger
        this.stateT = 0;
        this.hitDone = false;
        this.flash = 0;
        this.dead = false;
        this.kx = 0; // empuje
        this.ky = 0;
        this.stunT = 0;
        this.fearT = 0;
        this.t = Math.random() * 10;
    }

    /** Empujón en dirección (dx, dy) con fuerza `f` (píxeles aprox.). Los élites aguantan más. */
    push(dx, dy, f) {
        const d = Math.hypot(dx, dy) || 1;
        const k = this.def.elite ? 0.25 : 1;
        this.kx += (dx / d) * f * 5 * k;
        this.ky += (dy / d) * f * 5 * k;
    }

    stun(sec) {
        this.stunT = Math.max(this.stunT, this.def.elite ? sec * 0.4 : sec);
        this.state = 'stun';
        this.anim.play('nu');
    }

    hurt(amount) {
        if (this.dead) return false;
        this.hp -= amount;
        this.flash = 0.15;
        if (this.hp <= 0) {
            this.dead = true;
            return true;
        }
        // tambaleo corto si no está a mitad de un ataque (los élites no se inmutan)
        if (this.state === 'chase' && !this.def.elite) {
            this.state = 'stagger';
            this.stateT = 0.22;
            this.anim.playFor('gh', 0.25);
        }
        return false;
    }

    render(ctx) {
        drawShadow(ctx, this.x, this.y, this.radius * 1.3);
        this.anim.draw(ctx, this.x, this.y, { flash: this.flash > 0 ? 0.7 : 0 });
        if (this.stunT > 0) drawStun(ctx, this.x, this.y - this.radius * 3.6, this.t);
        if (this.def.elite && this.hp < this.maxHp) {
            const w = 46;
            const y = this.y - this.radius * 4.2;
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(this.x - w / 2 - 1, y - 1, w + 2, 6);
            ctx.fillStyle = '#c0392b';
            ctx.fillRect(this.x - w / 2, y, (w * this.hp) / this.maxHp, 4);
        }
    }
}

export class Corpse {
    constructor(monster) {
        this.x = monster.x;
        this.y = monster.y;
        this.anim = new Animator('monsters', monster.id);
        this.anim.face(monster.anim.dir.x, monster.anim.dir.y);
        this.anim.playFor('dt', 0.9);
        this.life = CONFIG.CORPSE_LIFE;
        this.remove = false;
    }

    update(dt) {
        this.anim.update(dt);
        this.life -= dt;
        if (this.life <= 0) this.remove = true;
    }

    render(ctx) {
        this.anim.draw(ctx, this.x, this.y, { alpha: Math.min(1, this.life / 1.2) });
    }
}

export class XpOrb {
    constructor(x, y, value) {
        this.x = x;
        this.y = y;
        this.value = value;
        this.t = Math.random() * 6;
        this.pulled = false;
        this.remove = false;
    }

    render(ctx) {
        const big = this.value >= 5;
        const r = big ? 6 : 4;
        const bob = Math.sin(this.t * 4) * 2;
        const g = ctx.createRadialGradient(
            this.x,
            this.y - 6 + bob,
            0,
            this.x,
            this.y - 6 + bob,
            r * 2.4
        );
        g.addColorStop(0, big ? 'rgba(255,240,170,1)' : 'rgba(190,240,255,1)');
        g.addColorStop(0.4, big ? 'rgba(240,170,40,0.9)' : 'rgba(70,160,255,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.x, this.y - 6 + bob, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
}

export class FloatText {
    constructor(x, y, text, color = '#fff', size = 14) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.size = size;
        this.life = 0.9;
        this.remove = false;
    }

    update(dt) {
        this.life -= dt;
        this.y -= 34 * dt;
        if (this.life <= 0) this.remove = true;
    }

    render(ctx) {
        ctx.globalAlpha = Math.min(1, this.life / 0.4);
        ctx.font = `bold ${this.size}px Antiqua, Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.strokeText(this.text, this.x, this.y);
        ctx.fillStyle = this.color;
        ctx.fillText(this.text, this.x, this.y);
        ctx.globalAlpha = 1;
    }
}
