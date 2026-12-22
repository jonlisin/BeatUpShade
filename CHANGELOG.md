# Changelog

> **Run as administrator for seamless in-game shade interaction.** With administrator rights the shades sit above the game window and receive mouse input, so you can select and adjust them without clicking back to the desktop. Launch the elevated instance from the **Run as administrator** button at the top-right of the main window, or right-click the executable and choose **Run as administrator**. BeatUpShade starts unelevated on purpose: an always-elevated launch made a declined UAC prompt or a failed elevated instance fight the standard one through the single-instance guard.

Notable changes to BeatUpShade are recorded here.

## [1.3.6] - 2026-12-22

### Added

- Theme and language controls moved out of Settings and into the header: one icon cycles follow-the-system, light and dark, and the two-letter chip opens 简 / 繁 / EN. Both apply immediately, and the header stays on one line with all three languages.

### Changed

- Every clickable control now shares one liquid-glass skin: the header pills, the language menu and its options, preset chips, the compatibility details toggle, shortcut recorder rows, the guide and preset dialogs, the preset editor buttons, the colour swatch frame and the preset summary. The skin is pure CSS, so the canvas budget from 1.3.3 is untouched.
- The elevation button uses the Fluent shield glyph instead of a star.

### Fixed

- The onboarding guide was hard-wired to the dark palette: it now follows the theme, with a light veil, a light panel and readable buttons.
- Switching language in light theme flashed the dark shell first. The window no longer reloads on a language change, and each entry paints the stored theme before the first frame.
- The compatibility self-check was half untranslated: all twelve check titles and explanations were fixed Chinese strings from Rust, and the level badge bypassed the translator. The backend now reports a stable key plus the numbers to fill in, and every sentence is translated for Traditional Chinese and English.
- The compatibility header could wrap or overflow once the level badge appeared; the details toggle moved onto the summary row. The badge and the "Compatibility" label now sit on one baseline, and the level colours are darkened in light theme so the amber badge is legible on a white card.

Older entries live on the [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases) page: each release there lists what changed since the previous stable version.
