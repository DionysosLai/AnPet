// 坐标原点在脚下，正面为 +Z。根节点的位置、朝向和成长缩放由小院控制。
import { Color, Material, MeshRenderer, Node, gfx, utils } from 'cc';

const { sin, cos, PI, abs, max, min, sqrt } = Math;
const tau = 2 * PI;
const up = (v: number) => max(0, min(1, v));
function ease(v: number) {
  v = up(v);
  return v * v * (3 - 2 * v);
}

function group(parent: Node, x = 0, y = 0, z = 0, name = 'Joint') {
  const node = new Node(name);
  node.layer = parent.layer;
  node.setPosition(x, y, z);
  parent.addChild(node);
  return node;
}

// 动作角度沿用 X、Y、Z 本地轴依次旋转的弧度值，直接组合四元数。
function turn(node: Node, x: number, y: number, z: number) {
  const a = sin(x / 2),
    b = sin(y / 2),
    c = sin(z / 2);
  const u = cos(x / 2),
    v = cos(y / 2),
    w = cos(z / 2);
  node.setRotation(a * v * w + u * b * c, u * b * w - a * v * c, u * v * c + a * b * w, u * v * w - a * b * c);
}

function palette(root: Node, shell = false) {
  const material = new Material();
  material.initialize({
    effectName: 'builtin-unlit',
    defines: { USE_VERTEX_COLOR: true },
    // 蛋壳碎片为双面，破壳时淡出。保留深度写入让背面的斑点被前面的壳遮住。
    technique: shell ? 1 : 0,
    states: shell
      ? { rasterizerState: { cullMode: gfx.CullMode.NONE }, depthStencilState: { depthWrite: true } }
      : {},
  });
  root.once(Node.EventType.NODE_DESTROYED, () => material.destroy());
  const tint = new Color();
  let lastNight = -1,
    lastAlpha = -1;
  function shade(night: number, alpha = 1) {
    const n = Math.round(up(night) * 255),
      a = Math.round(up(alpha) * 255);
    if (n === lastNight && a === lastAlpha) return;
    lastNight = n;
    lastAlpha = a;
    tint.set(255 - Math.round(n * 0.25), 255 - Math.round(n * 0.19), 255 - Math.round(n * 0.06), a);
    material.setProperty('mainColor', tint);
  }
  return { material, shade };
}

type RGB = [number, number, number];

// 3.8.8 的 builtin-unlit 会将顶点色平方。在线性空间混色、烘焙光照后开方回到 sRGB。
function linear(hex: number): RGB {
  return [((hex >> 16) / 255) ** 2, (((hex >> 8) & 255) / 255) ** 2, ((hex & 255) / 255) ** 2];
}

