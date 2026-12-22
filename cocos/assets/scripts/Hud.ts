import {
  _decorator,
  Node,
  Label,
  Component,
  EventTouch,
  game,
  Game,
  instantiate,
  Prefab,
  resources,
  screen,
  Size,
  sys,
  UITransform,
  Vec3,
  view,
  tween,
} from 'cc';
import { DEBUG } from 'cc/env';
import { hitsGrain, hudLayout } from './HudLayout';
import type { MenuRect } from './HudLayout';
import type { State, Info } from './Rules';
import { framing } from './World';
import type { Mode } from './World';
import { Panel, clock } from './ui/Panel';
import type { Display, Viewport, Command, Popup } from './ui/Panel';
import { PetView } from './ui/PetView';
import { BathView } from './ui/BathView';
export { controls } from './ui/Panel';
export type { Popup } from './ui/Panel';
const { ccclass, property } = _decorator;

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

export type Pointer = (phase: 'down' | 'move' | 'up' | 'cancel', event: EventTouch) => void;
function bindTouch(n: Node, handler: Pointer) {
  n.on(Node.EventType.TOUCH_START, (e: EventTouch) => handler('down', e));
  n.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => handler('move', e));
  n.on(Node.EventType.TOUCH_END, (e: EventTouch) => handler('up', e));
  // 离开饲料图标松手在 Creator 中也会产生 TOUCH_CANCEL。拖拽从整屏层接收，确保能区分真正的中断。
  n.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => handler('cancel', e));
}

function pageFor(phase: State['phase'], mode: Mode) {
  if (mode === 'feed') return 'FeedView';
  if (mode === 'bath') return 'BathView';
  if (mode === 'details') return 'DetailsView';
  return { setup: 'ParentView', choose: 'ChooseView', name: 'NameView', egg: 'EggView', pet: 'PetView' }[
    phase
  ];
}
const dialogs = { parent: 'ParentView', buy: 'PurchaseView', debug: 'DebugView', reset: 'ResetView' };
function loadView(name: string) {
  return new Promise<Prefab>((resolve, reject) =>
    resources.load('ui/' + name, Prefab, (err, prefab) => (err ? reject(err) : resolve(prefab))),
  );
}

@ccclass('GameHud')
export class Hud extends Component {
  @property(Node) surface: Node = null;
  @property(Node) pageLayer: Node = null;
  @property(Node) top: Node = null;
  @property(Node) wallet: Node = null;
  @property(Label) balance: Label = null;
  @property(Node) debugButton: Node = null;
  @property(Node) petName: Node = null;
  @property(Label) nickname: Label = null;
  @property(Node) clockBox: Node = null;
  @property(Node) sun: Node = null;
  @property(Node) moon: Node = null;
  @property(Label) clockText: Label = null;
  @property(Node) feedback: Node = null;
  @property(Node) dragGrain: Node = null;
  @property(Node) heartIcon: Node = null;
  @property(Node) modal: Node = null;
  @property(Node) shade: Node = null;
  @property(Node) popupLayer: Node = null;
  @property(Node) toast: Node = null;
  @property(Label) message: Label = null;
  @property(Node) waiting: Node = null;
  @property(Label) waitText: Label = null;
  @property(Node) tryAgain: Node = null;
  private viewport: Viewport;
  private pixels: Size;
  private lastSize = '';
  private send: Command;
  private views = new Map<string, Prefab>();
  private page: Panel;
  private dialog: Panel;
  private pending = '';
  private failed = false;
  private last = '';

