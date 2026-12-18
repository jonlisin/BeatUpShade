# 激舞挡板（BeatUpShade）

BeatUpShade 是一款基于 Tauri 2、Rust 的 Windows 桌面激舞模式（Audition）挡板工具。主设置窗口采用 React 19 + Tailwind CSS v4，并接入 liquid-glass 玻璃拟态组件；遮罩挡板窗口与迷你悬浮条保留原生 TypeScript 实现。它跟随所选窗口，在窗口左右两侧显示对称挡板，帮助缩短键位可视范围，减少键位干扰。

## 功能

- 优先查找 `audition.exe` 和 `BeatWorld.exe`，也可从窗口列表选择目标，或通过点选窗口来选择。
- 挡板随目标窗口移动；支持显示、隐藏、锁定和交互调整。
- 调整对称挡板宽度、高度和垂直位置；支持宽度快速预设、预设排序和迷你悬浮条。
- 自定义颜色、不透明度、纯色显示和背景图片。图片支持 PNG、SVG、JPEG、WebP、GIF、BMP，单张不超过 1.5 MB。
- 显示宽度刻度；选中挡板时显示，应用预设或调整宽度后可短暂显示。
- 设置保存在本机，配置文件存储在"%LOCALAPPDATA%\com.jonlisin.beatupshade\BeatUpShade\settings.json"

## 软件截图

![BeatUpShade 主界面](docs/images/beatupshade-main.png)

## Windows 系统要求

- Windows 10 或 Windows 11，64 位。
- Microsoft Edge WebView2 Runtime。多数受支持的 Windows 系统已预装；如缺少，可从 Microsoft 官方渠道安装。
- 窗口枚举、窗口跟随和挡板交互功能依赖 Windows。其他平台目前不属于已支持的运行目标。

## 安装

1. 在 [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases) 下载 Windows 安装程序（`.exe`）。
2. 运行安装程序并按提示完成安装。
3. 启动 BeatUpShade，选择或点选要跟随的窗口。

`v1.0.0-rc.2` 是当前可下载的候选版本，不是稳定版。请在 Releases 页面的预发布区下载 `BeatUpShade_1.0.0-rc.2_x64-setup.exe`，并与 Release 说明中的 SHA256 校验。`v1.0.0-rc.1` 的 Release 未能附加安装包，请勿从该版本安装。当前工作流未配置代码签名；未签名安装程序可能触发 Windows SmartScreen 提示；根据需要酌情安装。

## 快捷键

| 快捷键 | 操作 |
| --- | --- |
| `F3` | 显示或隐藏挡板 |
| `Esc` | 将挡板宽度缩至 20 px |
| `F12` | 显示或隐藏迷你悬浮条 |
| `Ctrl + N` | 添加或覆盖宽度预设 |
| `←` / `→` | 选中挡板后微调宽度 |
| `↑` / `↓` | 选中挡板后微调高度 |
| `-` | 主窗口激活时锁定或解锁 |

快捷键设置会停用除 `F12` 外的快捷键。方向键调整需要先选中挡板，且挡板未锁定。

## 开发环境

- Node.js 20.19 或更高版本（Vite 8 要求）。
- 前端：React 19、Tailwind CSS v4（Vite 插件）；主窗口玻璃组件位于 `src/components/liquid-glass/`，源自 liquid-glass 组件注册表（MIT 许可）。
- Rust stable（Rust 2024 edition，最低需要 Rust 1.85）。
- Windows 开发需安装 Tauri 所需的 Microsoft C++ Build Tools、Windows SDK 和 WebView2 开发依赖。请参阅 [Tauri 2 Windows 先决条件](https://v2.tauri.app/start/prerequisites/#windows)。

## 本地开发与构建

在仓库根目录运行：

```powershell
npm ci
npm run tauri dev
```

构建桌面应用及安装包：

```powershell

npm run tauri build

```

发布工作流在推送版本标签（例如 `v1.0.0-rc.2`）时构建 Windows NSIS 安装程序：先创建草稿 Release 并上传安装包、写入 SHA256，然后才发布为 GitHub 预发布版本。工作流使用 GitHub 自动提供的 `GITHUB_TOKEN`，仓库无需保存自定义发布密钥。

## 配置文件

Windows 上的设置文件位于：

```text
%LOCALAPPDATA%\com.jonlisin.beatupshade\BeatUpShade\settings.json
```

## 常见问题

**目标窗口列表为空？** 请确认目标程序已运行，然后刷新列表。点选窗口也可选择其他可见窗口。

**快捷键没有反应？** 检查设置中的“启用快捷键”选项。方向键还要求挡板已选中且未锁定；`-` 仅在主窗口激活时生效。

**设置存在哪里？** 设置仅保存在当前 Windows 用户的本地配置目录。若要重置设置，请先备份，再关闭应用并删除上方的 `settings.json`。

**安装程序显示 SmartScreen 警告？** 当前项目没有配置代码签名证书。请仅从项目的 GitHub Releases 下载，核对 Release 说明中的 SHA256，并在确认来源后自行决定是否继续。

## 许可证

本项目采用 [MIT License](LICENSE)。第三方依赖和素材仍受各自许可约束。
