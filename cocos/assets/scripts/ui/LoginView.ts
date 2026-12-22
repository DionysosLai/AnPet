import {
  _decorator,
  Component,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  UITransform,
  resources,
  sys,
  view,
} from 'cc';
import { EDITOR } from 'cc/env';
import { LoadingView } from './LoadingView';
const { ccclass, executeInEditMode, property } = _decorator;

@ccclass('LoginView')
@executeInEditMode
export class LoginView extends Component {
  @property([Sprite]) landscape: Sprite[] = [];
  @property(Node) controls: Node = null;
  @property(Sprite) startButton: Sprite = null;
  @property(Node) loadingGroup: Node = null;
  @property(Node) failureGroup: Node = null;
  @property(Label) message: Label = null;
  @property(Label) opening: Label = null;
  // 大图不能成为 Main.scene 的硬依赖，否则下载失败时连重试按钮都无法显示。
  @property({ type: [SpriteFrame], editorOnly: true, tooltip: '左景、中景、右景、开始按钮，仅在编辑器预览' })
  preview: SpriteFrame[] = [];
  @property({ type: [String], tooltip: 'resources 里的帧路径，顺序与预览一致' })
  framePaths = [
    'login/landscape/left',
    'login/landscape/center',
    'login/landscape/right',
    'login/start-button/spriteFrame',
  ];
  private loading: LoadingView;
  private begin: () => void;
  private viewport = '';
  private baseY: number;
  private centerWidth: number;
  private ready = false;

  onLoad() {
    if (EDITOR) {
      if (this.preview.length === 4) this.showArt(this.preview);
    } else {
      this.startButton.node.active = false;
    }
  }

  bind(begin: () => void) {
    this.begin = begin;
    this.loading = this.loadingGroup.getComponentInChildren(LoadingView);
    this.baseY = this.controls.position.y;
    this.centerWidth = this.landscape[1].getComponent(UITransform).width;
    this.layout();
    this.open();
  }

  private showArt(frames: SpriteFrame[]) {
    this.landscape.forEach((sprite, i) => (sprite.spriteFrame = frames[i]));
    this.startButton.spriteFrame = frames[3];
  }

  private open() {
    this.opening.node.active = true;
    this.failureGroup.active = this.startButton.node.active = false;
    resources.load(this.framePaths, SpriteFrame, (error, frames) => {
      if (!this.isValid) return;
      this.opening.node.active = false;
      if (error || frames.length !== 4) {
        console.error('无法打开启动页', error);
        this.failure('画面没能打开');
        return;
      }
      this.showArt(frames);
      this.ready = true;
      this.startButton.node.active = true;
    });
  }

  onAction() {
    if (this.loadingGroup.active || this.opening.node.active) return;
    if (!this.ready) return this.open();
    this.progress(0);
    this.begin();
  }
  layout() {
    const { width, height } = view.getVisibleSize();
    const key = width + '/' + height;
    if (this.viewport === key) return;
    this.viewport = key;
    const k = Math.min(1, width / 740);
    const center = this.centerWidth;
    const side = Math.max(center / 2, (width - center) / 2);
    this.landscape.forEach((piece, i) => {
      piece.getComponent(UITransform).width = i === 1 ? center : side;
      piece.node.setPosition(((i - 1) * (center + side)) / 2, 0);
    });
    const bottom = sys.getSafeAreaRect(false).y - height / 2;
    this.controls.setScale(k, k, 1);
    this.controls.setPosition(this.controls.position.x, Math.max(this.baseY, bottom + 74 * k));
  }
  progress(percent: number) {
    this.startButton.node.active = this.failureGroup.active = false;
    this.loadingGroup.active = true;
    this.loading.show(percent);
  }
  failure(message: string) {
    this.startButton.node.active = this.loadingGroup.active = false;
    this.message.string = message;
    this.failureGroup.active = true;
  }
  close() {
    this.node.active = false;
    this.node.destroy();
    // 当前启动图只供这个实例使用，退出后释放大图。
    for (const path of this.framePaths) resources.release(path, SpriteFrame);
  }
}
