import { _decorator, Node, Label, ProgressBar } from 'cc';
import { Panel, Display, Viewport, duration, shorten } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('EggView')
export class EggView extends Panel {
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Label) stateLabel: Label = null;
  @property(Label) time: Label = null;
  @property(ProgressBar) progress: ProgressBar = null;
  @property(Label) tip: Label = null;
  @property(Node) buy: Node = null;
  @property(Label) buyText: Label = null;
  @property(Node) result: Node = null;
  @property(Node) crack: Node = null;
  refresh({ s, i }: Display, v: Viewport) {
    this.place(v, this.card);
    this.heading.string = s.name;
    const state = i.ready ? '准备破壳啦！' : i.credit ? '正在保温' : i.warmed ? '保温已暂停' : '等待保温';
    this.stateLabel.string = (s.species === 'duck' ? '鸭蛋' : '鸡蛋') + ' · ' + state;
    this.time.string = '孵化进度     ' + shorten(i.warmed) + ' / ' + i.total + ' 小时';
    this.progress.progress = Math.min(1, Math.max(0, i.warmed / i.total));
    this.tip.node.active = !i.ready;
    this.tip.string = i.credit ? '可继续保温 ' + duration(i.credit) : '保温用完会暂停，进度会保留';
    this.buy.active = !i.ready && !!i.cost;
    this.buyText.string = i.credit ? '增加保温' : '购买保温';
    this.result.active = i.ready || !i.cost;
    this.result.getComponent(Label).string = i.ready
      ? '轻点裂纹蛋，和我见面吧！'
      : '保温时间已买足，离线也能孵化';
    this.crack.active = i.ready;
    this.crack.setPosition(v.stacked ? 0 : -v.w * 0.228, v.h * (v.stacked ? -0.02 : -0.336));
  }
}
