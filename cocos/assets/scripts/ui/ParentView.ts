import { _decorator, Node, Label, EditBox } from 'cc';
import { Rules } from '../Rules';
import { controls } from './Panel';
import type { Display, Viewport } from './Panel';
import { AmountPanel } from './AmountPanel';
const { ccclass, property } = _decorator;

@ccclass('ParentView')
export class ParentView extends AmountPanel {
  @property(Node) brand: Node = null;
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Node) closeButton: Node = null;
  @property(Node) leaf: Node = null;
  @property(Label) description: Label = null;
  @property(Label) keyTitle: Label = null;
  @property(EditBox) keyInput: EditBox = null;
  @property(Node) closed: Node = null;
  @property(Node) opened: Node = null;
  @property(Label) coinTitle: Label = null;
  @property(Label) fees: Label = null;
  @property(Label) submitText: Label = null;
  private setup: boolean;
  get pin() {
    return this.keyInput.string;
  }
  init(d: Display) {
    super.init(d);
    const c = Rules.config;
    this.setup = d.s.phase === 'setup';
    const fees = Object.values(c.incubationHours).map(h => Math.ceil(h / c.hoursPerCoin));
    const full = Math.max(...fees),
      min = Math.min(...fees);
    this.fees.string = '一颗蛋全程保温需要 ' + (min === full ? full : min + '～' + full) + ' 枚宠物币';
    this.keyInput.placeholder = controls.pinMin + '～' + controls.pinMax + ' 位数字，请勿用常用密码';
    this.keyInput.maxLength = controls.pinMax + 1;
    this.initAmount(this.setup ? full : Math.max(1, d.i.cost), c.maxGrant);
    this.brand.active = this.leaf.active = this.setup;
    this.closeButton.active = !this.setup;
    if (!this.setup) {
      this.heading.string = '发放宠物币';
      this.description.string = '当前余额 ' + d.s.coins + ' 枚，输入家长钥匙后发放';
      this.keyTitle.string = '家长钥匙  Key';
      this.coinTitle.string = '发放数量';
      this.submitText.string = '确认发放';
    }
  }
  onAction(event: Event, key: string) {
    if (key === 'eye') {
      const show = this.keyInput.inputFlag === EditBox.InputFlag.PASSWORD;
      this.keyInput.inputFlag = show ? EditBox.InputFlag.DEFAULT : EditBox.InputFlag.PASSWORD;
      this.opened.active = show;
      this.closed.active = !show;
    } else super.onAction(event, key === 'setup' && !this.setup ? 'grant' : key);
  }
  refresh(_d: Display, v: Viewport) {
    const space = v.stacked ? v.h - 620 : v.h;
    this.brand.setPosition(v.stacked ? 0 : -v.w * 0.235, v.h / 2 - space * 0.151);
    const k = Math.min(1, (space * 0.6) / 400);
    this.brand.setScale(k, k, 1);
    this.place(v, this.card, this.closeButton, !this.setup, this.setup);
  }
}
