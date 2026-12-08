/**
 * @module sprites
 * Sprites pre-renderizados de Sacred (tools/sacred/prerender.py), en el mismo formato que el D2:
 * assets/sacred/<calidad>/<chars|monsters>/<id>/sprite.json + hojas WebP.
 *
 * Direcciones: índice 0 = Sur (mirando a cámara) y en sentido horario (Sur → Oeste → Norte → Este).
 * Modos: nu quieto, rn correr, a1 ataque, gh golpe recibido, dt muerte.
 */

let QUALITY = 'ultra';
const cache = new Map(); // clave -> { data, images: {modo: [img]}, key }
const pending = new Map();

export function setQuality(q) {
    const next = q === 'alta' ? 'alta' : 'ultra';
    if (next !== QUALITY) {
        QUALITY = next;
        cache.clear();
        pending.clear();
    }
}

export function quality() {
    return QUALITY;
}

function base() {
    return `./assets/sacred/${QUALITY}/`;
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No se pudo cargar ' + src));
        img.src = src;
    });
}

/** Carga un sprite completo (todas sus animaciones). */
export function loadSprite(kind, id) {
    const key = `${QUALITY}/${kind}/${id}`;
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    if (pending.has(key)) return pending.get(key);
    const dir = `${base()}${kind}/${id}/`;
    const p = fetch(dir + 'sprite.json')
        .then((r) => {
            if (!r.ok) throw new Error(`${r.status} ${dir}sprite.json`);
            return r.json();
        })
        .then(async (data) => {
            const images = {};
            await Promise.all(
                Object.entries(data.anims).map(async ([mode, a]) => {
                    images[mode] = await Promise.all(a.sheets.map((s) => loadImage(dir + s)));
                })
            );
            const sp = { data, images, key };
            cache.set(key, sp);
            pending.delete(key);
            return sp;
        });
    pending.set(key, p);
    return p;
}

export function getSprite(kind, id) {
    return cache.get(`${QUALITY}/${kind}/${id}`) || null;
}

/** Índice de dirección (0 = Sur, sentido horario) a partir de un vector de pantalla. */
export function dirIndex(dx, dy, ndirs) {
    if (!dx && !dy) return 0;
    const a = Math.atan2(dy, dx) - Math.PI / 2;
    const step = (Math.PI * 2) / ndirs;
    let i = Math.round(a / step) % ndirs;
    if (i < 0) i += ndirs;
    return i;
}

/** Reproductor de animaciones para una entidad. */
export class Animator {
    constructor(kind, id) {
        this.kind = kind;
        this.id = id;
        this.mode = 'nu';
        this.t = 0;
        this.once = false;
        this.done = false;
        this.speed = 1;
        this.dir = { x: 0, y: 1 };
        loadSprite(kind, id).catch((e) => console.warn('[sprites]', e.message));
    }

    get sprite() {
        return getSprite(this.kind, this.id);
    }

    anim(mode = this.mode) {
        return this.sprite?.data.anims[mode] || null;
    }

    /** Cambia de animación. `once` = no repetir (ataque, golpe, muerte). */
    play(mode, once = false, speed = 1) {
        if (this.mode === mode && !once && !this.once) {
            this.speed = speed;
            return;
        }
        this.mode = mode;
        this.t = 0;
        this.once = once;
        this.done = false;
        this.speed = speed;
    }

    /** ¿Está en una animación de una sola vez sin terminar? */
    get busy() {
        return this.once && !this.done;
    }

    face(dx, dy) {
        if (dx || dy) {
            this.dir.x = dx;
            this.dir.y = dy;
        }
    }

    /** Frame actual (entero). */
    get frame() {
        const a = this.anim();
        if (!a) return 0;
        const f = Math.floor(this.t * a.fps);
        return this.once ? Math.min(f, a.n - 1) : f % a.n;
    }

    /** Fracción reproducida de la animación actual (0..1). */
    get progress() {
        const a = this.anim();
        if (!a) return Math.min(1, this.t / 0.6);
        return Math.min(1, (this.t * a.fps) / a.n);
    }

    /** Duración original de una animación (segundos, a velocidad 1). */
    baseDuration(mode = this.mode) {
        const a = this.anim(mode);
        return a ? a.n / a.fps : 0.5;
    }

    /** Reproduce una animación de una sola vez ajustada para durar `seconds`. */
    playFor(mode, seconds) {
        this.play(mode, true, this.baseDuration(mode) / Math.max(0.05, seconds));
    }

    update(dt) {
        this.t += dt * this.speed;
        const a = this.anim();
        if (a && this.once && this.t * a.fps >= a.n) this.done = true;
        if (!a && this.once && this.t > 0.6) this.done = true; // aún cargando
    }

    /** Dibuja con los pies en (x, y), en píxeles de juego. */
    draw(ctx, x, y, opts = {}) {
        const sp = this.sprite;
        if (!sp) return false;
        const a = sp.data.anims[this.mode] || sp.data.anims.nu;
        const imgs = sp.images[this.mode] || sp.images.nu;
        if (!a || !imgs) return false;
        const di = dirIndex(this.dir.x, this.dir.y, a.dirs);
        let fi = Math.floor(this.t * a.fps);
        fi = this.once ? Math.min(fi, a.n - 1) : fi % a.n;
        const f = a.frames[di]?.[fi];
        if (!f) return true;
        const [si, sx, sy, sw, sh, ox, oy] = f;
        const k = (opts.scale ?? 1) / (sp.data.scale || 1);
        const prev = ctx.globalAlpha;
        if (opts.alpha !== undefined) ctx.globalAlpha = prev * opts.alpha;
        const dx = x + ox * k;
        const dy = y + oy * k;
        ctx.drawImage(imgs[si], sx, sy, sw, sh, dx, dy, sw * k, sh * k);
        if (opts.flash) {
            const op = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = prev * opts.flash;
            ctx.drawImage(imgs[si], sx, sy, sw, sh, dx, dy, sw * k, sh * k);
            ctx.globalCompositeOperation = op;
        }
        ctx.globalAlpha = prev;
        return true;
    }
}

/** Sombra elíptica bajo los pies (una imagen pre-dibujada: barata por actor). */
let shadowImg = null;
let shadowsOn = true;
export function setShadows(on) {
    shadowsOn = !!on;
}
export function drawShadow(ctx, x, y, r) {
    if (!shadowsOn) return;
    if (!shadowImg && typeof document !== 'undefined') {
        shadowImg = document.createElement('canvas');
        shadowImg.width = 64;
        shadowImg.height = 28;
        const g = shadowImg.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,0.36)';
        g.beginPath();
        g.ellipse(32, 14, 31, 13, 0, 0, Math.PI * 2);
        g.fill();
    }
    if (shadowImg) ctx.drawImage(shadowImg, x - r, y - r * 0.42, r * 2, r * 0.84);
}
