import assert from 'node:assert/strict';
import test from 'node:test';

import { FREE, LAVA, ROCK, World, cellCenter, cellOf } from '../src/world.js';

// arena vacía de 1000×800 con una pared de roca y una poza de lava puestas a mano
function arena() {
    const w = new World({ halfW: 1000, halfH: 800, generate: false });
    for (let k = -3; k <= 3; k++) w.cells.set(`${4 + k},${-4 + k}`, ROCK); // pared vertical en x≈400
    for (const [u, v] of [
        [0, 9],
        [1, 9],
        [0, 10],
        [-1, 9],
        [0, 8],
        [1, 10],
        [-1, 8]
    ])
        w.cells.set(`${u},${v}`, LAVA); // poza en x≈-450, y≈225
    return w;
}

test('rejilla isométrica: celda y centro van y vuelven', () => {
    for (const [u, v] of [
        [0, 0],
        [3, -2],
        [-7, 5]
    ]) {
        const [x, y] = cellCenter(u, v);
        assert.deepEqual(cellOf(x + 10, y - 5), [u, v]);
    }
    const w = arena();
    assert.equal(w.typeAt(400, 0), ROCK);
    assert.equal(w.typeAt(-450, 225), LAVA);
    assert.equal(w.typeAt(0, 0), FREE);
    assert.equal(w.typeAt(5000, 0), ROCK); // fuera de la arena
});

test('filtro 1 y 5: el destino se recorta a los límites y nada sale de la arena', () => {
    const w = arena();
    const d = w.safeDest(0, 0, 0, -5000, { jump: false });
    assert.ok(d && d.cut && d.y >= -800 + w.margin);
    const e = { x: 9999, y: -9999 };
    w.clamp(e);
    assert.ok(Math.abs(e.x) <= 1000 && Math.abs(e.y) <= 800);
});

test('filtro 2: si cae en lava o roca busca el punto libre más cercano en la misma dirección', () => {
    const w = arena();
    const d = w.safeDest(-100, 225, -450, 225, { jump: false, r: 10 });
    assert.ok(d && d.cut);
    assert.equal(w.typeAt(d.x, d.y), FREE);
    assert.ok(d.x < -100 && d.x > -450); // misma dirección, antes de la lava
    assert.ok(Math.abs(d.y - 225) < 1);
});

test('filtro 3: el salto se corta en la roca pero puede sobrevolar la lava', () => {
    const w = arena();
    const wall = w.safeDest(0, 0, 700, 0, { jump: true, r: 10 });
    assert.ok(wall && wall.cut && wall.x < 400);
    const over = w.safeDest(-200, 225, -800, 225, { jump: true, r: 10 });
    assert.ok(over && over.x < -560, 'cae al otro lado de la lava');
    assert.equal(w.typeAt(over.x, over.y), FREE);
});

test('filtro 4: sin destino válido devuelve null (no se gasta la recarga)', () => {
    const w = arena();
    assert.equal(w.safeDest(370 - 40, 0, 700, 0, { jump: true, r: 10, minDist: 40 }), null);
    assert.equal(w.safeDest(0, 0, 0, 0), null);
});

test('andar desliza contra la roca y nunca entra en ella', () => {
    const w = arena();
    const e = { x: 300, y: 10 };
    for (let i = 0; i < 100; i++) w.move(e, 5, 3, 10);
    assert.equal(w.typeAt(e.x, e.y), FREE);
    assert.ok(e.x < 400);
});

test('la arena generada deja libre el centro y tiene rocas y lava', () => {
    const w = new World({ seed: 7 });
    assert.ok(w.free(0, 0, 30));
    const types = new Set(w.cells.values());
    assert.ok(types.has(ROCK) && types.has(LAVA));
});