// 一个可独立活动的部位合并成一份静态网格，后续动画只更新关节与材质。
function paint(parent: Node, material: Material, name: string, unshaded = false) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];

  function vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    top: RGB,
    bottom = top,
    mix = up(0.58 + ny * 0.62),
  ) {
    positions.push(x, y, z);
    const sun = max(0, -0.46 * nx + 0.79 * ny + 0.404 * nz);
    const intensity = unshaded ? 1 : 0.595 + 0.06 * ny + 0.565 * sun;
    for (let i = 0; i < 3; i++) {
      const c = bottom[i] + (top[i] - bottom[i]) * mix;
      colors.push(sqrt(min(1, intensity * c)));
    }
    colors.push(1);
  }
  function quad(stride: number, topPole = false, bottomPole = false) {
    const k = positions.length / 3 - 1;
    if (!bottomPole) indices.push(k - stride - 1, k - stride, k);
    if (!topPole) indices.push(k, k - 1, k - stride - 1);
  }

  function oval(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
    shade = color,
    n = 12,
    pattern?: RGB[],
  ) {
    const top = linear(color),
      base = linear(shade);
    const rows = pattern ? 32 : Math.floor(n * 0.7);
    const sx = sin(rx),
      sy = sin(ry),
      sz = sin(rz),
      cx = cos(rx),
      cy = cos(ry),
      cz = cos(rz);
    // 模型局部顶点先缩放，再按 X、Y、Z 的顺序旋转。法线用逆转置变换。
    const a = cz * cy,
      b = cz * sy * sx - sz * cx,
      c = cz * sy * cx + sz * sx;
    const e = sz * cy,
      f = sz * sy * sx + cz * cx,
      g = sz * sy * cx - cz * sx;
    const p = -sy,
      q = cy * sx,
      r = cy * cx;
    for (let i = 0; i <= n; i++) {
      const sa = sin((i * tau) / n),
        ca = cos((i * tau) / n);
      for (let j = 0; j <= rows; j++) {
        const v = (j * PI) / rows;
        const xx = sa * sin(v),
          yy = cos(v),
          zz = ca * sin(v);
        const u = xx * w,
          t = yy * h,
          l = zz * d;
        const ax = xx / w,
          ay = yy / h,
          az = zz / d;
        const len = sqrt(ax * ax + ay * ay + az * az);
        const swatch = pattern?.[Number(i % 6 < 3) + Number(j % 5 < 2)];
        vertex(
          x + a * u + b * t + c * l,
          y + e * u + f * t + g * l,
          z + p * u + q * t + r * l,
          (a * ax + b * ay + c * az) / len,
          (e * ax + f * ay + g * az) / len,
          (p * ax + q * ay + r * az) / len,
          swatch || top,
          swatch || base,
        );
        if (i && j) quad(rows + 1, j === 1, j === rows);
      }
    }
  }

  // 在曲线采样点上构造六边形截面。眼睑与蛋壳裂缝都沿表面延伸。
  function line(color: number, path: number[][], radius: number) {
    const rgb = linear(color);
    for (let i = 0; i < path.length; i++) {
      const [x, y, z] = path[i];
      const prev = path[max(0, i - 1)],
        next = path[min(path.length - 1, i + 1)];
      const dx = next[0] - prev[0],
        dy = next[1] - prev[1],
        dz = next[2] - prev[2];
      const len = Math.hypot(dx, dy, dz);
      const length = Math.hypot(dx, dz);
      const ux = -dz / length,
        uz = dx / length;
      const vx = (dy * uz) / len,
        vy = (dz * ux - dx * uz) / len,
        vz = (-dy * ux) / len;
      for (let j = 0; j <= 6; j++) {
        const s = sin((tau * j) / 6),
          c = cos((tau * j) / 6);
        const nx = ux * c + vx * s,
          ny = vy * s,
          nz = uz * c + vz * s;
        vertex(x + nx * radius, y + ny * radius, z + nz * radius, nx, ny, nz, rgb);
        if (i && j) quad(7);
      }
    }
  }
  function finish() {
    const node = group(parent, 0, 0, 0, name);
    const renderer = node.addComponent(MeshRenderer);
    const mesh = utils.MeshUtils.createMesh({ positions, colors, indices }, undefined, {
      calculateBounds: true,
    });
    renderer.setSharedMaterial(material, 0);
    renderer.mesh = mesh;
    node.once(Node.EventType.NODE_DESTROYED, () => mesh.destroy());
    return node;
  }
  return { oval, line, finish, vertex, quad };
}

type Brush = ReturnType<typeof paint>;
// 薄的贴花顺着头部曲面排列，转到侧面时不会悬空。
function faceSpot(paint: Brush, color: number, x: number, y: number, w: number, h: number, tilt = 0) {
  const z = Math.sqrt(max(0, 1 - x * x - y * y));
  paint.oval(color, x, y, z, w, h, 0.038, -Math.asin(y), Math.atan2(x, z), tilt);
}

