# Changelog

> **Run as administrator for seamless in-game shade interaction.** With administrator rights the shades sit above the game window and receive mouse input, so you can select and adjust them without clicking back to the desktop. Launch the elevated instance from the **Run as administrator** button at the top-right of the main window, or right-click the executable and choose **Run as administrator**. BeatUpShade starts unelevated on purpose: an always-elevated launch made a declined UAC prompt or a failed elevated instance fight the standard one through the single-instance guard.

Notable changes to BeatUpShade are recorded here.

## [1.3.4] - 2026-12-22

### Added

- Three interface languages — Simplified Chinese, Traditional Chinese and English — picked on the Settings page. Every window follows it, and so does the tray menu: switching the language rebuilds the menu labels with the same set of entries.
- A theme setting — light, dark or follow the system — applied to the main window, the mini toolbar and the width-preset window. "Follow the system" keeps listening to the OS and repaints the moment it changes.

### Changed

- Tab labels, the status line and the About title are translated when they render instead of when their module loads, so a language picked in Settings shows through everywhere rather than staying frozen at whatever the app started in.
- Light theme is drawn from CSS variables on the document root plus a light skin for each self-contained surface (the mini toolbar and the preset window carry their own glass), so the glass renderer itself is untouched.
- The shade preview and the shades stay dark in light theme: they stand in for a game screen.
- The Settings page was tightened to keep every card on one screen in all three languages — the "settings stay on this machine" hint moved into the footer, and the export hint is a single line.

## [1.3.3] - 2026-12-22

### Added

- The width-preset window is a frameless card now: no native title bar, a `✕` in its corner, `Esc` to dismiss, and the header doubles as the drag handle.

### Changed

- The preset editor no longer loads the liquid-glass renderer. Its fields and buttons are plain styled controls, which brings that window's first-load assets from 541 KB down to 311 KB; the window rebuilds its form on every open, so the saving also shows up as a faster open.
- The overlay window has its own stylesheet (`overlay.css`, 49 rules) and no longer pulls in the 1,146-line `styles.css`, which is gone: 33 KB → 5.8 KB of CSS for that window and 44% less to load before the shades can paint.
- Status text sits in a tiny external store, so a status change repaints one text node instead of the whole app tree. The 关于 page and the preset dialog load in their own chunks on first use.
- Dragging a shade's width coalesces its events into one animation frame, and cross-window broadcasts of transient (non-persisted) values are throttled to roughly eight per second.
- WebView2 starts leaner: the global Tauri object is off, background throttling is on, and shared browser arguments disable UI, sync and networking features the app never uses.

### Fixed

- Closing the first-run guide no longer leaves its text and purple highlight ghosting over the cards for a few seconds. Glass surfaces gather the page behind them, but the engine only invalidated them on theme, zoom and scroll changes, so unmounted content stayed painted on the cards until something unrelated forced a repaint. It now watches content swaps too, coalescing a burst into one repaint; an idle window costs nothing measurable (~0.4 ms over three seconds).

## [1.3.2] - 2026-12-21

### Fixed

- The compatibility self-check no longer reports "running as a standard user" after the app has been relaunched elevated. The header button and the self-check now share one elevation definition (OS elevation token, falling back to the explicit relaunch marker when the token query cannot be read), so the two cannot disagree.
- The process token handle opened for the elevation query is closed after use.
- Upgrades and uninstalls no longer kill the old instance from the installer with `taskkill`. That spawned a console that flashed twice per shutdown. The built-in Restart Manager now closes the running instance silently, with no console window and no forced kill. A standard instance is closed automatically; if the old instance was relaunched elevated, the installer prompts the user to close it manually instead of showing an "access denied / insufficient privileges" forced-kill error.

### Changed

- The installer keeps the default current-user mode (no administrator request, no install-time UAC prompt). The installed app still elevates on demand (`asInvoker`); local settings remain under `%LOCALAPPDATA%`.

## [1.3.1] - 2026-12-21

### Fixed

- Expanded compatibility details no longer clip against the fixed-size window: the right-hand column scrolls as a whole instead of the detail list clipping itself, so every issue row stays reachable. A slim translucent glass scrollbar with a transparent track is applied consistently to every scrollable surface — the main columns, dropdowns, command list and preset editor — while the horizontal preset chip strip keeps its hidden bar.

### Changed

- Regenerated the Windows icon set from a tighter, larger transparent master: the subject fills about 95% of the icon canvas, the glass base is a more solid deep blue-violet so it does not wash out on light wallpapers, and the arrow strokes and shade panels have higher contrast.

## [1.3.0] - 2026-12-21

Tray menu, rebindable shortcuts, a compatibility self-check, first-run guide, and config import/export.

### Added

