// 安全区来自 Cocos，单位为设计像素，原点在左下。微信胶囊与窗口宽高均用逻辑像素，原点在左上。
type SafeRect = { x: number; y: number; width: number; height: number };
export type MenuRect = { left: number; bottom: number; windowWidth: number; windowHeight: number };

// w、h 和输出坐标均为 HUD 本地像素。原有的边距中保留至少 10 像素空隙。
export function hudLayout(
  w: number,
  h: number,
  scale: number,
  safe: SafeRect,
  menu: MenuRect | null | undefined,
  debug: boolean,
) {
  const left = Math.max(0, safe.x / scale - 20);
  const right = Math.min(w, (safe.x + safe.width) / scale + 20);
  const top = Math.max(0, h - (safe.y + safe.height) / scale - 16);
  const bottom = Math.min(h, h - safe.y / scale + 20);
  // 非微信环境不留胶囊空间。微信首次取值失败、返回全零或旧方向的坐标时，先预留右上角。
  let menuLeft = w,
    menuBottom = 0;
  if (menu !== undefined) {
    const x = menu ? menu.left / menu.windowWidth : 0;
    const y = menu ? menu.bottom / menu.windowHeight : 0;
    const valid = x > 0.5 && x < 1 && y > 0 && y < 0.4;
    menuLeft = valid ? x * w : w - 240;
    menuBottom = valid ? y * h : 130;
  }
  const topY = top + 61;
  let end = Math.min(right, menuLeft + 20);
  let walletY = topY;
  // 窄窗口内右侧按钮若会压住宠物名字和时钟，就移到下一行。
  if (end - (debug ? 271 : 192) < left + 490) {
    end = right;
    walletY = Math.max(topY + 82, menuBottom + 44);
  }
  return {
    left,
    right,
    topY,
    bottom,
    menuLeft,
    menuBottom,
    walletX: end - (debug ? 193 : 114),
    walletY,
    debugX: end - 69,
    tileX: right - 91,
    tileY: bottom - 95,
  };
}

export type HudLayout = ReturnType<typeof hudLayout>;

export function cardPosition(layout: HudLayout, x: number, y: number, w: number, h: number) {
  // 关闭键在卡片边缘外伸 11 像素。靠右的详情卡若撞上胶囊，将关闭键向下移动。
  x = Math.min(layout.right - w / 2 - 42, Math.max(layout.left + w / 2 + 42, x));
  const closeX = w / 2 - 20;
  let closeY = -h / 2 + 20;
  if (x + closeX + 43 > layout.menuLeft) closeY = Math.max(closeY, layout.menuBottom - y + 44);
  return { x, closeX, closeY };
}

export function hitsGrain(layout: HudLayout, x: number, y: number) {
  return Math.abs(x - layout.tileX) < 60 && Math.abs(y - layout.tileY) < 60;
}

// 微信可能提供通用键盘。空白、科学计数法和十六进制等均交给原有金额校验提示。
export function coinAmount(text: string, maxDigits: number) {
  const value = text.length <= maxDigits && /^\d+$/.test(text) ? Number(text) : 0;
  return Number.isSafeInteger(value) ? value : 0;
}
