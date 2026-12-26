/**
 * @module world
 * Arena con límites, rocas y lava, y el movimiento seguro (saltos y teletransportes) de la 0.13.
 *
 * El suelo de Sacred es una rejilla isométrica de rombos de 100×50. Cada celda (u, v) tiene su
 * centro en x = (u − v)·50, y = (u + v)·25. Una celda puede ser:
 *   0 libre · 1 roca (pared: no se anda ni se salta a través) · 2 lava (no se anda ni se aterriza,
 *   pero se puede saltar por encima). Todo lo que queda fuera de la arena cuenta como roca.
 *
 * Los 5 filtros de seguridad (docs/ROADMAP.md) están en safeDest():
 *   1. el destino se recorta a los límites de la arena;
 *   2. si cae en roca o lava, se busca el punto libre más cercano en la misma dirección;
 *   3. en los saltos se revisa el trayecto: si hay roca, el salto se corta ahí;
 *   4. si no queda destino válido, devuelve null y quien llama no gasta la recarga;
 *   5. la arena tiene bordes duros: clamp() se aplica a todo lo que se mueve cada cuadro.
 *
 * El módulo no depende del navegador (se prueba con node --test) salvo draw()/load().
 */
export const FREE = 0;
export const ROCK = 1;
export const LAVA = 2;

const HW = 50; // media anchura del rombo
const HH = 25; // media altura

export function cellOf(x, y) {
    const a = x / HW;
    const b = y / HH;
    return [Math.round((a + b) / 2) | 0, Math.round((b - a) / 2) | 0];
}

