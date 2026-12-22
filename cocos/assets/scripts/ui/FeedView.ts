import { _decorator, Node, Label } from 'cc';
import { Panel, Display, Viewport } from './Panel';
import { Rules } from '../Rules';
const { ccclass, property } = _decorator;
@ccclass('FeedView')
export class FeedView extends Panel {
  @property(Node) back: Node = null;
  @property(Node) tool: Node = null;
  @property(Node) tip: Node = null;
  @property(Label) tipText: Label = null;
  refresh({ s }: Display, { layout, w, h }: Viewport) {
    this.tool.setPosition(layout.tileX - w / 2, h / 2 - layout.tileY);
    this.back.setPosition(66 + layout.left - w / 2, h / 2 - layout.topY);
    this.tip.setPosition(0, 60 - h / 2);
    this.tipText.string = '拖动饲料到红色食盆 · ' + s.meals + '/' + Rules.config.capacity + ' 餐';
  }
}
