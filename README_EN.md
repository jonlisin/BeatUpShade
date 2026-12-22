# BeatUpShade

BeatUpShade is a Windows desktop screen-shade utility built with Tauri 2, Rust, and TypeScript. It follows a selected window and places symmetric shades along its left and right edges to reduce visual distractions.

The main settings window is built with React 19 and Tailwind CSS v4 on top of a liquid-glass component library; the shade overlay, mini toolbar, and preset editor remain lightweight native TypeScript pages.

> **Run as administrator for seamless in-game shade interaction.** With administrator rights the shades sit above the game window and receive mouse input, so you can select and adjust them inside the game without clicking back to the desktop. Use the **Relaunch as administrator** button at the top-right of the main window, or right-click the executable and choose **Run as administrator**. BeatUpShade starts unelevated on purpose, so a declined UAC prompt cannot trap the app in a relaunch loop.

## Features

- Finds `audition.exe` and `BeatWorld.exe` first; choose another target from the window list or use the window picker.
- Follows the target window and supports showing, hiding, locking, and interactively adjusting the shades.
- Opt-in elevation: a normal double-click starts unelevated, and the **Relaunch as administrator** button in the header relaunches it elevated in one click when the shades need to sit above the game window.
- Adjusts symmetric shade width, height, and vertical position; includes width presets, preset sorting, and a mini floating toolbar.
- The main window is fixed at 552 × 552 and split into Console, Appearance, Shortcuts, Settings, and About pages; Appearance has Position & Size, Color & Image, and Width Presets sub-tabs.
- A tray icon stays resident: its right-click menu shows or hides the shades, toggles the mini toolbar, locks the position, switches width presets, exports/imports config, and quits; left-clicking the icon brings the main window back.
- Shortcuts are rebindable: click a keycap on the Shortcuts page and press the new combination. Show/hide shades, shrink to minimum, and add preset are registered system-wide.
- A built-in compatibility self-check reports whether the app runs elevated, whether the target window is exclusive fullscreen (where an overlay cannot draw above the game), and whether display scaling matches the shade dimensions. It runs once on launch and can be re-run at any time.
- A three-step first-run guide explains what the tool does, why it needs administrator rights, and how to pick the target window; it can be reopened from Settings.
- Settings export to JSON and import on another machine, carrying presets, appearance, and shortcuts. An import backs up the current settings to `settings.backup.json` first.
- The shade preview reuses the overlay window's real DOM and styles, so the preview matches the live result.
- Up to 30 width presets; `Ctrl + N` or the Add button opens a separate preset editor window — a frameless card dismissed with `✕` or `Esc` — that adds a new preset or replaces an existing one.
- The mini toolbar uses the glass style, shows at most 10 presets in one row, and folds the rest behind a `+N` button; expanding adapts the window height to the rows shown, and the bottom-right handle resizes it manually.
- Customizes color, opacity, solid-color mode, and image backgrounds. Supported image formats are PNG, SVG, JPEG, WebP, GIF, and BMP; each image must be no larger than 1.5 MB.
- A fixed 300 px width ruler with 10 segments, two tick levels, and labels 1–10 appears while a shade is selected, or for about 3 seconds after applying a preset or adjusting width.
- Checks for updates itself: a silent check 2.5 s after launch that only speaks up when a newer release exists, plus a one-click download-install-relaunch flow on the About page, verified with minisign signatures.
- Saves settings locally and attempts to migrate settings from the previous browser `localStorage` on first launch.

## Screenshot

![BeatUpShade main window](docs/images/beatupshade-main.png)

The left column holds the console controls and game-window picker; the right column holds the shade preview, quick width and opacity sliders, and the compatibility self-check. The top-right button relaunches the app as administrator.

## Changelog

### v1.3.4 — Simplified, Traditional Chinese and English, plus a light theme (2026-12-22)

**Added**

- The interface language can be switched on the Settings page between Simplified Chinese, Traditional Chinese and English. The main window, the mini toolbar, the preset window and the tray menu all follow; the window reloads on switching and the tray menu is rebuilt.
- Theme supports light, dark and follow the system across the main window, the mini toolbar and the width-preset window. Follow the system keeps watching the OS and repaints as soon as it changes.

