# VRM 模型预览器

基于 Three.js + `@pixiv/three-vrm` 的浏览器端 VRM 预览工具：加载/导入模型、查看模型信息、调节表情与骨骼姿势，并播放预置场景动画。所有依赖均已本地化，核心功能可在**完全离线**环境下运行；角色语音优先使用在线 MiMo TTS，离线时自动回退系统语音。

在线版（网页）：<https://vrm-viewer.cd-ii.com> —— 因默认模型不可再分发，线上不含 `model.vrm`，打开后点顶部「切换 VRM 模型」导入自己的模型即可。

## 功能

- 加载默认 `model.vrm`，或通过顶部「切换 VRM 模型」按钮 / 拖拽导入其他 `.vrm` / `.glb` 文件
- 展示模型信息：名称、作者、版本、身高、骨骼数、表情数、网格 / 材质、顶点 / 三角面等
- 表情滑杆（开心、生气、难过、惊讶、放松、口型等），支持自动眨眼与视线跟随；另含「脸红」滑杆（模型没有 blush 表情，用面部皮肤材质着色模拟）
- 骨骼 Pose 调节：按躯干 / 左右臂 / 左右腿分组选择骨骼，X/Y/Z 三轴角度实时预览
- 49 个预置动画（社交、情绪、循环、动作、待机、互动六组），含循环动画、10 秒手势舞、手舞足蹈、原地跑步、叉腿全蹲、下蹲 / 起身 / 坐下 / 起身姿态切换、沿 z 轴前后移动的「向前走」「后退」、沿 x 轴左右走动与归位、原地转圈、轻跳、踮脚张望、猜拳石头 / 剪刀 / 布手势
- 桌面女友式交互：点击头部触发「摸头」、点击腰部触发「戳腰」，空闲时随机播放理头发 / 张望 / 换重心等小动作，长时间无操作会睡着，任意操作将其唤醒；加载后按时段自动问候（早 / 午 / 晚）
- 情绪组合一键预设（开心 / 害羞 / 难过 / 生气 / 放松），同时调整表情、脸红与呼吸速率
- 掷骰子互动：场景内生成圆角、白色半透明的 3D 骰子（红色点数），悬浮在角色左侧半空并将结果面转向镜头；按点数自动播放对应动作（1 手势舞 / 2 转一圈 / 3 跳一下 / 4 原地跑步 / 5 撒娇 / 6 哈哈大笑）
- 猜拳互动：选择石头 / 剪刀 / 布后，角色随机出手并播放对应的手指手势（握拳、剪刀手、摊掌），公布胜负并用语音念出结果
- 角色语音：每个动画配 1–2 句台词，播放动画时优先调用 MiMo TTS 生成年轻女声朗读；语音就绪后动画与朗读同一帧开始，若 5 秒内未就绪则先播动画并回退 WebSpeech（中文字幕式短句），设置页可随时关闭；开关只控制是否朗读，与浏览器是否支持 WebSpeech 无关，不支持时仍可单独使用 MiMo TTS；切换 / 停止动画会打断当前台词，动画自然播完则让台词说完
- 设置页：可修改 TTS 的 API Base URL、Model Name、API Key 与 VoiceDesign 音色描述，输入即自动保存到浏览器 localStorage，下一次朗读生效
- 呼吸与情绪驱动的胸部、肩部次级抖动，避免模型看起来僵硬
- 场景背景切换：默认渐变、卧室、客厅沙发、浴室浴缸、步行街（背景图存放于 `assets/`，同样离线可用）
- 左右两侧工具条为浮动层，右侧控制面板支持收起 / 展开，角色始终居中显示
- 视角预设、重置、模型重新取景等辅助操作

## 目录结构

```
vrm-viewer/
├── index.html            # 页面结构、样式与 UI
├── app.js                # 场景、加载、表情、姿势、动画与次级运动逻辑
├── animations.json       # 预置动画关键帧（可独立编辑 / 复用）
├── assets/
│   ├── bg-bedroom.jpg    # 卧室背景
│   ├── bg-livingroom.jpg # 客厅沙发背景
│   ├── bg-bathroom.jpg   # 浴室浴缸背景
│   └── bg-street.jpg     # 步行街背景
├── lib/
│   └── three-bundle.js   # three + three-vrm + OrbitControls + GLTFLoader 的单文件 ESM 包
└── model.vrm             # 默认预览模型（可选，也可在页面中自行导入）
```

## 本地运行

页面使用 ES Module 与 `fetch` 读取 `animations.json`，**不能直接双击 `index.html`（file://）打开**，需要启动一个静态文件服务器：

```bash
# 任选其一，在项目根目录执行
npx http-server -p 8000
python -m http.server 8000
```

然后访问 <http://127.0.0.1:8000/>。

