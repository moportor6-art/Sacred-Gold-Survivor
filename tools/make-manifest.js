// Genera update/manifest.json: versión, versión nativa y huella (sha1) de cada
// archivo del juego. El actualizador compara este manifiesto con el instalado
// y descarga solo lo que cambió.
//   node tools/make-manifest.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const ITEMS = ['index.html', 'styles.css', 'manifest.json', 'src', 'assets', 'resources'];

const files = {};
function walk(rel) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    const st = fs.statSync(full);
    if (st.isDirectory()) {
        for (const f of fs.readdirSync(full).sort()) walk(path.posix.join(rel, f));
        return;
    }
    const data = fs.readFileSync(full);
    // [sha1, tamaño, sha256] — el sha256 lo usa el descargador nativo de Android
    files[rel] = [
        crypto.createHash('sha1').update(data).digest('hex'),
        data.length,
        crypto.createHash('sha256').update(data).digest('hex')
    ];
}
ITEMS.forEach(walk);

const notesFile = path.join(root, 'update', 'notes.txt');
const notes = fs.existsSync(notesFile)
    ? fs.readFileSync(notesFile, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
    : [];

const manifest = {
    version: pkg.version,
    label: pkg.versionLabel || pkg.version,
    native: pkg.nativeVersion || 1,
    ref: 'v' + pkg.version,
    date: new Date().toISOString().slice(0, 10),
    notes,
    files
};
fs.mkdirSync(path.join(root, 'update'), { recursive: true });
fs.writeFileSync(path.join(root, 'update', 'manifest.json'), JSON.stringify(manifest));
const total = Object.values(files).reduce((a, f) => a + f[1], 0);
console.log(`manifest ${pkg.version}: ${Object.keys(files).length} archivos, ${(total / 1048576).toFixed(1)} MB`);
