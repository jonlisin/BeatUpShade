# Changelog

> **Run as administrator for seamless in-game shade interaction.** With administrator rights the shades sit above the game window and receive mouse input, so you can select and adjust them without clicking back to the desktop. Launch the elevated instance from the **Run as administrator** button at the top-right of the main window, or right-click the executable and choose **Run as administrator**. BeatUpShade starts unelevated on purpose: an always-elevated launch made a declined UAC prompt or a failed elevated instance fight the standard one through the single-instance guard.

Notable changes to BeatUpShade are recorded here.

## [1.3.8] - 2026-12-22

### Fixed

- **F12 did nothing while the main window had the keyboard.** The toggle ran straight from the hook's worker thread, and every window operation from there round-trips to the event loop and waits for it. With one of the app's own windows in front that loop is busy servicing the webview, so the wait expired and the press was lost; with the game in front it was idle and the press worked. The toggle is now handed to the main thread, without taking focus.
- **F12 is also read by the windows themselves.** Every app window now reports F12 from its own key handler, and the two paths are settled in Rust so a press the hook already forwarded is not toggled a second time.

## [1.3.7] - 2026-12-22

### Fixed

- **F12 stopped working whenever the shades were hidden.** The key was read by the overlay poller, which parks on a wait signal while nothing is being followed, so pressing F12 after hiding the shades, or before a game window had been picked, did nothing at all even though the tray menu and the console button still toggled the bar. F12 now rides the existing low-level keyboard hook and toggles the bar from its own thread, independent of the shade state.
- **F12 could pull focus away from the game.** Showing the bar called `set_focus` unconditionally, which stole keyboard focus mid-match and could minimise an exclusive-fullscreen game. The shortcut and the two automatic show paths now open the bar without focus; only a click in the app or the tray hands it focus.
- **The bar could open off screen.** The saved position is a physical coordinate, so after unplugging a display or shrinking the resolution it pointed outside every work area. A position that would leave less than a third of the bar visible is now ignored and the bar opens bottom-centre on the primary display.

### Changed

- Dragging the bar no longer rewrites the settings file on every window move event. The toolbar UI already persists the position with a debounce, so the duplicate writer (and the risk of two writers racing over settings) is gone.

Older entries live on the [GitHub Releases](https://github.com/jonlisin/BeatUpShade/releases) page: each release there lists what changed since the previous stable version.
