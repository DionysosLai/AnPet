// 小院只负责表现。设施位置由 Motion 提供，Y 轴向上，长度单位为米。
import { Color, Material, MeshRenderer, Node, primitives, Quat, Texture2D, utils, Vec3 } from 'cc';
import { Motion } from './Motion';

const { sin, cos, PI } = Math,
  TAU = 2 * PI;
type Geometry = primitives.IGeometry;
type Rotation = [number, number, number, 'YXZ'?] | Quat | null;

// 旋转截面得到食盆、石头和泡沫。首尾半径为零时共用极点。
function revolve(profile: number[][], steps: number): Geometry {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  let prev = 0;
  for (let j = 0; j < profile.length; j++) {
    const [r, y] = profile[j],
      start = positions.length / 3;
    const bottom = profile[Math.max(0, j - 1)],
      top = profile[Math.min(j + 1, profile.length - 1)];
    const radial = r === 0 ? 0 : top[1] - bottom[1];
    const vertical = bottom[0] - top[0];
    for (let i = 0; i < steps; i++) {
      const a = (TAU * i) / steps,
        k = (i + 1) % steps;
      if (r !== 0 || i === 0) {
        positions.push(r * sin(a), y, r * cos(a));
        normals.push(radial * sin(a), vertical, radial * cos(a));
      }
      if (j === 0) continue;
      if (bottom[0] === 0) indices.push(prev, start + k, start + i);
      else if (r === 0) indices.push(prev + i, prev + k, start);
      else indices.push(prev + i, prev + k, start + i, start + i, prev + k, start + k);
    }
    prev = start;
  }
  return { positions, normals, indices };
}

function globe(columns: number, rows: number) {
  const profile: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    const a = (PI * j) / rows;
    profile.push([j === rows ? 0 : sin(a), -cos(a)]);
  }
  return revolve(profile, columns);
}

function circle(steps: number, arc = TAU): Geometry {
  const positions = [0, 0, 0],
    normals = [0, 1, 0],
    indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (arc * i) / steps;
    positions.push(sin(a), 0, cos(a));
    normals.push(0, 1, 0);
    if (i) indices.push(0, i, i + 1);
  }
  return { positions, normals, indices };
}

function material(texture?: Texture2D) {
  const m = new Material();
  m.initialize({
    effectName: 'builtin-unlit',
    defines: { USE_VERTEX_COLOR: !texture, USE_TEXTURE: !!texture },
  });
  if (texture) m.setProperty('mainTexture', texture);
  return m;
}