function buildHead(
  rig: Node,
  duck: boolean,
  stage: number,
  mark: number,
  coat: number,
  shadow: number,
  matte: Material,
) {
  const adult = stage === 2;
  const head = group(rig, 0, 0, 0, 'Head');
  const face = group(head);
  face.setScale(0.55 - stage * 0.055, 0.515 - stage * 0.057, 0.512 - stage * 0.043);
  const feathers = paint(face, matte, 'Feathers');
  feathers.oval(coat, 0, 0, 0, 1, 1, 1, 0, 0, 0, shadow, 32);
  const ink = 0x452620,
    orange = 0xff9c24,
    gold = 0xffc13a;
  const eyes = group(face);
  const iris = paint(eyes, matte, 'Iris');
  const lights = paint(eyes, matte, 'Sparkle', true);
  const smiling = paint(face, matte, 'Smiling');
  const resting = paint(face, matte, 'Resting');
  const brows = paint(face, matte, 'Brows');

  for (const s of [-1, 1]) {
    // 深栗色眼珠、浅色下缘和两点反光，眨眼时一起缩放。
    const x = s * 0.459;
    const a = stage === 0 ? 0.169 : 0.151;
    iris.oval(0x301c1d, x, 0.065, 0.883, a, a * 1.13, 0.098, 0, s * 0.42, 0, 0x8d4623, 18);
    iris.oval(0x21151e, x, 0.079, 0.91, a * 0.9, a * 0.98, 0.09, 0, s * 0.42);
    lights.oval(0xfffefa, x - 0.039 + s * 0.032, 0.139, 0.991 + s * 0.017, 0.051, 0.056, 0.022);
    lights.oval(0xffe4af, x + 0.043 + s * 0.028, 0.02, 0.987 - s * 0.02, 0.026, 0.026, 0.017);
    const lid = (brush: Brush, sign: number) => {
      const pts = [];
      for (let j = -2; j <= 2; j++) {
        const xx = x + j * 0.084,
          y = 0.04 + sign * (0.065 - j * j * 0.026);
        pts.push([xx, y, Math.sqrt(1 - xx * xx - y * y) + 0.018]);
      }
      brush.line(ink, pts, 0.033);
    };
    lid(smiling, 1);
    lid(resting, -1);
    brows.line(
      ink,
      [
        [s * 0.29, 0.382, 0.887],
        [s * 0.41, 0.346, 0.857],
        [s * 0.56, 0.29, 0.792],
      ],
      0.027,
    );
    faceSpot(feathers, 0xff9470, s * 0.612, -0.193, 0.165, 0.108);
    faceSpot(feathers, 0xffcca0, s * 0.595, -0.165, 0.047, 0.024);
    if (!adult) {
      // 颊侧朝后生长的绒羽，转到侧面能看见两层。
      feathers.oval(coat, s * 0.916, -0.165, -0.015, 0.107, 0.115, 0.247, 0.238, -s * 0.387, 0, shadow);
      feathers.oval(coat, s * 0.89, -0.297, -0.01, 0.084, 0.096, 0.18, 0.334, -s * 0.456, 0, shadow);
    }
  }
  iris.finish();
  lights.finish();
  const smile = smiling.finish(),
    closed = resting.finish(),
    worried = brows.finish();

  // 鸭喙宽而扁，小鸡嘴尖而短。下喙绕嘴角转动。
  const lower = group(face, 0, -0.194, 0.93);
  const bill = paint(lower, matte, 'Bill');
  const bw = duck ? 0.389 : 0.24,
    bd = duck ? 0.371 : 0.235;
  bill.oval(0xf7821a, 0, -0.062, bd * 0.48, bw * 0.88, 0.097, bd * 0.96, 0, 0, 0, 0xe2510c, 18);
  bill.oval(0x953e23, 0, -0.014, bd * 0.48, bw * 0.9, 0.068, bd, 0, 0, 0, undefined, 18);
  bill.finish();
  feathers.oval(gold, 0, -0.131, 0.93 + bd * 0.48, bw, duck ? 0.125 : 0.16, bd * 1.1, 0.036, 0, 0, orange, 24);
  if (duck) {
    for (const s of [-1, 1]) feathers.oval(0xc96018, s * 0.112, -0.023, 1.19, 0.032, 0.019, 0.049);
  } else if (adult) {
    for (const s of [-1, 1])
      feathers.oval(0xfb5437, s * 0.092, -0.473, 0.917, 0.128, 0.252, 0.111, 0.17, 0, -s * 0.21, 0xc12221);
  }

  if (!duck && stage) {
    // 冠与羽色随阶段变化。
    for (let i = 0; i < 3; i++) {
      feathers.oval(
        0xff5641,
        0,
        0.943 - i * 0.028,
        0.32 - i * 0.353,
        0.155,
        (adult ? 0.42 : 0.255) - abs(i - 1) * 0.081,
        0.268,
        -0.21,
        0,
        0,
        0xda2720,
      );
    }
  } else if (!adult) {
    const lean = duck ? -0.77 : 0.52;
    feathers.oval(coat, -0.12, 0.943, 0.051, 0.114, 0.313, 0.129, -0.412, 0, lean, shadow);
    feathers.oval(coat, 0.045, 0.955, 0.026, 0.095, 0.261, 0.116, -0.381, 0, lean - 0.189, shadow);
    feathers.oval(coat, 0.185, 0.929, 0.031, 0.078, 0.212, 0.098, -0.412, 0, lean - 0.436, shadow);
  }
  if (mark === 0) {
    // 额心的两瓣浅栗色小羽毛。
    for (const s of [-1, 1]) faceSpot(feathers, 0xc98647, s * 0.067, 0.692, 0.092, 0.153, -0.52 * s);
  } else if (mark === 2) {
    for (let i = 0; i < 3; i++) {
      faceSpot(feathers, 0xbb7543, -0.39 - 0.125 * i, 0.595 + 0.044 * i, 0.056, 0.137 - i * 0.021, -0.51);
    }
  }
  feathers.finish();

  const stain = paint(face, matte, 'Stain');
  faceSpot(stain, 0x8e5b36, 0.58, 0.57, 0.172, 0.131);
  faceSpot(stain, 0x956641, 0.699, 0.451, 0.112, 0.16);
  faceSpot(stain, 0xa36c42, 0.358, 0.59, 0.047, 0.067);
  return { head, eyes, lower, smile, closed, worried, stain: stain.finish() };
}