  static async prepare(phase: State['phase']) {
    const first = pageFor(phase, '');
    const [shell, page] = await Promise.all([loadView('GameHud'), loadView(first)]);
    return { shell, first, page };
  }
  bind(first: string, page: Prefab, send: Command, pointer: Pointer) {
    this.views.set(first, page);
    this.send = send;
    bindTouch(this.surface, pointer);
    screen.on('window-resize', this.invalidate, this);
    game.on(Game.EVENT_SHOW, this.invalidate, this);
  }
  onDestroy() {
    screen.off('window-resize', this.invalidate, this);
    game.off(Game.EVENT_SHOW, this.invalidate, this);
  }
  private invalidate() {
    this.lastSize = '';
  }
  get pin() {
    return (this.dialog || this.page)?.pin || '';
  }
  get coins() {
    return (this.dialog || this.page)?.coins || 0;
  }
  get enteredName() {
    return this.page?.draft || '';
  }
  onAction(_event: Event, key: string) {
    if (key === 'retry') {
      this.failed = false;
      return;
    }
    this.send(key);
  }
  private layout() {
    const { width, height } = view.getVisibleSize();
    const size = width + '/' + height;
    if (this.lastSize === size) return;
    this.lastSize = size;
    this.last = '';
    const frame = framing(width / height),
      k = Math.min(1, width / frame.width),
      w = width / k,
      h = height / k;
    this.pixels = screen.windowSize;
    this.viewport = {
      w,
      h,
      stacked: frame.stacked,
      layout: hudLayout(w, h, k, sys.getSafeAreaRect(false), wechatMenu(this.pixels), DEBUG),
    };
    this.node.setScale(k, k, 1);
    for (const n of [this.node, this.surface, this.shade, this.waiting])
      n.getComponent(UITransform).setContentSize(w, h);
    this.toast.setPosition(0, h / 2 - 115);
  }
  // 进入新页面或弹窗时才加载它。回调只缓存资源，下一帧再按最新状态决定显示什么。
  private request(key: string) {
    if (this.pending || this.failed) return;
    this.pending = key;
    this.waiting.active = true;
    this.tryAgain.active = false;
    this.waitText.string = '准备中…';
    loadView(key).then(
      prefab => {
        if (!this.isValid) return;
        this.views.set(key, prefab);
        this.pending = '';
      },
      err => {
        if (!this.isValid) return;
        this.pending = '';
        this.failed = true;
        this.tryAgain.active = true;
        this.waitText.string = '没能打开，再试一次吧';
        console.error(key, err);
      },
    );
  }
  private mount(layer: Node, old: Panel, key: string, d: Display) {
    if (old && old.assetKey === key) return old;
    if (old) {
      old.node.active = false;
      old.node.destroy();
    }
    if (!key) return null;
    const n = instantiate(this.views.get(key));
    const panel = n.getComponent(Panel);
    panel.assetKey = key;
    panel.send = this.send;
    layer.addChild(n);
    panel.init(d);
    return panel;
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
    this.layout();
    if (!DEBUG && (popup === 'debug' || popup === 'reset')) popup = '';
    const page = pageFor(s.phase, mode),
      dialog = popup ? dialogs[popup] : '';
    for (const key of [page, dialog])
      if (key && !this.views.has(key)) {
        this.request(key);
        return;
      }
    this.waiting.active = false;
    this.failed = false;
    const key = [
      page,
      dialog,
      s.name,
      s.coins,
      s.meals,
      mode,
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
      i.warmed,
      i.credit,
      clock(i),
      Math.floor(i.nextMeal * 60),
      Math.floor(i.restLeft * 60),
      Math.floor((i.growth / 24) * 100),
    ].join('/');
    if (key === this.last) return;
    this.last = key;
    const d = { s, i, mode, popup, inBath, bath, rinse };
    this.pageLayer.active = !hatch;
    this.modal.active = !!dialog && !hatch;
    this.top.active = !mode && s.phase !== 'setup' && !hatch;
    this.page = this.mount(this.pageLayer, this.page, page, d);
    this.dialog = this.mount(this.popupLayer, this.dialog, dialog, d);
    this.page.refresh(d, this.viewport);
    this.dialog?.refresh(d, this.viewport);
    if (!this.top.active) return;
    const { w, h, layout: l } = this.viewport;
    this.wallet.setPosition(l.walletX - w / 2, h / 2 - l.walletY);
    this.balance.string = s.coins + '  +';
    this.debugButton.active = DEBUG;
    this.debugButton.setPosition(l.debugX - w / 2, h / 2 - l.walletY);
    const pet = s.phase === 'pet';
    this.petName.active = pet;
    this.petName.setPosition(l.left + 139 - w / 2, h / 2 - l.topY);
    this.nickname.string = s.name;
    this.clockBox.active = pet || s.phase === 'egg';
    this.clockBox.setPosition(l.left + (pet ? 263 : 32) + 105.5 - w / 2, h / 2 - l.topY);
    this.sun.active = !i.night;
    this.moon.active = i.night;
    this.clockText.string = clock(i) + (i.debug ? ' 模拟' : '');
  }
  private local(x: number, y: number) {
    return new Vec3(
      (x / this.pixels.width - 0.5) * this.viewport.w,
      (y / this.pixels.height - 0.5) * this.viewport.h,
      0,
    );
  }
  isGrain(x: number, y: number) {
    const p = this.local(x, y),
      { w, h, layout } = this.viewport;
    return this.page?.assetKey === 'FeedView' && hitsGrain(layout, p.x + w / 2, h / 2 - p.y);
  }
  private hideToast = () => {
    this.toast.active = false;
  };
  notify(text: string) {
    this.message.string = text;
    const width = Math.min(this.viewport.w - 40, Math.max(215, text.length * 23 + 60));
    this.toast.getComponent(UITransform).width = width;
    this.message.getComponent(UITransform).width = width - 25;
    this.toast.active = true;
    this.unschedule(this.hideToast);
    this.scheduleOnce(this.hideToast, 2.2);
  }
  drag(x: number, y: number) {
    this.dragGrain.active = true;
    this.dragGrain.setPosition(this.local(x, y));
  }
  release() {
    this.dragGrain.active = false;
  }
  heart(x: number, y: number) {
    const n = instantiate(this.heartIcon);
    this.feedback.addChild(n);
    n.active = true;
    n.setPosition(this.local(x, y));
    tween(n)
      .by(0.72, { position: new Vec3(12, 110, 0) })
      .call(() => n.destroy())
      .start();
  }
  follow(center: { x: number; y: number; r: number }, bath: number, rinse: number, t: number) {
    const p = this.local(center.x, center.y);
    const r = (center.r * this.viewport.h) / this.pixels.height;
    if (this.page instanceof PetView) this.page.follow(p.x, Math.min(p.y, this.viewport.h / 2 - 99 - r), r);
    if (this.page instanceof BathView) this.page.follow(p.x, p.y, r, bath, rinse, t);
  }
}