**Changed**

- Tab labels, the status line and the About title are translated at render time; these used to be module-level constants frozen at the language the app started in.
- Light theme is built from CSS variables on the document root plus a light skin for each self-contained surface, leaving the glass renderer untouched.
- The shade preview and the shades themselves stay dark in light theme: they stand in for a game screen.
- The Settings page stays within one screen in all three languages: the "settings stay on this machine" hint moved into the footer and the export hint is a single line.

### v1.3.3 — Frameless preset window and cheaper runtime (2026-12-22)

**Added**

- The width-preset window is a frameless card: no native title bar, a `✕` in the corner, `Esc` to dismiss, and its header doubles as the drag handle.

**Changed**

- The preset editor no longer loads the liquid-glass renderer — plain styled fields and buttons instead — taking that window's first-load assets from 541 KB to 311 KB.
- The overlay window uses its own stylesheet (`overlay.css`, 49 rules) instead of the 1,146-line `styles.css`, which is gone: 33 KB → 5.8 KB of CSS for that window and 44% less to load before the shades can paint.
- Status text moved to a tiny external store (one text node repaints instead of the whole tree); the About page and the preset dialog load in their own chunks.
- Shade-width dragging coalesces events into one animation frame; transient cross-window broadcasts are throttled to about eight per second.
- WebView2 starts leaner: no global Tauri object, background throttling on, and shared browser arguments that disable unused UI, sync and networking features.

**Fixed**

- Closing the first-run guide no longer leaves its text and highlight ghosting over the cards: glass surfaces now re-gather the page when content is added or removed, not only when the theme, zoom or scroll position changes.

### v1.3.2 — Fix elevation misreport and installer shutdown (2026-12-21)

**Fixed**

- After the app has been relaunched elevated, the compatibility self-check no longer reports "running as a standard user". The header button and the self-check share one elevation definition (OS token, falling back to the relaunch marker when the token query cannot be read), so the two cannot disagree.
- The process token handle opened for the elevation query is closed after use.
- Upgrades and uninstalls no longer kill the old process from the installer with `taskkill`: that spawned a console window that flashed twice per shutdown. The built-in Restart Manager now closes the running instance silently, with no console window and no forced kill. A standard instance is closed automatically; if the old instance was relaunched elevated, the installer prompts the user to close it manually instead of showing an "access denied / insufficient privileges" forced-kill error.

**Changed**

- The installer keeps the default current-user mode (no administrator request, no install-time UAC prompt). The installed app still elevates on demand (`asInvoker`): a double-click starts unelevated, and the header button relaunches it elevated when needed; local settings still live under `%LOCALAPPDATA%`.

### v1.3.1 — Tighter icon and detail-list scroll fix (2026-12-21)

**Changed**

- Regenerated the whole Windows icon set from a tighter, larger transparent master: the subject fills about 95% of the canvas, the glass base is a more solid deep blue-violet so it does not wash out on light wallpapers, and arrow strokes and shade panels have higher contrast.

**Fixed**

- Expanded compatibility details no longer clip against the fixed-size window: the right-hand column scrolls as a whole and the detail list lays out at natural height. A slim translucent glass scrollbar with a transparent track is applied to the main columns, dropdowns, command list and preset editor; the thumb brightens on hover.

### v1.3.0 — Tray menu, rebindable shortcuts, compatibility self-check, first-run guide (2026-12-21)

**Added**

- Tray icon with a right-click menu: show/hide shades and the mini toolbar, lock/unlock the shade position, a preset submenu that rebuilds itself as presets change, config import/export, open main window and quit; left-click brings the main window back.
- Rebindable shortcuts: click a keycap on the Shortcuts page and press the new combination to record it. Show/hide shades, shrink to 20 px and add preset are registered system-wide; the lock toggle stays window-scoped. Duplicate or reserved combinations are rejected inline; registration failures show in the status bar.
- Compatibility self-check on the Console page: elevation state, exclusive/borderless fullscreen target, and target-display DPI scaling; runs once on launch and can be re-run any time.
- First-run guide: a three-step overlay covering what the tool does, why administrator rights are needed, and how to pick the target window; reopenable from Settings.
- Config import/export through native file dialogs; the export omits the machine-specific toolbar position, and an import validates, backs up to `settings.backup.json`, then applies.

