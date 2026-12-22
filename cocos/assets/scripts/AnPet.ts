import {
  _decorator,
  Camera,
  Component,
  Node,
  view,
  profiler,
  director,
  Director,
  instantiate,
  game,
  Game,
  EventTouch,
  screen,
  Vec2,
} from 'cc';
import { DEBUG } from 'cc/env';
import { LoginView } from './ui/LoginView';
import { requiredTasks, runStartup } from './Startup';
import { createYard } from './Yard';
import { World } from './World';
import type { Mode } from './World';
import { Rules } from './Rules';
import type { Action, Info, State } from './Rules';
import { Hud, controls } from './Hud';
import type { Popup, Pointer } from './Hud';
import { load, save, makeAccess } from './LocalSave';
import type { Access } from './LocalSave';
const { ccclass, property } = _decorator;
type Gesture = {
  id: number;
  kind: 'chick' | 'duck' | 'egg' | 'pet' | 'grain' | 'wash' | 'field';
  start: Vec2;
  last: Vec2;
  when: number;
  distance: number;
  rub?: boolean;
  chase?: boolean;
  effect?: number;
};

@ccclass('AnPet')
export class AnPet extends Component {
  private world: World;
  private hud: Hud;
  private s: State;
  private info: Info;
  private access: Access | null = null;
  private mode: Mode = '';
  private popup: Popup = '';
  private scrub = 0;
  private rinse = 0;
  private elapsed = 0;
  private gesture: Gesture | null = null;

  @property(Node) loginRoot: Node = null;
  private cover: LoginView;
  private starting = false;

  start() {
    profiler.hideStats();
    this.cover = this.loginRoot.getComponent(LoginView);
    this.cover.bind(this.begin);
  }

  private begin = async () => {
    if (this.starting || !this.cover) return;
    this.starting = true;
    const root = new Node('小院');
    let ui: Node;
    root.active = false;
    this.node.scene.addChild(root);
    let error = '没能读取进度，原进度已保留';
    try {
      const existing = load();
      this.s = existing?.state ?? Rules.initial(Date.now());
      this.access = existing?.access ?? null;
      this.info = undefined;
      let views: Awaited<ReturnType<typeof Hud.prepare>>;
      let yard: Awaited<ReturnType<typeof createYard>>;
      await runStartup(
        [
          () => {
            this.sync();
            error = '小院没准备好，再试一次吧';
          },
          ...requiredTasks(this.s, {}),
          async () => {
            views = await Hud.prepare(this.s.phase);
          },
          async progress => {
            yard = await createYard(root, progress);
          },
          () => {
            this.sync();
            this.world = new World(
              root,
              this.node.scene.getChildByName('Main Camera').getComponent(Camera),
              yard,
            );
            this.world.update(0, this.s, this.info, this.mode);
            ui = instantiate(views.shell);
            this.node.addChild(ui);
            ui.setSiblingIndex(0);
            this.hud = ui.getComponent(Hud);
            this.hud.bind(views.first, views.page, this.command, this.pointer);
            this.render();
            root.active = true;
          },
        ],
        async percent => {
          if (!this.isValid) throw new Error('已退出启动场景');
          this.cover.progress(percent);
          // 在启动图遮挡下绘制就绪的第一帧，再撤掉拦截触摸的启动层。
          await new Promise<void>(resolve => director.once(Director.EVENT_AFTER_DRAW, () => resolve()));
          if (!this.isValid) throw new Error('已退出启动场景');
        },
      );
    } catch (err) {
      if (!this.isValid) return;
      root.active = false;
      if (ui) ui.active = false;
      root.destroy();
      ui?.destroy();
      this.world = undefined;
      this.hud = undefined;
      this.starting = false;
      console.error('进入小院失败', err);
      this.cover.failure(error);
      return;
    }
    this.starting = false;
    this.cover.close();
    this.cover = null;
    // 就绪前不注册保存和前后台回调，失败重试只从原始存档重新结算。
    game.on(Game.EVENT_HIDE, this.pause, this);
    game.on(Game.EVENT_SHOW, this.resume, this);
    this.schedule(this.persist, controls.saveInterval);
  };

