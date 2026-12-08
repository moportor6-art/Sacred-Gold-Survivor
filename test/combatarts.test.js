import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
    COMBAT_ARTS,
    MAX_LEVEL,
    MAX_SLOTS,
    caStats,
    levelUpChoices,
    runeTarget
} from '../src/combatarts.js';

const seq = (vals) => {
    let i = 0;
    return () => vals[i++ % vals.length];
};

test('las 11 combat arts del Gladiador tienen icono, animación y datos válidos', () => {
    assert.equal(Object.keys(COMBAT_ARTS).length, 11);
    const sprite = JSON.parse(
        fs.readFileSync('assets/sacred/alta/chars/gladiador-cuero/sprite.json', 'utf8')
    );
    for (const [id, d] of Object.entries(COMBAT_ARTS)) {
        assert.ok(fs.existsSync(`assets/sacred/icons/${id}.webp`), id);
        assert.ok(sprite.anims[d.anim], `${id}: falta la animación ${d.anim}`);
        assert.ok(d.cd > 0 && d.time > 0 && d.hitAt > 0 && d.hitAt < 1, id);
        assert.ok(['target', 'area', 'missile', 'buff'].includes(d.kind), id);
    }
});

test('las runas mejoran la combat art sin pasarse de los límites', () => {
    const a = caStats('golpe_duro', 1);
    const b = caStats('golpe_duro', 5);
    const c = caStats('golpe_duro', 99);
    assert.ok(b.dmg > a.dmg && b.cd < a.cd);
    assert.deepEqual(c, caStats('golpe_duro', MAX_LEVEL));
    assert.ok(c.cd >= COMBAT_ARTS.golpe_duro.cd * 0.6);
});

test('al subir de nivel hay 3 opciones y nunca se pasa de 5 equipadas', () => {
    const full = {};
    for (const id of Object.keys(COMBAT_ARTS).slice(0, MAX_SLOTS)) full[id] = 1;
    for (let k = 0; k < 20; k++) {
        const ch = levelUpChoices(full, seq([0.1, 0.5, 0.9, 0.3]));
        assert.equal(ch.length, 3);
        for (const c of ch) assert.notEqual(c.type, 'learn');
    }
    const maxed = {};
    for (const id of Object.keys(COMBAT_ARTS).slice(0, MAX_SLOTS)) maxed[id] = MAX_LEVEL;
    const ch = levelUpChoices(maxed);
    assert.ok(ch.every((c) => c.type === 'stat'));
});

test('una runa enseña o sube, y no hace nada si todo está al máximo', () => {
    assert.ok(COMBAT_ARTS[runeTarget({})]);
    assert.equal(
        runeTarget({ ataque: 3 }, () => 0.9),
        'ataque'
    );
    const maxed = {};
    for (const id of Object.keys(COMBAT_ARTS).slice(0, MAX_SLOTS)) maxed[id] = MAX_LEVEL;
    assert.equal(runeTarget(maxed), null);
});

import { COMBO_MAX, autoCombo, comboStats, comboable } from '../src/combatarts.js';

test('combos: 2 a 4 partes, sin buffs, con regeneración y bonificación', () => {
    const learned = { ataque: 1, golpe_duro: 2, patada: 1, valor: 1, puno: 1, hojas: 1 };
    const auto = autoCombo(learned);
    assert.ok(auto.length <= COMBO_MAX && auto.length >= 2);
    assert.ok(auto.every(comboable));
    assert.ok(!auto.includes('valor'));
    const s = comboStats(auto, learned);
    assert.ok(s.valid && s.cd > 0 && s.bonus > 1);
    assert.equal(comboStats(['ataque'], learned).valid, false);
    assert.equal(comboStats(['ataque', 'salto'], learned).valid, false); // salto no aprendida
});