**Changed**

- Rust backend split by responsibility into `state` / `store` / `commands` / `platform` / `shortcuts` / `tray` / `compat` / `elevation`; the Win32 layer lives in `platform/windows.rs`, other targets build a stub.
- Global shortcuts are registered from the settings document at startup; the plugin handler resolves the accelerator through the registry. Older settings count as guide-already-seen.

### v1.2.2 — Fix garbled child-window icons on Windows 11 (2026-12-21)

**Fixed**

- Task Manager and title-bar icons for child windows (overlay, mini toolbar, preset editor) used to render as a scrambled grid: the old `icon.ico` hand-wrote BMP small frames Windows decoded incorrectly. The whole Windows icon set is regenerated with the official `tauri icon` generator, with 16 / 24 / 32 / 48 / 64 / 256 standard PNG DIB frames and 32bpp alpha.

**Changed**

- Dropped the macOS `icns` and mobile icon assets; Windows-only resources keep the installer and icons lean.

### v1.2.0 — opt-in elevation, unified wording, new icons (2026-12-20)

Eight commits and 28 changed files (+235 / −38) since `v1.1.2`.

**Added**

- **Run as administrator** button in the header, in the slot the `AUDITION BEATUP` badge used to occupy: it closes the current instance and relaunches it elevated, so the shades can be selected and adjusted inside the game without clicking back to the desktop. The button explains that purpose in its tooltip.
- `relaunch_as_admin` command backed by `ShellExecuteW` with the `runas` verb; failures surface an error instead of failing silently.

**Changed**

- Elevation is now opt-in: the installer manifest is `asInvoker` again, so a double-click starts unelevated with no UAC prompt.
- Wording unified from 遮罩 to 挡板 across the overlay title, main window title, `aria-label`s, appearance settings, quick sliders, and the preview hint.
- Default shade vertical position moved from 69 to 68.7.
- Closing the main window now closes the overlay, mini toolbar, and preset editor first and then exits the process, leaving no hidden windows or background threads.
- The window-follow thread parks on a condition variable while the overlay is hidden and no window pick is running, instead of waking on a timer.
- New high-resolution application icon set (32 / 128 / 128@2x, Square 30-310, StoreLogo, ico, icns, png).

**Fixed**

- Preset width input no longer clamps to the 20 px floor mid-typing: the field keeps the raw text, refills on blur, and validates 20-500 on submit, in both the inline row and the separate preset editor.
- Removed the startup-elevation path that let a standard and an elevated instance relaunch each other in a loop.
- About page credits and repository link corrected: collaborator shown as Ella (妙妙), repository shown as the full URL.

### v1.1.2 — every shortcut except `F12` dead (2026-12-19)

Fixed a regression from `v1.1.1` where `Esc`, `F3`, and `Ctrl + N` stopped working: several instances were running at once, the first one owned the exclusive `RegisterHotKey` registrations, and later ones failed silently. A single-instance guard now brings the running window forward instead of starting a competing process, and hotkey registration retries for three minutes if the keys are taken.

### v1.1.1 — About page and in-app auto-update (2026-12-19)

Added the fifth (About) tab with credits, version block, and the update entry point; in-app auto-update via the Tauri updater with a silent check 2.5 s after launch; `latest.json` plus minisign signatures in the release pipeline; the wide (800 px) shade width removed and the 500 px ceiling plus sync lock enforced; and the mini toolbar ported from native TypeScript to React. Full details in [CHANGELOG.md](CHANGELOG.md).

### v1.1.0 — first stable release (2026-12-18)

From `v1.0.0-rc.2` to the first stable release: 16 commits and 66 changed files (+25,007 / −1,741), centred on a full refactor of the main window.

**Interface refactor**

