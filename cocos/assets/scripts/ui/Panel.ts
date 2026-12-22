import { _decorator, Component, EditBox, Node, UITransform, sys } from 'cc';
import { cardPosition } from '../HudLayout';
import type { HudLayout } from '../HudLayout';
import type { State, Info } from '../Rules';
import type { Mode } from '../World';

export type Popup = '' | 'parent' | 'buy' | 'reset' | 'debug';
export type Command = (key: string, value?: number | string) => void;
export interface Display {
  s: State;
  i: Info;
  mode: Mode;
  popup: Popup;
  inBath: boolean;
  bath: number;
  rinse: boolean;
}
export interface Viewport {
  w: number;
  h: number;
  stacked: boolean;
  layout: HudLayout;
}

// 交互参数与页面共用，玩法数值仍由 Rules.config 提供。
export const stages = ['出生', '成长', '成年'];
export const shorten = (n: number) => Math.floor(n * 100) / 100;
export const clock = (i: Info) => new Date(i.time).toTimeString().slice(0, 5);
export function duration(n: number) {
  const m = Math.ceil(n * 60);
  return (m >= 60 ? Math.floor(m / 60) + ' 小时 ' : '') + (m % 60 ? (m % 60) + ' 分钟' : '');
}

@_decorator.ccclass('Panel')
export class Panel extends Component {
  assetKey: string;
  send: Command;
  get pin() {
    return '';
  }
  get coins() {
    return 0;
  }
  get draft() {
    return '';
  }
  init(_data: Display) {
    if (sys.platform !== sys.Platform.WECHAT_GAME) return;
    // 微信键盘切换焦点时，先收起旧输入框，避免销毁弹窗后又弹起键盘。
    const inputs = this.node.getComponentsInChildren(EditBox);
    for (const input of inputs)
      input.node.on(Node.EventType.TOUCH_START, () => {
        for (const other of inputs) if (other !== input && other.isFocused()) other.blur();
      });
  }
  onAction(_event: Event, key: string) {
    this.send(key);
  }
  refresh(_data: Display, _viewport: Viewport) {}
  protected place(v: Viewport, card: Node, close?: Node, center = false, setup = false) {
    const { w, h, stacked, layout } = v;
    const { width, height } = card.getComponent(UITransform);
    const x = center || stacked ? w / 2 : w * 0.735;
    const y = center
      ? h / 2
      : setup
        ? (stacked ? h - 320 : h / 2) - 5
        : stacked
          ? Math.min(h * 0.76, h - height / 2 - 45)
          : h / 2;
    const pos = cardPosition(layout, x, y, width, height);
    card.setPosition(pos.x - w / 2, h / 2 - y);
    if (close) close.setPosition(pos.closeX, -pos.closeY);
  }
}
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
