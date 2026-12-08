// Envoltorio de Windows (Electron). Sirve el juego por un protocolo propio
// "app://" (fetch y módulos ES sin servidor). Si el actualizador descargó
// archivos nuevos, se sirven desde la carpeta de datos (live/) antes que los
// originales del EXE.
const { app, BrowserWindow, protocol, net, Menu, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const crypto = require('crypto');

protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

const ROOT = path.join(__dirname, '..', 'www');
let LIVE = null;
let STAGING = null;

function readVersion(dir) {
    try {
        return JSON.parse(fs.readFileSync(path.join(dir, 'update', 'manifest.json'), 'utf8')).version;
    } catch {
        return null;
    }
}

function cmpVer(a, b) {
    const pa = String(a).split('.').map(Number);
    const pb = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d) return d;
    }
    return 0;
}

/** Ruta segura dentro de una carpeta (sin "..") */
function safeJoin(base, rel) {
    const full = path.normalize(path.join(base, rel));
    if (!full.startsWith(base)) throw new Error('ruta no válida');
    return full;
}

function setupLive() {
    LIVE = path.join(app.getPath('userData'), 'live');
    STAGING = path.join(app.getPath('userData'), 'live-staging');
    // Si el EXE es más nuevo que lo descargado, se descarta lo descargado.
    const lv = readVersion(LIVE);
    const bv = readVersion(ROOT);
    if (lv && bv && cmpVer(lv, bv) <= 0) fs.rmSync(LIVE, { recursive: true, force: true });
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 800,
        minHeight: 500,
        backgroundColor: '#000000',
        title: 'Sacred Gold Survivor',
        icon: path.join(__dirname, '..', 'resources', 'icon.ico'),
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });
    win.loadURL('app://game/index.html');
    // F11 = pantalla completa
    win.webContents.on('before-input-event', (e, input) => {
        if (input.type === 'keyDown' && input.key === 'F11') {
            win.setFullScreen(!win.isFullScreen());
            e.preventDefault();
        }
    });
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    setupLive();
    protocol.handle('app', (req) => {
        const url = new URL(req.url);
        const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
        let file;
        try {
            const live = safeJoin(LIVE, rel);
            file = fs.existsSync(live) ? live : safeJoin(ROOT, rel);
        } catch {
            return new Response('forbidden', { status: 403 });
        }
        return net.fetch(pathToFileURL(file).toString());
    });

    // --- actualizador ---
    ipcMain.handle('live-write', (_e, rel, buf) => {
        const dst = safeJoin(STAGING, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, Buffer.from(buf));
        return true;
    });
    ipcMain.handle('live-commit', (_e, version, manifestBuf) => {
        // mueve lo descargado a live/ y escribe el manifiesto al final
        const walk = (dir) => {
            if (!fs.existsSync(dir)) return;
            for (const f of fs.readdirSync(dir)) {
                const full = path.join(dir, f);
                if (fs.statSync(full).isDirectory()) walk(full);
                else {
                    const rel = path.relative(STAGING, full);
                    const dst = safeJoin(LIVE, rel);
                    fs.mkdirSync(path.dirname(dst), { recursive: true });
                    fs.copyFileSync(full, dst);
                }
            }
        };
        walk(STAGING);
        fs.rmSync(STAGING, { recursive: true, force: true });
        const mf = safeJoin(LIVE, 'update/manifest.json');
        fs.mkdirSync(path.dirname(mf), { recursive: true });
        fs.writeFileSync(mf, Buffer.from(manifestBuf));
        return version;
    });
    // Descarga rápida: el proceso principal baja varios archivos a la vez
    // (8 en paralelo), comprueba su huella y avisa del progreso.
    ipcMain.handle('live-update', async (e, job) => {
        const { files, bases, version, manifest } = job;
        fs.rmSync(STAGING, { recursive: true, force: true });
        const total = files.reduce((a, f) => a + (f.size || 0), 0);
        let bytes = 0;
        let done = 0;
        let next = 0;
        const send = (name) => {
            if (!e.sender.isDestroyed()) e.sender.send('live-progress', { done, count: files.length, bytes, total, name });
        };
        const get = async (f) => {
            const enc = f.path.split('/').map(encodeURIComponent).join('/');
            let lastErr = null;
            for (let attempt = 0; attempt < 3; attempt++) {
                for (const base of bases) {
                    try {
                        const r = await net.fetch(`${base}/${enc}`, { cache: 'no-store' });
                        if (!r.ok) throw new Error(`${r.status} ${f.path}`);
                        const buf = Buffer.from(await r.arrayBuffer());
                        const h = crypto.createHash('sha1').update(buf).digest('hex');
                        if (f.sha1 && h !== f.sha1) throw new Error('huella distinta ' + f.path);
                        return buf;
                    } catch (err) {
                        lastErr = err;
                    }
                }
            }
            throw lastErr;
        };
        const worker = async () => {
            while (next < files.length) {
                const f = files[next++];
                const buf = await get(f);
                const dst = safeJoin(STAGING, f.path);
                fs.mkdirSync(path.dirname(dst), { recursive: true });
                fs.writeFileSync(dst, buf);
                bytes += buf.length;
                done++;
                send(f.path);
            }
        };
        await Promise.all(Array.from({ length: Math.min(8, files.length || 1) }, worker));
        // pasar a live/ (renombrar es instantáneo; si falla, copiar)
        const walk = (dir) => {
            if (!fs.existsSync(dir)) return;
            for (const n of fs.readdirSync(dir)) {
                const full = path.join(dir, n);
                if (fs.statSync(full).isDirectory()) walk(full);
                else {
                    const dst = safeJoin(LIVE, path.relative(STAGING, full));
                    fs.mkdirSync(path.dirname(dst), { recursive: true });
                    try {
                        fs.renameSync(full, dst);
                    } catch {
                        fs.copyFileSync(full, dst);
                    }
                }
            }
        };
        walk(STAGING);
        fs.rmSync(STAGING, { recursive: true, force: true });
        const mf = safeJoin(LIVE, 'update/manifest.json');
        fs.mkdirSync(path.dirname(mf), { recursive: true });
        fs.writeFileSync(mf, Buffer.from(manifest));
        return version;
    });
    ipcMain.handle('open-external', (_e, url) => {
        if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url);
        return true;
    });

    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => app.quit());
