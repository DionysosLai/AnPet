import { _decorator, Node } from 'cc';
import { Panel, Display, Viewport } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('ChooseView')
export class ChooseView extends Panel {
  @property(Node) prompt: Node = null;
  @property(Node) chick: Node = null;
  @property(Node) duck: Node = null;
  refresh(_d: Display, { w, h, stacked }: Viewport) {
    this.prompt.setPosition(0, h * (stacked ? 0.3 : 0.368));
    const y = h * (stacked ? -0.165 : -0.315);
    this.chick.setPosition(-w * 0.21, y);
    this.duck.setPosition(w * 0.21, y);
  }
}
