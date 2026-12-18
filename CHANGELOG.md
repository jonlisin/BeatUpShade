# Changelog

Notable changes to BeatUpShade are recorded here.

## [1.0.0-rc.2] - 2026-12-18

- Re-publishes the rc.1 build with a downloadable Windows installer. The rc.1 release was published before its installer could be uploaded, and release immutability permanently locked the `v1.0.0-rc.1` tag, so the artifact is released as `v1.0.0-rc.2` instead.
- The Windows release workflow now creates a draft release, uploads the NSIS installer, appends its SHA256 to the notes, and only then publishes, so asset uploads are never rejected by an immutable release.
- No application behaviour changes; the source is identical to rc.1.

## [1.0.0-rc.1] - 2026-12-17

- First public open-source release candidate.
- Includes the Windows installer and documents the existing window-following shades, width presets, mini toolbar, appearance options, and local settings.
- Release candidates are published as GitHub pre-releases; a stable `1.0.0` release has not been made.
