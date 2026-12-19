import { Camera, Color, Material, MeshRenderer, Node, Vec3, geometry, screen, utils, primitives } from 'cc';
import { createYard } from './Yard';
import { createPet, createEgg } from './Pets';
import { Motion } from './Motion';
import type { Point } from './Motion';
import type { Info, State } from './Rules';

export type Mode = '' | 'feed' | 'bath' | 'details' | 'petting';
// Creator 的预览窗口可能比横屏设计稿窄。模型和卡片共用同一分栏条件。
export function framing(aspect: number) {
  const stacked = aspect < 1.15;
  const width = stacked ? Math.max(820, 1100 * aspect) : 1240;
  const height = width / aspect;
  return { stacked, width, setupSpace: (height - 620) / height };
}
const optics = {
  follow: 0.27, // 小院跟随宠物位移的比例
  ease: 0.23, // 镜头响应时间常数，秒
  yardHeight: 9.6,
  yardWidth: 16.8, // 小院取景范围，米
  care: 4.6,
  nest: 4.4, // 近景取景高度，米
  menu: 4.65,
  choice: 4.75, // 引导画面取景高度，米
  angle: 31,
  nearAngle: 18, // 俯角，度
  hatchStart: 0.32,
  hatchEnd: 0.72, // 破壳时从出现到完全展开的进度
};
const { nest, bowl, tub } = Motion.map;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
type Shot = { x: number; y: number; z: number; h: number; a: number; u: number; v: number };
function aim(p: Point, h: number, a: number, u = 0.5, v = 0.5, y = 0): Shot {
  return { x: p.x, z: p.z, h, a, u, v, y };
}
type Bird = ReturnType<typeof createPet>;
type Egg = ReturnType<typeof createEgg>;
const rad = Math.PI / 180;

export class World {
  private yard: ReturnType<typeof createYard>;
  private previews: Bird[] = [];
  private eggs: Egg[] = [];
  private bird: Bird;
  private birdId = '';
  private egg: Egg;
  private frame: Shot;
  private phase: State['phase'];
  private night = 0;
  private elapsed = 0;
  private hatchTime = -1;
  private size = 1;
  private ray = new geometry.Ray();
  private cursor: Node;
  private until = 0;
  private shadows: Node[] = [];
  private shadowMesh = utils.MeshUtils.createMesh(primitives.sphere(1, { segments: 20 }));
  private shadowMat = new Material();
  actor = Motion.create();

  constructor(
    private root: Node,
    private camera: Camera,
  ) {
    this.yard = createYard(root);
    this.shadowMat.initialize({ effectName: 'builtin-unlit', technique: 1 });
    this.shadowMat.setProperty('mainColor', new Color(57, 57, 19, 77));
    for (let j = 0; j < 4; j++) {
      const n = new Node('接触阴影');
      root.addChild(n);
      const r = n.addComponent(MeshRenderer);
      r.mesh = this.shadowMesh;
      r.setSharedMaterial(this.shadowMat, 0);
      this.shadows.push(n);
    }
    this.cursor = new Node('引导落点');
    root.addChild(this.cursor);
    const ring = this.cursor.addComponent(MeshRenderer);
    ring.mesh = utils.MeshUtils.createMesh(
      primitives.torus(0.32, 0.033, { radialSegments: 6, tubularSegments: 30 }),
    );
    const cream = new Material();
    cream.initialize({ effectName: 'builtin-unlit' });
    cream.setProperty('mainColor', new Color(255, 249, 185));
    ring.setSharedMaterial(cream, 0);
    this.cursor.active = false;
    root.once(Node.EventType.NODE_DESTROYED, () => {
      this.shadowMesh.destroy();
      this.shadowMat.destroy();
      cream.destroy();
    });
  }

  // 直接回到孵蛋或养成阶段时，跳过选蛋页的两只预览宠物。
  private preview(index: number) {
    if (!this.previews[index]) {
      const bird = createPet(index ? 'duck' : 'chick', 0, 0);
      this.root.addChild(bird.root);
      this.previews[index] = bird;
    }
    return this.previews[index];
  }

  private shell(index: number) {
    if (!this.eggs[index]) {
      const egg = createEgg(index ? 'duck' : 'chick');
      this.root.addChild(egg.root);
      this.eggs[index] = egg;
    }
    return this.eggs[index];
  }

