# AnPet 微信小游戏本机试玩

日常试玩使用 [dist/wechet](../dist/wechet/)，沿用微信开发者工具里已建好的 AnPet 项目。已打开时点「编译」刷新。首次从代码仓库拉取后，先构建开发版，再通过「小游戏 → 导入」选择该目录。横屏启动 [Main.scene](assets/Main.scene)，重新构建后先显示[启动页](STARTUP.md)，新存档点「开始游戏」并完成加载后进入「家长准备」。

UI 设计稿采用 **1334 × 750** 横屏基准，按 [Creator 项目设置](settings/v2/packages/project.json) 固定设计高度。宽度随屏幕比例变化，例如 4:3 平板的可见范围为 1000 × 750。布局和触控使用引擎换算的可见尺寸和缩放比例。高清素材可按两倍尺寸制作，导出时按实际显示需求裁切和缩放。

| 版本 | 在仓库根目录运行 | 导入目录 | 本地存档 |
| --- | --- | --- | --- |
| 开发版 | `node cocos/tools/build-wechat.cjs dev` | `dist/wechet` | `anpet.wx.debug.v1` |
| 非调试版 | `node cocos/tools/build-wechat.cjs release` | `cocos/build/wechatgame` | `anpet.wx.v1` |

开发版先生成到 `cocos/build/wechatgame-dev`，通过检查后同步到 `dist/wechet`。同步时保留该项目 [project.config.json](../dist/wechet/project.config.json) 中的 AppID 和开发者工具的 `project.private.config.json`。请在 `cocos/assets` 下修改源码和资源，同步时会替换生成的游戏文件。`cocos/build` 下的两个独立包都沿用 [Cocos 提供的测试 AppID](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html)，构建非调试版不会改动 `dist/wechet`。

家长钥匙和进度仅在本机校验、保存，清除游戏缓存可能丢失进度。请使用临时数字，系统键盘输入栏可能显示原文。切换版本时先关闭前一个项目，核对导入路径。

## 试玩验收

1. 打开开发版，点「开始游戏」，检查进度条、小院和「家长准备」依次正常显示。输入临时钥匙，快速切换到金额框，确认后应进入选蛋页。点余额旁的加号，错误钥匙不能发币，正确钥匙只能加一次。
2. 选鸡蛋，起名前返回，改选鸭蛋。填入中文名，确认入住。购买部分保温时间后切后台再回来，检查余额和进度。已购时间用完后暂停，不再扣币。关闭项目再打开，应保留名字和进度。
3. 打开右上角调试工具，选择「白天」。再次打开工具，点「完成保温，等我点破蛋壳」。蛋出现裂纹，轻点后才破壳。
4. 点「备餐」，将免费饲料拖出食盆范围松手，检查没有加餐。拖动中切后台也应取消。拖进食盆松手才加餐。点「洗澡」，等宠物进浴盆后搓泡泡并冲水。重开项目，检查宠物、余额和食盆存量。
5. 切换普通横屏、带刘海的宽屏和平板模拟机型。检查钱包、调试按钮和弹窗关闭键避开微信胶囊，手指能从饲料图标开始拖动。
6. 打开非调试版，确认没有快进和清档入口，首次打开时独立完成家长准备。返回开发版，检查原有进度仍在。

## 构建与检查

本机使用 Node.js 24 和 Cocos Creator 3.8.8。脚本默认读取 macOS 的 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator`。安装位置不同时可通过环境变量 `CREATOR` 指定可执行文件路径。先保存编辑器中的修改，再执行表格中的构建命令。

脚本从已保存的工程创建临时副本，按 [wechatgame.json](wechatgame.json) 构建，检查启动场景、业务组件和体积。开发版保留调试功能，使用 Creator 附带的 Terser 精简引擎脚本。构建成功后会替换对应的输出目录，保留开发者工具生成的 `project.private.config.json`。构建产物不纳入版本管理。

```sh
node cocos/tools/check-wechat.cjs dist/wechet
node cocos/tools/check-wechat.cjs cocos/build/wechatgame-dev
node cocos/tools/check-wechat.cjs cocos/build/wechatgame
node --test tests/*.test.js tests/*.test.cjs cocos/tests/*.test.cjs
```

当前只用一个主包，启动无需下载远程资源。检查脚本按目录内文件的原始字节数估算，对照[微信小游戏分包限制](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html)检查主包和总量。平台实际计包以微信开发者工具为准。自动化测试覆盖规则、布局和模拟存储，微信键盘、画面和触控还需在开发者工具及真机核对。

## 通过本机命令行打开

手动导入可直接使用图形界面。若使用命令行，请在微信开发者工具「设置 → 安全设置」中开启「服务端口」，再从仓库根目录运行

```sh
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$PWD/dist/wechet" --lang zh
```

若遇到 `wait IDE port timeout`，检查开关是否已生效并显示端口号。服务端口允许本机其他程序调用工具，结束调试后可在原处关闭。本次命令只打开本地项目，无需上传、生成预览码或发布。
