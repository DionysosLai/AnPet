# AnPet · 萌宠小院

这是 [一期设计](docs/phase-1-design.md) 的手机横屏养成游戏。用一个本机存档养一只小鸡或小鸭，从蛋开始陪它长大。商店、药品和装饰留到后续版本。

## 运行 Cocos 工程

1. 在 Cocos Dashboard 中导入 [cocos](cocos/) 目录，使用 Cocos Creator 3.8.8 打开。
2. 双击 [assets/Main.scene](cocos/assets/Main.scene)，点击运行。场景里已有相机、灯光和挂载 AnPet 的 Canvas。模型和界面在运行时创建，编辑状态下看不到完整小院。
3. 在手机横屏尺寸下按下面的流程试玩。Cocos 和 HTML 各自保存在本机，两个版本不会互相覆写。家长 Key 只在本机模拟校验，不要使用真实密码。

### 本机构建

日常调试直接用 Creator 的运行按钮即可。如需单独查看 Cocos 的 Web Mobile 横屏构建，在仓库根目录运行以下命令。构建输出和编辑器缓存已忽略，保留全部资源的 `.meta` 文件。

```sh
CREATOR=/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator
"$CREATOR" --project "$PWD/cocos" --build "configPath=$PWD/cocos/web-mobile.json"
python3 -m http.server 8091 --bind 127.0.0.1 --directory cocos/build/web-mobile
```

用浏览器打开 [本机预览](http://127.0.0.1:8091/)。不同预览地址的存档相互独立。当前没有接入线上账号、支付或云存档。

游戏使用 [Rules.ts](cocos/assets/scripts/Rules.ts) 和 [Motion.ts](cocos/assets/scripts/Motion.ts) 管理规则与运动。[AnPet.ts](cocos/assets/scripts/AnPet.ts) 处理事件与生命周期，[Hud.ts](cocos/assets/scripts/Hud.ts) 负责界面，[World.ts](cocos/assets/scripts/World.ts)、[Yard.ts](cocos/assets/scripts/Yard.ts) 和 [Pets.ts](cocos/assets/scripts/Pets.ts) 生成 3D 表现。[LocalSave.ts](cocos/assets/scripts/LocalSave.ts) 封装本地存档。

首次用 Creator 导入工程后，可用引擎自带的 TypeScript 检查工程。在仓库根目录用 Node.js 24 执行 `node --test tests/*.test.js tests/*.test.cjs`，可对比两个版本的配置、离线结算和运动结果。

## 打开原版 HTML 小院

- **电脑直接玩**　用支持 WebGL 2 的浏览器打开 [index.html](index.html)。保留同目录的脚本、样式、图片和 vendor 文件夹。鼠标可模拟单指操作。
- **手机横屏玩**　电脑和手机连接同一个可信的 Wi-Fi，在项目目录执行 `node preview.cjs`，用手机浏览器打开终端中对应 Wi-Fi 的网址。预览仅提供打包后的游戏页面。按 Control+C 停止服务。改动源文件后重启命令并刷新。
- **拷贝单个文件**　执行 `node preview.cjs --build` 生成独立的 `AnPet.html`。页面和 Three.js 均在文件里，无需联网。打包和预览只用 Node.js 内置模块。

家长 Key、余额、宠物和模拟时间随当前浏览器本地保存。换设备、浏览器、网址或清除站点数据可能看不到原存档。请只开一个试玩页面。Key 仅供模拟家长操作，局域网 HTTP 下可能使用简化校验，勿使用真实密码。调试面板对所有试玩者开放。

## 几分钟走完一轮

1. 家长设置试玩数字 Key，确认首笔宠物币。默认金额由全程保温费用计算。之后点右上角的钱包可以再次发币，错误 Key 不会增加余额。
2. 选一颗蛋并起名。买部分保温，点右上角滑杆按钮，快进超过已购时长。观察进度暂停、余额不变。再购买剩余时间。
3. 在调试工具中选「白天」或「夜晚」，重新打开工具，点「完成保温，等我点破蛋壳」。这项调试会补满进度，不扣币。轻点裂纹蛋，宠物破壳打招呼。夜里它会回窝睡觉，可以摸头、盖被子。切到「白天」继续探索。
4. 点草地引路，按住后移动手指逗玩。点宠物查需求，在头上轻滑看它眯眼。点水池，小鸡停在岸边，小鸭可以游泳。
5. 选「备餐」，按住右下角免费饲料，拖到红色食盆再放手。盆外松手不投放。饱着时可以备餐，饿了会自动吃。离线回来按经过的时间结算。
6. 调试「生病」会同时模拟缺粮和脏污。喂饱后点「洗澡」，等宠物跳进浴盆，在身上来回滑动搓泡泡，点「冲水」。喂饱洗净后开始免费休养，保持照顾即可康复。单纯游泳不能洗净。
7. 调试工具可以切换成长阶段、快进时间或恢复现实钟面。「恢复时钟」会移除时间偏移，已发生的成长、消费和状态变化保留。刷新页面检查名字和花纹。要换另一种宠物，点「重新开始」并确认清除本机进度。

## HTML 版调参和验证

| 文件 | 用途 |
| --- | --- |
| [rules.js](rules.js) | 保温兑换、作息、饥饿、食盆、健康和成长规则。待定项采用本轮试玩值。 |
| [motion.js](motion.js) | 院内坐标、绕行、跟随指尖、自由活动与交互时长。 |
| [app.js](app.js) | 触摸阈值、洗澡操作、界面与调试快进选项。 |
| [scene.js](scene.js) | 镜头、灯光、角色摆放、点击坐标和动画衔接。 |
| [yard.js](yard.js)、[pets.js](pets.js) | 程序生成的小院、蛋、鸡鸭模型和动作。 |
| [local.js](local.js) | 本地存档和试玩 Key 校验。 |

运行 `node --test tests/*.test.js` 检查养成和运动规则。改动数值时用新存档验证，并对照界面和实际结果。首版已在桌面 Chrome 模拟触控下检查，手机真机性能、虚拟键盘和微信环境仍需实测。

内置渲染库为 Three.js 0.170.0，见 [MIT 许可证](vendor/three.LICENSE.txt)。
