const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../motion.js');
const { map, create, cfg, depth, dist, destination, route } = globalThis.Motion;
const status = { night: false, health: 'healthy', size: 1, mealsEaten: 0, hungry: false };

test('从小院各处都能到达食盆和浴盆，小鸡的每段路线都在池外', () => {
  for (const duck of [true, false]) {
    for (let x = -7; x <= 7; x += 0.5)
      for (let z = -3.5; z <= 3.5; z += 0.5) {
        const from = destination({ x, z }, duck);
        for (const target of [map.feeding, map.tubStep]) {
          let a = from;
          const path = route(from, target, duck);
          assert.ok(path.length, JSON.stringify({ from, target, duck }));
          for (const b of path) {
            for (let n = 0; n <= 20; n++) {
              const p = { x: a.x + ((b.x - a.x) * n) / 20, z: a.z + ((b.z - a.z) * n) / 20 };
              if (!duck) assert.ok(depth(p) < 0);
              assert.ok(dist(p, map.tub) >= 1);
              assert.ok(dist(p, map.bowl) >= 0.78);
            }
            a = b;
          }
          assert.deepEqual(a, target);
        }
      }
  }
});
test('点击同一个池心，小鸭游泳、小鸡在岸边水洼停下，备餐不召回', () => {
  for (const species of ['chick', 'duck']) {
    const actor = create(),
      step = () => actor.update(1 / 60, { species }, status, 'feed');
    step();
    const target = actor.go(map.pond);
    assert.deepEqual(target, species === 'duck' ? { x: map.pond.x, z: map.pond.z } : map.bank);
    let p;
    for (let n = 0; n < 300; n++) {
      p = step();
      if (dist(p, target) < 0.001) break;
    }
    assert.ok(dist(p, target) < 0.001);
    assert.equal(p.action === 'swim', species === 'duck');
    assert.equal(step().x, p.x);
  }
});
test('洗澡走到盆边再跳入，中途退出或结束都不会困在浴盆', () => {
  for (const seconds of [0.4, 2.7, 8]) {
    const actor = create();
    const step = (mode) => actor.update(0.05, { species: 'chick' }, status, mode);
    for (let t = 0; t < seconds; t += 0.05) step('bath');
    if (seconds === 8) assert.ok(actor.inBath);
    for (let t = 0; t < cfg.jump + 0.1; t += 0.05) step('');
    assert.equal(actor.inBath, false);
    assert.ok(dist(step(''), map.tub) > 1);
    const target = actor.go({ x: 0, z: 0 });
    for (let t = 0; t < 5; t += 0.05) if (dist(step(''), target) < 0.001) break;
    assert.ok(dist(step(''), target) < 0.001);
  }
});
test('夜间摸头不离窝，醒来追逐，松手停止追逐', () => {
  const actor = create(),
    pet = { species: 'duck' };
  const step = (night) => actor.update(0.1, pet, { ...status, night }, '');
  step(true);
  actor.touch();
  const sleeping = step(true);
  assert.equal(sleeping.action, 'sleepPet');
  assert.equal(dist(sleeping, map.nest), 0);
  step(false);
  actor.chase({ x: 2, z: 2 });
  const run = step(false);
  assert.equal(run.action, 'run');
  actor.release();
  assert.notEqual(step(false).action, 'run');
});
