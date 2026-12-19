// 小院坐标单位为米。只处理移动、活动和设施位置，不依赖相机、渲染或输入设备。
import type { State, Info } from './Rules';

export interface Point {
  x: number;
  z: number;
}

type Reaction = 'pet' | 'eat' | 'greet' | 'weak' | 'preen' | 'peck';
type Job = 'walk' | 'chase' | 'eat' | 'welcome' | 'bath' | 'hungry' | 'wander';
type Status = Pick<Info, 'health' | 'night' | 'hungry' | 'mealsEaten' | 'size' | 'covered'>;

export interface Pose extends Point {
  y: number;
  yaw: number; // 朝向角，弧度
  action: Reaction | 'idle' | 'sick' | 'walk' | 'run' | 'swim' | 'bath' | 'sleepPet' | 'cover' | 'sleep';
  water?: number; // 入水程度，0 到 1
}

const map = {
  nest: { x: -5, z: -1.55 },
  bowl: { x: -4.5, z: 1.45 },
  tub: { x: 4.65, z: 2 },
  pond: { x: 4.6, z: -1.65, rx: 2.6, rz: 1.9 },
  bounds: [-6.9, 6.95, -3.45, 3.55], // 允许点击的左右、后前边界，米
  feeding: { x: -3.42, z: 1.51 }, // 进食站位，米
  bank: { x: 3.35, z: 0.51 }, // 小鸡的岸边水洼，米
  tubStep: { x: 3.26, z: 2 }, // 进出浴盆的起跳点，米
};
const cfg = {
  walk: 2.25,
  run: 4.1,
  swim: 1.9, // 移速，米/秒
  turn: 10, // 转身响应，1/秒
  weakSpeed: 0.65, // 虚弱时速度倍率
  roam: [2.5, 5.5], // 自由活动间隔范围，秒
  snack: 2,
  arrive: 1.45,
  caress: 1.2, // 吃饭、迎接、蹭手动作持续时间，秒
  cracking: 2,
  hello: 1.65, // 破壳动画和破壳后招呼时长，秒
  jump: 0.5,
  height: 1.13, // 跳入浴盆用时（秒）、跳跃高度（米）
  shore: 0.025, // 岸边额外留白，按池塘半径的比例
  bowlGap: 0.96,
  tubGap: 1.26, // 绕行食盆、浴盆时的最小中心距离，米
};
const limit = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const depth = (p: Point) => 1 - Math.hypot((p.x - map.pond.x) / map.pond.rx, (p.z - map.pond.z) / map.pond.rz);
// 导航拐点在设施的外侧。小鸡的可通行范围截至池岸。
const corners = [
  [-6.2, -0.13],
  [-3.15, -0.13],
  [-5.9, 1.45],
  [-3.12, 1.45],
  [-4.5, 2.86],
  [1.44, -3],
  [1.44, 0.53],
  [3.3, 0.52],
  [4.6, 0.52],
  [6.1, 0.54],
  [6.28, 2],
  [6.13, 3.5],
  [4.6, 3.52],
  [3.2, 3.5],
  [3.13, 2],
].map(([x, z]) => ({ x, z }));
const blocked = (p: Point, duck: boolean) =>
  (!duck && depth(p) > -cfg.shore) ||
  dist(p, map.bowl) < cfg.bowlGap ||
  dist(p, map.tub) < cfg.tubGap ||
  (p.x < -2.7 && p.z < -0.4);
function destination(p: Point, duck: boolean): Point {
  const [l, r, b, f] = map.bounds;
  const point = { x: limit(p.x, l, r), z: limit(p.z, b, f) };
  // 池后的小块陆地和主草地不连通。
  if (!duck && (depth(point) > -cfg.shore || (point.x > map.pond.x && point.z < map.pond.z))) return map.bank;
  if (!blocked(point, duck)) return point;
  return corners.reduce((best, c) => (dist(c, point) < dist(best, point) ? c : best));
}
function route(origin: Point, goal: Point, duck: boolean): Point[] {
  function clear(a: Point, b: Point) {
    const n = Math.ceil(dist(a, b) / 0.14);
    for (let j = 1; j < n; j++) {
      const p = { x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n };
      if (blocked(p, duck)) return false;
    }
    return true;
  }
  if (clear(origin, goal)) return [goal];
  const open = new Set([origin, ...corners, goal]);
  const costs = new Map([[origin, 0]]),
    prev = new Map<Point, Point>();
  while (open.size) {
    let best: Point | undefined,
      score = Infinity;
    for (const p of open) {
      const cost = costs.get(p) ?? Infinity;
      if (cost < score) {
        best = p;
        score = cost;
      }
    }
    if (!best) return [];
    if (best === goal) {
      const steps: Point[] = [];
      for (let p = goal; p !== origin; p = prev.get(p)!) steps.unshift(p);
      return steps;
    }
    open.delete(best);
    for (const p of open) {
      const next = score + dist(best, p);
      if (next < (costs.get(p) ?? Infinity) && clear(best, p)) {
        costs.set(p, next);
        prev.set(p, best);
      }
    }
  }
  return [];
}

