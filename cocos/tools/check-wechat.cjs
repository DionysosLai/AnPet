// 用法：node cocos/tools/check-wechat.cjs [微信小游戏构建目录]
const { readFileSync, readdirSync, statSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const dir = path.resolve(process.argv[2] || path.join(__dirname, '../build/wechatgame'));
const MiB = 1024 * 1024;
const mainWarning = 3.5 * MiB;
const mainLimit = 4 * MiB;
const totalLimit = 30 * MiB;
const size = bytes => `${(bytes / MiB).toFixed(3)} MiB（${bytes} 字节）`;

function readConfig(name) {
  try {
    return JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
  } catch (error) {
    throw new Error(`无法读取 ${name}，${error.message}`);
  }
}

function check() {
  const game = readConfig('game.json');
  const project = readConfig('project.config.json');
  const settings = readConfig('src/settings.json');
  const task = require('../wechatgame.json');
  assert(game?.deviceOrientation === 'landscape', 'game.json 的 deviceOrientation 应为 landscape');
  assert(project?.compileType === 'game', 'project.config.json 的 compileType 应为 game');
  if (dir === path.resolve(__dirname, '../../dist/wechet')) {
    // 已导入微信工具的项目使用自己的 AppID，独立构建目录沿用 Cocos 测试 AppID。
    assert.match(project.appid || '', /^wx[\da-f]{16}$/i, '本机项目的 AppID 格式无效');
    assert.equal(project.projectname, 'AnPet', '本机项目名应为 AnPet');
  } else {
    assert(project.appid && project.appid === task.packages.wechatgame.appid, 'AppID 与 wechatgame.json 不一致');
  }
  assert.equal(settings.engine?.platform, 'wechatgame', '构建平台不匹配');
  assert.equal(settings.launch?.launchScene, 'db://assets/Main.scene', '启动场景应为 Main.scene');
  const design = require('../settings/v2/packages/project.json').general.designResolution;
  const screen = settings.screen?.designResolution;
  assert.equal(screen?.width, design.width, '构建设计宽度与项目设置不一致');
  assert.equal(screen?.height, design.height, '构建设计高度与项目设置不一致');
  assert.equal(screen?.policy, 3, '横屏应使用 Cocos 3.8 的 FIXED_HEIGHT 策略');
  assert(!settings.assets?.remoteBundles?.length, '本地试玩包不能依赖远程资源包');
  assert(statSync(path.join(dir, 'game.js'), { throwIfNoEntry: false })?.isFile(), '缺少入口文件 game.js');
  console.log(`微信小游戏入口、横屏、AppID、Main.scene 和本地资源配置检查通过，${screen.width} × ${screen.height} 固定高度，DEBUG=${settings.engine.debug}。`);

  const packages = game.subpackages ?? game.subPackages ?? [];
  assert(Array.isArray(packages), 'game.json 的 subpackages 应为数组');
  const groups = packages.map(pkg => {
    assert(typeof pkg?.root === 'string' && pkg.root.trim(), '分包缺少 root 路径');
    const root = path.posix.join(pkg.root, './');
    assert(root !== './' && !root.startsWith('../') && !root.startsWith('/'), `无效分包路径 ${pkg.root}`);
    return { root, bytes: 0 };
  });
  const main = { bytes: 0 };
  const files = [];
  let total = 0;
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(dir, file).split(path.sep).join('/');
    const bytes = statSync(file).size;
    const group = groups.find(pkg => name.startsWith(pkg.root)) || main;
    group.bytes += bytes;
    total += bytes;
    files.push({ name, bytes });
  }

  console.log('本地预估按目录内普通文件的原始字节数相加，实际包体以微信开发者工具为准。');
  console.log(`主包 ${size(main.bytes)} / ${mainLimit / MiB} MiB`);
  for (const pkg of groups) console.log(`分包 ${pkg.root} ${size(pkg.bytes)}`);
  console.log(`总计 ${size(total)} / ${totalLimit / MiB} MiB`);
  console.log('最大文件');
  for (const file of files.sort((a, b) => b.bytes - a.bytes).slice(0, 5)) {
    console.log(`  ${size(file.bytes)} ${file.name}`);
  }
  if (main.bytes > mainLimit) {
    console.error(`预估主包超限 ${size(main.bytes - mainLimit)}`);
    process.exitCode = 1;
  } else if (main.bytes >= mainWarning) {
    console.warn(`提示：主包已达到 ${mainWarning / MiB} MiB，剩余 ${size(mainLimit - main.bytes)}`);
  }
  if (total > totalLimit) {
    console.error(`预估总包超限 ${size(total - totalLimit)}`);
    process.exitCode = 1;
  }
}

try {
  check();
} catch (error) {
  console.error(`检查失败，${error.message}`);
  process.exitCode = 1;
}
