const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../rules.js');
const { config, initial, act, advance, info } = globalThis.Rules;

const HOUR = 3600000;
const start = (hour) => new Date(2026, 11, 17, hour).getTime();
const ok = (s, name, value) => assert.equal(act(s, name, value), '', name);
const wait = (s, hours) => advance(s, s.last + hours * HOUR);
const clone = (s) => JSON.parse(JSON.stringify(s));

function egg(hour = config.wake, species = 'duck') {
  const s = initial(start(hour));
  ok(s, 'setup', info(s).fullCost);
  ok(s, 'choose', species);
  ok(s, 'name', '团团');
  return s;
}

function pet(hour, species) {
  const s = egg(hour, species);
  ok(s, 'buy', info(s).cost);
  wait(s, info(s).total);
  ok(s, 'hatch');
  return s;
}

test('发币与选蛋校验，重复操作或输入无效时不改变进度和余额', () => {
  const s = initial(start(7));
  for (const amount of [0, -1, 1.5, NaN, '10', config.maxGrant + 1]) {
    assert.ok(act(s, 'setup', amount));
    assert.equal(s.phase, 'setup');
  }
  ok(s, 'setup', 2);
  assert.ok(act(s, 'setup', 2));
  ok(s, 'choose', 'chick');
  ok(s, 'back');
  ok(s, 'choose', 'duck');
  assert.ok(act(s, 'name', '   '));
  assert.ok(act(s, 'name', '鸭'.repeat(config.maxName + 1)));
  ok(s, 'name', '  毛毛  ');
  assert.equal(s.name, '毛毛');
  assert.equal(s.species, 'duck');
  assert.ok(act(s, 'back'));
  assert.ok(act(s, 'buy', 3));
  assert.ok(act(s, 'hatch'));
  assert.equal(s.coins, 2);
  ok(s, 'grant', info(s).cost - s.coins);
  ok(s, 'buy', info(s).cost);
  assert.ok(act(s, 'buy', 1));
  assert.equal(s.coins, 0);
});

test('改变保温兑换比例和物种时长，界面费用与实际扣币、余量一致', (t) => {
  const defaults = structuredClone(config);
  t.after(() => Object.assign(config, defaults));
  config.hoursPerCoin = 5;
  config.incubationHours.duck = 71;
  const s = egg();
  assert.equal(info(s).fullCost, 15);
  assert.equal(info(egg(7, 'chick')).total, defaults.incubationHours.chick);
  ok(s, 'buy', 2);
  wait(s, 34);
  assert.equal(info(s).warmed, 10);
  assert.equal(info(s).credit, 0);
  assert.equal(s.coins, 13);
  ok(s, 'buy', 1);
  wait(s, 2);
  assert.equal(info(s).warmed, 12);
  assert.equal(info(s).credit, 3);
  assert.equal(info(s).cost, 12);
  ok(s, 'buy', 12);
  assert.equal(info(s).credit, 59);
  assert.equal(s.coins, 0);
  wait(s, 59);
  assert.equal(info(s).ready, true);
});

test('孵化完成后跨夜等点击，破壳后才开始成长和饥饿', () => {
  const s = egg(15, 'chick');
  ok(s, 'buy', info(s).fullCost);
  wait(s, 70);
  assert.equal(info(s).ready, false);
  wait(s, 8);
  assert.equal(info(s).night, true);
  assert.equal(s.phase, 'egg');
  assert.equal(info(s).warmed, 72);
  ok(s, 'hatch');
  assert.equal(info(s).growth, 0);
  wait(s, 10);
  assert.equal(info(s).growth, 10);
  assert.equal(info(s).nextMeal, config.hungerHours);
  assert.equal(info(s).night, false);
});

test('离线自动进餐与备餐不足，刷新、回拨后不重复消费', () => {
  const s = pet();
  ok(s, 'feed');
  const low = clone(s);
  ok(s, 'feed');
  assert.ok(act(s, 'feed'));
  wait(s, 10);
  assert.equal(s.mealsEaten, 2);
  assert.equal(s.meals, 0);
  assert.equal(info(s).nextMeal, 2);
  const reloaded = clone(s);
  advance(reloaded, s.last - HOUR);
  advance(reloaded, s.last);
  assert.deepEqual(reloaded, s);
  wait(low, 10);
  assert.equal(low.mealsEaten, 1);
  assert.equal(info(low).hungry, true);
  ok(low, 'feed');
  assert.equal(low.mealsEaten, 2);
  assert.equal(low.meals, 0);
  assert.equal(info(low).hungry, false);
});