export async function createYard(parent: Node, progress: (fraction: number) => Promise<void>) {
  const root = new Node('小院');
  root.layer = parent.layer;
  parent.addChild(root);
  const {
    pond: { x: px, z: pz, rx: pw, rz: pd },
    bowl: { x: bx, z: bz },
    tub: { x: tx, z: tz },
    nest,
  } = Motion.map;
  let seed = 87193;
  const random = () => (seed = (16807 * seed) % 2147483647) / 2147483647;
  const range = (min: number, max: number) => min + random() * (max - min);
  const pick = (colors: number[]) => colors[Math.floor(random() * colors.length)];
  const lit = material(),
    warm = material(),
    glow = material();
  function render(name: string, geometry: Geometry, mat: Material) {
    const node = new Node(name);
    node.layer = parent.layer;
    root.addChild(node);
    const model = node.addComponent(MeshRenderer);
    const mesh = utils.MeshUtils.createMesh(geometry, undefined, { calculateBounds: true });
    model.setSharedMaterial(mat, 0);
    model.mesh = mesh;
    node.once(Node.EventType.NODE_DESTROYED, () => mesh.destroy());
    return node;
  }

  const v = new Vec3(),
    n = new Vec3(),
    rotation = new Quat();
  const sun = new Vec3(-8, 13, 6).normalize();
  // 共用不受光材质，构造网格时把半球光、日照和远景雾烘入顶点。
  // builtin-unlit 会对顶点颜色执行 SRGBToLinear，输入保持在 sRGB 0 到 1。
  function batch(mat = lit) {
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    function finish(name: string) {
      const node = render(name, { positions, colors, indices }, mat);
      positions.length = colors.length = indices.length = 0;
      return node;
    }
    function add(
      shape: Geometry,
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      angle?: Rotation,
      gradient = 0,
    ) {
      const p = shape.positions,
        ns = shape.normals!;
      // Cocos 3.8 的静态 Mesh 使用 16 位索引，按整个形状拆分。
      if (positions.length + p.length > 60000 * 3) finish('静态布景');
      const offset = positions.length / 3;
      if (angle instanceof Quat) Quat.copy(rotation, angle);
      else {
        Quat.identity(rotation);
        if (angle) {
          if (angle[3] === 'YXZ') Quat.rotateY(rotation, rotation, angle[1]);
          Quat.rotateX(rotation, rotation, angle[0]);
          if (!angle[3]) Quat.rotateY(rotation, rotation, angle[1]);
          Quat.rotateZ(rotation, rotation, angle[2]);
        }
      }
      const r = (color >> 16) / 255,
        g = ((color >> 8) & 255) / 255,
        b = (color & 255) / 255;
      const fog = Math.max(0, Math.min(0.84, (-z - 4) * 0.058));
      const shade = z < nest.z + 0.64 && z > nest.z - 2.15 && Math.abs(x - nest.x) < 1.77 && y < 2.25 ? 0.81 : 1;
      for (let i = 0; i < p.length; i += 3) {
        v.set(p[i] * w, p[i + 1] * h, p[i + 2] * d);
        n.set(ns[i] / w, ns[i + 1] / h, ns[i + 2] / d).normalize();
        Vec3.transformQuat(v, v, rotation);
        Vec3.transformQuat(n, n, rotation);
        positions.push(v.x + x, v.y + y, v.z + z);
        const incidence = Math.max(0, Vec3.dot(n, sun));
        const k =
          Math.sqrt((0.52 + 0.09 * n.y + 0.64 * incidence) * (1 + gradient * p[i + 1])) * shade * (1 - fog);
        colors.push(
          Math.min(1, r * k + 0.63 * fog),
          Math.min(1, g * k * 0.977 + 0.86 * fog),
          Math.min(1, b * k * 0.921 + fog),
          1,
        );
      }
      for (const index of shape.indices!) indices.push(offset + index);
    }
    return { add, finish };
  }
  type Batch = ReturnType<typeof batch>;
  const solids = batch(),
    details = batch(),
    hills = batch(),
    grain = batch(),
    foam = batch(),
    glass = batch(glow);
  const sphere = globe(12, 8),
    small = globe(7, 4),
    leaf = globe(4, 2),
    die = globe(5, 3),
    boulder = globe(8, 4);
  const cylinder = primitives.cylinder(1, 1, 1, { radialSegments: 10 });
  const twig = primitives.cylinder(0.85, 1, 1, { radialSegments: 5, capped: false });
  const cube = primitives.box();
  const roundBoxes = new Map<string, Geometry>();
  function bevel(w: number, h: number, d: number, r: number) {
    const key = [w, h, d, r].join('/');
    const cached = roundBoxes.get(key);
    if (cached) return cached;
    const shape = primitives.box({ widthSegments: 3, heightSegments: 3, lengthSegments: 3 });
    const p = shape.positions,
      ns = shape.normals!;
    const edge = (value: number) => (Math.abs(value) > 0.4 ? Math.sign(value) : 0);
    for (let i = 0; i < p.length; i += 3) {
      n.set(edge(p[i]), edge(p[i + 1]), edge(p[i + 2])).normalize();
      p[i] = Math.sign(p[i]) * (w / 2 - r) + r * n.x;
      p[i + 1] = Math.sign(p[i + 1]) * (h / 2 - r) + r * n.y;
      p[i + 2] = Math.sign(p[i + 2]) * (d / 2 - r) + r * n.z;
      ns[i] = n.x;
      ns[i + 1] = n.y;
      ns[i + 2] = n.z;
    }
    roundBoxes.set(key, shape);
    return shape;
  }
  function box(
    b: Batch,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    angle?: Rotation,
  ) {
    if (r) b.add(bevel(w, h, d, r), c, x, y, z, 1, 1, 1, angle);
    else b.add(cube, c, x, y, z, w, h, d, angle);
  }
  function ball(
    b: Batch,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    angle?: Rotation,
    shape = small,
  ) {
    b.add(shape, c, x, y, z, w, h, d, angle, 0.24);
  }
  function stick(b: Batch, c: number, a: number[], end: number[], r: number, shape = twig) {
    v.set(end[0] - a[0], end[1] - a[1], end[2] - a[2]);
    const len = v.length();
    Quat.rotationTo(rotation, Vec3.UP, v.normalize());
    b.add(shape, c, (a[0] + end[0]) / 2, (a[1] + end[1]) / 2, (a[2] + end[2]) / 2, r, len, r, rotation);
  }
  function ring(
    b: Batch,
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    thickness: number,
    squash = 1,
    segments = 36,
  ) {
    const torus = primitives.torus(r, thickness, { radialSegments: 6, tubularSegments: segments });
    b.add(torus, c, x, y, z, 1, 1, squash);
  }

  // 不依赖浏览器 Canvas。用软边笔触画出草地斑驳的明暗与固定设施接触阴影。
  const greens = [0x89c343, 0xb4d146, 0x6cb745, 0x57a54e, 0x88bd46];
  function ground() {
    const side = 768,
      scale = side / 24,
      pixels = new Uint8Array(side * side * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 182;
      pixels[i + 1] = 210;
      pixels[i + 2] = 94;
      pixels[i + 3] = 255;
    }
    function spot(x: number, z: number, w: number, h: number, rgb: number, amount: number) {
      const cx = side / 2 + x * scale,
        cy = side / 2 + z * scale,
        rx = w * scale,
        ry = h * scale;
      const red = rgb >> 16,
        green = (rgb >> 8) & 255,
        blue = rgb & 255;
      for (let j = Math.max(0, Math.floor(cy - ry)); j <= Math.min(side - 1, cy + ry); j++) {
        const dy = (j - cy) / ry;
        for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(side - 1, cx + rx); i++) {
          const dx = (i - cx) / rx;
          const opacity = amount * (1 - dx * dx - dy * dy);
          if (opacity <= 0) continue;
          const p = 4 * (j * side + i);
          pixels[p] += (red - pixels[p]) * opacity;
          pixels[p + 1] += (green - pixels[p + 1]) * opacity;
          pixels[p + 2] += (blue - pixels[p + 2]) * opacity;
        }
      }
    }
    const palette = [0x68a445, 0x80b841, 0xfbed88, 0xe8e973];
    for (let i = 0; i < 690; i++) {
      const r = range(0.26, 1.53);
      spot(range(-12, 12), range(-10, 10), r, r * 0.78, pick(palette), 0.31);
    }
    spot(0, 0, 7, 6, 0xe7eb7f, 0.42);
    for (const sign of [-1, 1]) spot(sign * 8, 0, 4, 10, 0x509746, 0.65);
    spot(0, -6, 12, 3, 0x408d41, 0.47);
    for (let i = 0; i < 23500; i++) {
      const r = range(0.04, 0.17);
      spot(range(-10, 10), range(-7, 7), r, r * 0.47, pick(palette), range(0.14, 0.38));
    }
    for (const [x, z, w, h] of [
      [nest.x, nest.z - 0.55, 2.69, 2.24],
      [bx, bz, 1.16, 1.06],
      [tx, tz, 1.49, 1.39],
      [px, pz, pw + 0.7, pd + 0.7],
    ]) {
      spot(x + w * 0.19, z - h * 0.15, w * 1.09, h * 1.09, 0x6c8335, 0.87);
      spot(x, z, w, h, 0x604321, 0.92);
    }
    for (let i = 0; i < 17; i++) spot(i * 1.5 - 12, -5.69, 1.38, 0.97, 0x406632, 0.72);
    const texture = new Texture2D();
    texture.reset({ width: side, height: side, format: Texture2D.PixelFormat.RGBA8888 });
    texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
    texture.uploadData(pixels);
    const grass = material(texture);
    root.once(Node.EventType.NODE_DESTROYED, () => texture.destroy());
    render(
      '草地',
      {
        positions: [-36, 0, -36, 36, 0, -36, -36, 0, 36, 36, 0, 36],
        uvs: [-1, -1, 2, -1, -1, 2, 2, 2],
        indices: [0, 2, 1, 1, 2, 3],
      },
      grass,
    );
    return grass;
  }
  let lawn: Material;
  root.once(Node.EventType.NODE_DESTROYED, () => {
    for (const mat of [lit, warm, glow, lawn]) mat?.destroy();
  });
  function stone(x: number, z: number, r: number, tall = false) {
    const color = pick(
      tall ? [0x9b9b84, 0xb2af95, 0xb9b8a5, 0x918e80, 0xd1bd9e] : [0xeac78b, 0xe6c286, 0xd6b881, 0xe5ca94],
    );
    const h = tall ? r * range(0.58, 0.95) : r * 0.17;
    const angle: Rotation = [range(-0.06, 0.06), range(-2, 2), range(-0.06, 0.06)];
    ball(solids, color, x, h * 0.16, z, r, h, r * 0.8, angle, boulder);
    ball(details, 0x8ca24b, x, 0.002, z, r * 1.1, 0.009, r * 0.88, angle);
  }
  function leaves(x: number, y: number, z: number, h: number, count = 6) {
    for (let i = 0; i < count; ++i) {
      const a = (TAU * i) / count,
        r = h * range(0.24, 0.52);
      ball(
        details,
        pick(greens),
        x + r * sin(a) * 0.53,
        y + r * 0.51,
        z + r * cos(a) * 0.53,
        r * 0.28,
        r,
        r * 0.16,
        [range(0.4, 1.26), a, 0, 'YXZ'],
        leaf,
      );
    }
  }
  // 野花正面稍朝向镜头，即使俯视也能看到花心。
  function flower(x: number, y: number, z: number, h: number, c: number, r: number) {
    stick(details, 0x649738, [x, y, z], [x, y + h, z], 0.012);
    const a = range(0.45, 1.35),
      count = 5;
    for (let i = 0; i < count; ++i) {
      const p = (i * TAU) / count,
        offset = 0.58 * r;
      ball(
        details,
        c,
        x + offset * sin(p),
        y + h + offset * cos(p) * cos(a),
        z - offset * cos(p) * sin(a),
        0.39 * r,
        0.61 * r,
        0.25 * r,
        [-a, 0, -p],
        leaf,
      );
    }
    ball(
      details,
      0xffbc26,
      x,
      y + h + 0.18 * r * sin(a),
      z + 0.18 * r * cos(a),
      r * 0.46,
      r * 0.41,
      r * 0.42,
      null,
      die,
    );
  }
  function bouquet(x: number, z: number, h: number) {
    leaves(x, 0, z, h);
    const c = pick([0xfffcde, 0xffffee, 0xfffdf4, 0xffcd34, 0xff9668, 0xffdb4a]);
    for (let i = 0; i < 3; ++i)
      flower(
        x + range(-0.21, 0.21),
        0,
        z + range(-0.2, 0.2),
        h * range(0.49, 1),
        i ? c : 0xfffef7,
        h * range(0.19, 0.32),
      );
  }
  function shrub(x: number, z: number, h: number) {
    ball(solids, pick([0x5da249, 0x73b13e, 0x8bba36]), x, h * 0.16, z, h * 0.95, h * 0.87, h * 0.87, null, small);
    for (let j = 0; j < 9; ++j) {
      const a = (j * TAU) / 9,
        r = h * range(0.46, 0.74);
      ball(
        details,
        pick(greens),
        x + cos(a) * r,
        h * range(0.3, 0.71),
        z + sin(a) * r,
        h * 0.47,
        h * 0.45,
        h * 0.44,
        [0, a, 0],
        die,
      );
    }
  }
  function tree(x: number, z: number, h: number) {
    stick(solids, 0x8c5633, [x, 0, z], [x + 0.12, h, z], h * 0.097, cylinder);
    for (let i = 0; i < 5; ++i) {
      const a = i * 2.4;
      const xx = x + cos(a) * h * 0.28,
        zz = z + sin(a) * h * 0.28,
        yy = h * (0.78 + i * 0.055);
      stick(solids, 0x92603a, [x, h * 0.38, z], [xx, yy, zz], h * 0.064);
      for (let j = 0; j < 4; ++j) {
        const r = h * range(0.17, 0.31);
        ball(
          solids,
          pick([0x5a9a36, 0x8cb931, 0x9ec63c, 0x6fac40]),
          xx + h * 0.14 * sin(j * 1.5),
          yy + r * 0.37,
          zz + h * 0.14 * cos(j * 1.5),
          r,
          r * 0.94,
          r,
          [0, a, 0],
          small,
        );
      }
    }
    for (let i = 0; i < 36; ++i) {
      const a = i * 2.4,
        t = h * range(0.28, 0.53);
      ball(
        details,
        pick(greens),
        x + cos(a) * t,
        h * range(0.71, 1.09),
        z + sin(a) * t,
        h * 0.12,
        h * 0.11,
        h * 0.19,
        [0, a, 0],
        die,
      );
    }
  }
  function border() {
    for (let i = 0; i < 18; i++) {
      const x = i * 3.5 - 30,
        z = range(-25, -19);
      ball(
        hills,
        pick([0x79c6a9, 0x6fba9c, 0x82bf92]),
        x,
        -0.32,
        z,
        range(4.5, 9),
        range(0.63, 1.99),
        6,
        null,
        small,
      );
      ball(hills, pick([0xacd769, 0x8bbd50, 0xaac766]), x, -0.4, z + 7, 5, range(0.6, 1.92), 4, null, small);
      for (let j = 0; j < 4; j++) {
        ball(
          hills,
          pick([0x74b45f, 0x9bcc66, 0x8bc865]),
          x + j,
          0,
          range(-11, -9),
          1.15,
          range(0.49, 1.56),
          1.3,
          null,
          small,
        );
      }
      if (i % 3 === 0)
        for (let j = 0; j < 5; j++) {
          ball(hills, 0xfffdf5, x + j * 1.056, 3.36 + 0.56 * sin(j * 0.8), -13.5, 1.83, range(0.43, 1.02), 1.3);
        }
    }
    for (const [x, z, h] of [
      [-8.9, -3, 5.1],
      [9.6, -4, 5.1],
      [-4.8, -8, 4.2],
      [6.8, -8, 3.6],
      [-13, -6, 5],
      [14, -5, 5.4],
    ])
      tree(x, z, h);
    function fence(x: number, z: number, dx: number, dz: number, count: number) {
      for (let i = 0; i <= count; i++) {
        const xx = x + i * dx,
          zz = z + i * dz;
        const height = range(1.13, 1.37);
        box(solids, pick([0xb57b49, 0xc08147, 0xd49655]), xx, height * 0.5, zz, 0.24, height, 0.24, 0, [
          0,
          0,
          range(-0.068, 0.068),
        ]);
        box(solids, 0xe2aa68, xx, height - 0.035, zz, 0.272, 0.091, 0.272);
        if (i === count) break;
        for (const y of [0.43, 0.88]) {
          box(
            solids,
            0xd5995a,
            xx + dx * 0.5 - (dz ? Math.sign(x) * 0.1 : 0),
            y,
            zz + dz * 0.5 + (dx ? 0.1 : 0),
            dx || 0.125,
            0.175,
            dz || 0.125,
            0,
            [0, 0, range(-0.043, 0.043)],
          );
          ball(details, 0x69472d, xx, y, zz + 0.165, 0.028, 0.028, 0.019);
        }
      }
    }
    fence(-9, -5.8, 1.5, 0, 12);
    for (const sign of [1, -1]) {
      fence(sign * 8.5, -5.8, 0, 1.5, 9);
      for (let i = 0; i < 12; i++) shrub(sign * range(8.22, 9.28), i - 4, range(0.61, 1.21));
    }
    for (let i = 0; i < 21; i++) shrub(-10 + i, -6.12, range(0.22, 0.76));
    for (let i = 0; i < 12; i++) {
      const x = range(-8, 8);
      if (x > 1.3 || x < -2.7) shrub(x, range(-5.12, -4.56), range(0.24, 0.62));
    }
  }
  function landscape() {
    border();
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const x = sign * (10 + 0.86 * j),
          z = -5.7 + 0.25 * j;
        ball(hills, j % 2 ? 0x71ad46 : 0x8cbe47, x, 0.04, z, 1.29, 0.83 + 0.24 * sin(j * 2.9), 1.34);
        ball(hills, 0x75aa4d, sign * 11, 0.08, j - 5.4, 1.64, 0.98, 1.86);
      }
    }
  }

  function cottage() {
    // 灯笼和屋内的颜色独立于院外的昼夜变化。
    const solids = batch(warm),
      details = batch(warm);
    const x = nest.x,
      z = nest.z - 0.55;
    const boards = [0xce8c4f, 0xc77e41, 0xc4824b, 0xd79353],
      beams = 0xb76b39;
    const tiles = [0xdb5938, 0xed7447, 0xe66145, 0xe76c3e, 0xe45b34, 0xef7644];
    // 暖色木地板、背板与两侧敞口。前横梁抬高，避免挡住窝里的蛋。
    box(solids, 0x97552e, x, 0.085, z, 3.84, 0.17, 3.15, 0.04);
    for (let j = -5; j <= 5; j++) {
      const xx = x + j * 0.339;
      box(solids, pick(boards), xx, 0.158, z, 0.337, 0.118, 3.21, 0.018);
      const h = 3.38 - Math.abs(j) * 0.147;
      box(solids, pick([0xa46234, 0xae683e, 0xba7645]), xx, h * 0.5, z - 1.42, 0.337, h, 0.13, 0.02);
      ball(details, 0x76472e, xx, 0.215, z + 1.47, 0.022, 0.012, 0.022);
      for (let i = 0; i < 3; i++) {
        const xx1 = xx + range(-0.146, 0.146);
        ball(details, 0xb47740, xx1, 0.216, z + range(-1, 1), 0.009, 0.004, range(0.2, 0.56));
      }
      ball(details, 0x9f5d33, xx + range(-0.085, 0.085), range(0.64, 2.1), z - 1.353, 0.035, 0.074, 0.007);
    }
    for (const sign of [-1, 1]) {
      const wallX = x + sign * 1.79;
      for (let j = 0; j < 8; j++) {
        box(solids, pick(boards), wallX, 1.28, z - 1.28 + j * 0.37, 0.165, 2.39, 0.366, 0.023);
      }
      box(solids, beams, wallX, 1.31, z + 1.38, 0.255, 2.56, 0.27, 0.035);
      box(solids, 0xecac61, wallX, 0.34, z + 1.38, 0.29, 0.28, 0.29, 0.032);
      box(solids, 0xd4904d, wallX, 2.295, z + 1.38, 0.29, 0.2, 0.29, 0.032);
      for (const y of [0.37, 2.27]) ball(details, 0x5b3925, wallX, y, z + 1.53, 0.038, 0.038, 0.022);
      for (let i = 0; i < 7; i++) {
        ball(
          details,
          0x98502b,
          wallX + range(-0.08, 0.08),
          range(0.7, 1.9),
          z + 1.515,
          0.012,
          range(0.08, 0.23),
          0.005,
        );
      }
      box(solids, 0xe6a159, x + sign * 1.54, 2.12, z + 1.35, 0.19, 0.96, 0.17, 0.034, [0, 0, (sign * PI) / 4]);
    }
    box(solids, beams, x, 2.49, z + 1.34, 3.84, 0.18, 0.21, 0.031);
    for (let j = -5; j <= 5; j++) {
      const h = 0.93 - Math.abs(j) * 0.148;
      box(solids, pick(boards), x + j * 0.337, 2.49 + h * 0.5, z + 1.31, 0.334, h, 0.115, 0.018);
    }
    for (const sign of [-1, 1]) {
      const angle: Rotation = [0, 0, -sign * 0.418];
      box(solids, 0x97552f, x + sign * 1.08, 3, z, 2.47, 0.149, 3.48, 0.14 / 3, angle);
      for (let i = 0; i < 4; i++) {
        const off = i * 0.538 + 0.273;
        for (let j = -3; j <= 3; j++) {
          box(solids, pick(tiles), x + sign * off, 3.612 - 0.444 * off, z + j * 0.491, 0.725, 0.119, 0.49, 0.051, [
            0,
            0,
            -sign * 0.51,
          ]);
        }
      }
      box(solids, 0xf3aa57, x + sign * 1.088, 3.021, z + 1.77, 2.49, 0.18, 0.167, 0.039, angle);
      box(solids, 0xcd7439, x + sign * 1.087, 3.062, z + 1.849, 2.44, 0.04, 0.019, 0, angle);
      for (let j = 0; j < 3; j++)
        ball(details, 0x844d31, x + sign * (0.32 + 0.81 * j), 3.357 - 0.36 * j, z + 1.86, 0.032, 0.032, 0.022);
    }
    for (let j = -3; j <= 3; j++) {
      box(solids, pick(tiles), x, 3.69, z + j * 0.534, 0.373, 0.234, 0.566, 0.092);
    }
    // 门楣上的手绘小太阳。
    ball(solids, 0x9c522c, x, 2.868, z + 1.439, 0.41, 0.405, 0.082, null, sphere);
    ball(solids, 0xffda87, x, 2.868, z + 1.49, 0.364, 0.364, 0.064, null, sphere);
    ball(solids, 0xff9a27, x, 2.868, z + 1.55, 0.162, 0.162, 0.049, null, sphere);
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      ball(details, 0xf89a23, x + sin(a) * 0.245, 2.868 + cos(a) * 0.245, z + 1.54, 0.027, 0.045, 0.017, [
        0,
        0,
        -a,
      ]);
    }
    // 灯笼挂在屋内左侧，玻璃在夜里亮起来。
    const lx = x - 1.258,
      lz = z + 0.73;
    stick(solids, 0x543222, [lx, 2.606, lz], [lx, 2, lz], 0.026);
    solids.add(primitives.cylinder(0.058, 0.204, 0.117, { radialSegments: 12 }), 0x5a4132, lx, 1.999, lz, 1, 1, 1);
    ball(glass, 0xffcd72, lx, 1.787, lz, 0.168, 0.21, 0.168, null, sphere);
    ring(solids, 0x6a402e, lx, 1.636, lz, 0.142, 0.035);
    for (let i = 0; i < 4; i++) {
      const xx = lx + sin((i * PI) / 2 + 0.785) * 0.17,
        zz = lz + cos((i * PI) / 2 + 0.785) * 0.17;
      stick(solids, 0x795139, [xx, 1.94, zz], [xx, 1.641, zz], 0.013);
    }
    // 左侧垂藤与小花。
    for (let i = 0; i < 19; i++) {
      const xx = x - 2.05 + Math.max(0, 10 - i) * 0.14 + 0.085 * sin(i * 1.56);
      const yy = 2.71 + Math.max(0, 10 - i) * 0.064 - Math.max(0, i - 10) * 0.165;
      const zz = z + 1.55 + 0.28 * sin(i * 0.53);
      ball(details, pick(greens), xx, yy, zz, 0.117, 0.172, 0.05, [0.54, 0, sin(i * 1.5) * 1.15]);
      if (i % 4 === 1) flower(xx, yy - 0.028, zz + 0.06, 0.068, 0xfff3ce, 0.085);
    }
    // 柳编草窝，顶面 y=0.32。
    const nz = nest.z;
    ball(solids, 0xd69742, x, 0.239, nz, 0.92, 0.092, 0.765, null, sphere);
    ring(solids, 0xb77b33, x, 0.255, nz, 0.761, 0.13, 0.85);
    ring(solids, 0xf6be52, x, 0.348, nz, 0.815, 0.12, 0.85);
    for (let i = 0; i < 260; i++) {
      const a = (TAU * i) / 260,
        r = range(0.705, 0.965);
      ball(
        details,
        pick([0xd88925, 0xffcf5b, 0xf8b334, 0xffdf7b, 0xd78d39]),
        x + r * sin(a),
        range(0.292, 0.472),
        nz + 0.85 * r * cos(a),
        range(0.11, 0.241),
        range(0.015, 0.029),
        0.028,
        [0, a, range(-0.375, 0.375), 'YXZ'],
        leaf,
      );
    }
    for (let i = 0; i < 97; i++) {
      const a = i * 2.397,
        r = 0.574 * Math.sqrt((i + 1) / 97);
      ball(
        details,
        pick([0xd48c28, 0xffcf5b, 0xf7a83e, 0xffdf7b]),
        x + r * sin(a),
        0.335 - 0.042 * r,
        nz + 0.85 * r * cos(a),
        range(0.058, 0.138),
        0.012,
        0.019,
        [0, a + 0.7, 0],
        leaf,
      );
    }
    for (const offset of [-0.51, 0.51]) {
      const yy = 1.575 + offset;
      box(solids, 0xa56a3c, x, yy, z - 1.274, 3.48, 0.16, 0.138, 0.023);
      for (let j = -1; j <= 1; j++) ball(details, 0x754227, x + j * 1.5, yy, z - 1.197, 0.024, 0.023, 0.023);
    }
    // 折叠的奶油格子毯。
    const qx = x + 1.28,
      qz = -2.265;
    for (let j = 0; j < 3; j++) {
      box(solids, j === 1 ? 0xf7ad74 : 0xffe7ba, qx, 0.31 + 0.152 * j, qz, 0.681, 0.181, 0.912, 0.081);
    }
    for (let j = 0; j < 4; j++) {
      box(details, 0xf7aa72, qx - 0.236 + j * 0.155, 0.704, qz, 0.079, 0.006, 0.78);
      box(details, 0xf7aa72, qx, 0.706, qz - 0.321 + j * 0.2, 0.547, 0.005, 0.101);
      box(details, 0xf7aa72, qx - 0.24 + j * 0.158, 0.599, qz + 0.458, 0.078, 0.079, 0.005);
      for (let k = 0; k < 4; k++)
        box(details, 0xe78359, qx - 0.236 + j * 0.155, 0.71, qz - 0.321 + k * 0.2, 0.078, 0.005, 0.101);
    }
    solids.finish('木屋');
    details.finish('草窝与毯子');
    glass.finish('暖灯');
  }

  function foodBowl() {
    const profile = [
      [0, 0.025],
      [0.719, 0.025],
      [0.772, 0.064],
      [0.772, 0.108],
      [0.68, 0.424],
      [0.638, 0.455],
      [0.591, 0.436],
      [0.531, 0.155],
      [0, 0.155],
    ];
    const red = revolve(profile, 40);
    solids.add(red, 0xde4334, bx, 0, bz, 1, 1, 1);
    ring(solids, 0xff7353, bx, 0.432, bz, 0.632, 0.053);
    ring(solids, 0xb73423, bx, 0.084, bz, 0.744, 0.042);
    ring(solids, 0xffaf6a, bx, 0.122, bz, 0.752, 0.018);
    ball(solids, 0x992d1c, bx, 0.147, bz, 0.571, 0.043, 0.571, null, sphere);
    // 食盆正面的脚印标志和剩余谷物。
    for (let i = -1; i <= 1; i++)
      ball(
        details,
        0xffe2af,
        bx + i * 0.09,
        0.325 - Math.abs(i) * 0.026,
        bz + 0.728,
        0.032,
        0.046,
        0.021,
        [0.26, 0, i * -0.35],
        sphere,
      );
    ball(details, 0xffe2af, bx, 0.211, bz + 0.749, 0.078, 0.058, 0.022, [0.26, 0, 0], sphere);
    ball(grain, 0xdb8c32, bx, 0.344, bz, 0.566, 0.112, 0.566, null, sphere);
    for (let j = 0; j < 93; j++) {
      const a = j * 2.4,
        r = 0.55 * Math.sqrt(j / 93);
      ball(
        grain,
        pick([0xffcc54, 0xffdf82, 0xf5a030, 0xe5ab58]),
        bx + r * sin(a),
        0.45 - 0.31 * r * r + range(0, 0.03),
        bz + r * cos(a),
        0.061,
        0.045,
        0.072,
        [0, a, 0],
      );
    }
  }

  function bath() {
    const plankColors = [0xe7a35b, 0xd79045, 0xd2974e, 0xd99346, 0xeaaa65];
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24;
      box(solids, pick(plankColors), tx + 0.93 * sin(a), 0.472, tz + 0.93 * cos(a), 0.24, 0.929, 0.127, 0.026, [
        0.106,
        a,
        0,
        'YXZ',
      ]);
      if (i % 2) {
        for (const y of [0.216, 0.697]) {
          const r = 0.99 + y * 0.109;
          ball(details, 0xffd58e, tx + r * sin(a), y, tz + r * cos(a), 0.025, 0.025, 0.025);
        }
      }
    }
    for (const y of [0.216, 0.697]) {
      const radius = 0.981 + y * 0.109;
      solids.add(
        primitives.cylinder(radius + 0.005, radius - 0.006, 0.099, { radialSegments: 40, capped: false }),
        0x705955,
        tx,
        y,
        tz,
        1,
        1,
        1,
      );
      ring(solids, 0x98734c, tx, y + 0.056, tz, radius, 0.014);
    }
    solids.add(primitives.cylinder(0.925, 0.91, 0.06, { radialSegments: 40 }), 0x80dcd8, tx, 0.718, tz, 1, 1, 1);
    for (let i = 0; i < 68; i++) {
      const a = i * 2.4,
        r = range(0.615, 0.84),
        bubble = range(0.055, 0.175);
      ball(
        details,
        pick([0xc2e8fa, 0xd8f3ff, 0xfaffff]),
        tx + r * sin(a),
        range(0.762, 0.869),
        tz + r * cos(a),
        bubble,
        bubble,
        bubble,
        null,
        i % 3 ? small : sphere,
      );
    }
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4,
        r = 0.561 * Math.sqrt(i / 24);
      ball(
        foam,
        0xf3fdff,
        tx + r * sin(a),
        range(0.769, 0.838),
        tz + r * cos(a),
        0.134,
        0.156,
        0.138,
        null,
        sphere,
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = 0.61 + 0.093 * i;
      ball(
        details,
        0xe1f7ff,
        tx + sin(a),
        0.922 + sin(i * 0.67) * 0.05,
        tz + cos(a),
        0.091,
        0.092,
        0.091,
        null,
        sphere,
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = 0.682 + 0.18 * i;
      ball(
        details,
        0xe1f7ff,
        tx + 1.055 * sin(a),
        0.855,
        tz + 1.055 * cos(a),
        0.055,
        i === 1 ? 0.196 : 0.121,
        0.064,
        null,
        sphere,
      );
    }
  }

  const ripples = [batch(), batch()];
  function pond() {
    const disk = circle(62);
    const waterPositions: number[] = [],
      waterColors: number[] = [],
      waterIndices: number[] = [];
    // 共用一个水面网格。顶点颜色从湖心蓝绿逐渐过渡到岸边的一道浅色细线。
    const bands = [
      [0, 58, 184, 207],
      [0.63, 73, 203, 213],
      [0.955, 117, 226, 215],
      [1, 197, 246, 238],
    ];
    const segments = 64;
    // 波光分两批独立运动。
    for (const [x, z, w, d] of [
      [px, pz, pw, pd],
      [2.81, 0.176, 0.462, 0.25],
      [3.332, 0.489, 0.202, 0.143],
    ]) {
      details.add(disk, 0xd9b66f, x, 0.011, z, w * 1.06, 1, d * 1.08);
      const origin = waterPositions.length / 3;
      for (let k = 0; k < bands.length; k++) {
        const [r, red, green, blue] = bands[k];
        for (let i = 0; i < segments; i++) {
          const a = (i * TAU) / segments;
          if (k > 0 || i === 0) {
            waterPositions.push(x + w * r * sin(a), 0.025, z + d * r * cos(a));
            waterColors.push(red / 255, green / 255, blue / 255, 1);
          }
          if (!k) continue;
          const first = origin + 1 + (k - 1) * segments;
          const v = first + i,
            next = first + ((i + 1) % segments);
          if (k === 1) waterIndices.push(origin, v, next);
          else waterIndices.push(v - segments, v, next, v - segments, next, next - segments);
        }
      }
    }
    render('浅水池与水洼', { positions: waterPositions, colors: waterColors, indices: waterIndices }, lit);
    const glint = circle(9);
    for (let j = 0; j < 79; j++) {
      const a = TAU * j * 0.618034,
        r = 0.882 * Math.sqrt(j / 79);
      const length = range(0.029, 0.158);
      ripples[j % 2].add(
        glint,
        pick([0xc3fff4, 0x84e9e8, 0x9ff4ed]),
        px + r * pw * cos(a),
        0.037,
        pz + r * pd * sin(a),
        length,
        1,
        length * 0.171,
      );
    }
    for (let j = 0; j < 50; j++) {
      const a = (TAU * j) / 50;
      if (a > 0.9 && a < 2.62) continue;
      const x = px + (pw + 0.012) * cos(a),
        z = pz + (pd + 0.022) * sin(a);
      stone(x, z, range(0.139, 0.38), true);
    }
    for (const [x, z, r] of [
      [2.58, -3, 0.53],
      [2.21, -2.64, 0.39],
      [5.8, -3.44, 0.48],
      [6.82, -0.5, 0.49],
      [6.37, -0.18, 0.3],
    ])
      stone(x, z, r, true);
    for (const [x, z] of [
      [2.79, -3.14],
      [6.74, -0.25],
      [5.66, -3.67],
      [2.03, -1.86],
      [6.99, -2.42],
    ]) {
      leaves(x, 0, z, 1.22, 10);
      for (let j = 0; j < 3; j++) {
        const xx = x + range(-0.26, 0.26),
          zz = z + range(-0.23, 0.21),
          h = range(0.48, 0.896);
        stick(details, 0x739939, [x, 0, z], [xx, h, zz], 0.012);
        ball(details, 0x91512d, xx, h, zz, 0.04, 0.132, 0.04, [0, 0, (x - xx) * 0.87]);
      }
    }
    // 睡莲的叶片刻意留出一角。
    const pad = circle(22, TAU - 0.53);
    for (const [x, z, r] of [
      [3.34, -2.44, 0.245],
      [3.81, -2.3, 0.16],
      [6.18, -1.62, 0.253],
      [6.29, -2.03, 0.173],
    ]) {
      details.add(pad, pick([0x69bc50, 0x8ccc51]), x, 0.047, z, r, 1, r, [0, range(-1, 1), 0]);
      if (r > 0.2)
        for (let j = 0; j < 7; ++j) {
          const a = (j * TAU) / 7;
          ball(
            details,
            j % 2 ? 0xffb8c1 : 0xffe0d9,
            x + sin(a) * 0.06,
            0.116,
            z + cos(a) * 0.06,
            0.043,
            0.105,
            0.037,
            [0.916, a, 0, 'YXZ'],
          );
        }
    }
  }
  function garden() {
    for (const [x, z, r] of [
      [-4.88, 0.102, 0.416],
      [-4.14, 0.267, 0.338],
      [-3.62, 0.632, 0.359],
      [-2.99, 0.772, 0.255],
      [-2.51, 0.854, 0.178],
      [-4.96, 2.445, 0.267],
      [-5.26, 2.866, 0.196],
      [3.93, 3.055, 0.16],
      [3.505, 2.744, 0.122],
    ])
      stone(x, z, r);
    for (let i = 0; i < 420; i++) {
      const x = range(-9.32, 9.32),
        z = range(-5.37, 6.74);
      if (
        ((x - px) / pw) ** 2 + ((z - pz) / pd) ** 2 < 1.12 ||
        Math.hypot(x - tx, z - tz) < 1.16 ||
        Math.hypot(x - bx, z - bz) < 0.918 ||
        (x >= -6.88 && x <= -3.16 && z <= -0.51 && z > -3.67)
      )
        continue;
      const border = Math.abs(x) > 7.24 || z < -4.1 || z > 4.84;
      if (border && random() < 0.285) bouquet(x, z, range(0.329, 0.621));
      else if (border) leaves(x, 0, z, range(0.26, 0.72));
      else {
        const h = range(0.055, 0.152);
        for (let j = -1; j <= 1; j++)
          ball(
            details,
            pick([0xa9c844, 0xb4d957, 0x99c442, 0xcde758, 0xb6dd58]),
            x + j * h * 0.305,
            h * 0.252,
            z,
            h * 0.145,
            h * 0.48,
            h * 0.08,
            [0, 0, -j * 0.615],
            leaf,
          );
      }
    }
    for (const [x, z, h] of [
      [-6.88, 0, 0.52],
      [-6.26, 0.48, 0.42],
      [-5.66, 1.89, 0.336],
      [-5.71, 2.836, 0.51],
      [-2.83, -0.546, 0.489],
      [-2.73, -1.03, 0.332],
      [1.92, -1.42, 0.352],
      [6.61, 0.53, 0.39],
      [5.96, 2.325, 0.393],
      [4.82, 3.316, 0.254],
      [-4.08, 4.332, 0.337],
      [2.1, 4.568, 0.24],
      [-0.92, -3.816, 0.323],
    ])
      bouquet(x, z, h);
  }
  // 保留原有随机序列。每组完成后交还一帧，最后一组是合并网格及创建动态节点。
  const parts = [() => { lawn = ground(); }, landscape, cottage, foodBowl, bath, pond, garden];
  for (let i = 0; i < parts.length; i++) {
    parts[i]();
    await progress((i + 1) / (parts.length + 1));
  }
  hills.finish('远山');
  solids.finish('池岸、食盆与浴盆');
  details.finish('花草与装饰');
  const mealMesh = grain.finish('饲料');
  const bubbleMesh = foam.finish('泡泡');
  const waves = ripples.map((b) => b.finish('波光'));
  const sparks = batch(glow);
  for (let i = 0; i < 31; i++) {
    ball(
      sparks,
      0xfffabc,
      7.5 * sin(i * 1.665),
      0.36 + 0.62 * (1 + sin(i * 5.1)),
      4.7 * cos(i * 5.96),
      0.021,
      0.021,
      0.021,
      null,
      die,
    );
  }
  const fireflies = sparks.finish('萤火虫');
  const bubbles: Node[] = [];
  for (let i = 0; i < 3; i++) {
    const group = batch();
    for (let j = 0; j < 3; j++) {
      const a = (TAU * (j + i * 0.33)) / 3,
        r = 0.041 + j * 0.012;
      const x = 0.76 * sin(a),
        y = j * 0.074,
        z = 0.61 * cos(a);
      ball(group, 0xbaeaff, x, y, z, r, r, r, null, small);
      ball(group, 0xffffff, x - r * 0.36, y + r * 0.54, z + r * 0.66, r * 0.26);
    }
    bubbles.push(group.finish('浮泡'));
  }

  const tint = new Color(),
    inside = new Color();
  let lastNight = -1;
  function update(t: number, night: number, meals: number, bathing: boolean) {
    if (Math.abs(lastNight - night) > 1 / 255) {
      lastNight = night;
      tint.set(255 - 143 * night, 255 - 106 * night, 255 - 44 * night, 255);
      inside.set(255 - 47 * night, 255 - 72 * night, 255 - 91 * night, 255);
      lit.setProperty('mainColor', tint);
      lawn.setProperty('mainColor', tint);
      warm.setProperty('mainColor', inside);
    }
    mealMesh.active = meals > 0;
    bubbleMesh.active = !bathing;
    bubbleMesh.setPosition(0, 0.014 * sin(t * 1.5), 0);
    waves[0].setPosition(0.093 * sin(t * 1.13), 0, 0.041 * cos(t * 0.66));
    waves[1].setPosition(0.074 * cos(t * 0.74), 0, 0.046 * sin(t));
    fireflies.active = night > 0.42;
    if (fireflies.active) fireflies.setPosition(0.39 * cos(0.63 * t), 0.19 * sin(t), 0.3 * sin(0.34 * t));
    for (let i = 0; i < bubbles.length; i++) {
      const node = bubbles[i];
      node.active = bathing || i === 0;
      if (!node.active) continue;
      const u = (t * 0.28 + i / 3) % 1;
      node.setPosition(tx + 0.081 * sin(t + i), 0.83 + u * (bathing ? 1.31 : 0.62), tz);
      node.setScale(1, 0.11 + 0.89 * sin(PI * u), 1);
      node.setRotationFromEuler(0, 11 * t + i * 17, 0);
    }
  }
  update(0, 0, 0, false);
  return { update };
}
