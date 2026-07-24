# PDF Reader

A deliberately small Windows-native desktop application:

- open a local PDF;
- read its pages on one continuous left-to-right Canvas, with page 1 at the
  far left;
- switch between dedicated Horizontal, Vertical, Music, and experimental
  Ultra perspective buttons;
- zoom in, zoom out, or reset to 100%;
- hold the primary mouse button and drag to grab the Canvas in either axis.

Source and project records stay in WSL. Windows .NET is used only for the
required Windows build, test, publish, and launch workflow.

The Canvas uses a pinned local PDF.js renderer. PDFs never leave the computer.
Only visible and nearby pages rasterize, and no more than 12 page rasters stay
in memory.

Music perspective keeps the pages in a compact left-to-right strip. It analyzes
the rendered pixels locally, crops white outer borders, and collapses large
empty horizontal bands between musical systems. Music mode uses a white
edge-to-edge surface with zero Canvas padding, zero page gap, and no page
shadows or overlays. It never alters the PDF file.

Ultra is a deliberately more aggressive experiment. It filters pale watermark
pixels and sparse bridges while detecting musical systems, crops every system
to its exact ink bounds, and places the resulting systems into a continuous
left-to-right ribbon. It shares Music's zero-gap white surface. Music remains
available as the less aggressive option, and neither perspective changes the
source PDF.

## Build and test

```sh
scripts/build_windows.sh
```

This restores the pinned PDF.js build assets, runs the Canvas model tests,
builds the .NET application, and runs the .NET PDF/zoom tests.

## Install

```sh
scripts/install_windows_app.sh
```

This publishes a native Windows executable to:

`%LOCALAPPDATA%\Programs\PDF Reader\PdfReader.exe`

The desktop shortcut targets that executable directly. It does not launch
through WSL.
