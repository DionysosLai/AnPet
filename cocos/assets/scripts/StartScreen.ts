import {
  BlockInputEvents,
  Color,
  Graphics,
  Label,
  Node,
  Rect,
  Size,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
  resources,
  sys,
  view,
} from 'cc';
import { box, child, click, label } from './Hud';

export function loadTexture(name: string) {
  return new Promise<Texture2D>((resolve, reject) => {
    resources.load(name + '/texture', Texture2D, (err, texture) => (err ? reject(err) : resolve(texture)));
  });
}

export class StartScreen {
  private root: Node;
  private background: Node;
  private button: Node;
  private caption: Label;
  private status: Label;
  private bar: Node;
  private fill: Graphics;
  private percent: Label;
  private frames: SpriteFrame[] = [];
  private viewport = '';
  private retry: () => void;

  constructor(canvas: Node, begin: () => void) {
    this.root = child(canvas, '启动页', 0, 0, 0, 0);
    this.root.addComponent(BlockInputEvents);
    this.background = child(this.root, '启动插画', 0, 0, 0, 0);
    this.button = child(this.root, '开始', 0, 0, 458, 126);
    box(this.button, 0, 2, 462, 134, '#803912', 62);
    box(this.button, 0, 2, 450, 122, '#db791d', 57);
    box(this.button, 0, -3, 450, 113, '#ffad21', 54);
    box(this.button, 0, -9, 445, 101, '#ffda50', 48, '#ffef94', 4);
    box(this.button, -124, -49, 50, 7, '#fffac0', 3);
    box(this.button, -164, -46, 12, 8, '#fffac0', 3);
    this.caption = label(this.button, '开始游戏', 0, -7, 65, 400, '#612706');
    click(this.button, () => (this.retry || begin)());
    this.status = label(this.root, '正在打开小院…', 0, 0, 34, 700, '#542804');
    this.status.enableOutline = true;
    this.status.outlineWidth = 4;
    this.status.outlineColor = new Color(255, 252, 218);
    this.bar = box(this.root, 0, 0, 542, 54, '#fff4c5', 24, '#763b14', 5);
    this.bar.name = '加载进度';
    this.fill = child(this.bar, '进度', 0, 0, 526, 38).addComponent(Graphics);
    this.percent = label(this.bar, '0%', 0, 0, 29, 120, '#562806');
    this.percent.node.name = '百分比';
    this.button.active = this.bar.active = false;
    this.layout();
    this.open();
  }

  private open = async () => {
    this.button.active = false;
    this.status.string = '正在打开小院…';
    try {
      const texture = await loadTexture('start');
      if (!this.root.isValid) return;
      // 宽屏只延展两侧风景，保留标志和小动物的原始比例。
      const edge = Math.floor(texture.width / 4);
      for (const [x, w] of [
        [0, edge],
        [edge, texture.width - edge * 2],
        [texture.width - edge, edge],
      ]) {
        const frame = new SpriteFrame();
        frame.reset({
          texture,
          rect: new Rect(x, 0, w, texture.height),
          originalSize: new Size(w, texture.height),
        });
        this.frames.push(frame);
        const sprite = child(this.background, '风景', 0, 0, w, texture.height).addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = frame;
      }
      this.viewport = '';
      this.layout();
      this.retry = null;
      this.caption.string = '开始游戏';
      this.status.node.active = false;
      this.button.active = true;
    } catch (err) {
      if (!this.root.isValid) return;
      console.error('无法打开启动页', err);
      this.failure('画面没能打开', this.open);
    }
  };

  layout() {
    const { width, height } = view.getVisibleSize();
    const key = width + '/' + height;
    if (key === this.viewport) return;
    this.viewport = key;
    this.root.getComponent(UITransform).setContentSize(width, height);
    const k = Math.min(height / 750, width / 740);
    if (this.frames.length) {
      const center = (height * this.frames[1].rect.width) / this.frames[1].rect.height;
      const side = Math.max(center / 2, (width - center) / 2);
      this.background.children.forEach((part, i) => {
        part.getComponent(UITransform).setContentSize(i === 1 ? center : side, height);
        part.setPosition(((i - 1) * (center + side)) / 2, 0);
      });
    }
    const y = Math.min(height * 0.365, height / 2 - sys.getSafeAreaRect(false).y - 74 * k);
    for (const n of [this.button, this.status.node, this.bar]) n.setScale(k, k, 1);
    this.button.setPosition(0, -y);
    this.status.node.setPosition(0, -y + (this.retry ? 96 : 40) * k);
    this.bar.setPosition(0, -y - 18 * k);
  }

  progress(percent: number) {
    this.retry = null;
    this.button.active = false;
    this.status.node.active = this.bar.active = true;
    this.status.string = '小院准备中…';
    this.percent.string = percent + '%';
    if (!percent) {
      this.viewport = '';
      this.layout();
    }
    const w = (526 * percent) / 100;
    const g = this.fill;
    g.clear();
    if (w > 0) {
      g.fillColor = new Color(255, 188, 45);
      g.roundRect(-263, -19, w, 38, Math.min(w / 2, 19));
      g.fill();
    }
  }

  failure(text: string, retry: () => void) {
    this.retry = retry;
    this.caption.string = '重试';
    this.status.string = text;
    this.bar.active = false;
    this.status.node.active = this.button.active = true;
    this.viewport = '';
    this.layout();
  }

  close() {
    this.root.active = false;
    this.root.destroy();
    for (const frame of this.frames) frame.destroy();
    resources.release('start/texture', Texture2D);
  }
}