- **Tray icon with a right-click menu**: show/hide shades, show/hide the mini toolbar, lock or unlock the shade position, a **宽度预设** submenu that rebuilds itself whenever the presets change, export/import config, open the main window, and quit. Left-clicking the icon brings the main window back. The tray only forwards actions — the main window stays the single owner of `settings.json`.
- **Rebindable shortcuts**: click a keycap on the Shortcuts page and press the new combination to record it. Show/hide shades, shrink to 20 px and add preset are registered system-wide; the lock toggle stays window-scoped so it never steals a key from every other program. Duplicate or reserved combinations are rejected inline, registration failures are reported in the status bar, and switching shortcuts off releases the keys back to Windows.
- **Compatibility self-check** on the Console page: elevation state, whether the target window is exclusive/borderless fullscreen (where an overlay cannot draw above the game), and whether the target display's DPI scaling matches the scale the shades are sized with. It runs once on launch and can be re-run at any time.
- **First-run guide**: a three-step overlay covering what the tool does, why it needs administrator rights, and how to pick the target window. It can be reopened from Settings.
- **Config import/export** through native file dialogs. An export leaves out the machine-specific mini toolbar position; an import validates the file, backs up the current settings to `settings.backup.json`, then applies it.

### Changed

- `src-tauri/src/lib.rs` is split by responsibility into `state`, `store`, `commands`, `platform`, `shortcuts`, `tray`, `compat` and `elevation`. The Win32 layer (window enumeration, hooks, follow loop) lives in `platform/windows.rs`; other targets build a stub so the crate still checks on macOS and Linux.
- Global shortcuts are registered from the settings document at startup. The plugin handler resolves the pressed accelerator through the registered table instead of matching hard-coded key codes.
- A settings file written before this release counts as "guide already seen", so existing users are not greeted by the walkthrough after upgrading.
- New dependencies: `tauri-plugin-dialog` (Rust) and `@tauri-apps/plugin-dialog` (npm), with `dialog:default` added to the window capability.
- Redesigned application icon: symmetric shade panels on the left and right, six BeatUp direction arrows, the `perfect` laser wordmark, the bottom BEAT UP rhythm bar with a green judgment cursor, and a green highlighted down-right arrow; mid-tone blue-violet glass finish. The whole Windows icon set is regenerated with the official `tauri icon` generator (16 / 24 / 32 / 48 / 64 / 256 PNG DIB frames, 32bpp alpha) from a transparent master image.

## [1.2.2] - 2026-12-21

Fixes the wrong / garbled window icon shown for child windows in Task Manager on Windows 11.

### Fixed

- The Task Manager and title bar icons for child windows (`overlay`, mini toolbar, preset editor) rendered as a scrambled grid. The previous `icon.ico` used hand-written BMP-encoded small frames that Windows decoded incorrectly; the whole Windows icon set is now regenerated with the official `tauri icon` generator, with 16 / 24 / 32 / 48 / 64 / 256 standard PNG DIB frames and 32bpp alpha.

### Changed

- Dropped the macOS `icns` and mobile icon assets; kept Windows-only resources to keep the installer and icons lean.

## [1.2.0] - 2026-12-20

Opt-in elevation, unified "挡板" wording, and a new icon set.

### Added

- **Run as administrator** button in the main window header (it takes the slot the `AUDITION BEATUP` badge used to occupy): closes the running instance and relaunches it elevated, so the shades work inside the game without switching back to the desktop. The button carries the same hint as a tooltip.
- `relaunch_as_admin` command, backed by `ShellExecuteW` with the `runas` verb; failures return an error string instead of failing silently.

### Changed

- Permission model is now opt-in elevation: the installer manifest is back to `asInvoker`, so a normal double-click starts unelevated and shows no UAC prompt.
- Wording unified from 遮罩 to 挡板 across the overlay window title, the main window title, `aria-label`s, appearance settings, the quick sliders, and the preview hint.
- Default shade vertical position moved from 69 to 68.7.
- Closing the main window now closes the overlay, mini toolbar, and preset editor first, then exits the process, leaving no hidden windows or background threads behind.
- The window-follow thread parks on a condition variable while the overlay is hidden and no window pick is in progress, instead of waking on a timer.
- Replaced the whole application icon set with new high-resolution multi-size assets (32 / 128 / 128@2x, Square 30-310, StoreLogo, ico, icns, png).

### Fixed

- Preset width input no longer clamps to the 20 px floor mid-typing: the field keeps the raw text, refills on blur, and validates 20-500 on submit, in both the inline row and the separate preset editor.
- Removed the startup-elevation path that let a standard and an elevated instance relaunch each other in a loop; elevation is now explicit.
- About page credits and repository link corrected: collaborator shown as Ella (妙妙), repository shown as the full URL.
## [1.1.2] - 2026-12-19

Fixes a regression where every global shortcut except `F12` stopped working in `1.1.1`.

### Fixed

- All global shortcuts (`Esc`, `F3`, `Ctrl + N`) were dead while `F12` still worked. `F12` is polled with `GetAsyncKeyState`, but the other three are registered with `RegisterHotKey`, which is exclusive per process. Several `BeatUpShade` instances were running at once; the first one owned the hotkeys and every later instance failed registration with `HotKey already registered` and never recovered, so the window in front answered no key at all.

### Added

- Single-instance guard: a second launch no longer starts a competing process that steals or loses the hotkeys — it brings the already running window to the front and exits.
- Hotkey registration now retries in the background for three minutes if the keys are taken, so the shortcuts come back on their own instead of staying dead until the next restart, and the failure is logged instead of being silent.

