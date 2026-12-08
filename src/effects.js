/**
 * @module effects
 * Efectos visuales dibujados con Canvas (ondas, auras, proyectiles, runas en el suelo).
 * Los efectos de partículas originales de Sacred (texturas FX_*) llegarán con la presentación.
 */

export class Ring {
    constructor(x, y, radius, color = '233,195,106', life = 0.45, width = 4) {
        Object.assign(this, { x, y, radius, color, life, max: life, width, remove: false });
    }

    update(dt) {
        this.life -= dt;
        if (this.life <= 0) this.remove = true;
    }

    render(ctx) {
        const k = 1 - this.life / this.max;
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life / this.max) * 0.9;
        ctx.strokeStyle = `rgb(${this.color})`;
        ctx.lineWidth = this.width * (1 - k * 0.6);
        ctx.beginPath();
        ctx.ellipse(
            this.x,
            this.y,
            this.radius * (0.3 + 0.7 * k),
            this.radius * 0.5 * (0.3 + 0.7 * k),
            0,
            0,
            Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
    }
}

/** Destello de impacto. */
export class Burst {
    constructor(x, y, size = 26, color = '255,220,150') {
        Object.assign(this, { x, y, size, color, life: 0.22, max: 0.22, remove: false });
    }

    update(dt) {
        this.life -= dt;
        if (this.life <= 0) this.remove = true;
    }

    render(ctx) {
        const k = this.life / this.max;
        const r = this.size * (1.4 - k * 0.6);
        const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
        g.addColorStop(0, `rgba(${this.color},${0.9 * k})`);
        g.addColorStop(1, `rgba(${this.color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
        ctx.fill();
    }
}

/** Arma arrojada (Hojas arrojadizas): vuela, golpea y se queda clavada un momento. */
export class Blade {
    constructor(x, y, dx, dy, speed, range, onHit) {
        const d = Math.hypot(dx, dy) || 1;
        Object.assign(this, {
            x,
            y,
            vx: (dx / d) * speed,
            vy: (dy / d) * speed,
            left: range,
            onHit
        });
        this.spin = 0;
        this.stuck = 0;
        this.remove = false;
    }

    update(dt, findHit) {
        if (this.stuck > 0) {
            this.stuck -= dt;
            if (this.stuck <= 0) this.remove = true;
            return;
        }
        this.spin += dt * 22;
        const step = Math.hypot(this.vx, this.vy) * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.left -= step;
        const m = findHit(this.x, this.y);
        if (m) {
            this.onHit(m, this);
            this.stuck = 0.9;
        } else if (this.left <= 0) this.stuck = 0.6;
    }

    render(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y - (this.stuck > 0 ? 4 : 34));
        ctx.rotate(this.stuck > 0 ? 0.7 : this.spin);
        ctx.globalAlpha = this.stuck > 0 ? Math.min(1, this.stuck / 0.4) : 1;
        ctx.fillStyle = '#d9dde2';
        ctx.strokeStyle = '#3b3b3b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(10, -4);
        ctx.lineTo(18, 0);
        ctx.lineTo(10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#6b4a22';
        ctx.fillRect(-22, -2, 8, 4);
        ctx.restore();
    }
}

/** Runa en el suelo: al recogerla sube o enseña una combat art. */
export class RuneDrop {
    constructor(x, y) {
        Object.assign(this, { x, y, t: Math.random() * 6, remove: false });
    }

    render(ctx) {
        const bob = Math.sin(this.t * 3) * 3;
        const y = this.y - 10 + bob;
        const g = ctx.createRadialGradient(this.x, y, 0, this.x, y, 20);
        g.addColorStop(0, 'rgba(160,255,200,0.9)');
        g.addColorStop(1, 'rgba(40,160,110,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5a5f66';
        ctx.strokeStyle = '#d7ffe6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(this.x, y - 10);
        ctx.lineTo(this.x + 7, y - 2);
        ctx.lineTo(this.x + 4, y + 9);
        ctx.lineTo(this.x - 5, y + 8);
        ctx.lineTo(this.x - 7, y - 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#8affc0';
        ctx.beginPath();
        ctx.moveTo(this.x - 2, y - 5);
        ctx.lineTo(this.x + 2, y + 4);
        ctx.moveTo(this.x + 3, y - 3);
        ctx.lineTo(this.x - 3, y + 2);
        ctx.stroke();
    }
}

/** Aura bajo el héroe mientras dura un buff. */
export function drawAura(ctx, x, y, kind, t) {
    ctx.save();
    if (kind === 'valor') {
        const r = 34 + Math.sin(t * 6) * 3;
        const g = ctx.createRadialGradient(x, y - 40, 4, x, y - 40, r * 1.8);
        g.addColorStop(0, 'rgba(255,215,120,0.28)');
        g.addColorStop(1, 'rgba(255,180,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y - 40, r * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,215,120,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
    } else if (kind === 'dagas') {
        const r = 66;
        ctx.strokeStyle = 'rgba(200,220,255,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + t * 1.5;
            const x0 = x + Math.cos(a) * r * 0.75;
            const y0 = y + Math.sin(a) * r * 0.75 * 0.45;
            const x1 = x + Math.cos(a) * r;
            const y1 = y + Math.sin(a) * r * 0.45;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
        }
    }
    ctx.restore();
}

/** Estrellitas de aturdido sobre la cabeza. */
export function drawStun(ctx, x, y, t) {
    ctx.save();
    ctx.fillStyle = '#ffe680';
    for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 10, y + Math.sin(a) * 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}
