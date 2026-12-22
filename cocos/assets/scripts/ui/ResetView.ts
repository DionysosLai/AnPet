import { _decorator, Node, Label } from 'cc';
import { Panel, Display, Viewport } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('ResetView')
export class ResetView extends Panel {
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  refresh(_d: Display, v: Viewport) {
    this.place(v, this.card, undefined, true);
  }
}
