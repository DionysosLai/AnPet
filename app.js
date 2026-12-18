(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const hud = $('hud'),
    modal = $('modal'),
    canvas = $('world'),
    fx = $('effects');
  const { config: c, initial, advance, act, info } = Rules;
  const controls = {
    swipe: 9,
    hold: 220, // 区分抚摸、轻点、按住逗玩的位移(px) 和按住时长(ms)
    scrub: 1.45, // 搓洗所需累计路径长度，相对画布高度
    rinseSeconds: 1.12, // 冲水动画时长，秒
    keyMin: 4,
    keyMax: 8, // 试玩家长 Key 长度范围，位
    skip: [1, 4, 12, 24], // 调试快进选项，小时
    savePeriod: 15000, // 定期存档间隔，毫秒
  };
  const stages = ['出生', '成长', '成年'];
  const healthText = { healthy: '健康', weak: '虚弱', sick: '生病', resting: '休养中' };
  const eggType = (s) => (s.species === 'chick' ? '鸡蛋' : '鸭蛋');
  const html = (str) =>
    String(str).replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
    );
  const time = (ms) => new Date(ms).toTimeString().slice(0, 5);
  const duration = (h) => {
    const m = Math.ceil(h * 60);
    if (m === 0) return '0 分钟';
    return [m >= 60 ? Math.floor(m / 60) + ' 小时' : '', m % 60 ? (m % 60) + ' 分钟' : '']
      .filter(Boolean)
      .join(' ');
  };
  const decimal = (h) => Math.floor(h * 100) / 100;
  const saved = LocalDemo.load();
  let s = saved?.state || initial(Date.now()),
    access = saved?.access,
    rinseLeft = 0;
  advance(s, Date.now());
  let i = info(s),
    mode = '',
    popup = '',
    bath = 0,
    gesture,
    notifying,
    lastSignature,
    locked = false;
  let world;
  try {
    world = createWorld(canvas);
  } catch (error) {
    $('loading').textContent = '小院加载失败，请使用支持 WebGL 2 的浏览器打开。';
    console.error(error);
    return;
  }
  function say(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('on');
    clearTimeout(notifying);
    notifying = setTimeout(() => $('toast').classList.remove('on'), 2350);
  }
  function save() {
    if (!LocalDemo.save(s, access)) say('当前浏览器无法存档，请勿关闭页面');
  }
  function sync() {
    advance(s, Date.now());
    const old = i;
    i = info(s);
    if (i.night !== old.night && s.phase === 'pet') {
      if (mode === 'bath') say('该睡觉啦，醒来再洗吧');
      mode = '';
    }
    if (old.health !== 'sick' && i.health === 'sick') say('我生病了，点我看看怎么照顾吧');
    if (old.health === 'resting' && i.health === 'healthy') say('我康复啦！');
  }
  function perform(action, value) {
    sync();
    const error = act(s, action, value);
    if (error) {
      say(error);
      return false;
    }
    sync();
    save();
    return true;
  }
  function btn(action, body, cls = '', attrs = '') {
    return (
      '<button type="button" class="' + cls + '" data-do="' + action + '" ' + attrs + '>' + body + '</button>'
    );
  }
  const round = (action, symbol, label) =>
    btn(action, icon(symbol), 'round', 'aria-label="' + label + '" title="' + label + '"');
  const submit = (label) => '<button type="submit" class="primary">' + label + icon('arrow') + '</button>';
  function stepper(initial, max) {
    return (
      '<div class="stepper">' +
      btn('less', icon('minus'), '', 'aria-label="减少"') +
      '<input aria-label="宠物币数量" id="amount" type="number" inputmode="numeric" min="1" max="' +
      max +
      '" value="' +
      initial +
      '">' +
      btn('more', icon('plus'), '', 'aria-label="增加"') +
      '</div>'
    );
  }
  const sprig = '<span class="sprig">' + icon('leaf') + '</span>';
  function parent(setup) {
    const totals = Object.values(c.incubationHours).map((h) => Math.ceil(h / c.hoursPerCoin));
    const cost = Math.max(...totals);
    const price = new Set(totals).size === 1 ? cost : Math.min(...totals) + '～' + cost;
    return `<form class="card parent ${setup ? 'side' : ''}" data-form="${setup ? 'setup' : 'grant'}" novalidate>
      ${setup ? sprig : round('close', 'close', '关闭')}
      <h1>${setup ? '家长准备' : '发放宠物币'}</h1>
      <p class="sub">${setup ? '设置好钥匙，就可以交给孩子啦' : '当前余额 ' + s.coins + ' 枚，输入家长钥匙后发放'}</p>
      <label for="pin">${icon('key')}${setup ? '设置家长钥匙' : '家长钥匙'} <small>Key</small></label>
      <div class="pin"><input id="pin" type="password" inputmode="numeric" maxlength="${controls.keyMax}"
        placeholder="${controls.keyMin}～${controls.keyMax} 位数字，请勿用常用密码" autocomplete="off">
        ${btn('eye', icon('closed'), '', 'aria-label="显示或隐藏钥匙"')}</div>
      <label for="amount">${icon('coin')}${setup ? '初始宠物币' : '发放数量'}</label>
      ${stepper(setup ? cost : Math.max(1, i.cost), c.maxGrant)}
      <p class="note">一颗蛋全程保温需要 ${price} 枚宠物币</p>
      ${submit(setup ? '去选蛋' : '确认发放')}
    </form>`;
  }
  function hudTop() {
    return `<div class="top right">
      ${btn('parent', icon('coin') + s.coins + icon('plus'), 'wallet', 'aria-label="余额 ' + s.coins + '，家长发币"')}
      ${round('debug', 'tools', '调试工具')}</div>`;
  }
  function clock() {
    return `<div class="chip clock">${icon(i.night ? 'moon' : 'sun')}${time(i.time)}${i.debug ? '<small>模拟</small>' : ''}</div>`;
  }
  function eggPanel() {
    const progress = (100 * i.warmed) / i.total;
    const state = i.ready ? '准备破壳啦！' : i.credit ? '正在保温' : i.warmed ? '保温已暂停' : '等待保温';
    return `<div class="top left">${clock()}</div>
      <section class="card side egg-card">${sprig}
        <h1>${html(s.name)}</h1>
        <p class="sub">${eggType(s)} · ${state}</p>
        <div class="progress-title"><b>孵化进度</b><span>${decimal(i.warmed)} / ${i.total} 小时</span></div>
        <div class="track"><div style="width:${progress}%"></div></div>
        ${
          i.ready
            ? '<p class="ready">轻点左边的裂纹蛋，和我见面吧！</p>'
            : `<p class="note">${i.credit ? '可继续保温 ' + duration(i.credit) : '保温用完会暂停，进度会保留'}</p>
          ${i.cost ? btn('buy', icon('heat') + (i.credit ? '增加保温' : '购买保温'), 'primary') : '<p class="ready">保温时间已买足，离线也能孵化</p>'}`
        }
      </section>
      ${i.ready ? '<div class="tap-egg">轻点蛋壳</div>' : ''}`;
  }
  function buyPanel() {
    return `<form data-form="buy" class="card" novalidate>${round('close', 'close', '关闭')}
      <h1>购买保温</h1>
      <p class="sub">每枚宠物币保温 ${c.hoursPerCoin} 小时 · 余额 ${s.coins} 枚</p>
      ${stepper(Math.max(1, Math.min(s.coins, i.cost)), i.cost)}
      <p class="note" id="quote"></p>
      ${btn('full', '补足全程 · ' + i.cost + ' 枚', 'plain')}
      ${s.coins ? submit('确认购买') : btn('parent', '请家长发币', 'primary')}
    </form>`;
  }
  function quote() {
    if ($('quote')) {
      const n = Number($('amount').value);
      $('quote').textContent =
        n > s.coins
          ? '余额不足，可以请家长发币'
          : '本次增加 ' + duration(Math.max(0, Math.min(n * c.hoursPerCoin, i.total - i.warmed - i.credit)));
    }
  }
  function details() {
    const rest =
      i.health === 'resting'
        ? '再休养 ' + duration(i.restLeft) + ' 即可康复'
        : i.health === 'sick'
          ? '喂饱、洗净后自动免费休养'
          : i.health === 'weak'
            ? '请帮我解决下面的需求'
            : '我在慢慢长大';
    const item = (art, text) => '<li>' + icon(art) + text + '</li>';
    return `<section class="card side needs">${round('exit', 'close', '返回小院')}
      <h1>${html(s.name)}</h1>
      <p class="sub">${stages[i.stage]} · ${healthText[i.health]} · 已成长 ${decimal(i.growth / 24)} 天</p>
      <ul>${item('heart', rest)}
      ${item('feed', i.hungry ? '饿了，把饲料拖进食盆' : '再清醒 ' + duration(i.nextMeal) + ' 会饿')}
      ${item('bath', i.dirty ? (i.night ? '睡醒后帮我洗澡' : '去浴盆搓泡泡、冲水') : '羽毛很干净')}
      ${item('paw', i.lonely ? '有点寂寞，摸摸我的头吧' : i.night ? '轻轻摸头，不会吵醒我' : '摸摸头，或按住草地带我跑')}</ul>
      ${btn('exit', '回到小院', 'primary')}</section>`;
  }
  function careBar() {
    let text = '',
      action = '';
    if (mode === 'feed') {
      text = '拖动饲料到红色食盆 · ' + s.meals + '/' + c.capacity + ' 餐';
      action = btn('grain', icon('grain') + '免费饲料', 'tile', 'id="grain"');
    } else {
      text = rinseLeft
        ? '冲掉泡泡…'
        : !world.inBath
          ? '正在走向浴盆…'
          : bath >= 1
            ? '泡泡搓好啦，冲一冲吧'
            : '在我身上来回滑动，搓出泡泡';
      action = bath >= 1 && !rinseLeft ? btn('rinse', icon('water') + '冲水', 'tile') : '';
    }
    return `<div class="top left">${round('exit', 'back', '退出照顾')}</div>
      <div class="bottom center chip instructions">${text}
      ${mode === 'bath' && world.inBath && !rinseLeft ? '<div class="track"><div id="soap" style="width:' + bath * 100 + '%"></div></div>' : ''}</div>
      <div class="bottom right">${action}</div>`;
  }
  function petPanel() {
    if (world.hatching) return '';
    if (mode === 'details') return details();
    if (mode === 'feed' || mode === 'bath') return careBar();
    return `<div class="top left">${btn('details', icon('paw') + html(s.name), 'chip name')}${clock()}</div>
    <div id="bubble" class="chip"></div>
    <div class="bottom left hint">${i.night ? '睡着了，轻轻摸摸头吧' : '点我看需求 · 长按草地逗玩'}</div>
    <div class="bottom right actions">
      ${btn('feed', icon('feed') + '备餐', 'tile')}
      ${btn('bath', icon('bath') + '洗澡', 'tile')}
      ${i.night ? btn('cover', icon('cover') + (i.covered ? '已盖好' : '盖被子'), 'tile') : ''}</div>`;
  }
  function debugPanel() {
    const debug = (key, label, value = '') => btn('debug-' + key, label, 'soft', 'data-value="' + value + '"');
    return `<section class="card debug">${round('close', 'close', '关闭')}<h1>调试工具</h1>
    <p class="sub">${i.debug ? '模拟时间' : '本机时间'} · ${time(i.time)}　更改会保存到本机</p>
    <div>${debug('day', '白天')}${debug('night', '夜晚')}${debug('clock', '恢复时钟')}</div>
    <div>${controls.skip.map((n) => debug('skip', '+' + n + ' 小时', n)).join('')}</div>
    ${s.phase === 'egg' ? debug('ready', '完成保温，等我点破蛋壳') : ''}
    ${
      s.phase === 'pet'
        ? `<div>${debug('hungry', '饥饿')}${debug('dirty', '脏污')}${debug('lonely', '寂寞')}${debug('sick', '生病')}</div>
      <div>${stages.map((text, n) => debug('stage', text, n)).join('')}</div>
      <p class="note">模拟饥饿或生病会清空食盆</p>`
        : ''
    }
    ${btn('reset', '重新开始…', 'plain warning')}</section>`;
  }
  function showPopup(name = '') {
    if (name) $('toast').classList.remove('on');
    popup = name;
    modal.innerHTML =
      name === 'debug'
        ? debugPanel()
        : name === 'parent'
          ? parent(false)
          : name === 'buy'
            ? buyPanel()
            : name === 'reset'
              ? `<section class="card"><h1>重新开始？</h1><p class="sub">将清除本机的宠物、余额和家长钥匙。</p>
       <div class="row">${btn('close', '取消', 'soft')}${btn('erase', '确认清除', 'soft warning')}</div></section>`
              : '';
    hud.inert = !!name;
    quote();
  }
  function render(force = false) {
    const signature =
      s.phase === 'setup'
        ? s.phase
        : s.phase === 'name'
          ? s.phase + s.coins
          : [
              s.phase,
              s.coins,
              mode,
              world.hatching,
              world.inBath,
              bath >= 1,
              !!rinseLeft,
              i.night,
              i.debug,
              i.covered,
              i.stage,
              i.health,
              i.hungry,
              i.dirty,
              i.lonely,
              s.meals,
              i.ready,
              i.cost,
              i.credit > 0,
              Math.floor(i.warmed * 100),
              Math.floor(i.time / 60000),
            ].join('/');
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    let output = '';
    if (s.phase === 'setup') {
      output = `<div class="brand"><img src="logo.svg" alt="AnPet"><div>萌宠小院</div></div>` + parent(true);
    } else if (s.phase === 'choose') {
      output = `<h1 class="title">选一颗蛋吧</h1>
       <div class="choices">${btn('chick', '选鸡蛋', 'primary')}${btn('duck', '选鸭蛋', 'primary mint')}</div>`;
    } else if (s.phase === 'name') {
      output = `<div class="top left">${round('back', 'back', '返回选蛋')}</div>
       <form data-form="name" class="card side">${sprig}<h1>给我起个名字吧</h1>
       <p class="sub">你选了${eggType(s)}，确认后就住进小窝啦</p>
       <input id="nickname" aria-label="宠物名字" placeholder="最多 ${c.maxName} 个字" autocomplete="off">
       ${submit('确认并入住')}</form>`;
    } else if (s.phase === 'egg') output = eggPanel();
    else output = petPanel();
    if (s.phase !== 'setup' && !world.hatching && !mode) output += hudTop();
    const nickname = $('nickname')?.value;
    hud.innerHTML = output;
    if (nickname && $('nickname')) $('nickname').value = nickname;
  }
  document.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (locked) return;
    const form = event.target,
      action = form.dataset.form;
    const amount = Number($('amount')?.value);
    if (action === 'setup' || action === 'grant') {
      const pin = $('pin').value;
      if (!/^\d+$/.test(pin) || pin.length < controls.keyMin || pin.length > controls.keyMax) {
        say('家长钥匙需要 ' + controls.keyMin + '～' + controls.keyMax + ' 位数字');
        return;
      }
      locked = true;
      try {
        const record = await LocalDemo.makeKey(pin, access);
        if (!form.isConnected) return;
        if (action === 'grant' && access?.hash !== record.hash) {
          say('家长钥匙不对，余额没有变化');
          return;
        }
        if (!Number.isInteger(amount) || amount <= 0 || amount > c.maxGrant) {
          say('请输入 1 到 ' + c.maxGrant + ' 之间的整数');
          return;
        }
        access = record;
        if (!perform(action, amount)) return;
        if (action === 'grant') say('已收到 ' + amount + ' 枚宠物币');
      } catch {
        say('无法校验本机钥匙，请检查浏览器设置');
        return;
      } finally {
        locked = false;
      }
    } else if (action === 'name') {
      if (!perform('name', $('nickname').value)) return;
    } else if (action === 'buy') {
      if (!perform('buy', amount)) return;
      say('已开启保温，离线也会继续');
    }
    showPopup();
    render(true);
  });
  document.addEventListener('input', quote);
  function openCare(next) {
    sync();
    if (next === 'bath' && i.night) {
      say('已经睡着啦，等醒来再洗澡吧');
      return;
    }
    mode = next;
    bath = 0;
    render();
  }
  document.addEventListener('click', (event) => {
    if (locked) return;
    if (event.target === modal) {
      showPopup();
      return;
    }
    const button = event.target.closest('[data-do]');
    if (!button) return;
    const action = button.dataset.do;
    const amount = $('amount');
    switch (action) {
      case 'less':
      case 'more':
      case 'full':
        amount.value =
          action === 'full'
            ? i.cost
            : Math.max(1, Math.min(+amount.max, +amount.value + (action === 'less' ? -1 : 1)));
        quote();
        return;
      case 'eye': {
        const el = $('pin');
        el.type = el.type === 'text' ? 'password' : 'text';
        button.innerHTML = icon(el.type === 'text' ? 'eye' : 'closed');
        return;
      }
      case 'chick':
      case 'duck':
        perform('choose', action);
        break;
      case 'back':
        perform('back');
        break;
      case 'debug':
      case 'reset':
      case 'buy':
      case 'parent':
        showPopup(action);
        return;
      case 'close':
        showPopup();
        return;
      case 'erase':
        s = initial(Date.now());
        access = null;
        sync();
        save();
        mode = '';
        showPopup();
        break;
      case 'details':
      case 'feed':
      case 'bath':
        openCare(action);
        return;
      case 'cover':
        if (perform('cover')) say('盖好小被子，晚安');
        break;
      case 'rinse':
        if (bath >= 1 && world.inBath && perform('wash')) {
          rinseLeft = controls.rinseSeconds;
        }
        break;
      case 'exit':
        mode = '';
        rinseLeft = 0;
        break;
      default:
        if (action.startsWith('debug-')) {
          const cmd = action.slice(6);
          if (perform(cmd, Number(button.dataset.value))) {
            showPopup();
            if (cmd === 'skip') say('已快进 ' + button.dataset.value + ' 小时');
          }
        }
    }
    render();
  });

  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const xy = (e) => ({ x: e.clientX, y: e.clientY });
  const hit = (p, target, scale = 1) => {
    const q = world.locate(target);
    return dist(p, q) < q.r * scale;
  };
  function sprite(type, p) {
    const el = document.createElement('span');
    el.className = 'sprite ' + type;
    el.innerHTML = icon(type);
    fx.appendChild(el);
    place(el, p);
    return el;
  }
  function place(el, p) {
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
  }
  function burst(type, count = 1) {
    const p = world.locate('head');
    for (let j = 0; j < count; j++) {
      const el = sprite(type, {
        x: p.x + p.r * (Math.random() * 1.6 - 0.8),
        y: p.y - (type === 'water' ? p.r : 0),
      });
      el.style.animationDelay = j * 0.04 + 's';
      setTimeout(() => el.remove(), 1400);
    }
  }
  function down(event) {
    if (gesture || popup || world.hatching || event.button !== 0 || !event.isPrimary) return;
    const p = xy(event);
    const grain = event.target.closest('#grain');
    if (!grain && event.target !== canvas) return;
    let kind;
    if (grain) kind = 'grain';
    else if (
      s.phase === 'choose' &&
      p.y > innerHeight * 0.23 &&
      p.y < innerHeight * 0.75 &&
      Math.abs(Math.abs(p.x / innerWidth - 0.5) - 0.21) < 0.18
    )
      kind = p.x < innerWidth / 2 ? 'chick' : 'duck';
    else if (s.phase === 'egg' && hit(p, 'egg')) kind = 'egg';
    else if (s.phase === 'pet') {
      if (mode === 'bath' && world.inBath && bath < 1 && hit(p, 'pet', 1.5)) kind = 'scrub';
      else if (!mode && hit(p, 'pet')) kind = 'pet';
      else if (!mode && !i.night) kind = 'field';
    }
    if (!kind) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, kind, start: p, last: p, when: performance.now(), distance: 0, effect: 0 };
    if (kind === 'grain') {
      gesture.ghost = sprite('grain', p);
      grain.classList.add('dragging');
    }
  }
  function move(event) {
    const g = gesture;
    if (!g || g.id !== event.pointerId) return;
    const p = xy(event),
      step = dist(p, g.last);
    g.last = p;
    g.distance += step;
    if (g.kind === 'grain') {
      place(g.ghost, p);
      g.ghost.classList.toggle('over', hit(p, 'bowl', 1.2));
    } else if (g.kind === 'scrub' && mode === 'bath' && bath < 1 && hit(p, 'pet', 1.6)) {
      bath = Math.min(1, bath + Math.min(step, innerHeight * 0.22) / (controls.scrub * innerHeight));
      if ($('soap')) $('soap').style.width = bath * 100 + '%';
      if (bath >= 1) render();
    } else if (
      g.kind === 'pet' &&
      g.distance > controls.swipe &&
      (g.rub || hit(p, 'head', 1.3) || hit(g.start, 'head', 1.3))
    ) {
      if (!g.rub) {
        g.rub = true;
        mode = 'petting';
        perform('pet');
      }
      world.touch();
      if (performance.now() - g.effect > 310) {
        burst('heart');
        g.effect = performance.now();
      }
    } else if (g.kind === 'field') follow(g);
  }
  function follow(g) {
    if (g.distance < controls.swipe || performance.now() - g.when < controls.hold) return;
    const target = world.floorAt(g.last.x, g.last.y);
    if (!target) return;
    if (!g.chase) {
      g.chase = true;
      perform('pet');
    }
    world.move(target, true);
  }
  function end(event, cancel = false) {
    const g = gesture;
    if (!g || g.id !== event.pointerId) return;
    gesture = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    const p = xy(event);
    if (g.rub) mode = '';
    if (g.chase) world.release();
    if (g.kind === 'grain') {
      g.ghost.remove();
      $('grain')?.classList.remove('dragging');
      if (!cancel && mode === 'feed') {
        if (hit(p, 'bowl', 1.2)) {
          const hungry = i.hungry;
          if (perform('feed')) say(hungry && !i.night ? '开饭啦！' : '食盆里备好了 ' + s.meals + ' 餐');
        } else say('拖到红色食盆里再松手');
      }
    } else if (!cancel && !g.chase && !g.rub && g.distance < controls.swipe && dist(p, g.start) < controls.swipe) {
      switch (g.kind) {
        case 'chick':
        case 'duck':
          perform('choose', g.kind);
          break;
        case 'egg':
          if (i.ready && perform('hatch')) world.hatch();
          else if (!i.ready) say(i.credit ? '小家伙还在长大哦' : '先购买保温吧');
          break;
        case 'pet':
          mode = 'details';
          break;
        case 'field': {
          const target = world.floorAt(p.x, p.y);
          if (target) world.move(target, false);
          break;
        }
      }
    }
    render();
  }
  document.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', (e) => end(e));
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => end(e, true));
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function bubble() {
    const el = $('bubble');
    if (!el) return;
    const text = i.night
      ? 'Z z z'
      : i.health === 'sick'
        ? '我生病了'
        : i.health === 'resting'
          ? '休养中'
          : i.health === 'weak'
            ? '没力气了'
            : i.hungry
              ? '我饿啦'
              : i.dirty
                ? '想洗澡'
                : i.lonely
                  ? '摸摸我吧'
                  : '';
    el.hidden = !text || mode === 'petting';
    if (!el.hidden) {
      if (el.textContent !== text) el.textContent = text;
      const p = world.locate('head');
      place(el, { x: p.x, y: Math.max(50, p.y - p.r - 6) });
    }
  }
  let last = performance.now(),
    tick = 0,
    playTime = 0;
  function draw(t) {
    const dt = Math.max(0, Math.min(0.15, (t - last) / 1000));
    last = t;
    playTime += dt;
    if (t - tick > 500) {
      sync();
      tick = t;
    }
    if (gesture?.kind === 'field' && !gesture.chase) follow(gesture);
    const wasHatching = world.hatching;
    if (rinseLeft) {
      rinseLeft = Math.max(0, rinseLeft - dt);
      if (!rinseLeft) {
        mode = '';
        say('洗得干干净净！');
      }
    }
    world.update(dt, playTime, s, i, mode, rinseLeft ? rinseLeft / controls.rinseSeconds : bath, !!rinseLeft);
    if (wasHatching && !world.hatching) say('你好，我是' + s.name + '！' + (i.night ? ' 明天见～' : ''));
    render();
    bubble();
    requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sync();
      save();
    } else {
      sync();
      if (s.phase === 'pet' && !mode) world.welcome(i);
    }
  });
  addEventListener('pagehide', () => {
    sync();
    save();
  });
  setInterval(() => {
    if (!document.hidden) {
      sync();
      save();
    }
  }, controls.savePeriod);
  draw(last);
  $('loading').remove();
})();
