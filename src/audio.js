/**
 * @module audio
 * Sonido con los efectos y la música originales de Sacred (tools/sacred/audio.py).
 * Tres volúmenes (general, música, efectos) y silencio. Los efectos usan Web Audio con límite de
 * voces por sonido para que 100 monstruos no saturen; la música, un elemento <audio> en bucle.
 * El navegador solo deja sonar tras un toque o tecla: se desbloquea en la primera interacción.
 */
const BASE = './assets/sacred/audio/';

export class AudioEngine {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.sfxGain = null;
        this.buffers = new Map();
        this.loading = new Map();
        this.manifest = null;
        this.vol = { master: 0.8, music: 0.6, sfx: 0.8, mute: false };
        this.music = typeof Audio !== 'undefined' ? new Audio() : null;
        if (this.music) {
            this.music.loop = true;
            this.music.preload = 'auto';
        }
        this.track = null;
        this.wantTrack = null;
        this.active = new Map(); // sonido -> nº de voces sonando
        this.last = new Map(); // sonido -> último instante
        this.unlocked = false;
        this.playlist = null;
        this._onEnded = () => this._nextInPlaylist();
    }

    async init() {
        try {
            this.manifest = await (await fetch(BASE + 'sfx.json')).json();
        } catch {
            this.manifest = {};
        }
        const unlock = () => {
            this._ensureCtx();
            this.unlocked = true;
            if (this.wantTrack) this.playMusic(this.wantTrack.name, this.wantTrack.opts);
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
        };
        window.addEventListener('pointerdown', unlock);
        window.addEventListener('keydown', unlock);
    }

    _ensureCtx() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
            return;
        }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.apply();
        // precarga de todos los efectos (son pocos y pequeños)
        for (const name of Object.keys(this.manifest || {})) this._load(name);
    }

    setVolumes(v) {
        Object.assign(this.vol, v);
        this.apply();
    }

    apply() {
        const m = this.vol.mute ? 0 : this.vol.master;
        if (this.master) this.master.gain.value = m;
        if (this.sfxGain) this.sfxGain.gain.value = this.vol.sfx;
        if (this.music) this.music.volume = Math.max(0, Math.min(1, m * this.vol.music));
    }

    _load(name) {
        if (this.loading.has(name)) return this.loading.get(name);
        const files = this.manifest?.[name] || [];
        const p = Promise.all(
            files.map((f) =>
                fetch(BASE + 'sfx/' + f)
                    .then((r) => r.arrayBuffer())
                    .then((b) => this.ctx.decodeAudioData(b))
                    .catch(() => null)
            )
        ).then((bufs) => {
            this.buffers.set(name, bufs.filter(Boolean));
        });
        this.loading.set(name, p);
        return p;
    }

    /**
     * Reproduce un efecto (variante al azar).
     * opts: { volume, maxVoices (por sonido), minGap (s entre repeticiones), rate }
     */
    play(name, opts = {}) {
        if (!this.ctx || this.vol.mute) return;
        const bufs = this.buffers.get(name);
        if (!bufs || !bufs.length) {
            if (this.manifest?.[name]) this._load(name);
            return;
        }
        const now = this.ctx.currentTime;
        const maxV = opts.maxVoices ?? 3;
        const gap = opts.minGap ?? 0.05;
        if ((this.active.get(name) || 0) >= maxV) return;
        if (now - (this.last.get(name) ?? -1) < gap) return;
        this.last.set(name, now);
        const src = this.ctx.createBufferSource();
        src.buffer = bufs[Math.floor(Math.random() * bufs.length)];
        src.playbackRate.value = (opts.rate ?? 1) * (0.94 + Math.random() * 0.12);
        const g = this.ctx.createGain();
        g.gain.value = opts.volume ?? 1;
        src.connect(g).connect(this.sfxGain);
        this.active.set(name, (this.active.get(name) || 0) + 1);
        src.onended = () => this.active.set(name, Math.max(0, (this.active.get(name) || 1) - 1));
        src.start();
    }

    /** Música: una pista en bucle, o una lista que va rotando (opts.playlist). */
    playMusic(name, opts = {}) {
        if (!this.music) return;
        this.wantTrack = { name, opts };
        if (!this.unlocked) return;
        this.music.removeEventListener('ended', this._onEnded);
        if (opts.playlist) {
            this.playlist = { list: opts.playlist, i: Math.max(0, opts.playlist.indexOf(name)) };
            this.music.loop = false;
            this.music.addEventListener('ended', this._onEnded);
        } else {
            this.playlist = null;
            this.music.loop = opts.loop !== false;
        }
        if (this.track !== name) {
            this.track = name;
            this.music.src = BASE + 'music/' + name + '.ogg';
        }
        this.apply();
        this.music.play().catch(() => {});
    }

    _nextInPlaylist() {
        if (!this.playlist) return;
        this.playlist.i = (this.playlist.i + 1) % this.playlist.list.length;
        const name = this.playlist.list[this.playlist.i];
        this.track = name;
        this.wantTrack = { name, opts: { playlist: this.playlist.list } };
        this.music.src = BASE + 'music/' + name + '.ogg';
        this.music.play().catch(() => {});
    }

    /** Jingle corto encima de la música (sube de nivel, runa). */
    jingle(name) {
        if (!this.unlocked || this.vol.mute || typeof Audio === 'undefined') return;
        const a = new Audio(BASE + 'music/' + name + '.ogg');
        a.volume = Math.max(0, Math.min(1, this.vol.master * this.vol.sfx * 0.8));
        a.play().catch(() => {});
    }

    stopMusic() {
        this.wantTrack = null;
        this.track = null;
        if (this.music) {
            this.music.pause();
            this.music.removeAttribute('src');
        }
    }

    pauseMusic(on) {
        if (!this.music || !this.track) return;
        if (on) this.music.pause();
        else this.music.play().catch(() => {});
    }
}