> 打包完成后可断开网络：页面只请求本地文件（`index.html`、`app.js`、`animations.json`、`lib/three-bundle.js`、`model.vrm`、`assets/` 下的背景图），不依赖任何 CDN。

## 在线部署（Cloudflare Workers）

线上地址：<https://vrm-viewer.cd-ii.com>（备用 <https://vrm-viewer.yxming99.workers.dev>）

纯静态站点，用 Cloudflare Workers「静态资源」托管，自定义域由 Workers 自动创建 DNS 记录并签发证书。**不要用 Cloudflare Pages 的自定义域**：Pages 需要 Zone.DNS 编辑权限（普通 wrangler OAuth 令牌没有）。

### 关键约束：被 git 忽略的文件不能上线

`model.vrm` / `*.vrm` 在 `.gitignore` 中（授权禁止再分发），因此**不能把项目根目录直接当 assets 目录**——那样会把 15 MB 的默认模型一起传上去。这里用一个部署暂存目录 `dist/`，只复制 **git 跟踪的运行时文件**，忽略项永远不会进入产物：

```powershell
cd D:\opensource\vrm-viewer
$files = git ls-files | Where-Object { $_ -match '^(index\.html|app\.js|animations\.json|assets/|lib/)' }
if (Test-Path dist) { Remove-Item -LiteralPath dist -Recurse -Force }
foreach ($f in $files) {
  $dst = Join-Path (Join-Path $PWD 'dist') $f
  New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
  Copy-Item -LiteralPath (Join-Path $PWD $f) -Destination $dst -Force
}
```

`dist/` 已加入 `.gitignore`。产物固定为 8 个文件：`index.html`、`app.js`、`animations.json`、`assets/` 四张背景图、`lib/three-bundle.js`。

### 部署配置

`wrangler.toml`（项目根目录）：

```toml
name = "vrm-viewer"
compatibility_date = "2025-12-01"
workers_dev = true

routes = [
  { pattern = "vrm-viewer.cd-ii.com", custom_domain = true }
]

[assets]
directory = "./dist"
```

- `routes` 必须写在 `[assets]` 之前，否则会被 TOML 归入 assets 字段并报 `Unexpected fields`；
- 纯静态资源 Worker 不写 `main` 入口，只声明 `[assets]`。

### 部署步骤

```powershell
# 1. 认证（二选一）
npx wrangler login
# 或用环境变量
$env:CLOUDFLARE_API_TOKEN  = "<Cloudflare API token>"
$env:CLOUDFLARE_ACCOUNT_ID = "<account id>"

# 2. 生成部署暂存目录（见上一节脚本），然后在项目根目录部署
npx wrangler deploy
```

成功输出 `https://vrm-viewer.yxming99.workers.dev` 与 `vrm-viewer.cd-ii.com (custom domain)`，本次上传 8 个文件。

### 部署后核对

```powershell
Resolve-DnsName vrm-viewer.cd-ii.com -Server 1.1.1.1          # Cloudflare 代理 A 记录
curl.exe -I https://vrm-viewer.cd-ii.com/                      # 200 text/html
curl.exe -I https://vrm-viewer.cd-ii.com/lib/three-bundle.js   # 200 text/javascript
curl.exe -I https://vrm-viewer.cd-ii.com/model.vrm             # 必须 404：模型未上线
```

- `/index.html` 307 跳转 `/` 属正常；自定义域刚生效时首次访问可能 500，重试即 200；
- 线上没有默认模型，页面会提示「页面未内置默认模型（授权限制），请点「切换 VRM 模型」导入自己的 .vrm / .glb 文件」，UI、背景、动画列表均正常可用；
- TTS 的 API Key 只存浏览器 localStorage，不要在线上页面填真实生产 Key（前端可见），公网使用请改走服务端代理。

## 打包离线依赖（lib/three-bundle.js）

`lib/three-bundle.js` 由 esbuild 将以下依赖打包成单个 ESM 文件：

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| `three` | `0.163.0` | 渲染核心 |
| `@pixiv/three-vrm` | `3.3.0` | VRM 加载与表情 / 骨骼扩展 |
| `three/addons/controls/OrbitControls.js` | 随 `three` | 轨道视角控制 |
| `three/addons/loaders/GLTFLoader.js` | 随 `three` | glTF / VRM 文件解析 |

### 1. 安装依赖

在项目根目录执行（仅打包时需要联网）：

```bash
npm init -y
npm install three@0.163.0 @pixiv/three-vrm@3.3.0 esbuild --no-audit --no-fund
```

### 2. 创建打包入口 vendor-entry.js

在项目根目录新建 `vendor-entry.js`，把页面用到的全部导出集中到一处：

```js
export * from "three";
export { OrbitControls } from "three/addons/controls/OrbitControls.js";
export { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
```

### 3. 执行打包

