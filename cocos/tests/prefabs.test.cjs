const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const assets = join(__dirname, '../assets');
const read = path => JSON.parse(readFileSync(join(assets, path), 'utf8'));
const login = 'prefabs/login/LoginView.prefab';
const loading = 'prefabs/login/LoadingView.prefab';
const pages = [
  'GameHud', 'ParentView', 'ChooseView', 'NameView', 'EggView', 'PetView', 'FeedView',
  'BathView', 'DetailsView', 'PurchaseView', 'DebugView', 'ResetView',
];
const prefabs = [login, loading, ...pages.map(name => 'resources/ui/' + name + '.prefab')];

test('Prefab 节点使用英文标识，同级节点名唯一，中文只用于显示', () => {
  for (const path of readdirSync(assets, { recursive: true }).filter(p => p.endsWith('.prefab'))) {
    const data = read(path);
    for (const node of data.filter(o => o.__type__ === 'cc.Node')) {
      // 嵌套实例从源 Prefab 继承根节点名。
      if (node._name === undefined && data[node._prefab?.__id__]?.instance) continue;
      assert.match(node._name, /^[A-Za-z][A-Za-z0-9_]*$/, path + ' ' + node._name);
      const names = node._children.map(r => data[r.__id__]._name).filter(Boolean);
      assert.equal(names.length, new Set(names).size, path + ' ' + node._name);
    }
  }
});

// Creator 用保留前 5 位的压缩 UUID 作为脚本组件类型和点击事件的目标类型。
function scriptId(path) {
  const hex = read(path + '.ts.meta').uuid.replaceAll('-', '');
  return hex.slice(0, 5) + Buffer.from(hex.slice(5) + '0', 'hex').toString('base64').slice(0, 18);
}

function nestedRoot(data, path) {
  const uuid = read(path + '.meta').uuid;
  const info = data.find(o => o.asset?.__uuid__ === uuid);
  assert.ok(info?.instance, path);
  assert.ok(data.some(o => o.nestedPrefabInstanceRoots?.some(r => r.__id__ === info.root.__id__)), path);
  return data[info.root.__id__];
}

test('Main 的 Canvas 直接挂载登录实例，加载条是独立嵌套实例', () => {
  const scene = read('Main.scene');
  const app = scene.find(o => o.__type__ === scriptId('scripts/AnPet'));
  const root = nestedRoot(scene, login);
  assert.equal(scene[root._parent.__id__]._name, 'Canvas');
  assert.equal(scene[app.loginRoot.__id__], root);

  const data = read(login);
  const view = data.find(o => o.__type__ === scriptId('scripts/ui/LoginView'));
  assert.deepEqual(nestedRoot(data, loading)._parent, view.loadingGroup);
  assert.equal(view.preview.length, 4);
  // 插画和开始按钮应在运行时按需加载，让图片加载失败也能显示重试。
  for (const ref of [...view.landscape, view.startButton]) {
    assert.equal(data[ref.__id__]._spriteFrame, null);
  }
});

test('所有页面与弹窗的节点、图集和子资源引用完整', () => {
  const uuids = new Set();
  for (const file of readdirSync(assets, { recursive: true })) {
    if (!file.endsWith('.meta')) continue;
    const meta = read(file);
    uuids.add(meta.uuid);
    for (const sub of Object.values(meta.subMetas)) uuids.add(sub.uuid);
  }
  for (const path of ['Main.scene', ...prefabs]) {
    const data = read(path);
    function visit(obj) {
      if (!obj || typeof obj !== 'object') return;
      if ('__id__' in obj) assert.ok(data[obj.__id__], path + ' #' + obj.__id__);
      if ('__uuid__' in obj) assert.ok(uuids.has(obj.__uuid__), path + ' ' + obj.__uuid__);
      Object.values(obj).forEach(visit);
    }
    visit(data);
  }
});

test('每个 Prefab 在根节点绑定对应脚本，按钮、输入框和进度条已接线', () => {
  for (const path of prefabs) {
    const data = read(path);
    const root = data[data[0].data.__id__];
    const type = scriptId(root._name === 'GameHud' ? 'scripts/Hud' : 'scripts/ui/' + root._name);
    assert.ok(root._components.some(ref => data[ref.__id__].__type__ === type), path);
    for (const c of data) {
      if (c.__type__ === 'cc.Button') {
        assert.ok(c.clickEvents.length, path);
        for (const ref of c.clickEvents) {
          const event = data[ref.__id__];
          assert.equal(data[event.target.__id__], root, path);
          assert.equal(event._componentId, type, path);
          assert.equal(event.handler, 'onAction', path);
          assert.ok(event.customEventData, path);
        }
      } else if (c.__type__ === 'cc.EditBox') {
        assert.equal(data[c._textLabel.__id__].__type__, 'cc.Label', path);
        assert.equal(data[c._placeholderLabel.__id__].__type__, 'cc.Label', path);
      } else if (c.__type__ === 'cc.ProgressBar') {
        assert.equal(data[c._barSprite.__id__].__type__, 'cc.Sprite', path);
      }
    }
  }
});