function buildBody(
  rig: Node,
  duck: boolean,
  stage: number,
  mark: number,
  coat: number,
  shadow: number,
  matte: Material,
) {
  const adult = stage === 2;
  const body = paint(rig, matte, 'Body');
  const chest = duck && adult ? 0xfffaee : 0xfff5cb;
  const back = !duck && adult ? 0xc97530 : coat;
  const tip = adult && !duck ? 0x335451 : shadow;
  const depth = 0.56 + 0.096 * stage + (duck ? 0.08 : 0);
  body.oval(back, 0, 0, -0.08, 0.492, 0.445, depth, 0.04, 0, 0, shadow, 26);
  body.oval(chest, 0, -0.057, depth * 0.336, 0.417, 0.391, depth * 0.663, 0.145, 0, 0, 0xffd486, 20);
  for (const s of [-1, 1]) {
    // 胸前细小的浅色羽尖。
    body.oval(0xffedb2, s * 0.044, -0.046, depth, 0.031, 0.076, 0.012, 0.015, 0.063 * s, -0.58 * s);
    body.oval(0xffedb2, s * 0.15, 0.012, depth * 0.931, 0.026, 0.052, 0.014, 0.015, 0.28 * s, -0.58 * s);
  }
  if (stage) body.oval(coat, 0, 0.263, 0.174, 0.33, 0.46, 0.345, 0.342, 0, 0, shadow, 20);
  for (let j = -1; j <= 1; j++) {
    const spread = duck ? 0.16 : 0.31;
    body.oval(
      tip,
      j * 0.114,
      0.176 + spread * 0.281 * stage,
      -depth,
      0.122,
      0.119,
      0.273 + 0.047 * stage,
      spread * (1 + stage) + 0.225,
      j * 0.222,
      -0.1 * j,
      shadow,
    );
  }
  body.finish();
  const dirt = paint(rig, matte, 'Dirt');
  dirt.oval(0x95592f, -0.139, -0.112, depth * 0.953, 0.112, 0.079, 0.042, 0, -0.3, 0.34);
  dirt.oval(0xa36c42, -0.035, -0.166, depth * 0.979, 0.064, 0.072, 0.027);
  const stains = [dirt.finish()];
  const wings = [],
    feet = [];
  for (const s of [-1, 1]) {
    const wing = group(rig, s * 0.392, 0.161, 0.076);
    const plumage = paint(wing, matte, 'Plumage');
    const lg = 0.359 + 0.085 * stage;
    plumage.oval(coat, 0.041 * s, -0.128, -0.136, 0.122, 0.233, lg, -0.284, 0, 0, shadow, 18);
    for (let j = 0; j < 2 + stage; j++) {
      const c = adult && j < 2 ? tip : j % 2 === 0 ? chest : coat;
      plumage.oval(
        c,
        0.083 * s,
        -0.256 + j * 0.074,
        -0.277 - 0.05 * stage,
        0.081,
        0.091,
        lg * 0.779,
        -0.391 + j * 0.161,
        0.04 * s,
        0,
        shadow,
      );
    }
    if (mark === 1) {
      plumage.oval(0xb9723e, s * 0.151, -0.105, -0.018, 0.034, 0.088, 0.105, -0.295);
      plumage.oval(0xc08545, s * 0.166, -0.154, -0.212, 0.032, 0.068, 0.061);
    }
    plumage.finish();
    wings.push(wing);
    const grime = paint(wing, matte, 'Grime');
    grime.oval(0x875539, s * 0.156, -0.211, -0.087, 0.028, 0.073, 0.079);
    grime.oval(0x935e36, s * 0.141, -0.071, -0.154, 0.041, 0.044, 0.043);
    stains.push(grime.finish());

    // 脚跟是局部旋转中心，鸭有蹼，鸡趾分开。
    const foot = group(rig.parent!, s * 0.188, 0.062, 0);
    const toes = paint(foot, matte, 'Toes');
    const orange = 0xff8b21;
    toes.oval(orange, 0, 0.174, -0.022, 0.057, 0.22, 0.056, -0.1);
    if (duck) toes.oval(orange, 0, 0.001, 0.1, 0.149, 0.055, 0.205);
    for (let j = -1; j <= 1; j++) {
      toes.oval(
        orange,
        j * 0.067,
        0,
        0.111,
        duck ? 0.067 : 0.041,
        0.049,
        (duck ? 0.203 : 0.16) - abs(j) * 0.014,
        0,
        j * 0.451,
      );
    }
    toes.finish();
    feet.push(foot);
  }

  // 小方格被子落在身体和两只翅膀外面。
  const quilt = paint(rig, matte, 'Quilt');
  quilt.oval(
    0xfff6d8,
    0,
    -0.051,
    -0.119,
    0.635,
    0.482,
    depth * 1.256,
    0,
    0,
    0,
    undefined,
    56,
    [0xfff6d8, 0xffbb84, 0xe5754d].map(linear),
  );
  const blanket = quilt.finish();
  blanket.active = false;
  return { wings, feet, blanket, stains };
}

