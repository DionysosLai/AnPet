const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cardPosition, coinAmount, hitsGrain, hudLayout } = require('../assets/scripts/HudLayout.ts');
const { Rules } = require('../assets/scripts/Rules.ts');

// 与 Hud.top、Hud.card、Hud.tile 的实际按钮宽高对应。安全区用 Cocos 设计像素，胶囊用微信逻辑像素。
const full = { x: 0, y: 0, width: 1280, height: 720 };
const menu = { left: 538, bottom: 48, windowWidth: 640, windowHeight: 360 };

test('横屏胶囊换算到 HUD 坐标，开发版两按钮互不遮挡，非调试版钱包收回空位', () => {
  const dev = hudLayout(1280, 720, 1, full, menu, true);
  const normal = hudLayout(1280, 720, 1, full, menu, false);
  assert.equal(dev.menuLeft, 1076);
  assert.equal(dev.menuBottom, 96);
  assert.ok(dev.walletX + 78 < dev.debugX - 33);
  assert.ok(dev.debugX + 33 < dev.menuLeft);
  assert.equal(normal.walletX + 78, dev.debugX + 33);
  assert.equal(normal.walletY, normal.topY);
  const browser = hudLayout(1280, 720, 1, full, undefined, false);
  assert.ok(browser.walletX > normal.walletX);
});

test('微信暂未返回胶囊、返回零尺寸或旧方向数据时，仍留出右上角', () => {
  for (const invalid of [null, { ...menu, left: 0, bottom: 0 }, { ...menu, left: 290 }]) {
    const layout = hudLayout(1280, 720, 1, full, invalid, true);
    assert.ok(layout.debugX + 33 < 1076);
    assert.ok(layout.walletX - 78 > 474);
  }
});

test('超宽屏刘海换边时左右安全区独立，饲料图标与拖动起点同步移动', () => {
  const safe = { x: 100, y: 42, width: 1460, height: 678 };
  const left = hudLayout(1560, 720, 1, safe, undefined, false);
  const right = hudLayout(1560, 720, 1, { ...safe, x: 0 }, undefined, false);
  assert.ok(66 + left.left - 67 / 2 > 100);
  assert.equal(right.left, 0);
  assert.ok(right.walletX + 78 < 1460);
  assert.ok(right.tileX + 60 < 1460);
  assert.ok(right.tileY + 60 < 720 - safe.y);
  assert.ok(hitsGrain(right, right.tileX, right.tileY));
  assert.ok(hitsGrain(right, right.tileX + 53, right.tileY - 53));
  assert.ok(!hitsGrain(right, left.tileX, left.tileY));
  assert.ok(!hitsGrain(right, right.tileX - 126, right.tileY));
  assert.ok(!hitsGrain(right, right.tileX, right.tileY + 61));
});

test('缩放后的平板横屏，详情卡与关闭按钮在安全区内并避开胶囊', () => {
  const scale = 960 / 1240;
  const tablet = hudLayout(1240, 930, scale, { x: 0, y: 0, width: 912, height: 720 },
    { left: 880, bottom: 72, windowWidth: 1024, windowHeight: 768 }, false);
  const card = cardPosition(tablet, 1240 * 0.735, 465, 510, 546);
  assert.ok((card.x + card.closeX + 31) * scale < 912);
  assert.ok(465 + card.closeY - 31 > tablet.menuBottom);
  const phone = hudLayout(1280, 720, 1, full, { ...menu, bottom: 65 }, false);
  const detail = cardPosition(phone, 1280 * 0.735, 360, 510, 546);
  assert.ok(360 + detail.closeY - 31 > phone.menuBottom);
});

test('窄横屏的调试栏换行，避开名字、模拟时间和胶囊', () => {
  const layout = hudLayout(1100, 1100, 720 / 1100, { x: 0, y: 0, width: 720, height: 720 },
    { left: 225, bottom: 60, windowWidth: 360, windowHeight: 360 }, true);
  assert.ok(layout.walletY - 32 > layout.topY + 32);
  assert.ok(layout.walletY - 32 > layout.menuBottom);
  assert.ok(layout.debugX + 33 < 1100);
});

test('金额只接受位数限制内的十进制整数字符串，不把错误输入截成另一笔有效金额', () => {
  const max = String(Rules.config.maxGrant);
  assert.equal(coinAmount(max, max.length), Rules.config.maxGrant);
  assert.equal(coinAmount('0012', 4), 12);
  assert.equal(coinAmount('12', 2), 12);
  assert.equal(coinAmount('12', 1), 0);
  assert.equal(coinAmount('9007199254740992', 16), 0);
  for (const value of ['', ' ', ' 1', '+1', '-1', '0', '1.5', '1e2', '0x10', '1枚', '0' + max]) {
    assert.equal(coinAmount(value, max.length), 0, JSON.stringify(value));
  }
});