export function cellCenter(u, v) {
    return [(u - v) * HW, (u + v) * HH];
}

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const hash = (u, v) => {
    let h = Math.imul(u, 374761393) ^ Math.imul(v, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
};

export class World {
    /**
     * @param {object} o { halfW, halfH, seed, rocks, lavas, safeRadius }
     */
    constructor(o = {}) {
        this.halfW = o.halfW ?? 2200;
        this.halfH = o.halfH ?? 1800;
        this.cells = new Map(); // "u,v" -> tipo (solo dentro de la arena)
        this.look = new Map(); // "u,v" -> variante de roca de su mancha (todas con el mismo atlas)
        this.margin = 30; // distancia mínima a los bordes duros
        if (o.generate !== false) this.generate(o);
        this.art = null;
        this.t = 0;
    }

    /** Rocas y pozas de lava al azar, lejos del centro (donde aparece el héroe). */
    generate(o = {}) {
        const r = rng(o.seed ?? 1);
        const safe = o.safeRadius ?? 520;
        const place = (type, count, rmin, rmax) => {
            let n = 0;
            for (let tries = 0; n < count && tries < count * 40; tries++) {
                const cx = (r() * 2 - 1) * (this.halfW - 250);
                const cy = (r() * 2 - 1) * (this.halfH - 200);
                if (Math.hypot(cx, cy) < safe) continue;
                const rad = rmin + r() * (rmax - rmin);
                const [cu, cv] = cellOf(cx, cy);
                const R = Math.ceil(rad) + 1;
                // no pegar una mancha a otra: deja siempre un pasillo
                let clash = false;
                for (let du = -R - 2; du <= R + 2 && !clash; du++)
                    for (let dv = -R - 2; dv <= R + 2; dv++)
                        if (this.cells.has(`${cu + du},${cv + dv}`)) {
                            clash = true;
                            break;
                        }
                if (clash) continue;
                // forma irregular: 3 lóbulos que se solapan
                const lobes = [[0, 0, rad * 0.8]];
                for (let k = 0; k < 2; k++) {
                    const a = r() * Math.PI * 2;
                    lobes.push([
                        Math.cos(a) * rad * 0.6,
                        Math.sin(a) * rad * 0.6,
                        rad * (0.45 + r() * 0.35)
                    ]);
                }
                const look = (r() * 1e6) | 0;
                for (let du = -R; du <= R; du++) {
                    for (let dv = -R; dv <= R; dv++) {
                        const jitter = r() * 0.5;
                        if (
                            lobes.some(
                                ([lu, lv, lr]) => Math.hypot(du - lu, dv - lv) + jitter <= lr
                            )
                        ) {
                            this.cells.set(`${cu + du},${cv + dv}`, type);
                            this.look.set(`${cu + du},${cv + dv}`, look);
                        }
                    }
                }
                n++;
            }
        };
        place(ROCK, o.rocks ?? 9, 2.0, 3.8);
        place(LAVA, o.lavas ?? 5, 1.8, 3.0);
    }

    inside(x, y) {
        return Math.abs(x) <= this.halfW && Math.abs(y) <= this.halfH;
    }

    /** Tipo de la celda (u, v): fuera de la arena es roca. */
    cell(u, v) {
        const [x, y] = cellCenter(u, v);
        if (!this.inside(x, y)) return ROCK;
        return this.cells.get(`${u},${v}`) ?? FREE;
    }

    typeAt(x, y) {
        if (!this.inside(x, y)) return ROCK;
        const [u, v] = cellOf(x, y);
        return this.cells.get(`${u},${v}`) ?? FREE;
    }

    /** ¿Cabe un círculo de radio r en (x, y)? (centro y 4 puntos del contorno) */
    free(x, y, r = 0) {
        if (this.typeAt(x, y) !== FREE) return false;
        if (r <= 0) return true;
        const k = r * 0.5; // la huella en el suelo isométrico es una elipse 2:1
        return (
            this.typeAt(x + r, y) === FREE &&
            this.typeAt(x - r, y) === FREE &&
            this.typeAt(x, y + k) === FREE &&
            this.typeAt(x, y - k) === FREE &&
            this.typeAt(x + r * 0.7, y + k * 0.7) === FREE &&
            this.typeAt(x - r * 0.7, y + k * 0.7) === FREE
        );
    }

    /** Filtro 5: borde duro. */
    clamp(e) {
        const m = this.margin;
        e.x = Math.max(-this.halfW + m, Math.min(this.halfW - m, e.x));
        e.y = Math.max(-this.halfH + m, Math.min(this.halfH - m, e.y));
    }

    /**
     * Mueve deslizando contra rocas y lava (eje por eje). Devuelve true si avanzó algo.
     * Si la entidad ya está dentro de algo (empujón raro), se deja salir.
     */
    move(e, dx, dy, r) {
        const stuck = !this.free(e.x, e.y, r);
        let moved = false;
        if (dx && (stuck || this.free(e.x + dx, e.y, r))) {
            e.x += dx;
            moved = true;
        }
        if (dy && (stuck || this.free(e.x, e.y + dy, r))) {
            e.y += dy;
            moved = true;
        }
        this.clamp(e);
        return moved;
    }

    /**
     * Destino seguro para un salto (jump: true) o un teletransporte (jump: false) de (fx, fy) a
     * (tx, ty). Devuelve { x, y, cut } o null si no hay sitio (filtro 4).
     * opts: { jump, r (radio del que se mueve), minDist }
     */
    safeDest(fx, fy, tx, ty, opts = {}) {
        const r = opts.r ?? 16;
        const minDist = opts.minDist ?? 24;
        const m = this.margin;
        // 1. recortar a los límites
        let x = Math.max(-this.halfW + m, Math.min(this.halfW - m, tx));
        let y = Math.max(-this.halfH + m, Math.min(this.halfH - m, ty));
        let cut = x !== tx || y !== ty;
        const len = Math.hypot(x - fx, y - fy);
        if (len < 1) return null;
        const ux = (x - fx) / len;
        const uy = (y - fy) / len;
        const step = 8;
        // 3. salto: el trayecto se corta en la primera roca (la lava se puede sobrevolar)
        if (opts.jump) {
            let reach = len;
            for (let d = step; d <= len; d += step) {
                if (this.typeAt(fx + ux * d, fy + uy * d) === ROCK) {
                    reach = d - step;
                    cut = true;
                    break;
                }
            }
            x = fx + ux * reach;
            y = fy + uy * reach;
        }
        // 2. si el destino no es libre, retroceder hacia el origen hasta un punto libre
        let d = Math.hypot(x - fx, y - fy);
        while (d >= minDist && !this.free(x, y, r)) {
            d -= step;
            x = fx + ux * d;
            y = fy + uy * d;
            cut = true;
        }
        // 4. nada válido: cancelar
        if (d < minDist || !this.free(x, y, r)) return null;
        return { x, y, cut };
    }

    /** Punto libre al azar en un anillo alrededor de (cx, cy) (aparición de monstruos). */
    randomFreeAround(cx, cy, rmin, rmax, r, rnd = Math.random) {
        for (let i = 0; i < 24; i++) {
            const a = rnd() * Math.PI * 2;
            const d = rmin + rnd() * (rmax - rmin);
            const x = cx + Math.cos(a) * d;
            const y = cy + Math.sin(a) * d;
            const m = this.margin + r;
            if (Math.abs(x) > this.halfW - m || Math.abs(y) > this.halfH - m) continue;
            if (this.free(x, y, r)) return { x, y };
        }
        return null;
    }

    // ------------------------------------------------------------ dibujo (navegador)
    /** Carga las rocas (rombos originales) y los 50 cuadros de la lava animada. */
    static async loadArt(quality) {
        const base = `./assets/sacred/${quality}/world/`;
        const meta = await (await fetch(base + 'world.json')).json();
        const img = (src) =>
            new Promise((ok, ko) => {
                const i = new Image();
                i.onload = () => ok(i);
                i.onerror = ko;
                i.src = base + src;
            });
        const [rocks, lava] = await Promise.all([img('rocas.webp'), img('lava.webp')]);
        const frames = [];
        for (let k = 0; k < meta.lavaFrames; k++) {
            const c = document.createElement('canvas');
            c.width = c.height = meta.lavaSize;
            c.getContext('2d').drawImage(lava, -k * meta.lavaSize, 0);
            frames.push(c);
        }
        return { meta, rocks, frames, scale: meta.scale };
    }

    /** Lava y rocas visibles (debajo de los personajes). */
    draw(ctx, cam, viewW, viewH, dt) {
        const art = this.art;
        if (!art) return;
        this.t += dt;
        const { meta, rocks, frames, scale } = art;
        const x0 = cam.x - viewW / 2 - HW;
        const x1 = cam.x + viewW / 2 + HW;
        const y0 = cam.y - viewH / 2 - HH;
        const y1 = cam.y + viewH / 2 + HH;
        const corners = [cellOf(x0, y0), cellOf(x1, y0), cellOf(x0, y1), cellOf(x1, y1)];
        const umin = Math.min(...corners.map((c) => c[0])) - 1;
        const umax = Math.max(...corners.map((c) => c[0])) + 1;
        const vmin = Math.min(...corners.map((c) => c[1])) - 1;
        const vmax = Math.max(...corners.map((c) => c[1])) + 1;

        // lava: un solo relleno con la textura animada alineada al mundo + borde de costra
        const lava = new Path2D();
        const rim = new Path2D();
        let anyLava = false;
        const rockList = [];
        for (let u = umin; u <= umax; u++) {
            for (let v = vmin; v <= vmax; v++) {
                const [cx, cy] = cellCenter(u, v);
                if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
                const t = this.cell(u, v);
                if (t === ROCK) rockList.push([u, v, cx, cy]);
                else if (t === LAVA) {
                    anyLava = true;
                    lava.moveTo(cx, cy - HH);
                    lava.lineTo(cx + HW, cy);
                    lava.lineTo(cx, cy + HH);
                    lava.lineTo(cx - HW, cy);
                    lava.closePath();
                    const edge = (nu, nv, ax, ay, bx, by) => {
                        if (this.cell(nu, nv) !== LAVA) {
                            rim.moveTo(cx + ax, cy + ay);
                            rim.lineTo(cx + bx, cy + by);
                        }
                    };
                    edge(u, v - 1, 0, -HH, HW, 0);
                    edge(u + 1, v, HW, 0, 0, HH);
                    edge(u, v + 1, 0, HH, -HW, 0);
                    edge(u - 1, v, -HW, 0, 0, -HH);
                }
            }
        }
        if (anyLava) {
            const f = frames[Math.floor(this.t * 10) % frames.length];
            const pat = ctx.createPattern(f, 'repeat');
            if (pat.setTransform)
                pat.setTransform(new DOMMatrix([1 / scale, 0, 0, 1 / scale, 0, 0]));
            ctx.fillStyle = pat;
            ctx.fill(lava);
            ctx.save();
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(25,14,8,0.95)';
            ctx.lineWidth = 9;
            ctx.stroke(rim);
            ctx.strokeStyle = 'rgba(255,150,40,0.35)';
            ctx.lineWidth = 3;
            ctx.stroke(rim);
            ctx.restore();
        }
        // rocas: rombos originales; cada mancha usa un solo atlas de acantilado para que el tono
        // sea parejo. Debajo, una sombra en el contorno para que se lean como relieve.
        const tw = meta.tw;
        const th = meta.th;
        const shade = new Path2D();
        for (const [u, v, cx, cy] of rockList) {
            const edge = (nu, nv, ax, ay, bx, by) => {
                if (this.cell(nu, nv) !== ROCK) {
                    shade.moveTo(cx + ax, cy + ay);
                    shade.lineTo(cx + bx, cy + by);
                }
            };
            edge(u, v - 1, 0, -HH, HW, 0);
            edge(u + 1, v, HW, 0, 0, HH);
            edge(u, v + 1, 0, HH, -HW, 0);
            edge(u - 1, v, -HW, 0, 0, -HH);
        }
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 22;
        ctx.stroke(shade);
        ctx.restore();
        for (const [u, v, cx, cy] of rockList) {
            const key = `${u},${v}`;
            const look = this.look.get(key) ?? hash(Math.floor(u / 5), Math.floor(v / 5));
            const g = meta.groups ? meta.groups[look % meta.groups.length] : [0, meta.rocks];
            const k = g[0] + (hash(u, v) % g[1]);
            const sx = (k % meta.cols) * tw;
            const sy = Math.floor(k / meta.cols) * th;
            ctx.drawImage(rocks, sx, sy, tw, th, cx - HW - 1, cy - HH - 1, HW * 2 + 2, HH * 2 + 2);
        }
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20,16,10,0.55)';
        ctx.lineWidth = 3;
        ctx.stroke(shade);
        ctx.restore();
    }
}