/** 传入物种、成长阶段及已保存的花纹编号。更新参数为秒、动作、泥点开关和夜色比例。 */
export function createPet(species: string, stage = 0, mark = 0) {
  const duck = species === 'duck';
  const coat = duck ? [0xffed79, 0xffefb0, 0xfffbec][stage] : [0xffdb56, 0xffbd4b, 0xffc158][stage];
  const shade = duck ? [0xffbf36, 0xffcd55, 0xf1d2a0][stage] : [0xffab26, 0xf18227, 0xc6762f][stage];
  const root = new Node(species),
    hop = group(root),
    rig = group(hop);
  const { material: matte, shade: tint } = palette(root);
  const { wings, feet, blanket, stains } = buildBody(rig, duck, stage, mark, coat, shade, matte);
  const { head, eyes, lower, smile, closed, worried, stain } = buildHead(
    rig,
    duck,
    stage,
    mark,
    coat,
    shade,
    matte,
  );
  stains.push(stain);

  // 运动权重按经过的秒数过渡，动作被触摸打断时也能连贯衔接。
  const blend = {
    step: 0,
    run: 0,
    swim: 0,
    sleep: 0,
    rub: 0,
    greet: 0,
    peck: 0,
    eat: 0,
    preen: 0,
    tired: 0,
    bath: 0,
  };
  const channels = Object.keys(blend) as Array<keyof typeof blend>;
  let last: number | undefined,
    phase = 0;
  function update(t: number, action = 'idle', dirty = false, night = 0) {
    tint(night);
    const dt = last == null ? 0 : max(0, min(0.1, t - last));
    const mix = last == null ? 1 : 1 - Math.exp(-dt * 14);
    last = t;
    const inBed = action === 'sleep' || action === 'cover' || action === 'sleepPet';
    for (const key of channels) {
      let on = action === key;
      if (key === 'step') on = action === 'walk' || action === 'run';
      if (key === 'sleep') on = inBed;
      if (key === 'tired') on = action === 'weak' || action === 'sick';
      if (key === 'rub') on = action === 'pet' || action === 'sleepPet';
      blend[key] += (Number(on) - blend[key]) * mix;
    }
    const { step, run, swim, sleep, rub, greet, peck, eat, preen, tired, bath } = blend;
    phase = (phase + dt * ((duck ? 10 : 12) + run * 5)) % tau;
    const swing = sin(phase);
    const flap = sin(17 * t);
    const breathing = sin(t * (3.28 - sleep * 1.16));
    const bob = step * abs(swing);
    const play = sin(t * 8);
    // 长喙比尖嘴更早碰到草地和食盆，成年后抬高的颈部需多弯一些。
    const groundReach = (duck ? 0.77 : 0.914) + stage * 0.046;
    const bowlReach = (duck ? 0.49 : 0.578) + stage * 0.092;
    const dip = (peck * groundReach + eat * bowlReach) * (0.25 + 0.75 * Math.pow(max(0, play), 0.72));
    const nuzzle = rub * (1 - sleep * 0.57);
    const curtsy = preen * (0.77 + 0.22 * sin(t * 5));
    const sick = action === 'sick';
    const blink = max(0, 1 - abs((t % 3.77) - 1.68) * 13);
    const eyesShut = inBed || action === 'pet' || (action === 'preen' && curtsy > 0.78);
    eyes.active = !eyesShut;
    eyes.setScale(1, max(0.04, (1 - blink) * (1 - 0.51 * tired)), 1);
    smile.active = action === 'pet' || action === 'sleepPet';
    closed.active = !smile.active && eyesShut;
    worried.active = tired > 0.46;
    turn(lower, 0.19 * greet * (1 + play) + dip * 0.34 + 0.145 * run, 0, 0);
    if (action !== 'sleepPet') blanket.active = action === 'cover';
    for (const piece of stains) piece.active = dirty;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const stride = swing * s * step;
      const toeUp = max(0, cos(phase) * s) * step;
      const scratch = i ? peck * max(0, sin(12 * t)) * (1 - dip) : 0;
      const foot = feet[i];
      foot.active = swim + sleep + bath < 0.45;
      foot.setPosition(
        foot.position.x,
        0.058 + 0.146 * toeUp + scratch * 0.082,
        stride * (0.219 + 0.093 * run) + 0.25 * scratch,
      );
      turn(foot, -toeUp * 0.23 + stride * 0.157, s * 0.189, 0);
      const open = (greet + bath * 0.59 + run * 0.54) * (0.875 + flap * 0.37);
      turn(
        wings[i],
        0.109 * breathing + swim * 0.6 * s * play,
        s * (0.12 + 0.37 * swim),
        s * (0.136 + step * 0.142 + open + rub * 0.097),
      );
    }
    hop.setPosition(0, max(0, sin(t * 9)) * greet * 0.249, 0);
    rig.setPosition(
      swing * step * 0.052,
      0.618 +
        breathing * 0.012 +
        bob * 0.074 -
        sleep * 0.157 -
        tired * 0.092 -
        dip * 0.104 +
        0.046 * swim * sin(t * 4) +
        bath * 0.046 * play,
      0,
    );
    turn(
      rig,
      0.147 * run + 0.772 * dip + 0.086 * tired,
      0.046 * swing * step,
      (duck ? 0.158 : 0.067) * step * swing +
        0.053 * swim * sin(t * 4) +
        bath * 0.114 * play +
        (sick ? 0.028 * sin(33 * t) : 0),
    );

    head.setPosition(
      0.072 * play * nuzzle + 0.358 * curtsy + 0.114 * sleep,
      0.547 +
        stage * 0.058 +
        0.026 * breathing -
        sleep * 0.185 -
        0.125 * tired -
        0.089 * dip +
        0.042 * nuzzle * play -
        0.215 * curtsy,
      (duck ? 0.235 : 0.164) + 0.074 * stage + 0.2 * dip + 0.105 * sleep,
    );
    turn(
      head,
      -0.079 +
        0.058 * breathing +
        sleep * 0.296 +
        dip * 0.714 +
        0.193 * tired -
        0.203 * nuzzle -
        0.147 * greet +
        curtsy * 0.75,
      0.165 * sin(t * 1.87) + 0.18 * nuzzle * play + 2.364 * curtsy - 0.196 * sleep,
      0.068 * sin(t * 2.27) +
        nuzzle * 0.273 * play -
        sleep * 0.245 +
        0.122 * tired -
        0.228 * peck +
        0.16 * greet * play,
    );
  }
  update(0);
  last = undefined;
  return { root, head, update };
}

