/**
 * @module updater
 * @description Actualizador propio (como en los otros ports): compara el
 * manifiesto instalado con el de GitHub y descarga SOLO los archivos que
 * cambiaron. Pide permiso antes, muestra los cambios, el tamaño y el progreso.
 *
 *  - Windows (Electron): el proceso principal baja los archivos nuevos de 8 en
 *    8, comprueba su huella y los deja en la carpeta de datos; el juego los
 *    usa en lugar de los originales.
 *  - Android: el descargador nativo (Capacitor Updater, modo propio sin
 *    servidores externos) arma la versión nueva copiando de la APK todo lo
 *    que no cambió y bajando en paralelo solo lo que cambió; luego la activa.
 *    Mucho más rápido que copiar archivo a archivo desde JavaScript.
 *  - Si una versión cambia la parte nativa (APK/EXE), avisa y abre Releases.
 */

const REPO = 'moportor6-art/Sacred-Gold-Survivor';
const RAW = `https://raw.githubusercontent.com/${REPO}`;
const RELEASES = `https://github.com/${REPO}/releases/latest`;
const ASKED_KEY = 'sgs_update_skip';

function cmpVer(a, b) {
    const pa = String(a).split('.').map(Number);
    const pb = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d) return d;
    }
    return 0;
}

function platform() {
    if (typeof window === 'undefined') return 'none';
    if (window.sgnative?.platform === 'electron') return 'electron';
    if (window.Capacitor?.isNativePlatform?.()) return 'android';
    return 'web';
}

/** Llama a un plugin nativo de Capacitor sin depender de un bundler. */
function cap(plugin, method, opts = {}) {
    const C = window.Capacitor;
    const p = C?.Plugins?.[plugin];
    if (p && typeof p[method] === 'function') return p[method](opts);
    if (C?.nativePromise) return C.nativePromise(plugin, method, opts);
    return Promise.reject(new Error('Plugin no disponible: ' + plugin));
}

async function fetchBuf(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.arrayBuffer();
}

export class Updater {
    constructor() {
        this.local = null;
        this.remote = null;
        this.busy = false;
        this.el = null;
    }

    get platform() {
        return platform();
    }

    async check({ silent = true } = {}) {
        if (this.busy) return null;
        const plat = this.platform;
        try {
            this.local = await (
                await fetch('./update/manifest.json', { cache: 'no-store' })
            ).json();
            this.remoteBuf = await fetchBuf(`${RAW}/main/update/manifest.json?t=${Date.now()}`);
            this.remote = JSON.parse(new TextDecoder().decode(this.remoteBuf));
        } catch (e) {
            if (!silent)
                this._show({
                    title: 'Sin conexión',
                    body: ['No se pudo consultar GitHub.'],
                    buttons: [['Cerrar']]
                });
            return null;
        }
        const newer = cmpVer(this.remote.version, this.local.version) > 0;
        if (!newer) {
            if (!silent)
                this._show({
                    title: 'Todo al día',
                    body: [`Tienes la versión ${this.local.version}.`],
                    buttons: [['Cerrar']]
                });
            return null;
        }
        if (silent && localStorage.getItem(ASKED_KEY) === this.remote.version) return null;
        const changed = this._diff();
        const size = changed.reduce((a, p) => a + this.remote.files[p][1], 0);
        this.changedSize = size;
        const needsNative = (this.remote.native || 1) > (this.local.native || 1) || plat === 'web';
        const body = [
            `Versión instalada: ${this.local.version}  →  nueva: ${this.remote.version}`,
            ...(this.remote.notes || []).slice(0, 12).map((n) => '• ' + n)
        ];
        if (plat === 'web') {
            body.push('En el navegador basta con recargar la página.');
            this._show({
                title: 'Nueva versión',
                body,
                buttons: [
                    ['Recargar', () => location.reload(true)],
                    ['Más tarde', () => this._skip()]
                ]
            });
        } else if (needsNative) {
            body.push('Esta versión necesita descargar la app nueva (APK / EXE).');
            this._show({
                title: 'Actualización disponible',
                body,
                buttons: [
                    ['Descargar', () => this._openReleases()],
                    ['Más tarde', () => this._skip()]
                ]
            });
        } else {
            body.push(`Descarga: ${changed.length} archivos, ${(size / 1048576).toFixed(1)} MB`);
            this._show({
                title: 'Actualización disponible',
                body,
                buttons: [
                    ['Actualizar', () => this.apply(changed)],
                    ['Más tarde', () => this._skip()]
                ]
            });
        }
        return { version: this.remote.version, changed };
    }

