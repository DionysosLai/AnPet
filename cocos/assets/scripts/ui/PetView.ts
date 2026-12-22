import { _decorator, Node, Label } from 'cc';
import { Panel, Display, Viewport } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('PetView')
export class PetView extends Panel {
  @property(Node) hint: Node = null;
  @property(Label) hintText: Label = null;
  @property(Node) status: Node = null;
  @property(Label) bubbleText: Label = null;
  @property(Node) feed: Node = null;
  @property(Node) bath: Node = null;
  @property(Node) cover: Node = null;
  @property(Label) blanket: Label = null;
  refresh({ i, mode }: Display, { layout, w, h }: Viewport) {
    const x = layout.tileX - w / 2,
      y = h / 2 - layout.tileY;
    this.hint.setPosition(201 + layout.left - w / 2, h / 2 - layout.bottom + 61);
    this.hintText.string = i.night ? '睡着了，轻轻摸摸头吧' : '点我看需求 · 长按草地逗玩';
    this.cover.active = i.night;
    this.cover.setPosition(x, y);
    this.blanket.string = i.covered ? '已盖好' : '盖被子';
    this.bath.setPosition(x - (i.night ? 126 : 0), y);
    this.feed.setPosition(x - (i.night ? 252 : 126), y);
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
    this.status.active = !!message && mode !== 'petting';
    this.bubbleText.string = message;
  }
  follow(x: number, y: number, r: number) {
    this.status.setPosition(x, y + r + 33);
  }
}