```bash
npx esbuild vendor-entry.js --bundle --format=esm --minify --legal-comments=none --outfile=lib/three-bundle.js
```

产物约 840 KB，内部不残留任何 `import`，因此无需 importmap，也不会有任何外部请求。

### 4. 页面侧引用

`app.js` 直接从本地包导入，`index.html` 不需要 importmap：

```js
import * as THREE from "./lib/three-bundle.js";
import { OrbitControls, GLTFLoader, VRMLoaderPlugin, VRMUtils } from "./lib/three-bundle.js";
```

打包完成后可以删除 `node_modules`、`package.json`、`package-lock.json` 与 `vendor-entry.js`，运行只依赖 `lib/three-bundle.js`。升级 `three` / `three-vrm` 版本后，按同样步骤重新打包即可。

## 预置动画（animations.json）

顶层结构：

```json
{
  "version": 1,
  "animations": {
    "wave_hello": {
      "group": "社交",
      "label": "打招呼",
      "desc": "抬手挥动，微笑问候",
      "duration": 3,
      "keepFinal": false,
      "requires": "stand",
      "expressions": { "happy": [{ "t": 0, "v": 0 }] },
      "bones": { "rightUpperArm": [{ "t": 0, "x": 0, "y": 0, "z": 62 }] }
    }
  }
}
```

### 字段说明

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `group` | string | UI 分组标题，如「社交」「情绪」「循环」「动作」「待机」「互动」 |
| `label` / `desc` | string | 卡片标题与描述 |
| `duration` | number | 时长（秒） |
| `loop` | boolean | 是否循环播放（循环动画不会自动结束） |
| `keepFinal` | boolean | 播放结束后是否保留最后一帧姿势 |
| `requires` | `"stand"` \| `"crouch"` \| `"sit"` \| 数组 | 播放前置条件；数组表示满足任一姿态即可（如「起身」支持 `["crouch","sit"]`） |
| `postureAfter` | `"stand"` \| `"crouch"` \| `"sit"` | 播放结束后切换的姿态 |
| `priority` | number | 自动播放优先级（待机 0 / 问候 1 / 情绪 2 / 互动 3），低优先级不会打断高优先级动画 |
| `blendFromCurrent` | boolean | 起始关键帧是否从当前姿势混合 |
| `hipsY` | `[{ t, v }]` | 髋部垂直位移（米，负数表示下沉） |
| `rootZ` | `[{ t, v }]` | 角色整体沿场景 z 轴的前后位移（米，正值朝镜头）；配合 `blendFromCurrent` 时按相对当前站位累加，范围限制在 -0.8 ~ +0.5 m |
| `rootX` | `[{ t, v }]` | 角色整体沿场景 x 轴的左右位移（米），规则同 `rootZ`，范围限制在 ±1.1 m |
| `rootRotY` | `[{ t, v }]` | 角色整体绕 y 轴旋转（角度制，「转一圈」为 0→360） |
| `returnHome` | boolean | 播放时从当前站位平滑走回原点（优先于 `rootX` / `rootZ`） |
| `blush` | `[{ t, v }]` | 面部泛红强度曲线（0–1），与「脸红」滑杆取较大值 |
| `expressions` | `{ 表情名: [{ t, v }] }` | 表情曲线，`v` 为 0–1 权重 |
| `bones` | `{ 骨骼名: [{ t, x, y, z }] }` | 旋转曲线，`t` 为秒，`x/y/z` 为角度制 |
| `voice` | string \| string[] | 动画台词；数组表示随机挑一句播放，省略则不发声 |

关键帧之间使用 smoothstep 缓动，因此只需给出少量节点即可得到平滑动作。

### 可用骨骼名

`hips`、`spine`、`chest`、`upperChest`、`neck`、`head`、
`leftShoulder`、`leftUpperArm`、`leftLowerArm`、`leftHand`、
`rightShoulder`、`rightUpperArm`、`rightLowerArm`、`rightHand`、
`leftUpperLeg`、`leftLowerLeg`、`leftFoot`、`leftToes`、
`rightUpperLeg`、`rightLowerLeg`、`rightFoot`、`rightToes`

### 常用表情名

`happy`、`angry`、`sad`、`relaxed`、`surprised`、
`aa`、`ih`、`ou`、`ee`、`oh`、`blink`、`blinkLeft`、`blinkRight`

### 新增动画

在 `animations.json` 的 `animations` 对象中增加一个条目并刷新页面即可，无需修改 `app.js`。`app.js` 启动时通过 `fetch("./animations.json")` 加载，并按 JSON 中的定义顺序生成分组和卡片。

## 次级运动（胸 / 肩 / 头）

`app.js` 中的 `computeSecondaryMotion()` 会在每帧骨骼采样之后、写入姿态之前，按当前表情权重叠加一层程序化运动：

