; BeatUpShade NSIS hooks.
;
; Closing a running instance is handled by the Tauri installer's built-in
; Restart Manager check (`CheckIfAppIsRunning`), which runs both in the Install
; and Uninstall sections. It shuts down the locked process via the Restart
; Manager (RmForceShutdown) instead of spawning `taskkill`, so no console window
; flashes during upgrade or uninstall.
;
; The installer is built in `perMachine` mode (see `installMode` in
; `tauri.conf.json`), so it requests administrator privileges and can therefore
; close an instance that was also relaunched elevated. The installed app itself
; still starts unelevated (asInvoker) and elevates on demand.
;
; Both possible binary names are kept in mind here: the bundled executable is
; renamed to the product name, but a plain `cargo build` output keeps the crate
; name. The Restart Manager matches by the registered executable path, so no
; explicit image-name kill list is needed in this hook.

!macro NSIS_HOOK_PREINSTALL
  DetailPrint "Installing BeatUpShade; any running instance is closed by the Restart Manager."
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "Uninstalling BeatUpShade; any running instance is closed by the Restart Manager."
!macroend