- Migrated the main window from native TypeScript to React 19, adopting Tailwind CSS v4 and a liquid-glass component library (MIT). Panels, buttons, tabs, sliders, and switches now share one glass visual language.
- Fixed the main window at 552 × 552 (with matching min/max constraints), compressed navigation into four pages, and added three compact sub-tabs under Appearance.
- The shade preview now reuses the overlay's `.shade-mask` DOM and styles instead of maintaining a parallel preview renderer.
- Fixed horizontal/vertical overflow, tabs losing color on hover, the badge marquee, and preview styles that disagreed with the real overlay; text selection and the context menu are disabled in the main window while inputs stay editable.
- Scaled the toggle switches to 0.6 of their design size, with smaller labels and descriptions to fit the fixed window.
- Clipped the glass button canvas back inside its pill outline, which removed the stray purple block on the cancel/save buttons.
- Replaced the raw file input with an explicit Choose Image button and status text, allowing the same file to be picked again; narrowed the shade-color hit area so clicking the label no longer opens the color picker.

**Width presets**

- Fixed the empty `Ctrl + N` and Add button handlers by adding a separate preset editor window (400 × 470) that can add a preset or replace an existing one, then broadcasts a refresh and closes itself.
- The editor window is now hidden instead of destroyed, fixing the case where it could not be reopened; it reloads current settings when shown and hides together with the main window.
- Preset chips use a compact three-column grid with truncated names, and custom preset rows shrink to fit so they no longer overflow narrow cards.

**Mini toolbar**

- Rebuilt in the glass style, dropping the hard rectangular border and outer shadows; maximization and edge snapping are gone while the manual resize handle stays (28 px, topmost layer, window-level drag tracking).
- Presets fit one row based on container width (at most 10); the remainder collapse behind a `+N` button. Expanding adapts the window height to the number of rows and can be collapsed again; visible counts are recomputed on resize.

**Shade interaction and ruler**

- Added a global low-level keyboard hook so arrow keys adjust shade width and height from any foreground application once a shade is selected.
- A selected shade is deselected after 5 seconds without activity, which also hides its ruler.
- Refined the width ruler to a fixed 300 px with 10 segments and two tick levels (a 12 px major tick at each segment boundary plus minor ticks every 20% inside a segment), labelled 1–10 in the existing palette.
- Truncated target-window titles to a single line and de-emphasized the process name.

**Tooling**

- Added the React entry `src/main.tsx`, the app layer `src/app/`, and the shared settings layer `src/shared/`, replacing the previous 1287-line native `src/main.ts`.
- Switched Vite to multiple entries (main window, overlay, mini toolbar, preset editor) and registered the new Tauri window capability.

Full history is recorded in [CHANGELOG.md](CHANGELOG.md). The version moved from `1.0.0-rc.2` to `1.1.0`, the project's first stable release.

## Windows requirements

- 64-bit Windows 10 or Windows 11.
- Microsoft Edge WebView2 Runtime. It is preinstalled on most supported Windows systems; install it from Microsoft if it is missing.
- Window enumeration, window tracking, and shade interaction depend on Windows. Other platforms are not currently supported runtime targets.

## Installation

1. Download the Windows installer (`.exe`) from [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases).
2. Run the installer and follow its prompts.
3. Launch BeatUpShade and select or pick a window to follow.

`v1.3.4` is the current recommended download: grab `BeatUpShade_1.3.4_x64-setup.exe` from the Releases page and verify it against the SHA256 listed in the release notes. The older `v1.0.0-rc.1` and `v1.0.0-rc.2` are pre-release candidates; `rc.1` is missing its installer, so do not install from it. Code signing is not configured in the current workflow, so an unsigned installer may trigger a Windows SmartScreen warning.

## Keyboard shortcuts

| Default shortcut | Action | Rebindable |
| --- | --- | --- |
| `F3` | Show or hide the shades | Yes, system-wide |
| `Esc` | Set shade width to the minimum, 20 px | Yes, system-wide |
| `Ctrl + N` | Add or replace a width preset | Yes, system-wide |
| `-` | Lock or unlock while the main window is active | Yes, window-scoped |
| `←` / `→` | Adjust width after selecting a shade | No |
| `↑` / `↓` | Adjust height after selecting a shade | No |
| `F12` | Show or hide the mini floating toolbar | No |