- 常态呼吸：胸部与肩部缓慢起伏
- 愤怒：高频小幅颤抖（胸、肩同步）
- 伤心：低频抽气式起伏、肩膀下沉
- 开心 / 兴奋：轻快弹跳带动肩部
- 惊讶：急促抖动
- 放松：更慢更柔的晃动

叠加幅度控制在 1–2° 内，不会破坏动画本身的关键帧幅度；滑杆表情同样会驱动这层抖动。

## 桌面女友式交互

- **点击互动**：在画布上短按（位移 < 8px 且时长 < 700ms）会对模型做射线拾取，命中头部播放「被摸头」、命中腰部播放「被戳腰」；拖拽旋转视角不会误触
- **空闲调度**：无动画且处于站姿时累计空闲时间，每隔 14–30 秒随机播放「换重心 / 撩头发 / 张望」；空闲 120 秒后自动播放「睡觉」，任意指针操作唤醒并播放「惊醒」
- **时段问候**：模型加载约 1.6 秒后按当前时间自动播放「早安 / 午间 / 晚间问候」
- **掷骰子**：点击 🎲 按钮后，圆角白色半透明骰子从角色身侧抛落并翻滚，随后悬浮在角色左侧半空、把点数转向镜头，方便读取；停稳后显示点数并自动播放对应动作。点数为随机生成，红色点数由 Canvas 绘制为透明贴面，无需额外图片资源
- **猜拳**：互动页「猜拳」面板点击 ✊ / ✌️ / ✋（石头 / 剪刀 / 布），角色随机出手：石头握拳、剪刀伸出食指与中指、布摊开手掌；约 0.9 秒后公布「你出 X，我出 Y → 胜负」并朗读对应台词。需站姿进行，回合中按钮会暂时禁用，点击「停止」或其他动画可中断本局
- **手舞足蹈**：双臂左右交替高举，配合抬膝踮脚与身体扭动，台词「哈哈~哈」；约 3.6 秒，结束后回到站姿
- **角色语音**：设置页的「角色语音」开关控制是否朗读台词。默认调用 MiMo TTS（`mimo-v2.5-tts-voicedesign`）合成年轻女声：请求返回 PCM16 音频，前端封装成 WAV 播放，台词按文本缓存以减少重复请求；网络失败或 20 秒超时会自动回退浏览器 `speechSynthesis`（首选 Microsoft Yaoyao 等中文女声）。API Base URL、模型、Key 与音色描述可在「设置」页修改，并自动保存在本机 localStorage（Base URL、模型与音色描述的默认值内置在 [app.js](app.js) 中；API Key 不设默认值，需在设置页填写，未填写时仅能使用浏览器 `speechSynthesis`）。音色描述作为 VoiceDesign 提示词直接发送给模型，默认为甜美萝莉女声（音调偏高、软萌清澈、轻微鼻音与撒娇感、尾音上扬、语速轻快，参考林志玲娃娃音），可改为任意风格描述；Key 仅适合本地自用，公网部署请改走服务端代理
- **情绪组合**：表情页顶部的预设按钮会一次性写入表情权重、脸红强度与呼吸倍率，滑杆与预设状态双向同步

自动播放遵循 `priority`：待机（0）< 问候（1）< 情绪（2）< 点击互动（3），高优先级播放期间不会被低优先级动画打断。

## 常见问题

- **页面空白 / 控制台提示 `fetch` 失败**：请通过本地服务器访问，不要用 `file://` 打开。
- **提示「预置动画加载失败」**：确认 `animations.json` 与 `index.html` 同目录，且 JSON 语法正确。
- **模型加载失败**：VRM 0.x 与 VRM 1.0 均受支持；若模型贴图是外链文件，请改用带内嵌资源的 `.vrm`。
- **没有声音 / 读起来像英文**：MiMo TTS 需要联网，失败时会回退系统语音；若回退后发音像英文，请在系统中安装中文语音包（首选 Microsoft Yaoyao）。Chrome 首次发声可能需要一次页面点击作为授权，自动问候被浏览器自动播放策略静默拦截时，点击任意动画即可恢复。
- **语音状态显示「系统语音」**：表示 MiMo TTS 请求失败（网络、额度或 Key 无效），已自动回退 `speechSynthesis`，动画与其余功能不受影响。

## 许可证

本项目代码采用 [MIT](./LICENSE) 许可证；第三方组件（three.js、@pixiv/three-vrm 等）许可见 [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md)。

## 关于默认模型

仓库**不包含** `model.vrm`：该模型的 VRM 元数据为 `avatarPermission=onlyAuthor`、`allowRedistribution=false`（禁止再分发）、`modification=prohibited`，不适合公开分发。请自备可分发或自有的 `.vrm` / `.glb` 模型，在页面顶部「切换 VRM 模型」中导入。
