// Copia el juego (HTML/CSS/JS + assets) a www/, que usan Electron y Capacitor.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
const items = ['index.html', 'styles.css', 'manifest.json', 'src', 'assets', 'resources', 'update'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const it of items) {
    const src = path.join(root, it);
    if (!fs.existsSync(src)) continue;
    fs.cpSync(src, path.join(out, it), { recursive: true });
}
console.log('www/ listo');
