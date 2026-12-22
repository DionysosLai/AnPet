# AnPet 界面与启动加载

用 Cocos Creator 3.8.8 打开本目录，进入 [Main.scene](assets/Main.scene)。层级管理器中展开 `Canvas → LoginView` 查看启动页。双击资源管理器里的 Prefab 可单独编辑。所有节点用英文标识，同级名称唯一。玩家看到的中文写在 Label、EditBox 或动态文案里。

## 编辑界面

| 位置 | 编辑内容 |
| --- | --- |
| [LoginView](assets/prefabs/login/LoginView.prefab) | `Landscape` 包含左右延展图和中央插画。展开 `Controls` 可调整 `StartButton`、`LoadingGroup` 和 `ErrorGroup`。后两组默认隐藏，预览时可临时切换，保存前恢复初始状态。 |
| [LoadingView](assets/prefabs/login/LoadingView.prefab) | 嵌在 `LoadingGroup` 中。单独打开可调整准备提示、进度条和百分比。 |
| [GameHud](assets/resources/ui/GameHud.prefab) | 小院触摸层、顶部余额和时钟、页面与弹窗容器、切换失败重试、消息提示、爱心模板和拖动饲料。 |
| [ParentView](assets/resources/ui/ParentView.prefab)、[ChooseView](assets/resources/ui/ChooseView.prefab)、[NameView](assets/resources/ui/NameView.prefab) | 家长设置与钱包共用 ParentView，选蛋和起名各有独立页面。 |
| [EggView](assets/resources/ui/EggView.prefab)、[PurchaseView](assets/resources/ui/PurchaseView.prefab) | 孵化状态和购买保温弹窗。 |
| [PetView](assets/resources/ui/PetView.prefab)、[DetailsView](assets/resources/ui/DetailsView.prefab) | 养成操作、状态气泡和需求详情。 |
| [FeedView](assets/resources/ui/FeedView.prefab)、[BathView](assets/resources/ui/BathView.prefab) | 饲料入口、搓洗进度、泡泡和冲水按钮。 |
| [DebugView](assets/resources/ui/DebugView.prefab)、[ResetView](assets/resources/ui/ResetView.prefab) | 调试工具和重置确认。快进按钮由英文模板按配置复制。 |

修改图片、字号、颜色和组件引用时编辑源 Prefab。保留资源的 `.meta`、根组件的对象引用和按钮 Click Events。各页脚本在 [scripts/ui](assets/scripts/ui)，[Hud.ts](assets/scripts/Hud.ts) 管理页面加载与切换。运行时按安全区、宽高比和模型位置调整面板及操作区，按存档和配置更新数值、状态与文案。3D 小院和宠物仍由原有脚本生成。

[LoginView 组件](assets/scripts/ui/LoginView.ts) 的 Preview 数组仅供编辑器显示。运行时按 Frame Paths 加载 [插画图集](assets/resources/login/landscape.plist) 与 [开始按钮](assets/resources/login/start-button.png)。替换图片时按左、中、右、按钮的顺序同步这两组设置，保留 Sprite 的序列化帧为空。这样图片请求失败时场景仍可打开，玩家可点击重试。打开插画所用时间不计入点击后的进度。

## 点击后加载什么

[AnPet](assets/scripts/AnPet.ts) 读取本机存档，按以下顺序准备画面。[Startup](assets/scripts/Startup.ts) 按任务完成比例计算整数百分比。当前每项占一份，增加任务会自动调整比例。进度反映任务完成度，不能用来估算剩余秒数或下载字节。

| 完成的工作 | 当前本地版进度 |
| --- | --- |
| 识别存档阶段，按当前时间结算离线变化 | 25% |
| 并行加载 GameHud 和存档对应的首个页面，包括它们依赖的本地图集 | 50% |
| 分帧创建草地、周边景物、小屋、食盆、浴盆、池塘、花草及动态节点 | 逐步到 75% |
| 按阶段创建模型，定位镜头，准备界面和触摸响应 | 100% |

在启动图下绘制好第一帧就撤下启动图。之后首次进入其他页面或弹窗才加载对应的 Prefab，失败时阻止穿透点击，重试只重新请求资源。首次进入显示家长准备。选蛋阶段显示两只幼鸟和两颗蛋，起名阶段显示选中的幼鸟和蛋，孵化阶段只显示当前蛋，养成阶段恢复当前宠物的种类、花纹和成长阶段。

本地版未配置下载源。需要接入时，在调用 requiredTasks 的位置提供 StartupSources。仅返回当前阶段必需的任务。分包任务先于远程任务，每项可以上报部分进度，任务失败应抛出异常。平台 API 留在对应的资源适配层。

## 回归检查

1. 用独立的浏览器测试会话进入，连续点「开始游戏」。按钮位置应出现「小院准备中…」和进度条，进入后只有一个小院。首次设置临时家长钥匙，再选蛋并起名。
2. 购买保温，刷新后再点开始。检查名字、余额和保温进度。加载中切到后台再返回，同一段时间只消耗一次保温。破壳后重开，检查当前宠物和花纹。
3. 用浏览器的请求拦截功能阻止界面图集加载。点开始，加载失败时应看到「重试」。解除拦截再点重试，原进度应能恢复。
4. 在隔离测试会话模拟存档读取异常。应看到读取失败提示，切后台和重试都不应写入新存档。修复读档条件后可重试。持续损坏的存档需要另行恢复，重试不会自动清除或修复数据。
5. 首次设置时阻止 ChooseView 加载，出现重试后恢复请求并点击重试。应进入选蛋，余额不应重复增加。
6. 在宽屏手机、16:9 横屏和 4:3 平板上检查标志、两只动物、按钮和进度条可见，触摸位置与显示一致。

在仓库根目录用 Node.js 24 执行 `node --test tests/*.test.js tests/*.test.cjs cocos/tests/*.test.cjs`。自动化测试覆盖节点英文命名、嵌套实例、组件和资源引用、进度上报、任务失败与重试、存储异常、离线结算和已有玩法。触控与画面还需在实际运行环境检查。