function create() {
  const pos = { x: 0, z: 0 };
  let path: Point[] = [],
    job: Job | '' = '',
    yaw = 0,
    duck = false,
    night = false,
    reaction: Reaction | '' = '',
    duration = 0;
  let wait = 0,
    wasHungry = false,
    eaten = 0,
    bathing = false,
    inBath = false,
    chasing = false,
    initialized = false;
  let special = true,
    jump = 0;
  function go(p: Point, task: Job = 'walk'): Point | undefined {
    if (night || (bathing && task !== 'bath')) return;
    const target = destination(p, duck);
    path = route({ ...pos }, target, duck);
    job = task;
    if (task === 'chase' || task === 'walk' || task === 'eat') duration = 0;
    wait = cfg.roam[0];
    return target;
  }
  function react(action: Reaction, seconds: number) {
    duration = seconds;
    reaction = action;
  }
  function welcome(i: Status) {
    if (night || bathing) return;
    if (i.health === 'healthy' && !i.hungry) go({ x: 0, z: 1.45 }, 'welcome');
    else if (i.health === 'weak') react('weak', cfg.arrive);
  }
  function wake(i: Status) {
    Object.assign(pos, { x: -4.8, z: -0.16 });
    yaw = 0;
    path = [];
    job = '';
    inBath = false;
    welcome(i);
  }
  function update(dt: number, s: Pick<State, 'species'>, i: Status, mode: string): Pose {
    duck = s.species === 'duck';
    const newDay = night && !i.night;
    night = i.night;
    if (!initialized || newDay) {
      initialized = true;
      eaten = i.mealsEaten;
      wake(i);
      wasHungry = false;
    }
    if (mode !== 'bath' && bathing) {
      bathing = false;
      path = [];
      job = '';
      inBath = false;
      wait = cfg.roam[0];
      wasHungry = false;
    }
    duration = Math.max(0, duration - dt);
    if (night) {
      inBath = false;
      jump = 0;
      return {
        ...map.nest,
        y: 0.32,
        yaw: 0,
        action: duration > 0 && reaction === 'pet' ? 'sleepPet' : i.covered ? 'cover' : 'sleep',
      };
    }
    if (mode === 'bath' && !bathing) {
      bathing = true;
      duration = 0;
      go(map.tubStep, 'bath');
    }
    if (!bathing && (i.mealsEaten > eaten || (i.hungry && !wasHungry))) {
      go(map.feeding, i.hungry ? 'hungry' : 'eat');
      eaten = i.mealsEaten;
    }
    wasHungry = i.hungry;
    if (mode === 'details' || mode === 'petting') {
      yaw *= Math.exp(-dt * cfg.turn);
    } else if (!inBath && jump === 0 && duration <= 0) {
      if (path.length) {
        const p = path[0],
          d = dist(pos, p);
        const speed =
          (depth(pos) > 0
            ? cfg.swim
            : job === 'chase' || job === 'welcome' || job === 'bath'
              ? cfg.run
              : cfg.walk) * (i.health === 'healthy' ? 1 : cfg.weakSpeed);
        const f = Math.min(1, (speed * dt) / Math.max(0.0001, d));
        const angle = Math.atan2(p.x - pos.x, p.z - pos.z) - yaw;
        if (d > 0.02) yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * cfg.turn));
        pos.x += (p.x - pos.x) * f;
        pos.z += (p.z - pos.z) * f;
        if (f === 1) path.shift();
      }
      if (!path.length) {
        if (job === 'bath') {
          inBath = true;
          yaw = 0;
        }
        if (job === 'eat') {
          yaw = -Math.PI / 2;
          react('eat', cfg.snack);
        }
        if (job === 'welcome') {
          yaw = 0;
          react('greet', cfg.arrive);
        }
        if (job === 'wander') react(duck ? 'preen' : 'peck', cfg.arrive);
        job = '';
        wait -= dt;
        if (wait <= 0 && !inBath && !chasing && !i.hungry && i.health !== 'resting') {
          const goal = special && duck ? map.pond : { x: Math.random() * 6 - 3, z: Math.random() * 4 - 1.4 };
          special = !special;
          go(goal, 'wander');
          wait = cfg.roam[0] + Math.random() * (cfg.roam[1] - cfg.roam[0]);
        }
      }
    }
    const water = duck ? limit(depth(pos) * 5, 0, 1) : 0;
    let action: Pose['action'] = i.health === 'healthy' ? 'idle' : i.health === 'weak' ? 'weak' : 'sick';
    if (path.length && mode !== 'details') action = ['chase', 'welcome', 'bath'].includes(job) ? 'run' : 'walk';
    if (water > 0) action = 'swim';
    if (duration > 0 && reaction) action = reaction;
    jump = limit(jump + (dt * (inBath ? 1 : -1)) / cfg.jump, 0, 1);
    if (jump > 0)
      return {
        x: pos.x + (map.tub.x - pos.x) * jump,
        z: map.tub.z,
        y: (0.75 - 0.42 * i.size) * jump + 4 * cfg.height * jump * (1 - jump),
        yaw: 0,
        action: jump === 1 ? 'bath' : 'greet',
      };
    return { ...pos, y: -0.42 * water * i.size, yaw, action, water };
  }
  return {
    update,
    welcome,
    go,
    get inBath() {
      return inBath && jump === 1;
    },
    touch() {
      react('pet', cfg.caress);
    },
    chase(p: Point) {
      chasing = true;
      go(p, 'chase');
    },
    release() {
      chasing = false;
      if (job === 'chase') {
        job = '';
        path = [];
        wait = 0;
      }
    },
  };
}
export const Motion = { create, map, cfg, dist, depth, destination, route };
