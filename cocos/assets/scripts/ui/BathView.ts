import { _decorator, Node, Label, ProgressBar } from 'cc';
import { Panel, Display, Viewport, controls } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('BathView')
export class BathView extends Panel {
  @property(Node) back: Node = null;
  @property(Node) tool: Node = null;
  @property(Node) tip: Node = null;
  @property(Label) tipText: Label = null;
  @property(ProgressBar) meter: ProgressBar = null;
  @property(Node) bubbles: Node = null;
  refresh({ inBath, bath, rinse }: Display, { layout, w, h }: Viewport) {
    this.tool.setPosition(layout.tileX - w / 2, h / 2 - layout.tileY);
    this.back.setPosition(66 + layout.left - w / 2, h / 2 - layout.topY);
    this.tip.setPosition(0, 60 - h / 2);
    this.tool.active = bath >= 1 && !rinse;
    this.bubbles.active = inBath;
    this.meter.node.active = inBath && !rinse;
    this.meter.node.setPosition(0, 106 - h / 2);
    this.tipText.string = rinse
      ? '冲掉泡泡…'
      : !inBath
        ? '正在走向浴盆…'
        : bath >= 1
          ? '泡泡搓好啦，冲一冲吧'
          : '在我身上来回滑动，搓出泡泡';
  }
  follow(x: number, y: number, r: number, bath: number, rinse: number, t: number) {
    this.meter.progress = bath;
    if (!this.bubbles.active) return;
    this.bubbles.setPosition(x, y);
    const amount = rinse > 0 ? rinse / controls.rinse : bath;
    const count = this.bubbles.children.length;
    this.bubbles.children.forEach((bubble, j) => {
      bubble.active = j < Math.ceil(count * amount);
      if (!bubble.active) return;
      const a = j * 2.4,
        k = Math.sqrt(j / count);
      bubble.setPosition(Math.cos(a) * r * k, Math.sin(a) * r * 0.78 * k + Math.sin(t * 4 + j) * 3);
    });
  }
}