// 蛋壳沿共同的折线分成上下各四瓣。角度 a 绕 Y 轴，b 从蛋顶指向蛋底。
function shellPoint(a: number, b: number, offset = 0) {
  const radius = 0.618 * sin(b) * (1 - 0.169 * cos(b));
  return [(radius + offset) * sin(a), 0.8 + 0.8 * cos(b), (radius + offset) * cos(a)];
}
function seam(a: number) {
  const v = (a * 16) / tau,
    i = Math.floor(v);
  const height = (j: number) => 1.428 + (j % 2 === 0 ? 0.132 : -0.163) + 0.071 * sin((tau * 3 * j) / 16);
  return height(i) + (height(i + 1) - height(i)) * (v - i);
}
function makeShard(parent: Node, a: number, upper: boolean, material: Material, duck: boolean) {
  const piece = paint(parent, material, 'Shell');
  const tint = linear(duck ? 0xf4fff0 : 0xfff8dc);
  const shade = linear(duck ? 0x8ed2ba : 0xe7ac75);
  for (let i = 0; i <= 16; i++) {
    const phi = a + (i * tau) / 64;
    for (let j = 0; j <= 14; j++) {
      const b = upper ? (seam(phi) * j) / 14 : seam(phi) + ((PI - seam(phi)) * j) / 14;
      const [x, y, z] = shellPoint(phi, b);
      // 由母线切向量求外法线，邻接的碎片未分开时光照连续。
      const r = 0.8 * sin(b),
        h = 0.618 * (cos(b) - 0.169 * cos(2 * b));
      const length = Math.hypot(r, h);
      piece.vertex(
        x,
        y,
        z,
        (r * sin(phi)) / length,
        h / length,
        (r * cos(phi)) / length,
        tint,
        shade,
        up(0.54 + 0.56 * cos(b)),
      );
      if (i && j) piece.quad(15, upper && j === 1, !upper && j === 14);
    }
  }
  for (let j = 0; j < 9; j++) {
    const phi = a + 0.145 + ((j * 0.792) % 1.25);
    const b = (upper ? 0.425 : 1.777) + ((j * 0.344 + a) % 0.761);
    const [x, y, z] = shellPoint(phi, b, 0.002);
    const r = 0.014 + 0.032 * abs(sin(phi * 18));
    const slope = Math.atan2(0.618 * (cos(b) - 0.169 * cos(2 * b)), 0.8 * sin(b));
    piece.oval(duck ? 0x78bca2 : 0xd59d69, x, y, z, r, r * 1.092, 0.008, -slope, phi, 0, undefined, 8);
  }
  return piece.finish();
}