    _skip() {
        try {
            localStorage.setItem(ASKED_KEY, this.remote.version);
        } catch {
            /* sin almacenamiento */
        }
        this._hide();
    }

    _diff() {
        const out = [];
        for (const [p, [h]] of Object.entries(this.remote.files)) {
            const l = this.local.files[p];
            if (!l || l[0] !== h) out.push(p);
        }
        return out;
    }

    async _openReleases() {
        if (this.platform === 'electron') window.sgnative.openExternal(RELEASES);
        else if (this.platform === 'android') {
            try {
                await cap('Browser', 'open', { url: RELEASES });
            } catch {
                window.open(RELEASES, '_blank');
            }
        } else window.open(RELEASES, '_blank');
        this._hide();
    }

    /** Rama con los archivos: la etiqueta de la versión si ya existe, si no main. */
    async _ref() {
        const ref = this.remote.ref || 'main';
        if (ref === 'main') return ['main'];
        try {
            const r = await fetch(`${RAW}/${ref}/index.html`, {
                method: 'HEAD',
                cache: 'no-store'
            });
            if (r.ok) return [ref, 'main'];
        } catch {
            /* sin etiqueta todavía */
        }
        return ['main'];
    }

    async apply(changed) {
        if (this.busy) return;
        this.busy = true;
        const plat = this.platform;
        const remote = this.remote;
        const mb = (n) => (n / 1048576).toFixed(1);
        try {
            const refs = await this._ref();
            const bases = refs.map((r) => `${RAW}/${r}`);
            if (plat === 'electron') {
                const files = changed.map((p) => ({
                    path: p,
                    sha1: remote.files[p][0],
                    size: remote.files[p][1]
                }));
                this._progress(
                    `Descargando ${files.length} archivos (${mb(this.changedSize || 0)} MB)…`,
                    0
                );
                const off = window.sgnative.onProgress?.((pr) => {
                    const pct = pr.total ? pr.bytes / pr.total : pr.done / Math.max(1, pr.count);
                    this._progress(
                        `${pr.done}/${pr.count} archivos · ${mb(pr.bytes)} / ${mb(pr.total)} MB`,
                        pct
                    );
                });
                try {
                    await window.sgnative.update({
                        files,
                        bases,
                        version: remote.version,
                        manifest: this.remoteBuf
                    });
                } finally {
                    off?.();
                }
            } else if (plat === 'android') {
                await this._applyAndroid(bases[0]);
                return; // la app se recarga sola con la versión nueva
            }
            this._show({
                title: '¡Actualizado!',
                body: [`Versión ${remote.version} instalada.`],
                buttons: [['Reiniciar', () => location.reload()]]
            });
        } catch (e) {
            console.warn('[updater]', e);
            this._show({
                title: 'Error al actualizar',
                body: [
                    'No se pudo completar la descarga.',
                    String(e.message || e),
                    'Puedes reintentar o descargar la app completa.'
                ],
                buttons: [
                    ['Reintentar', () => ((this.busy = false), this.apply(changed))],
                    ['Descargar app', () => this._openReleases()],
                    ['Cerrar']
                ]
            });
        } finally {
            this.busy = false;
        }
    }

