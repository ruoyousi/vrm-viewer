# 第三方组件许可声明

本项目自身代码采用 MIT 许可（见 [LICENSE](./LICENSE)）。下列第三方组件/素材由其各自许可授权：

## three.js

- 版本：0.163.0（已通过 esbuild 打包进 `lib/three-bundle.js`，同时包含 `OrbitControls`、`GLTFLoader` 等 addons）
- 项目主页：https://github.com/mrdoob/three.js
- 许可：MIT

```
Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## @pixiv/three-vrm

- 项目主页：https://github.com/pixiv/three-vrm
- 许可：MIT（同样已打包进 `lib/three-bundle.js`）

## TTS 服务

角色的在线语音调用第三方 MiMo TTS 接口（默认 `https://api.xiaomimimo.com/v1`）。API Key 由使用者自行在设置页填写并仅保存在浏览器 localStorage，仓库中不含任何密钥。使用该服务需遵守服务提供方的条款。

## 场景背景图（assets/）

`bg-bedroom.jpg`、`bg-livingroom.jpg`、`bg-bathroom.jpg`、`bg-street.jpg` 的来源与许可需自行确认后再对外分发。

## VRM 模型

`model.vrm` **未纳入本仓库**：其 VRM 元数据标注 `avatarPermission=onlyAuthor`、`allowRedistribution=false`、`modification=prohibited`、`commercialUsage=personalNonProfit`、`creditNotation=required`，不允许公开再分发。请在本地自行准备可分发或自有的模型后使用。