/** 进度为 0 时由 cracked 控制裂纹，破壳时进度从 0 到 1。 */
export function createEgg(species: string) {
  const root = new Node(species),
    egg = group(root);
  const duck = species === 'duck';
  const { material: shell, shade: tint } = palette(root, true);
  const shards: Node[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 2;
    shards.push(makeShard(egg, a, i < 4, shell, duck));
  }
  const drawing = paint(egg, shell, 'Crack');
  const ring = [];
  for (let i = 0; i <= 64; i++) {
    const a = (tau * i) / 64;
    ring.push(shellPoint(a, seam(a), 0.003));
  }
  drawing.line(0x79512f, ring, 0.021);
  for (const side of [-1, 1]) {
    const a = (side * PI) / 8;
    const b = seam(a);
    drawing.line(
      0x79512f,
      [
        [a, b],
        [a * 0.51, b - 0.238],
        [a * 0.94, b - 0.321],
        [a * 0.65, b - 0.565],
      ].map(([az, el]) => shellPoint(az, el, 0.004)),
      0.016,
    );
  }
  const crack = drawing.finish();
  let previousProgress = 0;
  function update(t: number, cracked = false, progress = 0, night = 0) {
    const p = up(progress),
      split = ease((p - 0.27) / 0.52);
    const wiggle = cracked ? max(0, sin(3.1 * t)) ** 4 : 0;
    turn(egg, 0, 0, 0.015 * sin(t * 2.8) + (0.069 * wiggle + 0.124 * sin(PI * up(p / 0.32))) * sin(t * 28));
    crack.active = cracked && p < 0.315;
    egg.active = p < 1;
    const fade = ease((p - 0.61) / 0.39);
    tint(night, 1 - fade);
    if (p === previousProgress) return;
    previousProgress = p;
    const arc = sin(PI * split);
    const size = 1 - fade * 0.47;
    for (let i = 0; i < shards.length; i++) {
      // 把分界线对准相机，正面两片向左右落下，给破壳探头留出视线。
      const part = shards[i],
        a = (i * PI) / 2 + PI / 4;
      const r = split * (i < 4 ? 0.774 : 0.397);
      part.setPosition(sin(a) * r, arc * (i < 4 ? 0.578 : 0.066) - split * (i < 4 ? 0.328 : 0), cos(a) * r);
      turn(part, r * cos(a) * 0.61, split * 0.146, -r * sin(a) * 0.61);
      part.setScale(size, size, size);
    }
  }
  update(0);
  return { root, update };
}
