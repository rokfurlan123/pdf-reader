# PDF Reader

A deliberately small Windows-native desktop application:

- open a local PDF;
- read it in a single native window;
- zoom in, zoom out, or reset to 100%.

Source and project records stay in WSL. Windows .NET is used only for the
required Windows build, test, publish, and launch workflow.

## Build and test

```sh
scripts/build_windows.sh
```

## Install

```sh
scripts/install_windows_app.sh
```

This publishes a native Windows executable to:

`%LOCALAPPDATA%\Programs\PDF Reader\PdfReader.exe`

The desktop shortcut targets that executable directly. It does not launch
through WSL.
