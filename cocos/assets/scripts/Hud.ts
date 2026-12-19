import {
  Color,
  EditBox,
  EventTouch,
  game,
  Game,
  Graphics,
  Label,
  Layers,
  Node,
  Rect,
  Size,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
  Vec3,
  sys,
  screen,
  view,
  tween,
} from 'cc';
import { DEBUG } from 'cc/env';
import { cardPosition, coinAmount, hitsGrain, hudLayout } from './HudLayout';
import type { HudLayout, MenuRect } from './HudLayout';
import type { State, Info } from './Rules';
import { Rules } from './Rules';
import type { Mode } from './World';
import { framing } from './World';

declare const wx: { getMenuButtonBoundingClientRect(): { left: number; bottom: number } };
function wechatMenu({ width, height }: Size): MenuRect | null | undefined {
  if (sys.platform !== sys.Platform.WECHAT_GAME) return undefined;
  try {
    const { left, bottom } = wx.getMenuButtonBoundingClientRect();
    const dpr = screen.devicePixelRatio;
    return { left, bottom, windowWidth: width / dpr, windowHeight: height / dpr };
  } catch {
    return null;
  }
}

export type Popup = '' | 'parent' | 'buy' | 'reset' | 'debug';
export type Pointer = (phase: 'down' | 'move' | 'up' | 'cancel', event: EventTouch) => void;
export const controls = {
  pinMin: 4,
  pinMax: 8, // 本地家长钥匙长度范围，数字位数
  swipe: 9,
  hold: 0.22, // 滑动门槛（设计像素）及逗玩按住时长（秒）
  scrub: 1.45,
  rinse: 1.12, // 搓泡泡所需滑动长度（屏幕高度倍数）、冲水动画时长（秒）
  skip: [1, 4, 12, 24], // 调试快进选项，小时
  saveInterval: 15, // 定期存档间隔，秒
};
const art = [
  'coin',
  'key',
  'eye',
  'closed',
  'arrow',
  'back',
  'close',
  'plus',
  'minus',
  'tools',
  'sun',
  'moon',
  'heat',
  'feed',
  'grain',
  'bath',
  'water',
  'cover',
  'heart',
  'paw',
  'leaf',
  'egg',
];
const stages = ['出生', '成长', '成年'];
const health = { healthy: '健康', weak: '虚弱', sick: '生病', resting: '休养中' };
const c = Rules.config;
const ink = '#673919',
  secondary = '#925c35',
  cream = '#fff8e2',
  gold = '#ffcd48',
  edge = '#aa672d';
