(() => {
  'use strict';
  const cfg = {
    follow: 0.27, // 小院跟随宠物位移的比例
    easing: 0.23, // 镜头趋近目标的时间常数，秒
    yardHeight: 9.6,
    yardWidth: 16.8,
    careHeight: 4.6,
    nestHeight: 4.4, // 镜头中心平面跨度，米
    menuHeight: 4.65,
    choiceHeight: 4.75, // 欢迎和选蛋镜头高度，米
    angle: 31,
    closeAngle: 18, // 俯角，度
    hatchStart: 0.32,
    hatchEnd: 0.72, // 动物放大出现的动画进度
  };
  const T = THREE;
  const { nest, bowl, tub } = Motion.map;
  const clamp = (v, l = 0, r = 1) => Math.max(l, Math.min(r, v));
  const point = (p, y = 0) => new T.Vector3(p.x, y, p.z);
  function lightColors(day, night) {
    const d = new T.Color(day),
      n = new T.Color(night);
    return (target, t) => target.copy(d).lerp(n, t);
  }
  function makeWaterEffects(scene) {
    // 泡沫跟着头部，水滴从上方落下。两组粒子分别只需一次绘制。
    const matrix = new T.Matrix4();
    const foam = new T.InstancedMesh(
      new T.SphereGeometry(1, 10, 7),
      new T.MeshPhongMaterial({ color: 0xf0fcff, emissive: 0x3e475e, shininess: 40 }),
      32,
    );
    const drops = new T.InstancedMesh(
      new T.SphereGeometry(1, 7, 5),
      new T.MeshBasicMaterial({ color: 0x97efff, transparent: true, opacity: 0.83 }),
      48,
    );
    foam.frustumCulled = drops.frustumCulled = false;
    const wake = new T.Group();
    for (let j = 0; j < 3; j++) {
      const ring = new T.Mesh(
        new T.RingGeometry(0.964, 1, 48),
        new T.MeshBasicMaterial({
          color: 0xc4fbff,
          transparent: true,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      wake.add(ring);
    }
    scene.add(wake, drops);
    return (t, pet, p, soap, rinse) => {
      wake.visible = p.water > 0.22;
      if (wake.visible) {
        wake.position.set(p.x, 0.048, p.z);
        wake.children.forEach((ring, j) => {
          const u = (t * 0.8 + j / wake.children.length) % 1;
          ring.scale.setScalar(0.42 + 0.81 * u);
          ring.material.opacity = (1 - u) * p.water;
        });
      }
      if (pet && foam.parent !== pet.head) pet.head.add(foam);
      foam.visible = soap > 0;
      if (foam.visible) {
        foam.count = Math.ceil(soap * 32);
        for (let j = 0; j < foam.count; j++) {
          const a = j * 2.4,
            r = 0.49 * Math.sqrt(j / 32),
            size = 0.117 + 0.056 * Math.cos(j * 17);
          matrix.makeScale(size, size, size);
          matrix.setPosition(r * Math.cos(a), 0.627 - r * r * 0.9 + 0.022 * Math.sin(4 * t + j), r * Math.sin(a));
          foam.setMatrixAt(j, matrix);
        }
        foam.instanceMatrix.needsUpdate = true;
      }
      drops.visible = rinse;
      if (rinse) {
        for (let j = 0; j < drops.count; j++) {
          const a = j * 2.4,
            r = 0.79 * Math.sqrt(j / drops.count);
          matrix.makeScale(0.034, 0.125, 0.034);
          matrix.setPosition(
            tub.x + r * Math.cos(a),
            0.92 + 3.4 * (1 - ((j * 0.76 + t * 1.65) % 1)),
            tub.z + r * Math.sin(a),
          );
          drops.setMatrixAt(j, matrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      }
    };
  }

  window.createWorld = (canvas) => {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(36, 1, 0.09, 90);
    const sky = lightColors(0x94d9ff, 0x222e65);
    const fill = lightColors(0xfffaff, 0x99b7ff),
      ground = lightColors(0xffddc7, 0x8a82b8);
    const key = lightColors(0xfff0d5, 0xb0c7ff);
    const hemi = new T.HemisphereLight(),
      sun = new T.DirectionalLight(),
      lamp = new T.PointLight(0xffbb60, 0, 6, 1.6);
    scene.background = new T.Color();
    scene.fog = new T.Fog(0xc6e9ff, 17, 39);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 0.5, far: 43 });
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.00025;
    sun.position.set(-8, 13, 6);
    lamp.position.set(-5.85, 2.1, -0.34);
    scene.add(sun, hemi, lamp);
    const yard = createYard(scene);
    const waterFX = makeWaterEffects(scene);
    const critters = ['chick', 'duck'].map((species) => ({
      pet: createPet(species, 0, 0),
      egg: createEgg(species),
    }));
    for (const pair of critters) scene.add(pair.pet.root, pair.egg.root);
    let pet,
      petId,
      egg,
      motion = Motion.create(),
      phase,
      frame,
      blend = 0,
      width,
      height,
      menuX,
      hero;
    let hatching = -1,
      now = 0,
      view;
    const range = Motion.cfg.cracking + Motion.cfg.hello;
    const marker = new T.Mesh(
      new T.RingGeometry(0.31, 0.38, 32),
      new T.MeshBasicMaterial({
        color: 0xfffbde,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    marker.rotation.x = -Math.PI / 2;
    scene.add(marker);
    let markerTime = -1;
    const ray = new T.Raycaster(),
      floor = new T.Plane(new T.Vector3(0, 1, 0), 0);

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2450000 / (width * height))));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      menuX = clamp(
        0.5 - (19 * parseFloat(getComputedStyle(document.documentElement).fontSize)) / width,
        0.247,
        0.31,
      );
      frame = null;
    }
    function setCamera(goal, dt, snap) {
      if (!frame || snap) frame = { ...goal };
      const factor = 1 - Math.exp(-dt / cfg.easing);
      for (const k in frame) frame[k] += (goal[k] - frame[k]) * factor;
      const { x, y, z, h, a, u, v } = frame;
      const radians = T.MathUtils.degToRad(a);
      const distance = h / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      camera.position.set(x, y + distance * Math.sin(radians), z + distance * Math.cos(radians));
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      // 偏轴取景让宠物保留在面板旁边，不改变垂直边的透视关系。
      camera.projectionMatrix.elements[8] = 1 - 2 * u;
      camera.projectionMatrix.elements[9] = 2 * v - 1;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      scene.fog.near = distance + 1;
      scene.fog.far = distance + 25;
    }
    function aim(p, h, a, u = 0.5, v = 0.5, y = 0) {
      return { x: p.x, y, z: p.z, h, a, u, v };
    }
    function lighting(night, dt, snap) {
      blend += ((night ? 1 : 0) - blend) * (snap ? 1 : 1 - Math.exp(-dt * 4));
      sky(scene.background, blend);
      scene.fog.color.copy(scene.background);
      fill(hemi.color, blend);
      ground(hemi.groundColor, blend);
      key(sun.color, blend);
      hemi.intensity = 1.83 - 0.73 * blend;
      sun.intensity = 2.03 - 1.08 * blend;
      lamp.intensity = 1.3 + blend * 6;
    }
    function title(s, t) {
      const choosing = s.phase === 'choose',
        both = s.phase === 'setup';
      const h = choosing ? cfg.choiceHeight : cfg.menuHeight;
      hero = { x: -0.36, z: 2.65 };
      for (const [i, { pet, egg }] of critters.entries()) {
        const sign = i * 2 - 1;
        const center = hero.x + (choosing ? sign * 0.21 * h * camera.aspect : 0);
        const show = both || choosing || i === Number(s.species === 'duck');
        pet.root.visible = show;
        egg.root.visible = !both && show;
        if (!show) continue;
        pet.root.position.set(center + sign * (both ? 0.85 : 0.56), 0, hero.z - (i === 1 ? 0.13 : 0));
        pet.root.rotation.y = -sign * (0.33 + 0.08 * Math.cos(t + i));
        pet.root.scale.setScalar(both ? 1.1 : 1.05);
        pet.update(t + i * 0.9, 'idle');
        egg.root.position.set(center - sign * 0.65, 0, hero.z + 0.17);
        egg.root.scale.setScalar(0.83);
        egg.update(t, false);
      }
      return aim(hero, h, choosing ? 14 : 13, choosing ? 0.5 : menuX, choosing ? 0.69 : 0.81);
    }
    function syncPet(s, i) {
      const id = s.species + i.stage + '-' + s.mark;
      if (petId === id) return;
      if (pet) {
        scene.remove(pet.root);
        pet.root.traverse((m) => {
          if (m.isMesh && !m.isInstancedMesh) {
            m.geometry.dispose();
            m.material.dispose();
          }
        });
      }
      petId = id;
      pet = createPet(s.species, i.stage, s.mark);
      scene.add(pet.root);
    }
    function update(dt, t, s, i, mode, soap = 0, rinse = false) {
      now = t;
      view = i;
      if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize();
      const changed = phase !== s.phase;
      phase = s.phase;
      const opening = !['egg', 'pet'].includes(phase);
      if (changed) {
        for (const pair of critters) pair.pet.root.visible = pair.egg.root.visible = false;
        if (pet) pet.root.visible = false;
        if (phase !== 'pet') {
          motion = Motion.create();
          hatching = -1;
        }
        if (phase === 'egg') egg = critters[Number(s.species === 'duck')].egg;
      }
      lighting(!opening && i.night, dt, changed && phase !== 'pet');
      let goal,
        pose = {};
      if (opening) goal = title(s, t);
      const cracking = hatching >= 0;
      if (phase === 'egg' || cracking) {
        const progress = cracking ? clamp((now - hatching) / Motion.cfg.cracking) : 0;
        egg.root.visible = progress < 1;
        egg.root.position.copy(point(nest, 0.32));
        egg.root.scale.setScalar(1);
        egg.update(t, cracking || i.ready, progress);
        goal = aim(nest, cfg.nestHeight, cfg.closeAngle, cracking ? 0.5 : menuX, 0.51, 1.12);
        if (cracking) {
          syncPet(s, i);
          pet.root.position.copy(point(nest, 0.32));
          pet.root.rotation.y = 0;
          pet.root.visible = progress > cfg.hatchStart;
          pet.root.scale.setScalar(clamp((progress - cfg.hatchStart) / (cfg.hatchEnd - cfg.hatchStart)));
          pet.root.position.y += 0.5 * (1 - pet.root.scale.x);
          pet.update(t, 'greet');
          if (now - hatching > range) hatching = -1;
        }
      } else if (phase === 'pet') {
        syncPet(s, i);
        const p = motion.update(dt, s, i, mode);
        pose = p;
        pet.root.visible = true;
        pet.root.position.copy(point(p, p.y));
        pet.root.rotation.y = p.yaw;
        pet.root.scale.setScalar(i.size);
        pet.update(t, p.action, i.dirty);
        if (mode === 'feed') goal = aim(bowl, cfg.careHeight, 33, 0.46, 0.47, 0.32);
        else if (mode === 'bath')
          goal = aim(tub, cfg.careHeight + Math.max(0, i.size - 1) * 2, 19, 0.5, 0.48, 1.12);
        else if (i.night || mode === 'details' || mode === 'petting') {
          const h = i.night ? cfg.nestHeight : cfg.careHeight;
          goal = aim(p, h * i.size, cfg.closeAngle, mode === 'details' ? menuX : 0.5, 0.51, p.y + 0.8 * i.size);
        } else {
          const focus = { x: p.x * cfg.follow, z: p.z * cfg.follow };
          goal = aim(focus, Math.max(cfg.yardHeight, cfg.yardWidth / camera.aspect), cfg.angle, 0.5, 0.54, 0.46);
        }
      }
      if (changed) markerTime = -1;
      marker.visible = now < markerTime;
      if (marker.visible) {
        marker.scale.setScalar(1.7 - (markerTime - now));
        marker.material.opacity = clamp((markerTime - now) * 2);
      }
      setCamera(goal, dt, opening || (changed && phase === 'egg'));
      waterFX(t, pet, pose, mode === 'bath' ? soap : 0, rinse);
      yard.update(t, blend, s.meals, motion.inBath);
      renderer.render(scene, camera);
    }
    function screen(pos) {
      const p = pos.clone().project(camera);
      return { x: ((1 + p.x) * width) / 2, y: ((1 - p.y) * height) / 2 };
    }
    function locate(type) {
      let center, r;
      if (type === 'bowl') {
        center = point(bowl, 0.34);
        r = 0.82;
      } else if (type === 'egg') {
        center = point(nest, 1.12);
        r = 0.9;
      } else if (pet) {
        center = pet.head.getWorldPosition(new T.Vector3());
        r = 0.72 * view.size;
        if (type === 'pet') {
          center.y -= 0.31 * view.size;
          r = 1.04 * view.size;
        }
      } else return { x: -100, y: -100, r: 0 };
      const p = screen(center);
      return { ...p, r: Math.max(26, screen(center.add(new T.Vector3(r, 0, 0))).x - p.x) };
    }
    function floorAt(x, y) {
      ray.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      return ray.ray.intersectPlane(floor, new T.Vector3());
    }
    function move(p, chasing) {
      const target = chasing ? motion.chase(p) : motion.go(p);
      if (target) {
        marker.position.copy(point(target, 0.052));
        markerTime = now + 0.82;
      }
    }
    return {
      update,
      locate,
      floorAt,
      move,
      release: () => motion.release(),
      touch: () => motion.touch(),
      hatch: () => {
        hatching = now;
      },
      get hatching() {
        return hatching >= 0;
      },
      get inBath() {
        return motion.inBath;
      },
      welcome: (i) => motion.welcome(i),
    };
  };
})();