Click a keycap on the Shortcuts page and press the new combination to rebind; press `Esc` to cancel recording. The arrow keys are owned by the shade tweak and `F12` is polled separately, so both stay fixed. Combinations that collide with another action are rejected, a registration lost to another program is reported in the status bar and retried in the background.

Turning “Enable shortcuts” off releases the keys back to Windows. Arrow-key adjustments require a selected, unlocked shade and are captured globally, so the main window does not need to be focused. The selection clears after 5 seconds of inactivity.

## Development requirements

- Node.js 20.19 or later (required by Vite 8).
- Frontend: React 19 and Tailwind CSS v4 (Vite plugin); the glass components live in `src/components/liquid-glass/` and come from the liquid-glass component registry (MIT).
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

The release workflow builds a Windows NSIS installer when a version tag is pushed (for example, `v1.2.0`). It creates a draft release, uploads the installer, appends its SHA256 to the notes, and only then publishes. A tag containing a hyphen (such as `v1.0.0-rc.2`) is published as a pre-release; a tag without one (such as `v1.2.0`) is published as a full release. The workflow uses GitHub's automatically provided `GITHUB_TOKEN`; no custom release secret needs to be stored in the repository.

### Auto-update and signing

The app checks for updates itself: a silent check 2.5 s after launch that only reports a newer release, and a one-click download-install-relaunch flow on the About page. Versions come from `latest.json` in the release, and the installer is verified with a minisign signature whose public key is pinned in `src-tauri/tauri.conf.json` under `plugins.updater.pubkey`.

A local installer build needs the signing key, because `createUpdaterArtifacts` is enabled and a missing key fails the build outright:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\beatupshade-updater.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
npm run tauri build -- --bundles nsis
```

CI needs `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` in the repository secrets (the password may be an empty string). **Losing the private key means no installed client can ever accept later versions**, so keep an offline backup. The smoke-build workflow `build-Windows.yml` disables updater artifacts through `src-tauri/tauri.build.conf.json` and therefore needs no key.

## Settings file

On Windows, settings are stored at:

```text
%LOCALAPPDATA%\com.jonlisin.beatupshade\BeatUpShade\settings.json
```

## FAQ

**Why is the target window list empty?** Make sure the target application is running, then refresh the list. The picker can select other visible windows.

**Why can I not click or drag the shades inside the game?** The game window sits above normal-privilege windows, so an unelevated shade is covered and receives no mouse input. Elevate BeatUpShade: click **Relaunch as administrator** at the top-right of the main window, or right-click the executable and choose **Run as administrator**. The shades then line up with the game window seamlessly and no click back to the desktop is needed.

**Why are shortcuts not working?** Check that “Enable shortcuts” is turned on. Arrow keys also require a selected, unlocked shade; `-` works only while the main window is active.

**Why will the preset editor not reopen?** Closing it only hides the window instead of destroying it; `Ctrl + N` or the Add button shows it again and reloads the latest settings. Restart the app if it stops responding.

**Where are my settings stored?** Settings are saved in the current Windows user's local application data directory. To reset them, back up the file, close the app, and delete `settings.json` from the path above.

**Why does clicking the tray icon do nothing?** A left click brings the main window to the front, a right click opens the menu. Every menu entry is executed by the main window, which is raised first if another program covers it.

**How do I move my configuration to another machine?** Use Settings → Import / Export. The exported JSON leaves out the mini toolbar position (that is per machine). Importing overwrites the current settings after backing them up to `settings.backup.json`.

**The self-check reports exclusive fullscreen. What now?** An overlay cannot draw above an exclusive fullscreen game, and some games keep themselves on top. Switch the game to windowed or borderless windowed; the check turns green.

**Why does Windows show a SmartScreen warning?** Code signing is not configured for this project. Download only from the project's GitHub Releases, verify the SHA256 in the release notes, and check the source before deciding whether to continue.

## License

This project is licensed under the [MIT License](LICENSE). Third-party dependencies and assets remain subject to their own licenses.
