# Changelog

> **Run as administrator for seamless in-game shade interaction.** With administrator rights the shades sit above the game window and receive mouse input, so you can select and adjust them without clicking back to the desktop. Launch the elevated instance from the **Run as administrator** button at the top-right of the main window, or right-click the executable and choose **Run as administrator**. BeatUpShade starts unelevated on purpose: an always-elevated launch made a declined UAC prompt or a failed elevated instance fight the standard one through the single-instance guard.

Notable changes to BeatUpShade are recorded here.

## [1.3.5] - 2026-12-22

### Added

- The interface language can follow the system, alongside Simplified Chinese, Traditional Chinese and English. The resolved language is written back with the settings, so the tray menu matches the window even when the stored choice is "follow the system".
- Why an in-app update fell back to a download is remembered: the About page's update button carries the reason in its tooltip instead of silently opening a page.

### Fixed

- The four rebindable shortcut rows were printed in Chinese in English and Traditional Chinese: they now go through the translator like every other label.
- A version found through the public GitHub API was cached as final, so the About button offered "download" forever and never asked the in-app updater again. The check now retries the updater plugin twice, never caches a version it cannot install, and re-checks before handing over an installer; the fallback opens the installer itself rather than a release page.
- English and Traditional Chinese no longer overflow the fixed 552 × 552 window: the Appearance sub-tabs, the four common-action buttons, the shortcut rows, the About page and the preset drop-down were tightened or reworded so every page fits without a scrollbar in all four language modes.
- Traditional Chinese terms were normalised (控制台、權限、設定、偵測、全域、設定檔、範例), and the preset drop-down no longer shows an untranslated preset name such as "默认".

### Changed

- In light theme the violet primaries (Show shades, the selected pill, the update button) were black-on-purple; they now carry white text on a deeper violet (`#5B45E0`, 6.3:1 instead of 4.0:1). Dark theme keeps its lighter violet.
- The slider thumb is a white pill; on a white card it had no edge. In light theme the outer band of the pill is now shaded, so the handle reads as a handle and not as a gap in the track.
- The app mark next to the title, and the one on the About page, is a glass tile now: violet to azure, lit from the top-left, a bright rim, a soft cast shadow and a sweep of sheen — pure CSS, no canvas.

Older entries live on the [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases) page: each release there lists what changed since the previous stable version.
