// Platform dispatch: the app is a Windows tool, other targets build a stub so
// `cargo check` still works on macOS / Linux during development.

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::{default_target, f12_handled_recently, list_windows, track_window, window_bounds};

#[cfg(not(windows))]
mod stub;
#[cfg(not(windows))]
pub use stub::{default_target, f12_handled_recently, list_windows, track_window, window_bounds};
