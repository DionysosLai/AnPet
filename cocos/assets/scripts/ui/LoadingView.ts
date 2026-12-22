import { _decorator, ProgressBar, Label, Component } from 'cc';
const { ccclass, property } = _decorator;
@ccclass('LoadingView')
export class LoadingView extends Component {
  @property(ProgressBar) progressBar: ProgressBar = null;
  @property(Label) percent: Label = null;
  show(percent: number) {
    this.progressBar.progress = percent / 100;
    this.percent.string = percent + '%';
  }
}