  onDestroy() {
    game.off(Game.EVENT_HIDE, this.pause, this);
    game.off(Game.EVENT_SHOW, this.resume, this);
  }
  private pause() {
    this.cancel();
    this.persist();
  }
  private resume() {
    // 回到前台立即保存离线结算，避免还未到定时存档点就被再次挂起。
    this.persist();
    if (this.s.phase === 'pet' && !this.mode) this.world.actor.welcome(this.info);
  }
  private persist() {
    this.sync();
    if (!save(this.s, this.access)) this.hud?.notify('无法保存本机进度');
  }
  private sync() {
    const old = this.info;
    Rules.advance(this.s, Date.now());
    this.info = Rules.info(this.s);
    if (!old) return;
    if (old.night !== this.info.night && this.s.phase === 'pet') {
      this.cancel();
      this.mode = '';
      this.rinse = 0;
    }
    if (old.health !== 'sick' && this.info.health === 'sick') this.hud?.notify('我生病了，点我看看怎么照顾吧');
    if (old.health === 'resting' && this.info.health === 'healthy') this.hud?.notify('我康复啦！');
  }
  private act(action: Action, value?: number | string) {
    this.sync();
    const error = Rules.act(this.s, action, value);
    if (error) {
      this.hud.notify(error);
      return false;
    }
    this.persist();
    return true;
  }
  private command = (key: string, value?: number | string) => {
    const ui = this.hud;
    this.sync();
    switch (key) {
      case 'setup':
      case 'grant': {
        const pin = ui.pin;
        if (!/^\d+$/.test(pin) || pin.length < controls.pinMin || pin.length > controls.pinMax) {
          ui.notify('家长钥匙需要 ' + controls.pinMin + '～' + controls.pinMax + ' 位数字');
          return;
        }
        const access = makeAccess(pin, this.access?.salt);
        if (key === 'grant' && this.access?.check !== access.check) {
          ui.notify('家长钥匙不对，余额没有变化');
          return;
        }
        if (!Number.isSafeInteger(ui.coins) || ui.coins <= 0 || ui.coins > Rules.config.maxGrant) {
          ui.notify('请输入 1 到 ' + Rules.config.maxGrant + ' 之间的整数');
          return;
        }
        this.access = access;
        if (!this.act(key, ui.coins)) return;
        this.popup = '';
        if (key === 'grant') ui.notify('已收到 ' + ui.coins + ' 枚宠物币');
        break;
      }
      case 'chick':
      case 'duck':
        this.act('choose', key);
        break;
      case 'back':
        this.act('back');
        break;
      case 'name':
        this.act('name', ui.enteredName);
        break;
      case 'debug':
      case 'reset':
        if (DEBUG) this.popup = key;
        break;
      case 'parent':
      case 'buy':
        this.popup = key;
        break;
      case 'close':
        this.popup = '';
        break;
      case 'pay':
        if (this.act('buy', ui.coins)) {
          this.popup = '';
          ui.notify('已开启保温，离线也会继续');
        }
        break;
      case 'feed':
      case 'details':
      case 'bath':
        if (key === 'bath' && this.info.night) {
          ui.notify('已经睡着啦，等醒来再洗澡吧');
          return;
        }
        this.mode = key;
        this.scrub = 0;
        break;
      case 'rinse':
        if (this.scrub >= 1 && this.world.actor.inBath && this.act('wash')) this.rinse = controls.rinse;
        break;
      case 'exit':
        this.cancel();
        this.mode = '';
        this.rinse = 0;
        break;
      case 'cover':
        if (this.act('cover')) ui.notify('盖好小被子，晚安');
        break;
      case 'erase':
        if (!DEBUG || this.popup !== 'reset') return;
        this.cancel();
        this.access = null;
        this.s = Rules.initial(Date.now());
        this.popup = '';
        this.mode = '';
        this.persist();
        break;
      default:
        if (DEBUG && this.popup === 'debug' && key.startsWith('debug:') && this.act(key.slice(6) as Action, value)) {
          this.popup = '';
          if (key === 'debug:skip') ui.notify('已快进 ' + value + ' 小时');
        }
    }
  };
  private hit(p: Vec2, key: 'head' | 'pet' | 'bowl' | 'egg', factor = 1) {
    const q = this.world.locate(key);
    return Math.hypot(p.x - q.x, p.y - q.y) < q.r * factor;
  }
  private get swipe() {
    return controls.swipe * view.getScaleY();
  }
  private down(event: EventTouch, p: Vec2) {
    if (this.gesture || this.popup || this.world.hatching) return;
    const x = p.x / screen.windowSize.width,
      y = p.y / screen.windowSize.height;
    let kind: Gesture['kind'];
    if (this.s.phase === 'choose' && y > 0.25 && y < 0.77 && Math.abs(Math.abs(x - 0.5) - 0.21) < 0.18)
      kind = x < 0.5 ? 'chick' : 'duck';
    else if (this.s.phase === 'egg' && this.hit(p, 'egg')) kind = 'egg';
    else if (this.s.phase === 'pet') {
      if (this.mode === 'feed' && this.hud.isGrain(p.x, p.y)) kind = 'grain';
      else if (this.mode === 'bath' && this.world.actor.inBath && this.scrub < 1 && this.hit(p, 'pet', 1.55))
        kind = 'wash';
      else if (!this.mode && this.hit(p, 'pet')) kind = 'pet';
      else if (!this.mode && !this.info.night) kind = 'field';
    }
    if (!kind) return;
    this.gesture = { kind, id: event.getID(), start: p, last: p, when: this.elapsed, distance: 0 };
    if (kind === 'grain') this.hud.drag(p.x, p.y);
  }
  private chase(g: Gesture) {
    if (g.distance < this.swipe || this.elapsed - g.when < controls.hold) return;
    if (!g.chase) {
      g.chase = true;
      this.act('pet');
    }
    this.world.move(g.last.x, g.last.y, true);
  }
  private cancel() {
    if (this.gesture?.chase) this.world.actor.release();
    if (this.gesture?.rub) this.mode = '';
    this.hud?.release();
    this.gesture = null;
  }
  private pointer: Pointer = (phase, event) => {
    const p = event.getLocation();
    if (phase === 'down') {
      this.down(event, p);
      return;
    }
    const g = this.gesture;
    if (!g || g.id !== event.getID()) return;
    const step = Vec2.distance(p, g.last);
    g.last = p;
    g.distance += step;
    if (phase === 'cancel') {
      this.cancel();
      return;
    }
    if (phase === 'move') {
      if (g.kind === 'grain') this.hud.drag(p.x, p.y);
      else if (g.kind === 'wash' && this.hit(p, 'pet', 1.6)) {
        const height = screen.windowSize.height;
        this.scrub = Math.min(1, this.scrub + Math.min(step / height, 0.22) / controls.scrub);
      } else if (
        g.kind === 'pet' &&
        g.distance >= this.swipe &&
        (g.rub || this.hit(p, 'head', 1.3) || this.hit(g.start, 'head', 1.3))
      ) {
        if (!g.rub) {
          g.rub = true;
          this.mode = 'petting';
          this.act('pet');
        }
        this.world.actor.touch();
        if (!g.effect || this.elapsed - g.effect > 0.31) {
          const q = this.world.locate('head');
          this.hud.heart(q.x, q.y);
          g.effect = this.elapsed;
        }
      } else if (g.kind === 'field') this.chase(g);
      return;
    }
    this.cancel();
    if (g.kind === 'grain' && this.mode === 'feed') {
      if (!this.hit(p, 'bowl', 1.2)) {
        this.hud.notify('拖到红色食盆里再松手');
        return;
      }
      const hungry = this.info.hungry;
      if (this.act('feed'))
        this.hud.notify(hungry && !this.info.night ? '开饭啦！' : '食盆里备好了 ' + this.s.meals + ' 餐');
    } else if (!g.rub && !g.chase && g.distance < this.swipe) {
      if (g.kind === 'egg') {
        if (this.info.ready && this.act('hatch')) this.world.hatch();
        else this.hud.notify(this.info.credit ? '小家伙还在长大哦' : '先购买保温吧');
      } else if (g.kind === 'pet') this.mode = 'details';
      else if (g.kind === 'field') this.world.move(p.x, p.y, false);
      else if (g.kind === 'chick' || g.kind === 'duck') this.command(g.kind);
    }
  };
  private render() {
    this.hud.render(
      this.s,
      this.info,
      this.mode,
      this.popup,
      this.world.hatching,
      this.world.actor.inBath,
      this.scrub,
      this.rinse > 0,
    );
    if (this.s.phase === 'pet') this.hud.follow(this.world.locate('head'), this.scrub, this.rinse, this.elapsed);
  }
  update(dt: number) {
    if (this.cover) {
      this.cover.layout();
      return;
    }
    if (!this.world) return;
    dt = Math.min(dt, 0.15);
    this.elapsed += dt;
    if (Date.now() - this.s.last > 400) this.sync();
    if (this.gesture?.kind === 'field' && !this.gesture.chase) this.chase(this.gesture);
    if (this.rinse > 0) {
      this.rinse = Math.max(0, this.rinse - dt);
      if (!this.rinse) {
        this.mode = '';
        this.hud.notify('洗得干干净净！');
      }
    }
    const greeting = this.world.hatching;
    this.world.update(dt, this.s, this.info, this.mode);
    if (!this.hud) return;
    this.render();
    if (greeting && !this.world.hatching)
      this.hud.notify('你好，我是' + this.s.name + '！' + (this.info.night ? ' 明天见～' : ''));
  }
}