## [1.1.1] - 2026-12-19

Adds the About page and in-app auto-update, and replaces the last native TypeScript surface (the mini
toolbar) with a React one.

### Added

- An About page behind the new fifth main-window tab: program name, author and collaborator credits, acknowledgements, project statement with the author's disclaimer, version block, and the update entry point.
- In-app auto-update via the Tauri updater plugin: a silent check 2.5 s after launch that only speaks up when a newer release exists, and a one-click download-install-relaunch flow driven from the About page with byte-level progress.
- `latest.json` plus minisign signatures in the release pipeline, verified against the public key pinned in `tauri.conf.json`.

### Changed

- The mini toolbar is now rendered by React with the same liquid-glass language as the main window; the brand block is 26% narrower, so a 640 px bar shows nine presets instead of eight.
- The toolbar window resizes itself to the number of preset rows on expand/collapse, and the width slider is pinned to the bottom edge so it can never be pushed out.
- Shade width is capped at 500 px end to end — slider, numeric input, scale and the Rust-side clamp.
- The window footer version now comes from `package.json` at build time instead of being hard-coded.

### Fixed

- Expanding the mini toolbar clipped the width slider: `capabilities/default.json` was missing `core:window:allow-set-size`, so the webview's resize call was silently denied. The permission is granted and the height is now computed from the content.
- The 1 px toolbar border ate the last two pixels of a second preset row; the outline is drawn as an inset shadow instead.
- The About page overflowed its 414 px column; it uses a two-column layout that fits 552 × 552 without scrolling.

## [1.1.0] - 2026-12-18

The first stable release. It ships the React interface refactor, the separate preset editor, the collapsible mini toolbar, and the global arrow-key shade controls that were developed after `1.0.0-rc.2`.

### Added

- A global low-level keyboard hook: once a shade is selected, the arrow keys adjust its width and height from any foreground application, without the main window being focused.
- A separate preset editor window (400 × 470), opened with `Ctrl + N` or the Add button, that can create a preset or replace an existing one and then broadcasts a refresh to the main window.
- Collapse/expand for the mini toolbar: one row shows at most 10 presets based on the container width, the rest hide behind a `+N` button, and expanding adapts the window height to the rows shown.
- React entry `src/main.tsx`, app layer `src/app/`, and shared settings layer `src/shared/`, with multiple Vite entries for the main window, overlay, mini toolbar, and preset editor.

### Changed

- The main window migrated from native TypeScript to React 19 with Tailwind CSS v4 and a liquid-glass component library (MIT); panels, buttons, tabs, sliders, and switches share one glass visual language.
- The main window is fixed at 552 × 552 (with matching min/max constraints); navigation is compressed into Console, Appearance, Shortcuts, and Settings, and Appearance gains three compact sub-tabs.
- The shade preview reuses the overlay's real `.shade-mask` DOM and styles; the parallel preview renderer is gone.
- Toggle switches are scaled to 0.6 of their design size, with smaller labels and descriptions to fit the fixed window.
- The width ruler became a fixed 300 px, 10-segment, two-level ruler (12 px major tick at segment boundaries, minor ticks every 20% inside a segment) labelled 1–10 in the existing palette.
- The mini toolbar was rebuilt in the glass style, dropping the rectangular border and outer shadows; maximization and edge snapping stay removed in favour of the manual 28 px resize handle.
- Background image selection uses an explicit Choose Image button with status text, and the same file can be picked repeatedly.
- The shade-color hit area is limited to the swatch, so clicking the label no longer opens the color picker.

### Fixed

- `Ctrl + N` and the Add button had empty handlers and did nothing; both now open the preset editor.
- The preset editor window closed permanently after the first close; it is now hidden instead of destroyed, reloads settings when shown, and hides together with the main window.
- Horizontal/vertical overflow in the main window, tabs losing color on hover, the badge marquee, and preview styles that disagreed with the real overlay.
- Stray purple blocks on cancel/save buttons caused by the glass canvas overflowing its pill outline.
- Custom preset rows overflowing narrow cards, preset chips being clipped on the right, and long preset names pushing the layout.
- Target-window dropdown titles wrapping over multiple lines.
- A selected shade could stay selected indefinitely; it now deselects after 3 seconds without activity, which also hides its ruler.

## [1.0.0-rc.2] - 2026-12-18

- Re-publishes the rc.1 build with a downloadable Windows installer. The rc.1 release was published before its installer could be uploaded, and release immutability permanently locked the `v1.0.0-rc.1` tag, so the artifact is released as `v1.0.0-rc.2` instead.
- The Windows release workflow now creates a draft release, uploads the NSIS installer, appends its SHA256 to the notes, and only then publishes, so asset uploads are never rejected by an immutable release.
- No application behaviour changes; the source is identical to rc.1.

## [1.0.0-rc.1] - 2026-12-17

- First public open-source release candidate.
- Includes the Windows installer and documents the existing window-following shades, width presets, mini toolbar, appearance options, and local settings.
- Release candidates are published as GitHub pre-releases; a stable `1.0.0` release has not been made.