    /** Android: descarga nativa en paralelo; lo que no cambió se copia de la APK. */
    async _applyAndroid(base) {
        const remote = this.remote;
        const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
        const manifest = Object.entries(remote.files).map(([p, f]) => ({
            file_name: p,
            file_hash: f[2],
            download_url: `${base}/${enc(p)}`
        }));
        if (manifest.some((m) => !m.file_hash)) throw new Error('Manifiesto sin sha256');
        // el propio manifiesto también va dentro de la versión nueva
        const digest = await crypto.subtle.digest('SHA-256', this.remoteBuf);
        const mhash = [...new Uint8Array(digest)]
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
        manifest.push({
            file_name: 'update/manifest.json',
            file_hash: mhash,
            download_url: `${RAW}/main/update/manifest.json`
        });
        this._progress(
            `Descargando ${this._diff().length} archivos nuevos (${(this.changedSize / 1048576).toFixed(1)} MB)…`,
            0
        );
        let sub = null;
        try {
            const P = window.Capacitor?.Plugins?.CapacitorUpdater;
            sub = await P?.addListener?.('download', (ev) => {
                const pct = Math.max(0, Math.min(100, ev?.percent || 0)) / 100;
                this._progress(`Descargando… ${Math.round(pct * 100)} %`, pct);
            });
        } catch {
            /* sin eventos de progreso */
        }
        try {
            const bundle = await cap('CapacitorUpdater', 'download', {
                url: `${RAW}/main/update/manifest.json`,
                version: remote.version,
                manifest
            });
            this._progress('Instalando…', 1);
            await cap('CapacitorUpdater', 'set', { id: bundle.id });
        } finally {
            sub?.remove?.();
        }
    }

    /** Al arrancar en Android: confirma que la versión cargó bien (si no, vuelve a la anterior). */
    static async ready() {
        if (platform() !== 'android') return;
        try {
            await cap('CapacitorUpdater', 'notifyAppReady');
        } catch {
            /* APK antigua sin el plugin */
        }
        // restos del actualizador de la 0.2.1/0.3
        try {
            await cap('Filesystem', 'rmdir', { path: 'live', directory: 'DATA', recursive: true });
        } catch {
            /* nada que limpiar */
        }
    }

    // ---------------------------------------------------------------- UI
    _ensureEl() {
        if (this.el) return this.el;
        const el = document.createElement('div');
        el.id = 'sgUpdater';
        el.className = 'overlay sg-updater';
        el.style.display = 'none';
        (document.getElementById('gameContainer') || document.body).appendChild(el);
        this.el = el;
        return el;
    }

    _show({ title, body, buttons }) {
        const el = this._ensureEl();
        el.dataset.mode = '';
        el.innerHTML = '';
        const card = document.createElement('div');
        card.className = 'overlay-card sg-updater-card';
        const h = document.createElement('h2');
        h.textContent = title;
        card.appendChild(h);
        for (const line of body) {
            const p = document.createElement('div');
            p.className = 'sg-updater-line';
            p.textContent = line;
            card.appendChild(p);
        }
        const bar = document.createElement('div');
        bar.className = 'sg-updater-bar';
        bar.innerHTML = '<div class="sg-updater-fill"></div>';
        bar.style.display = 'none';
        card.appendChild(bar);
        const row = document.createElement('div');
        row.className = 'sg-updater-buttons';
        buttons.forEach(([label, fn], i) => {
            const b = document.createElement('button');
            b.className = 'btn ' + (i === 0 ? 'primary' : 'ghost');
            b.textContent = label;
            b.addEventListener('click', () => (fn ? fn() : this._hide()));
            row.appendChild(b);
        });
        card.appendChild(row);
        el.appendChild(card);
        el.style.display = 'flex';
    }

    _progress(label, pct) {
        const el = this._ensureEl();
        if (!el.querySelector('.sg-updater-bar') || el.dataset.mode !== 'progress') {
            this._show({ title: 'Actualizando…', body: [''], buttons: [] });
            el.dataset.mode = 'progress';
        }
        el.querySelector('.sg-updater-line').textContent = label;
        const bar = el.querySelector('.sg-updater-bar');
        bar.style.display = 'block';
        bar.firstChild.style.width = `${Math.round(pct * 100)}%`;
    }

    _hide() {
        if (this.el) {
            this.el.style.display = 'none';
            this.el.dataset.mode = '';
        }
    }
}
