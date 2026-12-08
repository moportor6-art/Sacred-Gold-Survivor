import test from 'node:test';
import assert from 'node:assert/strict';
import { MONSTERS, WAVES, levelBonus, monsterScale, pickWeighted, waveAt } from '../src/data.js';
import { xpToNext } from '../src/config.js';

test('las oleadas van en orden y solo usan monstruos existentes', () => {
    for (let i = 1; i < WAVES.length; i++) assert.ok(WAVES[i].from > WAVES[i - 1].from);
    for (const w of WAVES) {
        for (const id of Object.keys(w.mix)) assert.ok(MONSTERS[id], id);
        for (const id of Object.keys(w.elite || {})) assert.ok(MONSTERS[id], id);
    }
});

test('waveAt elige el tramo vigente', () => {
    assert.equal(waveAt(0), WAVES[0]);
    assert.equal(waveAt(59.9), WAVES[0]);
    assert.equal(waveAt(60), WAVES[1]);
    assert.equal(waveAt(99999), WAVES[WAVES.length - 1]);
});

test('pickWeighted respeta los pesos y los extremos', () => {
    const mix = { a: 1, b: 3 };
    assert.equal(pickWeighted(mix, 0), 'a');
    assert.equal(pickWeighted(mix, 0.24), 'a');
    assert.equal(pickWeighted(mix, 0.26), 'b');
    assert.equal(pickWeighted(mix, 0.999), 'b');
});

test('la experiencia y las mejoras crecen con el nivel', () => {
    for (let l = 1; l < 50; l++) {
        assert.ok(xpToNext(l + 1) > xpToNext(l));
        const a = levelBonus(l);
        const b = levelBonus(l + 1);
        assert.ok(b.maxHp > a.maxHp && b.damage > a.damage && b.attackRange >= a.attackRange);
    }
    assert.ok(monsterScale(600) > monsterScale(0));
});
