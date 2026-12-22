import { _decorator, EditBox } from 'cc';
import { coinAmount } from '../HudLayout';
import { Panel } from './Panel';

@_decorator.ccclass('AmountPanel')
export class AmountPanel extends Panel {
  @_decorator.property(EditBox) amount: EditBox = null;
  private max: number;
  get coins() {
    return coinAmount(this.amount.string, this.amount.maxLength - 1);
  }
  protected initAmount(initial: number, max: number) {
    this.max = max;
    // 多留一位，让提交校验能识别超长输入，避免静默截断。
    this.amount.maxLength = String(max).length + 1;
    this.amount.string = String(initial);
  }
  onAction(event: Event, key: string) {
    if (key !== 'more' && key !== 'less') return super.onAction(event, key);
    this.amount.string = String(Math.min(this.max, Math.max(1, this.coins + (key === 'more' ? 1 : -1))));
    this.amount.node.emit(EditBox.EventType.TEXT_CHANGED);
  }
}
