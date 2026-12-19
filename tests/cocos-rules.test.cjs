// 使用 Node.js 24 的内置 TypeScript 支持，不启动 Creator，也不读取模拟器存档。
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../rules.js');
require('../motion.js');
const { Rules: htmlRules, Motion: htmlMotion } = globalThis;
const { Rules } = require('../cocos/assets/scripts/Rules.ts');
const { Motion } = require('../cocos/assets/scripts/Motion.ts');

test('Cocos 和 HTML 的默认养成配置、设施坐标及动作参数相同', () => {
  assert.deepEqual(Rules.config, htmlRules.config);
  assert.deepEqual(Motion.map, htmlMotion.map);
  assert.deepEqual(Motion.cfg, htmlMotion.cfg);
});

for (const species of ['chick', 'duck']) {
  test(`两端养成逐步比对（${species}），检查余额、离线结算、存档和需求`, (t) => {
    t.mock.method(Math, 'random', () => 0.77);
    const start = new Date(2026, 11, 18, 7).getTime();
    const a = htmlRules.initial(start);
    const b = Rules.initial(start);
    assert.deepEqual(b, a);
    const steps = [
      ['setup', -1],
      ['setup', 1],
      ['grant', 11],
      ['choose', 'chick'],
      ['back'],
      ['choose', species],
      ['name', '  '],
      ['name', '小圆'],
      ['buy', 1],
      ['advance', 20],
      ['hatch'],
      ['buy', 11],
      ['advance', 70],
      ['night'],
      ['hatch'],
      ['cover'],
      ['wash'],
      ['day'],
      ['feed'],
      ['feed'],
      ['feed'],
      ['advance', 10],
      ['advance', 3],
      ['advance', 14],
      ['feed'],
      ['wash'],
      ['skip', 3],
      ['stage', 1],
      ['hungry'],
      ['dirty'],
      ['lonely'],
      ['pet'],
      ['sick'],
      ['feed'],
      ['wash'],
      ['night'],
      ['skip', 9],
      ['clock'],
      ['stage', 2],
    ];
    for (const [action, value] of steps) {
      if (action === 'advance') {
        const end = a.last + value * 3600000;
        htmlRules.advance(a, end);
        Rules.advance(b, end);
      } else {
        assert.equal(Rules.act(b, action, value), htmlRules.act(a, action, value), action);
      }
      assert.deepEqual(b, a, action);
      assert.deepEqual(Rules.info(b), htmlRules.info(a), action);
    }
  });

  test(`两端逐帧比对（${species}），检查移动、追逐、进餐、跳入浴盆、睡眠和迎接`, (t) => {
    t.mock.method(Math, 'random', () => 0.41);
    const a = htmlMotion.create(),
      b = Motion.create();
    const s = { species };
    const i = { health: 'healthy', size: 1, mealsEaten: 0, hungry: false, night: false, covered: false };
    const step = (frames, mode = '') => {
      for (let n = 0; n < frames; n++) {
        const dt = 1 / (n % 2 ? 30 : 60);
        assert.deepEqual(b.update(dt, s, i, mode), a.update(dt, s, i, mode), mode);
        assert.equal(b.inBath, a.inBath);
      }
    };
    step(150);
    assert.deepEqual(b.go(Motion.map.pond), a.go(htmlMotion.map.pond));
    step(240, 'feed');
    a.touch();
    b.touch();
    step(50, 'petting');
    a.chase({ x: -5, z: 3 });
    b.chase({ x: -5, z: 3 });
    step(30);
    a.release();
    b.release();
    i.hungry = true;
    step(240);
    i.hungry = false;
    i.mealsEaten++;
    step(120);
    step(200, 'bath');
    assert.equal(b.inBath, true);
    step(50);
    i.night = true;
    step(5);
    i.covered = true;
    step(5);
    i.night = false;
    i.health = 'weak';
    step(50);
    i.health = 'healthy';
    a.welcome(i);
    b.welcome(i);
    step(700);
  });
}
