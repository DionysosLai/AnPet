// AnPet 养成规则。由调用方传入设备时间，持久化 initial() 返回的对象即可。
// 与 HTML 原型使用相同的存档结构。设备时间和累计时长均以毫秒记录。
export interface State {
  phase: 'setup' | 'choose' | 'name' | 'egg' | 'pet';
  coins: number;
  species: 'chick' | 'duck';
  name: string;
  mark: number;
  last: number;
  offset: number;
  warmedMs: number;
  creditMs: number;
  foodMs: number;
  dirtMs: number;
  aloneMs: number;
  growthMs: number;
  restMs: number;
  health: 'healthy' | 'weak' | 'sick' | 'resting';
  meals: number;
  mealsEaten: number;
  covered: boolean;
}

// time 为应用调试偏移后的毫秒时间戳，其他时长统一转换为小时。
export interface Info {
  time: number;
  night: boolean;
  debug: boolean;
  stage: 0 | 1 | 2;
  size: number;
  growth: number;
  health: State['health'];
  hungry: boolean;
  dirty: boolean;
  lonely: boolean;
  covered: boolean;
  mealsEaten: number;
  nextMeal: number;
  restLeft: number;
  warmed: number;
  credit: number;
  total: number;
  cost: number;
  fullCost: number;
  ready: boolean;
}

export type Action =
  | 'setup'
  | 'grant'
  | 'choose'
  | 'back'
  | 'name'
  | 'buy'
  | 'hatch'
  | 'feed'
  | 'wash'
  | 'cover'
  | 'pet'
  | 'skip'
  | 'clock'
  | 'day'
  | 'night'
  | 'ready'
  | 'hungry'
  | 'dirty'
  | 'lonely'
  | 'sick'
  | 'stage';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const config = {
  incubationHours: { chick: 72, duck: 72 }, // 各物种所需总保温时长，小时
  hoursPerCoin: 6, // 每枚宠物币可买的保温小时数
  maxGrant: 9999, // 每次家长发放上限，枚
  maxName: 8, // 名字上限，Unicode 码点数
  wake: 7,
  sleep: 21, // 本地起床、入睡整点，24 小时制，起床早于入睡
  capacity: 2, // 食盆容量，餐。一次拖入一份饲料，一份就是一餐
  hungerHours: 4, // 吃饱到再次饥饿所需清醒小时数
  dirtyHours: 12, // 洗净到再次脏污所需清醒小时数
  lonelyHours: 8, // 缺少陪伴的清醒小时数，抚摸、逗玩或盖被后重新累计
  hungerWeak: 3, // 挨饿到虚弱的清醒小时数
  hungerSick: 8, // 挨饿到生病的清醒小时数，含虚弱前的时间
  dirtyWeak: 4, // 脏污到虚弱的清醒小时数
  dirtySick: 10, // 脏污到生病的清醒小时数，含虚弱前的时间
  weakRate: 0.5, // 虚弱时的成长倍率
  restHours: 3, // 生病后吃饱且干净时所需休养小时数，跨夜继续
  growDays: 5, // 成长期起点，累计有效成长天数
  adultDays: 14, // 成年起点，累计有效成长天数
  sizes: [1, 1.2, 1.45], // 出生、成长、成年时相对初生的体型倍率
  marks: 3, // 每个物种的花纹种类数
};

const ms = (hours: number) => Math.round(hours * HOUR);
const isNight = (time: number) => {
  const hour = new Date(time).getHours();
  return hour < config.wake || hour >= config.sleep;
};
// 按本地日历取边界，跨午夜或夏令时不能直接加固定时长。
function nextBoundary(time: number) {
  const date = new Date(time);
  const hour = date.getHours();
  if (hour >= config.sleep) date.setDate(date.getDate() + 1);
  return date.setHours(isNight(time) ? config.wake : config.sleep, 0, 0, 0);
}

function initial(nowMs: number): State {
  return {
    phase: 'setup',
    coins: 0,
    species: 'chick',
    name: '',
    mark: 0,
    last: nowMs,
    offset: 0,
    warmedMs: 0,
    creditMs: 0,
    foodMs: 0,
    dirtMs: 0,
    aloneMs: 0,
    growthMs: 0,
    restMs: 0,
    health: 'healthy',
    meals: 0,
    mealsEaten: 0,
    covered: false,
  };
}

