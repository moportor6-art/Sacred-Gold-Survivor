import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dirIndex } from '../src/sprites.js';

test('dirIndex: 0 = Sur y en sentido horario (como el D2)', () => {
    assert.equal(dirIndex(0, 1, 16), 0); // abajo
    assert.equal(dirIndex(-1, 0, 16), 4); // izquierda (Oeste)
    assert.equal(dirIndex(0, -1, 16), 8); // arriba (Norte)
    assert.equal(dirIndex(1, 0, 16), 12); // derecha (Este)
    assert.equal(dirIndex(0, 0, 16), 0);
});

test('todos los sprites del índice existen y sus frames apuntan a hojas reales', () => {
    for (const q of ['alta', 'ultra']) {
        const root = path.join('assets', 'sacred', q);
        const index = JSON.parse(fs.readFileSync(path.join(root, 'index.json'), 'utf8'));
        for (const [kind, ids] of Object.entries(index)) {
            for (const id of ids) {
                const dir = path.join(root, kind, id);
                const sp = JSON.parse(fs.readFileSync(path.join(dir, 'sprite.json'), 'utf8'));
                for (const mode of ['nu', 'rn', 'a1', 'gh', 'dt']) {
                    const a = sp.anims[mode];
                    assert.ok(a, `${q}/${id} sin ${mode}`);
                    assert.equal(a.dirs, 16);
                    for (const s of a.sheets) assert.ok(fs.existsSync(path.join(dir, s)), s);
                    for (const row of a.frames) {
                        assert.equal(row.length, a.n);
                        for (const f of row) if (f) assert.ok(f[0] < a.sheets.length);
                    }
                }
            }
        }
    }
});
