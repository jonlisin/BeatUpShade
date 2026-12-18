# BeatUpShade

BeatUpShade is a Windows desktop screen-shade utility built with Tauri 2, Rust, and TypeScript. It follows a selected window and places symmetric shades along its left and right edges to reduce visual distractions.

## Features

- Finds `audition.exe` and `BeatWorld.exe` first; choose another target from the window list or use the window picker.
- Follows the target window and supports showing, hiding, locking, and interactively adjusting the shades.
- Adjusts symmetric shade width, height, and vertical position; includes width presets, preset sorting, and a mini floating toolbar.
- Customizes color, opacity, solid-color mode, and image backgrounds. Supported image formats are PNG, SVG, JPEG, WebP, GIF, and BMP; each image must be no larger than 1.5 MB.
- Shows width rulers when a shade is selected or briefly after applying a preset or adjusting width.
- Saves settings locally and attempts to migrate settings from the previous browser `localStorage` on first launch.

## Screenshot

![BeatUpShade main window](docs/images/beatupshade-main.png)

## Windows requirements

- 64-bit Windows 10 or Windows 11.
- Microsoft Edge WebView2 Runtime. It is preinstalled on most supported Windows systems; install it from Microsoft if it is missing.
- Window enumeration, window tracking, and shade interaction depend on Windows. Other platforms are not currently supported runtime targets.

## Installation

1. Download the Windows installer (`.exe`) from [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases).
2. Run the installer and follow its prompts.
3. Launch BeatUpShade and select or pick a window to follow.

`v1.0.0-rc.2` is the current downloadable release candidate, not a stable release. Download `BeatUpShade_1.0.0-rc.2_x64-setup.exe` from the pre-releases section and verify it against the SHA256 listed in the release notes. The `v1.0.0-rc.1` release is missing its installer, so do not install from it. Code signing is not configured in the current workflow, so an unsigned installer may trigger a Windows SmartScreen warning.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `F3` | Show or hide the shades |
| `Esc` | Set shade width to the minimum, 20 px |
| `F12` | Show or hide the mini floating toolbar |
| `Ctrl + N` | Add or replace a width preset |
| `←` / `→` | Adjust width after selecting a shade |
| `↑` / `↓` | Adjust height after selecting a shade |
| `-` | Lock or unlock while the main window is active |

The shortcut setting disables every shortcut except `F12`. Arrow-key adjustments require a selected, unlocked shade.

## Development requirements

- Node.js 20.19 or later (required by Vite 8).
- Rust stable (Rust 2024 edition requires Rust 1.85 or later).
- On Windows, install the Microsoft C++ Build Tools, Windows SDK, and WebView2 development prerequisites required by Tauri. See [Tauri 2 Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows).

## Local development and build

Run from the repository root:

```powershell
npm ci
npm run tauri dev
```

Build the desktop application and installer:

```powershell

npm run tauri build

```

The release workflow builds a Windows NSIS installer when a version tag is pushed (for example, `v1.0.0-rc.2`). It creates a draft release, uploads the installer, appends its SHA256 to the notes, and only then publishes the pre-release. The workflow uses GitHub's automatically provided `GITHUB_TOKEN`; no custom release secret needs to be stored in the repository.

## Settings file

On Windows, settings are stored at:

```text
%LOCALAPPDATA%\com.jonlisin.beatupshade\BeatUpShade\settings.json
```

## FAQ

**Why is the target window list empty?** Make sure the target application is running, then refresh the list. The picker can select other visible windows.

**Why are shortcuts not working?** Check that “Enable shortcuts” is turned on. Arrow keys also require a selected, unlocked shade; `-` works only while the main window is active.

**Where are my settings stored?** Settings are saved in the current Windows user's local application data directory. To reset them, back up the file, close the app, and delete `settings.json` from the path above.

**Why does Windows show a SmartScreen warning?** Code signing is not configured for this project. Download only from the project's GitHub Releases, verify the SHA256 in the release notes, and check the source before deciding whether to continue.

## License

This project is licensed under the [MIT License](LICENSE). Third-party dependencies and assets remain subject to their own licenses.
