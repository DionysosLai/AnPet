// 在临时工程内构建，不占用正在打开的 Creator 项目，也不改动编辑器缓存。
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const project = path.resolve(__dirname, '..');
const creator = process.env.CREATOR ||
  '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator';
const mode = process.argv[2] || 'release';
if (!['release', 'dev'].includes(mode)) throw new Error('用法：node tools/build-wechat.cjs [release|dev]');
const debug = mode === 'dev';
const name = debug ? 'wechatgame-dev' : 'wechatgame';
const localProject = path.resolve(project, '../dist/wechet');

function check(output) {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'check-wechat.cjs'), output], {
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error(`未通过微信构建检查：${output}`);
}

// 微信开发者工具可能一直打开此目录。原地更新游戏，保留项目目录、AppID 和本机设置。
function syncDevProject(output) {
  const configFile = path.join(localProject, 'project.config.json');
  if (!fs.existsSync(configFile)) return;
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  if (config.compileType !== 'game' || config.projectname !== 'AnPet' || !config.appid) {
    throw new Error('dist/wechet 不是 AnPet 小游戏，已跳过同步');
  }
  for (const file of fs.readdirSync(output)) {
    if (file === 'project.config.json' || file === 'project.private.config.json') continue;
    const src = path.join(output, file);
    const dest = path.join(localProject, file);
    // 引擎生成的资源文件名会变化，清掉旧版本，避免残留资源被重复打包。
    if (fs.statSync(src).isDirectory()) fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
  }
  check(localProject);
  console.log(`已更新微信开发者工具项目：${localProject}`);
}

// 整目录替换，避免把之前构建的资源一起打包。保留开发者工具的本机设置。
function install(output) {
  const base = path.join(project, 'build');
  fs.mkdirSync(base, { recursive: true });
  const dest = path.join(base, name);
  const stage = fs.mkdtempSync(path.join(base, '.wechat-'));
  const next = path.join(stage, 'next');
  const old = path.join(stage, 'previous');
  try {
    fs.cpSync(output, next, { recursive: true });
    if (fs.existsSync(dest)) {
      const local = 'project.private.config.json';
      if (fs.existsSync(path.join(dest, local))) fs.copyFileSync(path.join(dest, local), path.join(next, local));
      fs.renameSync(dest, old);
    }
    fs.renameSync(next, dest);
  } catch (err) {
    if (fs.existsSync(old)) fs.renameSync(old, dest);
    throw err;
  }
  fs.rmSync(stage, { recursive: true, force: true });
  console.log(`微信开发者工具导入目录：${dest}`);
}

async function build() {
  // macOS 的 /var 是符号链接。Creator 根据真实路径匹配脚本，路径不一致会让场景丢失组件。
  const work = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'anpet-wx-'));
  try {
    for (const file of ['assets', 'settings', 'tsconfig.json', 'package.json', 'wechatgame.json']) {
      fs.cpSync(path.join(project, file), path.join(work, file), { recursive: true });
    }
    const config = path.join(work, 'wechatgame.json');
    const task = spawnSync(creator, [
      '--project', work, '--build', `configPath=${config};debug=${debug};outputName=${name}`,
    ], { stdio: 'inherit' });
    if (task.error) throw task.error;
    // Creator 3.8.8 的命令行构建成功退出码为 36。
    if (task.status !== 36) throw new Error(`Creator 构建未成功（${task.status ?? task.signal}）`);
    const output = path.join(work, 'build', name);
    const engine = JSON.parse(fs.readFileSync(path.join(output, 'src/settings.json'), 'utf8')).engine;
    if (engine.debug !== debug) throw new Error('调试模式不匹配');
    // 即使入口脚本丢失，Creator 也可能返回 36。核对场景序列化结果与脚本注册信息。
    const scene = JSON.parse(fs.readFileSync(path.join(work, 'assets/Main.scene'), 'utf8'));
    const refs = scene.map(item => item.__type__).filter(id => id && !id.startsWith('cc.'));
    const uuid = JSON.parse(fs.readFileSync(path.join(work, 'assets/Main.scene.meta'), 'utf8')).uuid;
    const main = path.join(output, 'assets/main');
    const entry = fs.readFileSync(path.join(main, 'index.js'), 'utf8');
    const compiled = fs.readFileSync(path.join(main, 'import', uuid.slice(0, 2), uuid + '.json'), 'utf8');
    if (!refs.length || refs.some(id => !entry.includes(id) || !compiled.includes(id))) {
      throw new Error('Main.scene 缺少业务组件，请检查脚本导入日志和 .meta 文件');
    }
    if (debug) {
      // 开发包保留 DEBUG、标识符和许可证，仅移除引擎脚本中的冗余空白与普通注释。
      const enginePath = path.resolve(path.dirname(creator), '../Resources/resources/3d/engine');
      const { minify } = require(require.resolve('terser', { paths: [enginePath] }));
      const file = path.join(output, 'cocos-js/cc.js');
      const { code } = await minify(fs.readFileSync(file, 'utf8'), {
        compress: false, mangle: false, format: { comments: 'some' },
      });
      fs.writeFileSync(file, code);
    }
    check(output);
    install(output);
    if (debug) syncDevProject(output);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
