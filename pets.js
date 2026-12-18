// 小院的宠物和蛋。坐标原点在脚下，正面为 +Z。外层控制位置、朝向和成长缩放。
(() => {
  'use strict';
  const T = THREE;
  const { sin, cos, PI, abs, max, min } = Math;
  const tau = PI * 2;
  const up = (v) => max(0, min(1, v));
  const ease = (v) => ((v = up(v)), v * v * (3 - 2 * v));
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  // 同一活动部位的造型共用一个网格。颜色和羽毛渐变烘焙进顶点，避免每片羽毛单独绘制。
  function paint(parent, material, shadow = false) {
    const positions = [],
      normals = [],
      colors = [],
      indices = [];
    function append(geo, top, bottom = top) {
      const high = new T.Color(top),
        low = new T.Color(bottom);
      const { position, normal } = geo.attributes;
      const start = positions.length / 3;
      for (let i = 0; i < position.count; i++) {
        const c = low.clone().lerp(high, up(0.58 + normal.getY(i) * 0.62));
        colors.push(c.r, c.g, c.b);
      }
      positions.push(...position.array);
      normals.push(...normal.array);
      for (const i of geo.index.array) indices.push(start + i);
      geo.dispose();
    }
    function oval(color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, shade, n = 12) {
      const shape = new T.SphereGeometry(1, n, Math.floor(n * 0.7));
      shape.scale(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
      append(shape, color, shade);
    }
    function line(color, path, radius) {
      const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
      append(new T.TubeGeometry(curve, path.length * 2, radius, 6), color);
    }
    function finish() {
      const geom = new T.BufferGeometry();
      for (const [attr, values] of [
        ['position', positions],
        ['normal', normals],
        ['color', colors],
      ]) {
        geom.setAttribute(attr, new T.Float32BufferAttribute(values, 3));
      }
      geom.setIndex(indices);
      const mesh = new T.Mesh(geom, material);
      mesh.castShadow = shadow;
      parent.add(mesh);
      return mesh;
    }
    return { oval, line, finish };
  }

  // 薄的贴花顺着头部曲面排列，转到侧面时不会悬空。
  function faceSpot(paint, color, x, y, w, h, tilt = 0) {
    const z = Math.sqrt(max(0, 1 - x * x - y * y));
    paint.oval(color, x, y, z, w, h, 0.038, -Math.asin(y), Math.atan2(x, z), tilt);
  }

  function buildHead(rig, duck, stage, mark, coat, shadow, matte) {
    const adult = stage === 2;
    const head = group(rig);
    const face = group(head);
    face.scale.set(0.55 - stage * 0.055, 0.515 - stage * 0.057, 0.512 - stage * 0.043);
    const feathers = paint(face, matte, true);
    feathers.oval(coat, 0, 0, 0, 1, 1, 1, 0, 0, 0, shadow, 32);
    const ink = 0x452620,
      orange = 0xff9c24,
      gold = 0xffc13a;
    const eyes = group(face);
    const iris = paint(eyes, matte);
    const lights = paint(eyes, new T.MeshBasicMaterial({ vertexColors: true }));
    const smiling = paint(face, matte);
    const resting = paint(face, matte);
    const brows = paint(face, matte);

    for (const s of [-1, 1]) {
      // 深栗色眼珠、浅色下缘和两点反光，眨眼时一起缩放。
      const x = s * 0.459;
      const a = stage === 0 ? 0.169 : 0.151;
      iris.oval(0x301c1d, x, 0.065, 0.883, a, a * 1.13, 0.098, 0, s * 0.42, 0, 0x8d4623, 18);
      iris.oval(0x21151e, x, 0.079, 0.91, a * 0.9, a * 0.98, 0.09, 0, s * 0.42);
      lights.oval(0xfffefa, x - 0.039 + s * 0.032, 0.139, 0.991 + s * 0.017, 0.051, 0.056, 0.022);
      lights.oval(0xffe4af, x + 0.043 + s * 0.028, 0.02, 0.987 - s * 0.02, 0.026, 0.026, 0.017);
      const lid = (brush, sign) => {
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
    const bill = paint(lower, matte);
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

    const stain = paint(face, matte);
    faceSpot(stain, 0x8e5b36, 0.58, 0.57, 0.172, 0.131);
    faceSpot(stain, 0x956641, 0.699, 0.451, 0.112, 0.16);
    faceSpot(stain, 0xa36c42, 0.358, 0.59, 0.047, 0.067);
    return { head, eyes, lower, smile, closed, worried, stain: stain.finish() };
  }

  function buildBody(rig, duck, stage, mark, coat, shadow, matte) {
    const adult = stage === 2;
    const body = paint(rig, matte, true);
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
    const dirt = paint(rig, matte);
    dirt.oval(0x95592f, -0.139, -0.112, depth * 0.953, 0.112, 0.079, 0.042, 0, -0.3, 0.34);
    dirt.oval(0xa36c42, -0.035, -0.166, depth * 0.979, 0.064, 0.072, 0.027);
    const stains = [dirt.finish()];
    const wings = [],
      feet = [];
    for (const s of [-1, 1]) {
      const wing = group(rig, s * 0.392, 0.161, 0.076);
      const plumage = paint(wing, matte, true);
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
      const grime = paint(wing, matte);
      grime.oval(0x875539, s * 0.156, -0.211, -0.087, 0.028, 0.073, 0.079);
      grime.oval(0x935e36, s * 0.141, -0.071, -0.154, 0.041, 0.044, 0.043);
      stains.push(grime.finish());

      // 脚跟是局部旋转中心，鸭有蹼，鸡趾分开。
      const foot = group(rig.parent, s * 0.188, 0.062, 0);
      const toes = paint(foot, matte, true);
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
    const quilt = new T.SphereGeometry(1, 56, 32);
    const cols = [];
    for (let j = 0; j <= 32; j++) {
      for (let i = 0; i <= 56; i++) {
        const pattern = Number(i % 6 < 3) + Number(j % 5 < 2);
        const c = new T.Color([0xfff6d8, 0xffbb84, 0xe5754d][pattern]);
        cols.push(c.r, c.g, c.b);
      }
    }
    quilt.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    quilt.scale(0.635, 0.482, depth * 1.256).translate(0, -0.051, -0.119);
    const blanket = new T.Mesh(quilt, matte);
    blanket.visible = false;
    rig.add(blanket);
    return { wings, feet, blanket, stains };
  }

  window.createPet = (species, stage = 0, mark = 0) => {
    const duck = species === 'duck';
    const coat = duck ? [0xffed79, 0xffefb0, 0xfffbec][stage] : [0xffdb56, 0xffbd4b, 0xffc158][stage];
    const shade = duck ? [0xffbf36, 0xffcd55, 0xf1d2a0][stage] : [0xffab26, 0xf18227, 0xc6762f][stage];
    const root = new T.Group(),
      hop = group(root),
      rig = group(hop);
    const matte = new T.MeshLambertMaterial({ vertexColors: true });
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
    let last,
      phase = 0;
    function update(t, action = 'idle', dirty = false) {
      const dt = last == null ? 0 : max(0, min(0.1, t - last));
      const mix = last == null ? 1 : 1 - Math.exp(-dt * 14);
      last = t;
      const inBed = action === 'sleep' || action === 'cover' || action === 'sleepPet';
      for (const key of Object.keys(blend)) {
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
      eyes.visible = !eyesShut;
      eyes.scale.y = max(0.04, (1 - blink) * (1 - 0.51 * tired));
      smile.visible = action === 'pet' || action === 'sleepPet';
      closed.visible = !smile.visible && eyesShut;
      worried.visible = tired > 0.46;
      lower.rotation.x = 0.19 * greet * (1 + play) + dip * 0.34 + 0.145 * run;
      if (action !== 'sleepPet') blanket.visible = action === 'cover';
      for (const piece of stains) piece.visible = dirty;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        const stride = swing * s * step;
        const toeUp = max(0, cos(phase) * s) * step;
        const scratch = i ? peck * max(0, sin(12 * t)) * (1 - dip) : 0;
        const foot = feet[i];
        foot.visible = swim + sleep + bath < 0.45;
        foot.position.y = 0.058 + 0.146 * toeUp + scratch * 0.082;
        foot.position.z = stride * (0.219 + 0.093 * run) + 0.25 * scratch;
        foot.rotation.set(-toeUp * 0.23 + stride * 0.157, s * 0.189, 0);
        const open = (greet + bath * 0.59 + run * 0.54) * (0.875 + flap * 0.37);
        wings[i].rotation.set(
          0.109 * breathing + swim * 0.6 * s * play,
          s * (0.12 + 0.37 * swim),
          s * (0.136 + step * 0.142 + open + rub * 0.097),
        );
      }
      hop.position.y = max(0, sin(t * 9)) * greet * 0.249;
      rig.position.set(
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
      rig.rotation.set(
        0.147 * run + 0.772 * dip + 0.086 * tired,
        0.046 * swing * step,
        (duck ? 0.158 : 0.067) * step * swing +
          0.053 * swim * sin(t * 4) +
          bath * 0.114 * play +
          (sick ? 0.028 * sin(33 * t) : 0),
      );

      head.position.set(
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
      head.rotation.set(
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
    return { root, head, update };
  };

  // 蛋壳沿共同的折线分成上下各四瓣。角度 a 绕 Y 轴，b 从蛋顶指向蛋底。
  function shellPoint(a, b, offset = 0) {
    const radius = 0.618 * sin(b) * (1 - 0.169 * cos(b));
    return [(radius + offset) * sin(a), 0.8 + 0.8 * cos(b), (radius + offset) * cos(a)];
  }
  function seam(a) {
    const v = (a * 16) / tau,
      i = Math.floor(v);
    const height = (j) => 1.428 + (j % 2 === 0 ? 0.132 : -0.163) + 0.071 * sin((tau * 3 * j) / 16);
    return height(i) + (height(i + 1) - height(i)) * (v - i);
  }
  function makeShard(parent, a, upper, material, duck) {
    const piece = group(parent);
    const pos = [],
      color = [],
      indices = [],
      normals = [];
    const tint = new T.Color(duck ? 0xf4fff0 : 0xfff8dc);
    const shade = new T.Color(duck ? 0x8ed2ba : 0xe7ac75);
    for (let i = 0; i <= 16; i++) {
      const phi = a + (i * tau) / 64;
      for (let j = 0; j <= 14; j++) {
        const b = upper ? (seam(phi) * j) / 14 : seam(phi) + ((PI - seam(phi)) * j) / 14;
        pos.push(...shellPoint(phi, b));
        // 由母线切向量求外法线，邻接的碎片未分开时光照连续。
        const r = 0.8 * sin(b),
          h = 0.618 * (cos(b) - 0.169 * cos(2 * b));
        const length = Math.hypot(r, h);
        normals.push((r * sin(phi)) / length, h / length, (r * cos(phi)) / length);
        const c = shade.clone().lerp(tint, up(0.54 + 0.56 * cos(b)));
        color.push(c.r, c.g, c.b);
        const k = i * 15 + j;
        if (i && j) indices.push(k - 16, k - 15, k, k, k - 1, k - 16);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    geometry.setIndex(indices);
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = true;
    piece.add(mesh);
    const dots = paint(piece, material);
    for (let j = 0; j < 9; j++) {
      const phi = a + 0.145 + ((j * 0.792) % 1.25);
      const b = (upper ? 0.425 : 1.777) + ((j * 0.344 + a) % 0.761);
      const [x, y, z] = shellPoint(phi, b, 0.002);
      const r = 0.014 + 0.032 * abs(sin(phi * 18));
      const slope = Math.atan2(0.618 * (cos(b) - 0.169 * cos(2 * b)), 0.8 * sin(b));
      dots.oval(duck ? 0x78bca2 : 0xd59d69, x, y, z, r, r * 1.092, 0.008, -slope, phi, 0, undefined, 8);
    }
    dots.finish();
    return piece;
  }
  window.createEgg = (species) => {
    const root = new T.Group(),
      egg = group(root);
    const duck = species === 'duck';
    const shell = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const shards = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 2;
      shards.push(makeShard(egg, a, i < 4, shell, duck));
    }
    const drawing = paint(egg, new T.MeshLambertMaterial({ vertexColors: true }));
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
    function update(t, cracked = false, progress = 0) {
      const p = up(progress),
        split = ease((p - 0.27) / 0.52);
      const wiggle = cracked ? max(0, sin(3.1 * t)) ** 4 : 0;
      egg.rotation.z = 0.015 * sin(t * 2.8) + (0.069 * wiggle + 0.124 * sin(PI * up(p / 0.32))) * sin(t * 28);
      crack.visible = cracked && p < 0.315;
      egg.visible = p < 1;
      const fade = ease((p - 0.61) / 0.39);
      if (shell.transparent !== fade > 0) {
        shell.transparent = fade > 0;
        shell.needsUpdate = true;
      }
      shell.opacity = 1 - fade;
      for (let i = 0; i < shards.length; i++) {
        // 把分界线对准相机，正面两片向左右落下，给破壳探头留出视线。
        const part = shards[i],
          a = (i * PI) / 2 + PI / 4;
        const r = split * (i < 4 ? 0.774 : 0.397);
        const arc = sin(PI * split);
        part.position.set(sin(a) * r, arc * (i < 4 ? 0.578 : 0.066) - split * (i < 4 ? 0.328 : 0), cos(a) * r);
        part.rotation.set(r * cos(a) * 0.61, split * 0.146, -r * sin(a) * 0.61);
        part.scale.setScalar(1 - fade * 0.47);
      }
    }
    return { root, update };
  };
})();
