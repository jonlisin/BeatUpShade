# 激舞挡板（BeatUpShade）

基于 Tauri 2、Rust 和 TypeScript 的 Windows 桌面挡板工具。左右挡板会实时跟随目标窗口，可用于遮挡窗口两侧区域。

## 功能

- 启动时优先选择 `audition.exe`，其次选择 `BeatWorld.exe`；支持从列表选择或直接点击运行中的窗口
- 使用 `F3` 显示或隐藏挡板；使用 `Esc` 将挡板宽度缩至最短的 20 px；使用 `F12` 显示或隐藏迷你悬浮条
- 点选窗口时屏幕会变暗并高亮鼠标指向的窗口，单击即可选择
- 迷你悬浮条可从标题区域拖动、从窗口边缘或右下角手柄调整大小；底部滑杆可实时调节并显示挡板宽度，最多直接显示 10 个宽度预设，更多预设可展开选择
- 挡板宽度支持滑块、预设及键盘微调；默认宽度预设为 200 px
- 鼠标悬停挡板时接收点击，拖动挡板内侧边缘可实时调整两侧宽度
- 高度可在 150–250 px 范围以 1 px 精度调节，垂直位置可在 65%–75% 范围调节
- 未锁定时，点击左右挡板选中后使用方向键微调：`← / →` 调宽，`↑ / ↓` 调高
- 支持自定义颜色、纯色模式、不透明度和图片背景
- 设置保存在本机配置文件：`%LOCALAPPDATA%\com.jonlisin.beatupshade\BeatUpShade\settings.json`
- 首次启动会将旧版 `localStorage` 设置迁移到上述配置文件

## 开发

需要 Node.js、Rust，以及 Tauri 2 对应平台的系统依赖。窗口枚举、进程识别与贴边跟随功能面向 Windows。

```sh
npm install
npm run tauri dev
```

Windows 发布构建：

```sh
npm run tauri build
```
