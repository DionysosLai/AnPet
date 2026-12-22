import { _decorator, Node, Label, Button, instantiate, UITransform } from 'cc';
import { Panel, Display, Viewport, clock, controls } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('DebugView')
export class DebugView extends Panel {
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Node) closeButton: Node = null;
  @property(Label) time: Label = null;
  @property(Node) skips: Node = null;
  @property(Node) skipTemplate: Node = null;
  @property(Node) petActions: Node = null;
  @property(Node) ready: Node = null;
  init() {
    const step = this.skips.getComponent(UITransform).width / controls.skip.length;
    this.skipTemplate.active = false;
    controls.skip.forEach((hours, j) => {
      const button = instantiate(this.skipTemplate);
      const label = button.getComponentInChildren(Label);
      label.string = '+' + hours + ' 小时';
      button.name = 'Skip' + hours + 'HoursButton';
      button.getComponent(Button).clickEvents[0].customEventData = 'skip:' + hours;
      button.setPosition(step * (j - (controls.skip.length - 1) / 2), 0);
      button.setScale(Math.min(1, (step - 10) / button.getComponent(UITransform).width), 1, 1);
      this.skips.addChild(button);
      button.active = true;
    });
  }
  refresh({ s, i }: Display, v: Viewport) {
    this.place(v, this.card, this.closeButton, true);
    this.time.string = (i.debug ? '模拟时间' : '本机时间') + ' · ' + clock(i) + '    更改会保存到本机';
    this.ready.active = s.phase === 'egg';
    this.petActions.active = s.phase === 'pet';
  }
  onAction(_event: Event, key: string) {
    if (key === 'close' || key === 'reset' || key === 'debug:ready') return this.send(key);
    if (key.startsWith('skip:')) return this.send('debug:skip', Number(key.slice(5)));
    const stage = ['birth', 'growth', 'adult'].indexOf(key);
    if (stage >= 0) return this.send('debug:stage', stage);
    this.send('debug:' + key);
  }
}
