import { _decorator, Node, Label, EditBox } from 'cc';
import { Rules } from '../Rules';
import { Display, Viewport, duration } from './Panel';
import { AmountPanel } from './AmountPanel';
const { ccclass, property } = _decorator;
@ccclass('PurchaseView')
export class PurchaseView extends AmountPanel {
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Node) closeButton: Node = null;
  @property(Label) rate: Label = null;
  @property(Label) hint: Label = null;
  @property(Label) fullCost: Label = null;
  @property(Label) payText: Label = null;
  private cost: number;
  private balance: number;
  private remaining: number;
  init(d: Display) {
    super.init(d);
    this.remaining = d.i.total - d.i.warmed - d.i.credit;
    this.cost = d.i.cost;
    this.balance = d.s.coins;
    this.rate.string = '每枚宠物币保温 ' + Rules.config.hoursPerCoin + ' 小时 · 余额 ' + this.balance + ' 枚';
    this.initAmount(Math.max(1, Math.min(this.cost, this.balance)), this.cost);
    this.fullCost.string = '补足全程 · ' + this.cost + ' 枚';
    if (!this.balance) {
      this.payText.string = '请家长发币';
    }
    this.amount.node.on(EditBox.EventType.TEXT_CHANGED, this.change, this);
    this.change();
  }
  private change() {
    const amount = this.coins;
    this.hint.string =
      !amount || amount > this.cost
        ? '请输入 1 到 ' + this.cost + ' 之间的整数'
        : amount > this.balance
          ? '余额不足，可以请家长发币'
          : '增加 ' + duration(Math.min(amount * Rules.config.hoursPerCoin, this.remaining));
  }
  onAction(event: Event, key: string) {
    if (key === 'full') {
      this.amount.string = String(this.cost);
      this.change();
    } else super.onAction(event, key === 'pay' && !this.balance ? 'parent' : key);
  }
  refresh(_d: Display, v: Viewport) {
    this.place(v, this.card, this.closeButton, true);
  }
}