const tint = (hex: string) => new Color().fromHEX(hex);
const shorten = (n: number) => Math.floor(n * 100) / 100;
const clock = (i: Info) => new Date(i.time).toTimeString().slice(0, 5);
const duration = (n: number) => {
  const m = Math.ceil(n * 60);
  return (m >= 60 ? Math.floor(m / 60) + ' 小时 ' : '') + (m % 60 ? (m % 60) + ' 分钟' : '');
};
export function child(parent: Node, name: string, x: number, y: number, w: number, h: number) {
  const n = new Node(name);
  n.layer = Layers.Enum.UI_2D;
  n.setPosition(x, -y, 0);
  n.addComponent(UITransform).setContentSize(w, h);
  parent.addChild(n);
  return n;
}
export function box(
  parent: Node,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 20,
  line = '',
  width = 2,
) {
  const n = child(parent, '底板', x, y, w, h);
  const g = n.addComponent(Graphics);
  g.roundRect(-w / 2, -h / 2, w, h, Math.min(h / 2, w / 2, r));
  g.fillColor = tint(fill);
  g.fill();
  if (line) {
    g.strokeColor = tint(line);
    g.lineWidth = width;
    g.stroke();
  }
  return n;
}
export function label(
  parent: Node,
  text: string,
  x: number,
  y: number,
  size: number,
  w: number,
  color = ink,
  bold = true,
) {
  const n = child(parent, text, x, y, w, Math.ceil(size * 1.5));
  const l = n.addComponent(Label);
  l.overflow = Label.Overflow.SHRINK;
  l.enableWrapText = false;
  l.fontSize = size;
  l.lineHeight = Math.round(size * 1.32);
  l.horizontalAlign = Label.HorizontalAlign.CENTER;
  l.verticalAlign = Label.VerticalAlign.CENTER;
  l.color = tint(color);
  l.isBold = bold;
  l.string = text;
  return l;
}
function input(
  parent: Node,
  name: string,
  placeholder: string,
  x: number,
  y: number,
  w: number,
  h: number,
  initial: string,
  maxLength: number,
  pass = false,
) {
  const n = child(parent, name, x, y, w, h);
  // EditBox 首次激活时就会创建平台输入控件，先指定单行模式。
  n.active = false;
  const e = n.addComponent(EditBox);
  e.inputMode = name === '金额' ? EditBox.InputMode.NUMERIC : EditBox.InputMode.SINGLE_LINE;
  e.inputFlag = pass ? EditBox.InputFlag.PASSWORD : EditBox.InputFlag.DEFAULT;
  e.maxLength = maxLength;
  if (sys.platform === sys.Platform.WECHAT_GAME) {
    // 微信适配器切换焦点时会延迟打开键盘，期间关闭弹窗会销毁输入框。
    // 在触摸开始时先结束旧输入，让新框在松手时直接获得焦点。
    n.on(Node.EventType.TOUCH_START, () => {
      for (const other of parent.getComponentsInChildren(EditBox)) {
        if (other !== e && other.isFocused()) other.blur();
      }
    });
  }
  n.active = true;
  e.placeholder = placeholder;
  e.string = initial;
  for (const l of [e.textLabel, e.placeholderLabel]) {
    if (!l) continue;
    l.overflow = Label.Overflow.CLAMP;
    l.node.getComponent(UITransform).setAnchorPoint(0, 1);
    l.node.getComponent(UITransform).setContentSize(w - 4, h);
    l.fontSize = l === e.textLabel ? 29 : 20;
    l.lineHeight = h - 3;
    l.horizontalAlign = Label.HorizontalAlign.CENTER;
    l.verticalAlign = Label.VerticalAlign.CENTER;
    l.color = tint(l === e.textLabel ? ink : '#a9805c');
    l.enableWrapText = false;
  }
  return e;
}
export function click(n: Node, callback: () => void) {
  n.on(Node.EventType.TOUCH_START, () => n.setScale(0.96, 0.96, 1));
  n.on(Node.EventType.TOUCH_CANCEL, () => n.setScale(1, 1, 1));
  n.on(Node.EventType.TOUCH_END, () => {
    n.setScale(1, 1, 1);
    callback();
  });
}
function bindTouch(n: Node, handler: Pointer) {
  n.on(Node.EventType.TOUCH_START, (e: EventTouch) => handler('down', e));
  n.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => handler('move', e));
  n.on(Node.EventType.TOUCH_END, (e: EventTouch) => handler('up', e));
  // 离开饲料图标松手在 Creator 中也会产生 TOUCH_CANCEL。拖拽从整屏层接收，确保能区分真正的中断。
  n.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => handler('cancel', e));
}
export class Hud {
  private root: Node;
  private surface: Node;
  private page: Node;
  private overlay: Node;
  private frames = new Map<string, SpriteFrame>();
  private w: number;
  private h: number;
  private k = 1;
  private layout: HudLayout;
  private pixels: Size;
  private viewport = '';
  private layoutKey = '';
  private stacked = false;
  private get panelX() {
    return this.w * (this.stacked ? 0.5 : 0.735);
  }
  private panelY(height: number) {
    return this.stacked ? Math.min(this.h * 0.76, this.h - height / 2 - 45) : this.h / 2;
  }
  private status: Node;
  private message: Node;
  private grain: Node;
  private wash: Node;
  private meter: Node;
  private key: EditBox;
  private amount: EditBox;
  private nickname: EditBox;
  private draft = '';
  private last = '';
  constructor(
    canvas: Node,
    texture: Texture2D,
    private send: (key: string, value?: string | number) => void,
    private pointer: Pointer,
  ) {
    const { width, height } = view.getVisibleSize();
    this.w = width;
    this.h = height;
    this.root = child(canvas, '交互界面', 0, 0, width, height);
    this.surface = child(this.root, '小院触摸区', 0, 0, width, height);
    bindTouch(this.surface, pointer);
    for (const [idx, name] of [...art, 'logo'].entries()) {
      const f = new SpriteFrame();
      const rect =
        name === 'logo' ? new Rect(0, 288, 720, 300) : new Rect((idx % 8) * 96, Math.floor(idx / 8) * 96, 96, 96);
      f.reset({ texture, rect, originalSize: new Size(rect.width, rect.height) });
      this.frames.set(name, f);
    }
    screen.on('window-resize', this.invalidateLayout, this);
    game.on(Game.EVENT_SHOW, this.invalidateLayout, this);
    canvas.once(Node.EventType.NODE_DESTROYED, () => {
      screen.off('window-resize', this.invalidateLayout, this);
      game.off(Game.EVENT_SHOW, this.invalidateLayout, this);
      this.frames.forEach((frame) => frame.destroy());
    });
  }
  private invalidateLayout() {
    this.viewport = '';
  }
  private updateLayout() {
    const { width, height } = view.getVisibleSize();
    const viewport = width + '/' + height;
    if (this.viewport === viewport) return;
    this.viewport = viewport;
    const frame = framing(width / height);
    this.stacked = frame.stacked;
    this.k = Math.min(1, width / frame.width);
    this.w = width / this.k;
    this.h = height / this.k;
    this.pixels = screen.windowSize;
    this.layout = hudLayout(this.w, this.h, this.k, sys.getSafeAreaRect(false), wechatMenu(this.pixels), DEBUG);
    this.layoutKey = viewport + '/' + Object.values(this.layout).join('/');
    this.root.setPosition(-width / 2, height / 2);
    this.root.setScale(this.k, this.k, 1);
    this.root.getComponent(UITransform).setContentSize(this.w, this.h);
    this.surface.setPosition(this.w / 2, -this.h / 2);
    this.surface.getComponent(UITransform).setContentSize(this.w, this.h);
  }
  private image(parent: Node, key: string, x: number, y: number, w: number, h = w) {
    const n = child(parent, key, x, y, w, h);
    const pic = n.addComponent(Sprite);
    pic.sizeMode = Sprite.SizeMode.CUSTOM;
    pic.spriteFrame = this.frames.get(key);
    return n;
  }
  private button(
    parent: Node,
    key: string,
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    icon = '',
    bg = cream,
    callback?: () => void,
  ) {
    const n = child(parent, key, x, y, w, h);
    const r = Math.min(32, h / 2);
    box(n, 0, 5, w, h, '#b1743c', r, ink);
    box(n, 0, 0, w, h, bg, r, edge, 3);
    box(n, 0, -2, w - 6, h - 7, bg, r - 3, '#fff6c4');
    if (icon) this.image(n, icon, text ? -w * 0.32 : 0, 0, Math.min(42, h * 0.59));
    if (text) label(n, text, icon ? w * 0.09 : 0, 0, h >= 70 ? 29 : 22, w * (icon ? 0.62 : 0.9));
    click(n, callback || (() => this.send(key)));
    return n;
  }
  private card(parent: Node, x: number, y: number, w: number, h: number, title: string, close = '') {
    const pos = cardPosition(this.layout, x, y, w, h);
    const n = child(parent, title, pos.x, y, w, h);
    box(n, 0, 10, w, h, '#cf914f', 47, ink, 3);
    box(n, 0, 0, w, h, cream, 47, '#965022', 4);
    box(n, 0, 0, w - 22, h - 22, '#fff9e8', 38, '#f0ce99');
    n.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
      e.propagationStopped = true;
    });
    label(n, title, 0, -h / 2 + 68, 38, w - 88);
    if (close) this.button(n, close, '', pos.closeX, pos.closeY, 62, 62, 'close');
    else this.image(n, 'leaf', 0, -h / 2 + 5, 69);
    return n;
  }
  private note(n: Node, text: string, y: number, w = 432) {
    return label(n, text, 0, y, 20, w, secondary, false);
  }
  private adjust(n: Node, y: number, initial: number, max: number, change?: () => void) {
    box(n, 0, y, 402, 69, '#fffefa', 22, '#dfb474', 3);
    // 给超长输入保留一位，让提交时能提示错误，避免直接截断成另一笔有效金额。
    this.amount = input(n, '金额', '枚数', 0, y, 220, 60, String(initial), String(max).length + 1);
    const step = (delta: number) => {
      this.amount.string = String(Math.min(max, Math.max(1, this.coins + delta)));
      change?.();
    };
    this.button(n, 'less', '', -165, y - 2, 56, 51, 'minus', '#ffe098', () => step(-1));
    this.button(n, 'more', '', 165, y - 2, 56, 51, 'plus', '#ffe098', () => step(1));
    if (change) this.amount.node.on(EditBox.EventType.TEXT_CHANGED, change);
  }
  private parent(s: State, i: Info, setup: boolean) {
    const n = this.card(
      this.page,
      setup ? this.panelX : this.w / 2,
      (setup && this.stacked ? this.h - 320 : this.h / 2) - 5,
      500,
      566,
      setup ? '家长准备' : '发放宠物币',
      setup ? '' : 'close',
    );
    const fees = Object.values(c.incubationHours).map((h) => Math.ceil(h / c.hoursPerCoin));
    const full = Math.max(...fees),
      minimum = Math.min(...fees);
    this.note(n, setup ? '设置好钥匙，就可以交给孩子啦' : '当前余额 ' + s.coins + ' 枚，输入家长钥匙后发放', -162);
    this.image(n, 'key', -181, -106, 31);
    label(n, setup ? '设置家长钥匙  Key' : '家长钥匙  Key', -63, -106, 23, 207);
    box(n, 0, -42, 402, 68, '#fffefa', 22, '#dfb474', 3);
    this.key = input(
      n,
      '家长钥匙',
      controls.pinMin + '～' + controls.pinMax + ' 位数字，请勿用常用密码',
      -22,
      -42,
      340,
      60,
      '',
      controls.pinMax + 1,
      true,
    );
    const eye = this.image(n, 'closed', 163, -42, 39);
    const reveal = child(n, '显示钥匙', 163, -42, 66, 66);
    click(reveal, () => {
      const hidden = this.key.inputFlag === EditBox.InputFlag.PASSWORD;
      this.key.inputFlag = hidden ? EditBox.InputFlag.DEFAULT : EditBox.InputFlag.PASSWORD;
      eye.getComponent(Sprite).spriteFrame = this.frames.get(hidden ? 'eye' : 'closed');
    });
    this.image(n, 'coin', -181, 30, 31);
    label(n, setup ? '初始宠物币' : '发放数量', -96, 30, 23, 143);
    this.adjust(n, 94, setup ? full : Math.max(1, i.cost), c.maxGrant);
    this.note(n, '一颗蛋全程保温需要 ' + (minimum === full ? full : minimum + '～' + full) + ' 枚宠物币', 155);
    this.button(n, setup ? 'setup' : 'grant', setup ? '去选蛋  →' : '确认发放', 0, 213, 402, 73, '', gold);
  }
  get pin() {
    return this.key?.string || '';
  }
  get coins() {
    return this.amount ? coinAmount(this.amount.string, this.amount.maxLength - 1) : 0;
  }
  get name() {
    return this.nickname?.string ?? this.draft;
  }
  private top(s: State, i: Info) {
    const n = this.page;
    const { walletX, walletY, debugX, left, topY } = this.layout;
    this.button(n, 'parent', s.coins + '  +', walletX, walletY, 156, 64, 'coin');
    if (DEBUG) this.button(n, 'debug', '', debugX, walletY, 66, 64, 'tools');
    const pet = s.phase === 'pet';
    if (pet) this.button(n, 'details', s.name, 139 + left, topY, 216, 64, 'paw');
    if (pet || s.phase === 'egg') {
      const x = (pet ? 263 : 32) + left;
      const cw = i.debug ? 211 : 157;
      box(n, x + cw / 2, topY, cw, 63, cream, 31, edge, 3);
      this.image(n, i.night ? 'moon' : 'sun', x + 34, topY, 37);
      label(n, clock(i) + (i.debug ? ' 模拟' : ''), x + cw / 2 + 23, topY, 24, cw - 59);
    }
  }
  private opening(s: State, i: Info) {
    const n = this.page,
      w = this.w,
      h = this.h;
    if (s.phase === 'setup') {
      const x = w * (this.stacked ? 0.5 : 0.265);
      const space = this.stacked ? h - 620 : h;
      const logo = Math.min(400, space * 0.6);
      this.image(n, 'logo', x, space * 0.151, logo, (logo * 5) / 12);
      const title = label(n, '萌 宠 小 院', x, space * 0.151 + logo * 0.24, 30, 276, '#fff9d9');
      title.enableOutline = true;
      title.outlineColor = tint(ink);
      title.outlineWidth = 5;
      this.parent(s, i, true);
    } else if (s.phase === 'choose') {
      const title = label(n, '选一颗蛋吧', w * 0.5, h * (this.stacked ? 0.2 : 0.132), 48, 420, cream);
      title.enableOutline = true;
      title.outlineColor = tint(ink);
      title.outlineWidth = 6;
      const y = h * (this.stacked ? 0.665 : 0.815);
      this.button(n, 'chick', '选鸡蛋', w * 0.29, y, 256, 75, '', gold);
      this.button(n, 'duck', '选鸭蛋', w * 0.71, y, 256, 75, '', '#92e0ac');
    } else {
      this.button(n, 'back', '', 68 + this.layout.left, this.layout.topY, 66, 64, 'back');
      const form = this.card(n, this.panelX, this.panelY(356), 510, 356, '给我起个名字吧');
      this.note(form, '你选了' + (s.species === 'duck' ? '鸭蛋' : '鸡蛋') + '，确认后就住进小窝啦', -54);
      box(form, 0, 12, 410, 69, '#fffefa', 22, '#dfb474', 3);
      this.nickname = input(form, '名字', '最多 ' + c.maxName + ' 个字', 0, 12, 392, 64, this.draft, c.maxName * 2);
      this.button(form, 'name', '确认并入住', 0, 103, 410, 74, '', gold);
    }
  }
  private egg(s: State, i: Info) {
    const form = this.card(this.page, this.panelX, this.panelY(369), 496, 369, s.name);
    const state = i.ready ? '准备破壳啦！' : i.credit ? '正在保温' : i.warmed ? '保温已暂停' : '等待保温';
    this.note(form, (s.species === 'duck' ? '鸭蛋' : '鸡蛋') + ' · ' + state, -69);
    label(form, '孵化进度     ' + shorten(i.warmed) + ' / ' + i.total + ' 小时', 0, -11, 23, 405);
    box(form, 0, 31, 398, 21, '#edd6ae');
    const f = 398 * clampProgress(i.warmed / i.total);
    if (f > 0) box(form, (f - 398) / 2, 31, f, 21, '#90cc52');
    if (i.ready) {
      label(form, '轻点裂纹蛋，和我见面吧！', 0, 105, 23, 409);
      this.chip(
        this.page,
        '轻点蛋壳',
        this.w * (this.stacked ? 0.5 : 0.272),
        this.h * (this.stacked ? 0.52 : 0.836),
        158,
      );
    } else {
      this.note(form, i.credit ? '可继续保温 ' + duration(i.credit) : '保温用完会暂停，进度会保留', 71);
      if (i.cost) this.button(form, 'buy', i.credit ? '增加保温' : '购买保温', 0, 122, 388, 66, 'heat', gold);
      else this.note(form, '保温时间已买足，离线也能孵化', 119);
    }
  }
  private purchase(s: State, i: Info) {
    const n = this.card(this.page, this.w / 2, this.h / 2, 500, 444, '购买保温', 'close');
    this.note(n, '每枚宠物币保温 ' + c.hoursPerCoin + ' 小时 · 余额 ' + s.coins + ' 枚', -99);
    const hint = this.note(n, '', 28);
    const change = () => {
      const amount = this.coins;
      if (!amount || amount > i.cost) hint.string = '请输入 1 到 ' + i.cost + ' 之间的整数';
      else if (amount > s.coins) hint.string = '余额不足，可以请家长发币';
      else hint.string = '增加 ' + duration(Math.min(amount * c.hoursPerCoin, i.total - i.warmed - i.credit));
    };
    this.adjust(n, -37, Math.max(1, Math.min(i.cost, s.coins)), i.cost, change);
    change();
    this.button(n, 'full', '补足全程 · ' + i.cost + ' 枚', 0, 78, 314, 52, '', cream, () => {
      this.amount.string = String(i.cost);
      change();
    });
    this.button(n, s.coins ? 'pay' : 'parent', s.coins ? '确认购买' : '请家长发币', 0, 153, 395, 72, '', gold);
  }
  private chip(parent: Node, text: string, x: number, y: number, w: number) {
    const n = box(parent, x, y, w, 54, '#412713db', 27);
    label(n, text, 0, 0, 21, w - 25, '#fffcef');
    return n;
  }
  private details(s: State, i: Info) {
    const n = this.card(this.page, this.panelX, this.panelY(546), 510, 546, s.name, 'exit');
    this.note(n, stages[i.stage] + ' · ' + health[i.health] + ' · 已成长 ' + shorten(i.growth / 24) + ' 天', -152);
    const rows = [
      [
        'heart',
        i.health === 'resting'
          ? '再休养 ' + duration(i.restLeft) + '即可康复'
          : i.health === 'sick'
            ? '喂饱、洗净后自动免费休养'
            : i.health === 'weak'
              ? '请帮我解决下面的需求'
              : '我在慢慢长大',
      ],
      ['feed', i.hungry ? '饿了，把饲料拖进食盆' : '再清醒 ' + duration(i.nextMeal) + '会饿'],
      ['bath', i.dirty ? (i.night ? '睡醒后帮我洗澡' : '去浴盆搓泡泡、冲水') : '羽毛很干净'],
      ['paw', i.lonely ? '有点寂寞，摸摸我的头吧' : i.night ? '轻轻摸头，不会吵醒我' : '摸摸头，或按住草地带我跑'],
    ];
    rows.forEach(([art, text], j) => {
      const row = box(n, 0, -87 + j * 67, 427, 55, '#f7ebd0');
      this.image(row, art, -179, 0, 32);
      label(row, text, 18, 0, 20, 339);
    });
    this.button(n, 'exit', '回到小院', 0, 194, 416, 72, '', gold);
  }
  private tile(key: string, art: string, text: string, idx: number) {
    const n = child(this.page, key, this.layout.tileX - idx * 126, this.layout.tileY, 108, 108);
    box(n, 0, 5, 108, 108, '#c58343', 32, edge, 3);
    box(n, 0, 0, 108, 108, cream, 32, edge, 3);
    this.image(n, art, 0, -16, 55);
    label(n, text, 0, 28, 21, 100);
    if (key !== 'grain') click(n, () => this.send(key));
  }
  isGrain(x: number, y: number) {
    const p = this.convert(x, y);
    return hitsGrain(this.layout, p.x, p.y);
  }
  private pet(s: State, i: Info, mode: Mode, inBath: boolean, bath: number, rinse: boolean) {
    const w = this.w,
      h = this.h;
    if (mode === 'details') {
      this.details(s, i);
      return;
    }
    if (mode === 'feed' || mode === 'bath') {
      this.button(this.page, 'exit', '', 66 + this.layout.left, this.layout.topY, 67, 67, 'back');
      let text = '';
      if (mode === 'feed') {
        this.tile('grain', 'grain', '免费饲料', 0);
        text = '拖动饲料到红色食盆 · ' + s.meals + '/' + c.capacity + ' 餐';
      } else {
        text = rinse
          ? '冲掉泡泡…'
          : !inBath
            ? '正在走向浴盆…'
            : bath >= 1
              ? '泡泡搓好啦，冲一冲吧'
              : '在我身上来回滑动，搓出泡泡';
        if (bath >= 1 && !rinse) this.tile('rinse', 'water', '冲水', 0);
        if (inBath) {
          this.wash = child(this.page, '泡沫', 0, 0, 1, 1);
          this.wash.addComponent(Graphics);
          if (!rinse) {
            box(this.page, w / 2, h - 106, 310, 15, '#edce90');
            this.meter = box(this.page, w / 2 - 155, h - 106, 310, 15, '#84c95e');
          }
        }
      }
      this.chip(this.page, text, w / 2, h - 60, 426);
      return;
    }
    this.chip(
      this.page,
      i.night ? '睡着了，轻轻摸摸头吧' : '点我看需求 · 长按草地逗玩',
      201 + this.layout.left,
      this.layout.bottom - 61,
      339,
    );
    this.tile('feed', 'feed', '备餐', i.night ? 2 : 1);
    this.tile('bath', 'bath', '洗澡', i.night ? 1 : 0);
    if (i.night) this.tile('cover', 'cover', i.covered ? '已盖好' : '盖被子', 0);
    const message = i.night
      ? 'Z z z'
      : i.health === 'sick'
        ? '我生病了'
        : i.health === 'resting'
          ? '休养中'
          : i.health === 'weak'
            ? '没力气了'
            : i.hungry
              ? '我饿啦'
              : i.dirty
                ? '想洗澡'
                : i.lonely
                  ? '摸摸我吧'
                  : '';
    if (message && mode !== 'petting') this.status = this.chip(this.page, message, w / 2, 100, 157);
  }
  private debug(s: State, i: Info) {
    const n = this.card(this.page, this.w / 2, this.h / 2, 582, 562, '调试工具', 'close');
    this.note(n, (i.debug ? '模拟时间' : '本机时间') + ' · ' + clock(i) + '    更改会保存到本机', -161);
    const row = (y: number, items: [string, string, number?][]) => {
      const width = 505 / items.length;
      items.forEach(([key, title, value], idx) =>
        this.button(n, key, title, width * (idx - (items.length - 1) / 2), y, width - 12, 54, '', cream, () =>
          this.send('debug:' + key, value),
        ),
      );
    };
    row(-97, [
      ['day', '白天'],
      ['night', '夜晚'],
      ['clock', '恢复时钟'],
    ]);
    row(
      -24,
      controls.skip.map((v) => ['skip', '+' + v + ' 小时', v]),
    );
    if (s.phase === 'egg') this.button(n, 'debug:ready', '完成保温，等我点破蛋壳', 0, 74, 479, 70, '', gold);
    if (s.phase === 'pet') {
      row(49, [
        ['hungry', '饥饿'],
        ['dirty', '脏污'],
        ['lonely', '寂寞'],
        ['sick', '生病'],
      ]);
      row(
        122,
        stages.map((name, j) => ['stage', name, j]),
      );
      this.note(n, '模拟饥饿或生病会清空食盆', 178);
    }
    this.button(n, 'reset', '重新开始…', 0, 219, 230, 50);
  }
  render(
    s: State,
    i: Info,
    mode: Mode,
    popup: Popup,
    hatch: boolean,
    inBath: boolean,
    bath: number,
    rinse: boolean,
  ) {
    this.updateLayout();
    if (!DEBUG && (popup === 'debug' || popup === 'reset')) popup = '';
    const key = [
      this.layoutKey,
      s.phase,
      s.name,
      s.coins,
      s.meals,
      mode,
      popup,
      hatch,
      inBath,
      bath >= 1,
      rinse,
      i.night,
      i.debug,
      i.stage,
      i.health,
      i.lonely,
      i.dirty,
      i.hungry,
      i.covered,
      i.cost,
      i.ready,
      !!i.credit,
      !popup && s.phase === 'egg' ? shorten(i.warmed) : 0,
      !popup && (s.phase === 'egg' || s.phase === 'pet') ? clock(i) : '',
    ].join('/');
    if (this.last === key) return;
    this.last = key;
    if (this.nickname?.isValid) this.draft = this.nickname.string;
    if (s.phase !== 'name') this.draft = '';
    if (this.page) {
      this.page.active = false;
      this.page.destroy();
      this.overlay.destroy();
    }
    this.page = child(this.root, 'HUD', 0, 0, 1, 1);
    this.overlay = child(this.root, '反馈', 0, 0, 1, 1);
    this.status = this.grain = this.wash = this.meter = undefined;
    if (hatch) return;
    if (s.phase === 'pet') this.pet(s, i, mode, inBath, bath, rinse);
    else if (s.phase === 'egg') this.egg(s, i);
    else this.opening(s, i);
    if (!mode && s.phase !== 'setup') this.top(s, i);
    if (popup) {
      const shade = box(this.page, this.w / 2, this.h / 2, this.w, this.h, '#28180f88', 0);
      click(shade, () => this.send('close'));
      if (DEBUG && popup === 'debug') this.debug(s, i);
      if (popup === 'buy') this.purchase(s, i);
      if (popup === 'parent') this.parent(s, i, false);
      if (DEBUG && popup === 'reset') {
        const n = this.card(this.page, this.w / 2, this.h / 2, 500, 320, '重新开始？');
        this.note(n, '将清除本机的宠物、余额和家长钥匙。', -14);
        this.button(n, 'close', '取消', -106, 75, 188, 65);
        this.button(n, 'erase', '确认清除', 106, 75, 188, 65, '', '#ffb483');
      }
    }
  }
  private convert(x: number, y: number) {
    const size = this.pixels;
    return { x: (x * this.w) / size.width, y: (1 - y / size.height) * this.h };
  }
  notify(text: string) {
    this.message?.destroy();
    const msg = (this.message = this.chip(
      this.root,
      text,
      this.w / 2,
      111,
      Math.min(650, Math.max(215, text.length * 23 + 60)),
    ));
    tween(msg)
      .delay(2.2)
      .call(() => {
        if (this.message === msg) {
          msg.destroy();
          this.message = null;
        }
      })
      .start();
  }
  drag(x: number, y: number) {
    const p = this.convert(x, y);
    if (!this.grain?.isValid) this.grain = this.image(this.overlay, 'grain', 0, 0, 80);
    this.grain.setPosition(p.x, -p.y);
  }
  release() {
    this.grain?.destroy();
    this.grain = null;
  }
  heart(x: number, y: number) {
    const p = this.convert(x, y),
      n = this.image(this.overlay, 'heart', p.x, p.y, 46);
    tween(n)
      .by(0.72, { position: new Vec3(12, 110, 0) })
      .call(() => n.destroy())
      .start();
  }
  follow(center: { x: number; y: number; r: number }, bath: number, rinse: number, t: number) {
    const p = this.convert(center.x, center.y),
      r = (center.r * this.h) / this.pixels.height;
    if (this.status) this.status.setPosition(p.x, -Math.max(66, p.y - r - 33));
    if (!this.wash) return;
    if (this.meter) {
      this.meter.setPosition(this.w / 2 - 155 + 155 * bath, -this.h + 106);
      this.meter.setScale(Math.max(0.001, bath), 1, 1);
    }
    const g = this.wash.getComponent(Graphics);
    g.clear();
    const amount = rinse > 0 ? rinse / controls.rinse : bath;
    g.fillColor = tint('#effbff');
    g.strokeColor = tint('#b9deee');
    g.lineWidth = 2;
    for (let j = 0; j < Math.ceil(20 * amount); j++) {
      const a = j * 2.4,
        k = Math.sqrt(j / 20);
      g.circle(
        p.x + 0.7 * r * k * Math.cos(a),
        -p.y + r * (0.78 + 0.21 * k * Math.sin(a) + 0.03 * Math.cos(4 * t + j)),
        r * (0.15 + 0.035 * Math.cos(j * 8)),
      );
      g.fill();
      g.stroke();
    }
    if (rinse > 0) {
      g.strokeColor = tint('#9aeaff');
      g.lineWidth = 4;
      for (let j = 0; j < 31; j++) {
        const x = p.x + r * Math.sin(j * 8),
          y = -p.y + r * (2.1 - 3 * ((j * 0.86 + t * 1.4) % 1));
        g.moveTo(x, y);
        g.lineTo(x, y + 22);
      }
      g.stroke();
    }
  }
}
function clampProgress(v: number) {
  return Math.max(0, Math.min(1, v));
}
