import { _decorator, Node, Label, EditBox } from 'cc';
import { Rules } from '../Rules';
import { Panel, Display, Viewport } from './Panel';
const { ccclass, property } = _decorator;
@ccclass('NameView')
export class NameView extends Panel {
  @property(Node) back: Node = null;
  @property(Node) card: Node = null;
  @property(Label) heading: Label = null;
  @property(Label) description: Label = null;
  @property(EditBox) nickname: EditBox = null;
  get draft() {
    return this.nickname.string;
  }
  init(d: Display) {
    super.init(d);
    this.description.string = '你选了' + (d.s.species === 'duck' ? '鸭蛋' : '鸡蛋') + '，确认后就住进小窝啦';
    this.nickname.maxLength = Rules.config.maxName * 2;
    this.nickname.placeholder = '最多 ' + Rules.config.maxName + ' 个字';
  }
  refresh(_d: Display, v: Viewport) {
    this.back.setPosition(68 + v.layout.left - v.w / 2, v.h / 2 - v.layout.topY);
    this.place(v, this.card);
  }
}
