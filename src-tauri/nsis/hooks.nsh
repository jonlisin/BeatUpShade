; BeatUpShade NSIS hooks.
;
; The installer runs elevated (requestExecutionLevel admin), while the app may
; already be running elevated as well. In that case NSIS cannot ask it to close
; politely, the file stays locked and the install fails until the user closes it
; by hand. Killing the image first makes a double-click upgrade work even when
; the running instance is elevated.
;
; Both possible binary names are attempted: the bundled executable is renamed to
; the product name, but a plain `cargo build` output keeps the crate name.

!macro NSIS_HOOK_PREINSTALL
  DetailPrint "Closing any running BeatUpShade instance..."
  ExecWait '"$SYSDIR\taskkill.exe" /F /IM "BeatUpShade.exe"'
  ExecWait '"$SYSDIR\taskkill.exe" /F /IM "beat-up-shade.exe"'
  Sleep 800
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ExecWait '"$SYSDIR\taskkill.exe" /F /IM "BeatUpShade.exe"'
  ExecWait '"$SYSDIR\taskkill.exe" /F /IM "beat-up-shade.exe"'
  Sleep 500
!macroend
