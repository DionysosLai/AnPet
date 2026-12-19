const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runStartup, requiredTasks } = require('../assets/scripts/Startup.ts');
const { Rules } = require('../assets/scripts/Rules.ts');

test('本地版不下载，进度为递增整数，首屏准备完成才能显示 100%', async () => {
  const state = Rules.initial(0);
  const seen = [];
  let ready = false;
  assert.deepEqual(requiredTasks(state, {}), []);
  await runStartup([
    async progress => {
      for (const fraction of [0, 1 / 3, 1 / 3, 1 / 4, NaN, 2 / 3, 1]) await progress(fraction);
    },
    async progress => {
      await progress(1);
      ready = true;
    },
  ], async percent => {
    if (percent === 100) assert.ok(ready);
    seen.push(percent);
  });
  assert.deepEqual(seen, [0, 16, 33, 50, 100]);
});

test('按存档选取下载任务，失败不进游戏，重试从零开始', async () => {
  const state = { ...Rules.initial(0), phase: 'egg', species: 'duck' };
  const sequence = [];
  const seen = [];
  let unavailable = true;
  const sources = {
    subpackage: s => () => sequence.push(s.phase),
    remote: s => async progress => {
      sequence.push(s.species);
      await progress(0.5);
      if (unavailable) throw new Error('中断');
    },
  };
  const run = () => runStartup([
    ...requiredTasks(state, sources),
    () => sequence.push('ready'),
  ], async percent => seen.push(percent));
  await assert.rejects(run(), /中断/);
  assert.deepEqual(seen, [0, 33, 50]);
  unavailable = false;
  await run();
  assert.deepEqual(seen, [0, 33, 50, 0, 33, 50, 66, 100]);
  assert.deepEqual(sequence, ['egg', 'duck', 'egg', 'duck', 'ready']);
});