  private shadow(j: number, target: Node, r: number, y = 0) {
    const n = this.shadows[j];
    n.active = true;
    n.setPosition(target.position.x, y + 0.012, target.position.z);
    n.setScale(0.68 * r, 0.008, 0.51 * r);
  }
  private cameraAt(shot: Shot, dt: number, snap: boolean) {
    if (!this.frame || snap) this.frame = shot;
    const f = this.frame,
      blend = 1 - Math.exp(-dt / optics.ease);
    for (const k of Object.keys(shot) as (keyof Shot)[]) f[k] += (shot[k] - f[k]) * blend;
    const pitch = f.a * rad,
      d = f.h / (2 * Math.tan((this.camera.fov * rad) / 2));
    const dy = (f.v - 0.5) * f.h;
    this.camera.node.setRotationFromEuler(-f.a, 0, 0);
    this.camera.node.setPosition(
      f.x + (0.5 - f.u) * f.h * this.aspect,
      f.y + d * Math.sin(pitch) + dy * Math.cos(pitch),
      f.z + d * Math.cos(pitch) - dy * Math.sin(pitch),
    );
    this.camera.clearColor = Color.lerp(new Color(), new Color(150, 222, 255), new Color(32, 43, 93), this.night);
  }
  private get aspect() {
    return screen.windowSize.width / screen.windowSize.height;
  }
  get hatching() {
    return this.hatchTime >= 0;
  }
  hatch() {
    this.hatchTime = this.elapsed;
  }
  private title(s: State) {
    const both = s.phase === 'setup',
      choice = s.phase === 'choose';
    const { stacked, setupSpace } = framing(this.aspect);
    let h = (choice ? optics.choice : optics.menu) * Math.max(1, 1.62 / this.aspect);
    if (stacked) {
      h = choice
        ? Math.max(7.3, 7.2 / this.aspect)
        : both
          ? Math.max(4.6 / this.aspect, 3.9 / setupSpace)
          : Math.max(6.4, 4.5 / this.aspect);
    }
    const hero = { x: -0.36, z: 2.65 };
    for (let j = 0; j < 2; j++) {
      const sign = j * 2 - 1;
      const center = hero.x + (choice ? sign * 0.21 * h * this.aspect : 0);
      const show = both || choice || j === Number(s.species === 'duck');
      if (!show) continue;
      const bird = this.preview(j);
      bird.root.active = true;
      const scale = both ? 1.08 : 1.02;
      bird.root.setPosition(center + sign * (both ? 0.85 : 0.56), 0, hero.z - (j === 1 ? 0.13 : 0));
      bird.root.setRotationFromEuler(0, (choice ? 0 : 15) - sign * (18 + 4 * Math.cos(this.elapsed + j)), 0);
      bird.root.setScale(scale, scale, scale);
      bird.update(this.elapsed + j * 0.9, 'idle', false, 0);
      this.shadow(j, bird.root, scale);
      if (!both) {
        const egg = this.shell(j);
        egg.root.active = true;
        egg.root.setPosition(center - sign * 0.65, 0, hero.z + 0.17);
        egg.root.setScale(0.83, 0.83, 0.83);
        egg.update(this.elapsed, false, 0, 0);
        this.shadow(j + 2, egg.root, 0.84);
      }
    }
    if (stacked) return aim(hero, h, 10, 0.5, both ? setupSpace * 0.92 : 0.56);
    return aim(hero, h, choice ? 11 : 5, choice ? 0.5 : 0.269, choice ? 0.69 : 0.81);
  }
  private loadBird(s: State, i: Info) {
    const id = s.species + i.stage + '-' + s.mark;
    if (this.birdId === id) return;
    this.bird?.root.destroy();
    this.birdId = id;
    this.bird = createPet(s.species, i.stage, s.mark);
    this.root.addChild(this.bird.root);
  }

