# Worklog

## 2026-07-24 — Clean restart

- Removed the failed WSL/GTK implementation, Linux installation, and broken Windows shortcut.
- Started a new Windows-native .NET project from empty files.
- Restricted the product to opening a local PDF, displaying it, and zooming in/out/reset.
- Selected Windows Forms plus the installed Microsoft WebView2 runtime so the desktop shortcut launches a native Windows `.exe` directly rather than routing a GUI process through WSL.

## 2026-07-24 — Native baseline verified

- Added strict local-file validation for existence, `.pdf` extension, readability, and the PDF header signature.
- Added zoom in/out/reset, a visible percentage, native buttons, and keyboard shortcuts.
- Added automated tests for zoom state and valid, false, wrong-extension, missing, and empty PDF selections.
- Built the Release solution with 0 warnings and 0 errors; all automated tests passed.
- Published `PdfReader.exe` to `C:\Users\rocky\AppData\Local\Programs\PDF Reader`.
- Created `C:\Users\rocky\Desktop\PDF Reader.lnk` with a direct target to that executable—no `wsl.exe` command is involved.
- The published app opened the real 16-page PDF, completed WebView2 PDF navigation plus zoom in/out, exited with code 0, and produced no crash log.
- Launched the exact desktop shortcut separately and verified that it created a visible `PDF Reader` window before closing the test instance normally.
- The shortcut test exposed a WebView2 initialization-cancellation exception when a user closes immediately during startup. The app now treats shutdown cancellation as normal instead of writing a false crash report.
