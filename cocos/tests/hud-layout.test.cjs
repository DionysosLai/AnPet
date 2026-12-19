const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { cardPosition, coinAmount, hitsGrain, hudLayout } = require('../assets/scripts/HudLayout.ts');
const { Rules } = require('../assets/scripts/Rules.ts');
const { designResolution } = require('../settings/v2/packages/project.json').general;

// 与 Hud.top、Hud.card、Hud.tile 的实际按钮宽高对应。安全区用 Cocos 设计像素，胶囊用微信逻辑像素。
const { width, height } = designResolution;
const full = { x: 0, y: 0, width, height };
const menu = { left: 565, bottom: 48, windowWidth: 667, windowHeight: 375 };

test('横屏设计基准固定高度，Main 场景的 Canvas 尺寸和中心与项目设置一致', () => {
  assert.equal(width, 1334);
  assert.equal(height, 750);
  assert.equal(designResolution.fitWidth, false);
  assert.equal(designResolution.fitHeight, true);
  const scene = JSON.parse(readFileSync(require.resolve('../assets/Main.scene'), 'utf8'));
  const canvas = scene.find(node => node.__type__ === 'cc.Canvas');
  const node = scene[canvas.node.__id__];
  const transform = node._components.map(ref => scene[ref.__id__]).find(c => c.__type__ === 'cc.UITransform');
  assert.equal(transform._contentSize.width, width);
  assert.equal(transform._contentSize.height, height);
  assert.equal(node._lpos.x, width / 2);
  assert.equal(node._lpos.y, height / 2);
});

test('667 × 375 逻辑窗口的胶囊换算到 HUD 坐标，调试按钮与钱包互不遮挡', () => {
  const dev = hudLayout(width, height, 1, full, menu, true);
  const normal = hudLayout(width, height, 1, full, menu, false);
  assert.equal(dev.menuLeft, 1130);
  assert.equal(dev.menuBottom, 96);
  assert.ok(dev.walletX + 78 < dev.debugX - 33);
  assert.ok(dev.debugX + 33 < dev.menuLeft);
  assert.equal(normal.walletX + 78, dev.debugX + 33);
  assert.equal(normal.walletY, normal.topY);
  const browser = hudLayout(width, height, 1, full, undefined, false);
  assert.ok(browser.walletX > normal.walletX);
});

test('微信暂未返回胶囊、返回零尺寸或旧方向数据时，仍留出右上角', () => {
  for (const invalid of [null, { ...menu, left: 0, bottom: 0 }, { ...menu, left: 290 }]) {
    const layout = hudLayout(width, height, 1, full, invalid, true);
    assert.ok(layout.debugX + 33 < menu.left * 2);
    assert.ok(layout.walletX - 78 > 474);
  }
});

test('1624 × 750 全面屏刘海换边时左右安全区独立，饲料图标与拖动起点同步移动', () => {
  const capsule = { ...menu, left: 710, windowWidth: 812 };
  const wide = height * capsule.windowWidth / capsule.windowHeight;
  const safe = { x: 100, y: 42, width: wide - 100, height: height - 42 };
  const left = hudLayout(wide, height, 1, safe, capsule, false);
  const right = hudLayout(wide, height, 1, { ...safe, x: 0 }, capsule, false);
  assert.equal(wide, 1624);
  assert.equal(right.menuLeft, 1420);
  assert.ok(66 + left.left - 67 / 2 > 100);
  assert.equal(right.left, 0);
  assert.ok(right.walletX + 78 < right.menuLeft);
  assert.ok(right.tileX + 60 < safe.width);
  assert.ok(right.tileY + 60 < height - safe.y);
  assert.ok(hitsGrain(right, right.tileX, right.tileY));
  assert.ok(hitsGrain(right, right.tileX + 53, right.tileY - 53));
  assert.ok(!hitsGrain(right, left.tileX, left.tileY));
  assert.ok(!hitsGrain(right, right.tileX - 126, right.tileY));
  assert.ok(!hitsGrain(right, right.tileX, right.tileY + 61));
});

test('4:3 平板和基准手机横屏，详情卡与关闭按钮在安全区内并避开胶囊', () => {
  const visibleWidth = height * 4 / 3;
  const scale = visibleWidth / 1240;
  const safe = { x: 0, y: 0, width: visibleWidth - 48, height };
  const tablet = hudLayout(1240, 930, scale, safe,
    { left: 880, bottom: 72, windowWidth: 1024, windowHeight: 768 }, false);
  const card = cardPosition(tablet, 1240 * 0.735, 465, 510, 546);
  assert.ok((card.x + card.closeX + 31) * scale < safe.width);
  assert.ok(465 + card.closeY - 31 > tablet.menuBottom);
  const phone = hudLayout(width, height, 1, full, { ...menu, bottom: 65 }, false);
  const detail = cardPosition(phone, width * 0.735, height / 2, 510, 546);
  assert.ok(height / 2 + detail.closeY - 31 > phone.menuBottom);
});

test('窄横屏的调试栏换行，避开名字、模拟时间和胶囊', () => {
  const layout = hudLayout(1100, 1100, height / 1100, { x: 0, y: 0, width: height, height },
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
