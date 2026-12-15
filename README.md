# 屏幕挡板

基于 Tauri 2、Rust 和 TypeScript 的 Windows 桌面遮罩工具。主窗口可选择目标窗口；启动时会优先识别进程名为 `audition.exe` 的窗口。透明置顶遮罩窗口实时跟随目标窗口，并在其左右边缘显示对称遮罩，不会挡住底下应用的鼠标操作。

## 功能

- 选择并实时跟随任意可见窗口；启动时优先自动选择 Adobe Audition（`audition.exe`）
- 左右遮罩始终对称贴合目标窗口两侧，可分别调节遮罩宽度、高度和垂直位置
- 自定义遮罩颜色，或使用 PNG、SVG、JPEG、WebP、GIF、BMP 图片作为背景；设置保存在本机
- F3 显示或隐藏遮罩，F10 显示或隐藏刻度
- 上下方向键调整遮罩高度，Esc 隐藏遮罩，减号键锁定或解锁（仅窗口激活时响应，避免拦截其他应用输入）
- 通过系统屏幕共享选择器截取屏幕并保存 PNG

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

屏幕捕获会调用系统的屏幕共享选择器；选择要捕获的屏幕后，PNG 会下载到系统默认下载目录。
