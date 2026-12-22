import { _decorator, Node, Label } from 'cc';
import { Panel, Display, Viewport, stages, shorten, duration } from './Panel';
const { ccclass, property } = _decorator;
const health = { healthy: '健康', weak: '虚弱', sick: '生病', resting: '休养中' };
@ccclass('DetailsView')
export class DetailsView extends Panel {
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Node) closeButton: Node = null;
  @property(Label) summary: Label = null;
  @property([Label]) needs: Label[] = [];
  refresh({ s, i }: Display, v: Viewport) {
    this.place(v, this.card, this.closeButton);
    this.heading.string = s.name;
    this.summary.string =
      stages[i.stage] + ' · ' + health[i.health] + ' · 已成长 ' + shorten(i.growth / 24) + ' 天';
    this.needs[0].string =
      i.health === 'resting'
        ? '再休养 ' + duration(i.restLeft) + '即可康复'
        : i.health === 'sick'
          ? '喂饱、洗净后自动免费休养'
          : i.health === 'weak'
            ? '请帮我解决下面的需求'
            : '我在慢慢长大';
    this.needs[1].string = i.hungry ? '饿了，把饲料拖进食盆' : '再清醒 ' + duration(i.nextMeal) + '会饿';
    this.needs[2].string = i.dirty ? (i.night ? '睡醒后帮我洗澡' : '去浴盆搓泡泡、冲水') : '羽毛很干净';
    this.needs[3].string = i.lonely
      ? '有点寂寞，摸摸我的头吧'
      : i.night
        ? '轻轻摸头，不会吵醒我'
        : '摸摸头，或按住草地带我跑';
  }
}