test('夜间回应抚摸和盖被，饿了会等到天亮再吃备餐', () => {
  const s = pet(20);
  wait(s, 1);
  ok(s, 'cover');
  ok(s, 'pet');
  assert.ok(act(s, 'wash'));
  assert.equal(info(s).covered, true);
  assert.equal(info(s).night, true);
  const waiting = clone(s);
  ok(waiting, 'hungry');
  ok(waiting, 'feed');
  assert.equal(waiting.meals, 1);
  wait(waiting, 10);
  assert.equal(waiting.mealsEaten, 1);
  wait(s, 10);
  assert.equal(info(s).covered, false);
  assert.equal(info(s).nextMeal, 3);
  wait(s, 3);
  assert.equal(info(s).hungry, true);
});

test('夜间不累计脏污恶化，虚弱时成长减速，处理完全部需求后恢复', () => {
  const s = pet(18);
  ok(s, 'dirty');
  wait(s, 13);
  assert.equal(info(s).dirty, true);
  assert.equal(info(s).health, 'healthy');
  wait(s, 1);
  assert.equal(info(s).health, 'weak');
  assert.equal(info(s).hungry, true);
  wait(s, 1);
  assert.equal(info(s).growth, 14 + config.weakRate);
  ok(s, 'wash');
  assert.equal(info(s).health, 'weak');
  ok(s, 'feed');
  assert.equal(info(s).health, 'healthy');
});

test('长期挨饿能致病，零币休养跨夜可康复，恢复后继续成长', () => {
  const s = pet();
  assert.equal(s.coins, 0);
  wait(s, 13);
  assert.equal(info(s).health, 'sick');
  const growth = info(s).growth;
  assert.equal(growth, 7 + 5 * config.weakRate);
  ok(s, 'feed');
  assert.equal(info(s).health, 'sick');
  ok(s, 'wash');
  assert.equal(info(s).health, 'resting');
  wait(s, 2);
  assert.equal(info(s).restLeft, 1);
  wait(s, 2);
  assert.equal(info(s).health, 'healthy');
  assert.equal(info(s).growth, growth + 1);
  assert.equal(s.coins, 0);
});

test('寂寞不致病，陪伴恢复心情。改变作息、餐量和卫生时限后按配置生效', (t) => {
  const defaults = structuredClone(config);
  t.after(() => Object.assign(config, defaults));
  Object.assign(config, {
    wake: 8,
    sleep: 20,
    capacity: 1,
    hungerHours: 10,
    dirtyHours: 1,
    dirtyWeak: 1,
    dirtySick: 2,
    lonelyHours: 0.5,
  });
  const s = pet(7);
  assert.equal(info(s).night, true);
  ok(s, 'feed');
  assert.ok(act(s, 'feed'));
  wait(s, 1.5);
  assert.equal(info(s).lonely, true);
  assert.equal(info(s).health, 'healthy');
  ok(s, 'pet');
  assert.equal(info(s).lonely, false);
  wait(s, 2.5);
  assert.equal(info(s).health, 'sick');
  assert.equal(info(s).nextMeal, 7);
  assert.equal(info(s).dirty, true);
});

test('调试改钟不改变进度，快进按离线更新；成长变大及跨阶段重载时保留花纹', () => {
  const s = egg();
  ok(s, 'ready');
  ok(s, 'hatch');
  const mark = s.mark;
  assert.ok(mark >= 0 && mark < config.marks);
  ok(s, 'night');
  assert.equal(info(s).growth, 0);
  ok(s, 'skip', 1);
  assert.equal(info(s).growth, 1);
  assert.ok(info(s).size > config.sizes[0]);
  ok(s, 'day');
  assert.equal(info(s).nextMeal, config.hungerHours);
  ok(s, 'clock');
  assert.equal(info(s).debug, false);
  for (const stage of [1, 2, 0]) {
    ok(s, 'stage', stage);
    assert.equal(info(s).stage, stage);
    assert.equal(info(s).size, config.sizes[stage]);
    assert.equal(clone(s).mark, mark);
  }
  ok(s, 'sick');
  assert.equal(info(s).dirty && info(s).hungry, true);
  ok(s, 'wash');
  ok(s, 'feed');
  ok(s, 'skip', config.restHours);
  assert.equal(info(s).health, 'healthy');
});

test('正常照顾至成年，按有效成长时间连续跨阶段', () => {
  const s = pet();
  for (let h = 1; h <= config.adultDays * 24; h++) {
    wait(s, 1);
    const view = info(s);
    if (view.hungry && !view.night) ok(s, 'feed');
    if (view.dirty && !view.night) ok(s, 'wash');
    assert.equal(view.health, 'healthy');
    assert.equal(view.stage, h < config.growDays * 24 ? 0 : h < config.adultDays * 24 ? 1 : 2);
  }
  assert.equal(info(s).size, config.sizes[2]);
});

test('一次离线结算和不等间隔的多次结算相同', () => {
  const s = pet();
  ok(s, 'feed');
  ok(s, 'feed');
  const offline = clone(s);
  wait(offline, 24 * 3);
  for (const dt of [22003, 4400765, 87001000, 1234]) advance(s, s.last + dt);
  advance(s, offline.last);
  assert.deepEqual(s, offline);
});
