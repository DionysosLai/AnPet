const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { pathToFileURL } = require('node:url');
const { Rules } = require('../assets/scripts/Rules.ts');

// 每次重启重新加载真实的 LocalSave.ts，只模拟 Cocos 环境和本机存储。
const entry = pathToFileURL(require.resolve('../assets/scripts/LocalSave.ts'));
const cc = 'data:text/javascript,export const sys = {}';
let boot = 0;
async function restart(storage, debug = false) {
  (await import(cc)).sys.localStorage = storage;
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === 'cc') return next(cc, context);
      if (id === 'cc/env') return next(`data:text/javascript,export const WECHAT=true, DEBUG=${debug}`, context);
      return { ...next(id === './Rules' ? './Rules.ts' : id, context), format: 'module-typescript' };
    },
  });
  try {
    return await import(`${entry}?boot=${++boot}`);
  } finally {
    hook.deregister();
  }
}

function memory() {
  const slots = new Map();
  return { getItem: key => slots.get(key) ?? null, setItem: (key, value) => slots.set(key, value) };
}

test('微信开发包快进后重开，非调试包仍保留原来的家长钥匙、余额和孵蛋进度', async () => {
  const storage = memory();
  const normal = await restart(storage);
  const state = Rules.initial(new Date(2026, 11, 19, 20).getTime());
  for (const [action, value] of [['setup', 15], ['choose', 'duck'], ['name', '团团'], ['buy', 2]]) {
    assert.equal(Rules.act(state, action, value), '');
  }
  const access = normal.makeAccess('0917');
  assert.equal(normal.save(state, access), true);
  const dev = await restart(storage, true);
  assert.equal(dev.load(), null);
  assert.equal(Rules.act(state, 'skip', 1), '');
  assert.equal(dev.save(state, dev.makeAccess('1526')), true);
  const saved = (await restart(storage)).load();
  assert.equal(saved.state.name, '团团');
  assert.equal(saved.state.coins, 13);
  assert.equal(saved.state.offset, 0);
  assert.equal(saved.state.warmedMs, 0);
  assert.deepEqual(normal.makeAccess('0917', saved.access.salt), saved.access);
  assert.notEqual(normal.makeAccess('8999', saved.access.salt).check, saved.access.check);
  assert.deepEqual((await restart(storage, true)).load().state, state);
});

test('跨夜备餐在清醒时消耗，保存后再次重开不会重复结算', async () => {
  const storage = memory();
  const normal = await restart(storage);
  const { wake, sleep, hungerHours } = Rules.config;
  const start = new Date(2026, 11, 19, sleep - 1).getTime();
  const state = { ...Rules.initial(start), phase: 'pet', meals: 2 };
  assert.equal(normal.save(state, normal.makeAccess('1234')), true);
  const resumed = await restart(storage);
  const saved = resumed.load();
  const end = new Date(2026, 11, 20, wake + hungerHours - 1).getTime();
  Rules.advance(saved.state, end);
  assert.equal(saved.state.meals, 1);
  assert.equal(saved.state.mealsEaten, 1);
  assert.equal(saved.state.growthMs, end - start);
  assert.equal(resumed.save(saved.state, saved.access), true);
  const again = (await restart(storage)).load();
  Rules.advance(again.state, end);
  assert.deepEqual(again, saved);
});

test('区分空存档和读取失败，损坏的存档可以原样重试', async () => {
  const storage = memory();
  const normal = await restart(storage);
  const state = { ...Rules.initial(0), phase: 'pet' };
  const access = normal.makeAccess('1234');
  assert.equal(normal.load(), null);
  for (const value of ['', '{', JSON.stringify({ state }), JSON.stringify({ state: { ...state, last: null }, access })]) {
    storage.getItem = () => value;
    assert.throws(() => normal.load());
  }
  storage.getItem = storage.setItem = () => { throw new Error('存储不可用'); };
  assert.throws(() => normal.load(), /存储不可用/);
  storage.getItem = () => JSON.stringify({ state, access });
  assert.deepEqual(normal.load(), { state, access });
  assert.equal(normal.save(state, access), false);
});