const hungry = (s: State) => s.foodMs >= ms(config.hungerHours);
const dirty = (s: State) => s.dirtMs >= ms(config.dirtyHours);
const totalMs = (s: State) => ms(config.incubationHours[s.species]);
const limits = (delay: number, weak: number, sick: number) => [ms(delay), ms(delay + weak), ms(delay + sick)];
const foodLimits = () => limits(config.hungerHours, config.hungerWeak, config.hungerSick);
const dirtLimits = () => limits(config.dirtyHours, config.dirtyWeak, config.dirtySick);

function settle(s: State, night: boolean): void {
  if (s.phase !== 'pet') return;
  if (!night) {
    s.covered = false;
    if (hungry(s) && s.meals > 0) {
      s.meals--;
      s.mealsEaten++;
      s.foodMs = 0;
    }
  }
  const food = foodLimits(),
    dirt = dirtLimits();
  const needsCare = hungry(s) || dirty(s);
  if (s.health === 'sick' || s.health === 'resting' || s.foodMs >= food[2] || s.dirtMs >= dirt[2]) {
    s.health = needsCare ? 'sick' : 'resting';
  } else if (s.foodMs >= food[1] || s.dirtMs >= dirt[1]) {
    s.health = 'weak';
  } else if (!needsCare) {
    s.health = 'healthy';
  }
}

// 每个区间内作息、成长速度、休养状态都不变。在线与离线走同一条路径，
// 只在吃饭、需求变化、健康变化或睡醒时分段，不逐秒遍历离线时间。
function elapse(s: State, start: number, end: number): void {
  if (s.phase === 'egg') {
    const used = Math.min(end - start, s.creditMs, Math.max(0, totalMs(s) - s.warmedMs));
    s.warmedMs += used;
    s.creditMs -= used;
    return;
  }
  if (s.phase !== 'pet') return;
  const food = foodLimits(),
    dirt = dirtLimits();
  let time = start;
  settle(s, isNight(time));
  while (time < end) {
    const night = isNight(time);
    let dt = Math.min(end, nextBoundary(time)) - time;
    if (!night) {
      for (const point of food) if (point > s.foodMs) dt = Math.min(dt, point - s.foodMs);
      for (const point of dirt) if (point > s.dirtMs) dt = Math.min(dt, point - s.dirtMs);
    }
    if (s.health === 'resting') {
      const left = Math.max(0, ms(config.restHours) - s.restMs);
      dt = Math.min(dt, left);
      s.restMs += dt;
      if (dt === left) {
        s.health = 'healthy';
        s.restMs = 0;
      }
    } else if (s.health !== 'sick') {
      s.growthMs += dt * (s.health === 'weak' ? config.weakRate : 1);
    }
    if (!night) {
      s.foodMs += dt;
      s.dirtMs += dt;
      s.aloneMs += dt;
    }
    time += dt;
    settle(s, isNight(time));
  }
}

function advance(s: State, nowMs: number): void {
  // 设备时间回拨时，已经结算过的区间不再重复计算。
  if (!Number.isFinite(nowMs) || nowMs <= s.last) return;
  elapse(s, s.last + s.offset, nowMs + s.offset);
  s.last = nowMs;
}

function info(s: State): Info {
  const time = s.last + s.offset;
  const days = s.growthMs / DAY;
  const stage = days >= config.adultDays ? 2 : days >= config.growDays ? 1 : 0;
  const stages = [0, config.growDays, config.adultDays];
  const scale = config.sizes;
  const size =
    stage === 2
      ? scale[2]
      : scale[stage] +
        ((scale[stage + 1] - scale[stage]) * (days - stages[stage])) / (stages[stage + 1] - stages[stage]);
  const total = totalMs(s);
  const coinMs = ms(config.hoursPerCoin);
  return {
    time,
    night: isNight(time),
    debug: s.offset !== 0,
    stage,
    size,
    growth: s.growthMs / HOUR,
    health: s.health,
    hungry: hungry(s),
    dirty: dirty(s),
    lonely: s.aloneMs >= ms(config.lonelyHours),
    covered: s.covered,
    mealsEaten: s.mealsEaten,
    nextMeal: Math.max(0, ms(config.hungerHours) - s.foodMs) / HOUR,
    restLeft: Math.max(0, ms(config.restHours) - s.restMs) / HOUR,
    warmed: s.warmedMs / HOUR,
    credit: s.creditMs / HOUR,
    total: total / HOUR,
    cost: Math.ceil(Math.max(0, total - s.warmedMs - s.creditMs) / coinMs),
    fullCost: Math.ceil(total / coinMs),
    ready: s.warmedMs >= total,
  };
}

const validAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

// act 不读设备或 DOM。执行操作之前由调用方先 advance 到当前时间。
function act(s: State, action: Action, value?: number | string): string {
  const view = info(s);
  const wrongStep = '现在还不能这样做哦';
  switch (action) {
    case 'setup':
    case 'grant':
      if ((action === 'setup') !== (s.phase === 'setup')) return wrongStep;
      if (!validAmount(value) || value > config.maxGrant) return `请输入 1 到 ${config.maxGrant} 之间的整数`;
      s.coins += value;
      if (action === 'setup') s.phase = 'choose';
      break;
    case 'choose':
      if (s.phase !== 'choose' || (value !== 'chick' && value !== 'duck')) return wrongStep;
      s.species = value;
      s.phase = 'name';
      break;
    case 'back':
      if (s.phase !== 'name') return wrongStep;
      s.phase = 'choose';
      break;
    case 'name': {
      if (s.phase !== 'name') return wrongStep;
      const name = typeof value === 'string' ? value.trim() : '';
      if (!name) return '先给宠物起个名字吧';
      if (Array.from(name).length > config.maxName) return `名字最多 ${config.maxName} 个字`;
      s.name = name;
      s.phase = 'egg';
      break;
    }
    case 'buy':
      if (s.phase !== 'egg' || !view.cost) return '保温时间已经够啦';
      if (!validAmount(value) || value > view.cost) return `这次最多花 ${view.cost} 币`;
      if (value > s.coins) return '宠物币不够啦，请家长帮忙';
      s.coins -= value;
      s.creditMs = Math.min(totalMs(s) - s.warmedMs, s.creditMs + value * ms(config.hoursPerCoin));
      break;
    case 'hatch':
      if (s.phase !== 'egg') return wrongStep;
      if (!view.ready) return '还需要继续保温哦';
      s.phase = 'pet';
      s.mark = Math.floor(Math.random() * config.marks);
      break;
    case 'feed':
      if (s.phase !== 'pet') return wrongStep;
      if (s.meals >= config.capacity) return '食盆已经装满啦';
      s.meals++;
      break;
    case 'wash':
      if (s.phase !== 'pet') return wrongStep;
      if (view.night) return '等睡醒再洗澡吧';
      s.dirtMs = 0;
      break;
    case 'cover':
      if (s.phase !== 'pet' || !view.night) return '睡觉时再盖被子吧';
      s.covered = true;
      s.aloneMs = 0;
      break;
    case 'pet':
      if (s.phase !== 'pet') return wrongStep;
      s.aloneMs = 0;
      break;

    // 调试操作独立于正式参数。快进模拟离线，切换作息只移动钟面。
    case 'skip': {
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value <= 0 ||
        !Number.isFinite(new Date(view.time + ms(value)).getTime())
      ) {
        return '请输入有效的快进时长';
      }
      elapse(s, view.time, view.time + ms(value));
      s.offset += ms(value);
      break;
    }
    case 'clock':
      s.offset = 0;
      break;
    case 'day':
    case 'night':
      s.offset = new Date(view.time).setHours(action === 'day' ? config.wake : config.sleep, 0, 0, 0) - s.last;
      break;
    case 'ready':
      if (s.phase !== 'egg') return wrongStep;
      s.warmedMs = totalMs(s);
      s.creditMs = 0;
      break;
    case 'hungry':
    case 'dirty':
    case 'lonely':
    case 'sick':
      if (s.phase !== 'pet') return wrongStep;
      if (action === 'hungry' || action === 'sick') {
        s.meals = 0;
        s.foodMs = ms(config.hungerHours);
      }
      if (action === 'dirty' || action === 'sick') s.dirtMs = ms(config.dirtyHours);
      if (action === 'lonely') s.aloneMs = ms(config.lonelyHours);
      if (action === 'sick') {
        s.health = 'sick';
        s.restMs = 0;
      }
      break;
    case 'stage':
      if (s.phase !== 'pet' || (value !== 0 && value !== 1 && value !== 2)) return wrongStep;
      s.growthMs = [0, config.growDays, config.adultDays][value] * DAY;
      break;
    default:
      return wrongStep;
  }
  settle(s, isNight(s.last + s.offset));
  return '';
}

export const Rules = { config, initial, advance, act, info };