  update(dt: number, s: State, i: Info, mode: Mode) {
    this.elapsed += dt;
    const t = this.elapsed,
      changed = this.phase !== s.phase;
    this.phase = s.phase;
    const menu = s.phase !== 'egg' && s.phase !== 'pet';
    if (changed) {
      this.until = 0;
      this.previews.forEach((bird) => (bird.root.active = false));
      this.eggs.forEach((egg) => (egg.root.active = false));
      if (this.bird) this.bird.root.active = false;
      if (s.phase !== 'pet') {
        this.actor = Motion.create();
        this.hatchTime = -1;
      }
      if (s.phase === 'egg' || this.hatching) this.egg = this.shell(Number(s.species === 'duck'));
    }
    const n = Number(!menu && i.night);
    this.night += (n - this.night) * (changed ? 1 : 1 - Math.exp(-dt * 4));
    this.shadows.forEach((shadow) => (shadow.active = false));
    const { stacked } = framing(this.aspect);
    let shot: Shot;
    if (menu) shot = this.title(s);
    else if (s.phase === 'egg' || this.hatching) {
      const p = this.hatching ? clamp((t - this.hatchTime) / Motion.cfg.cracking) : 0;
      this.egg.root.active = p < 1;
      this.egg.root.setPosition(nest.x, 0.32, nest.z);
      this.egg.root.setScale(1, 1, 1);
      this.egg.update(t, i.ready || this.hatching, p, this.night);
      shot = stacked
        ? aim(nest, Math.max(6, 3.6 / this.aspect), optics.nearAngle, 0.5, this.hatching ? 0.5 : 0.33, 1.12)
        : aim(nest, optics.nest, optics.nearAngle, this.hatching ? 0.5 : 0.272, 0.5, 1.12);
      if (this.hatching) {
        this.loadBird(s, i);
        const k = clamp((p - optics.hatchStart) / (optics.hatchEnd - optics.hatchStart));
        const b = this.bird.root;
        b.active = k > 0;
        b.setPosition(nest.x, 0.32 + 0.5 * (1 - k), nest.z);
        b.setRotationFromEuler(0, 0, 0);
        b.setScale(k, k, k);
        this.bird.update(t, 'greet', false, this.night);
        if (t - this.hatchTime > Motion.cfg.cracking + Motion.cfg.hello) this.hatchTime = -1;
      }
    } else {
      this.loadBird(s, i);
      const p = this.actor.update(dt, s, i, mode);
      const b = this.bird.root;
      b.active = true;
      b.setPosition(p.x, p.y, p.z);
      b.setRotationFromEuler(0, p.yaw / rad + (mode === 'details' ? 14 : 0), 0);
      this.size = i.size;
      b.setScale(i.size, i.size, i.size);
      this.bird.update(t, p.action, i.dirty, this.night);
      if (!i.night && !p.water && !this.actor.inBath) this.shadow(0, b, i.size);
      const care = Math.max(optics.care, 3.8 / this.aspect);
      if (mode === 'feed') shot = aim(bowl, care, 33, 0.46, 0.47, 0.32);
      else if (mode === 'bath') shot = aim(tub, care + Math.max(0, i.size - 1) * 2, 19, 0.5, 0.48, 1.12);
      else if (i.night || mode === 'details' || mode === 'petting') {
        shot = aim(
          p,
          (stacked ? Math.max(care, 6) : i.night ? optics.nest : optics.care) * i.size,
          optics.nearAngle,
          !stacked && mode === 'details' ? 0.265 : 0.5,
          stacked && mode === 'details' ? 0.27 : 0.51,
          p.y + 0.8 * i.size,
        );
      } else {
        const follow = stacked ? 0.75 : optics.follow;
        shot = aim(
          { x: p.x * follow, z: p.z * follow },
          Math.max(optics.yardHeight, (stacked ? 8 : optics.yardWidth) / this.aspect),
          optics.angle,
          0.5,
          0.54,
          0.46,
        );
      }
    }
    this.cameraAt(shot, dt, menu || (changed && s.phase === 'egg'));
    this.cursor.active = t < this.until;
    this.yard.update(t, this.night, s.meals, this.actor.inBath);
  }

  // 输入和投影都采用屏幕左下角为原点的物理像素。
  locate(key: 'egg' | 'head' | 'pet' | 'bowl') {
    let center: Vec3, r: number;
    if (key === 'egg') {
      center = new Vec3(nest.x, 1.12, nest.z);
      r = 0.87;
    } else if (key === 'bowl') {
      center = new Vec3(bowl.x, 0.34, bowl.z);
      r = 0.88;
    } else if (this.bird) {
      center = this.bird.head.worldPosition.clone();
      r = 0.72 * this.size;
      if (key === 'pet') {
        center.y -= 0.31 * this.size;
        r = 1.04 * this.size;
      }
    } else return { x: -1e4, y: -1e4, r: 0 };
    const p = this.camera.worldToScreen(center);
    center.x += r;
    return {
      x: p.x,
      y: p.y,
      r: Math.max(screen.windowSize.height * 0.058, this.camera.worldToScreen(center).x - p.x),
    };
  }
  move(x: number, y: number, chase: boolean) {
    this.camera.screenPointToRay(x, y, this.ray);
    const { o, d } = this.ray;
    if (d.y >= -0.00001) return;
    const p = { x: o.x - (d.x * o.y) / d.y, z: o.z - (d.z * o.y) / d.y };
    if (chase) this.actor.chase(p);
    else {
      const goal = this.actor.go(p);
      if (goal) {
        this.cursor.setPosition(goal.x, 0.06, goal.z);
        this.until = this.elapsed + 0.72;
      }
    }
  }
}
