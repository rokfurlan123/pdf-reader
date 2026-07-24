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

## 2026-07-24 — Canvas navigation branch

- Created `feature/canvas-navigation` from the clean native baseline.
- Replaced the embedded browser PDF toolbar/viewer with a local PDF.js 6.1.200 page renderer hosted inside the existing native Windows window.
- Added a continuous centered page Canvas with page shadows, wide zoom overflow, and no browser PDF chrome.
- Added center-preserving 25%-400% zoom driven by the native toolbar. Zoom cancels stale work and rerenders the useful page set at the settled scale.
- Added primary-button pointer capture with grab/grabbing feedback and two-axis inverse drag scrolling.
- Kept document work bounded: only visible/nearby pages enter a two-render queue and at most 12 completed page rasters stay resident.
- Added four Node tests for scale bounds, inverse drag motion, scroll clamping, and zoom-center restoration. Existing .NET PDF/zoom tests continue to pass.
- Built with 0 warnings and 0 errors, published the branch, and ran the installed application against the real 16-page PDF. The smoke verified rendered Canvas pages, 200% zoom, horizontal and vertical overflow, nonzero two-axis pan positions, exit code 0, and no crash log.

## 2026-07-24 — Left-to-right page strip

- Corrected the Canvas layout from a vertical stack to one horizontal strip.
- Page 1 now occupies the leftmost page position; pages 2 through the end continue strictly toward the right in document order.
- Kept horizontal and vertical grab-to-pan, center-preserving zoom, visible-page rasterization, and the 12-raster bound.
- Added a page-offset ordering test and extended the installed real-PDF smoke to assert that page 1 is near the left edge and all later page offsets increase.
- Rebuilt with 0 warnings and 0 errors. Five Canvas tests, all .NET tests, and the installed ordering/zoom/two-axis-pan smoke passed without a crash log.

## 2026-07-24 — Two perspective buttons

- Removed the misleading non-clickable `Canvas` toolbar label.
- Added two real, mutually exclusive native buttons: `Horizontal` and `Vertical`.
- Horizontal keeps page 1 at the far left and continues in document order to the right. Vertical keeps page 1 at the top and continues downward.
- Perspective switching locates the page closest to the viewport center, reflows the Canvas, and recenters that page rather than jumping to an unrelated location.
- Added perspective state tests and vertical ordering tests. The installed real-PDF smoke now switches to Vertical, verifies top-to-bottom ordering, switches back to Horizontal, verifies left-to-right ordering, then verifies zoom and two-axis pan.
- Ran Windows UI Automation against the installed toolbar: it invoked the actual `Vertical` control and verified its selected state, then invoked `Horizontal` and verified the selection moved back.
- Rebuilt with 0 warnings and 0 errors. Six Canvas tests, all .NET tests, and the expanded installed smoke passed without a crash log.

## 2026-07-24 — Music perspective

- Confirmed the two-button perspective work was committed and pushed as `11f36e8`, then created `feature/music-perspective` from that exact state.
- Added a third native `Music` perspective button. It keeps document order left-to-right with only 8 pixels between compacted pages.
- Added local pixel analysis that finds non-white notation, crops outer page borders, identifies large horizontal blank bands, and concatenates the remaining musical regions with small safety padding.
- Music activation uses two bounded low-resolution analysis workers to create crop plans for every page before final reflow; high-resolution rasterization remains limited to the visible/nearby set.
- Kept the transformation entirely in the rendered view. Source PDFs are never cropped, rewritten, or saved.
- Stored normalized crop plans so subsequent zoom levels reuse the detected musical regions while rerendering sharply at the requested scale.
- Kept the existing two-render queue, visible/nearby scheduling, stale-generation cancellation, and 12-raster retention bound.
- Added four music-crop tests covering border/internal-gap removal, preservation of nearby staff content, safe handling of blank pages, and crop-plan scaling. The Canvas suite now has ten tests; all .NET tests also pass.
- The installed real-score smoke selected Music, confirmed crop analysis completed for all 16 pages, compacted the visible/nearby rasters, reduced the first page height from 468.96 to 425 Canvas pixels, returned through both standard perspectives, and reverified 200% zoom and two-axis pan without a crash log.
- Windows UI Automation invoked the actual installed `Music` button, verified its selected state, and switched back to `Horizontal`.
- The final build completed with 0 warnings and 0 errors.

## 2026-07-24 — Edge-to-edge Music compaction

- Removed the remaining Music presentation chrome: the viewport is white, Canvas padding is zero, page gap is zero, and Music pages have no shadows, borders, or page-number overlays.
- Reduced crop safety padding to the smallest practical raster allowance and lowered the internal blank-band threshold so more empty space between musical regions collapses.
- Kept these aggressive rules isolated to Music; Horizontal and Vertical retain their normal Canvas background and page separation.
- Tightened the crop tests to assert compact output dimensions and extended the installed smoke to inspect computed styles for exactly zero gap/padding and a white viewport.
- Rebuilt with 0 warnings and 0 errors. Ten Canvas/music tests, all .NET tests, and the real-score edge-to-edge Music smoke passed without a crash log.

## 2026-07-24 — Ultra-compact music experiment

- Committed and pushed the accepted edge-to-edge Music work as `2bcfa05`, then created `experiment/ultra-compact-music` from that exact commit so the conservative Music behavior remains available.
- Added a fourth native `Ultra` perspective button rather than replacing Music.
- Added a second, more aggressive local analysis plan. Ultra ignores pale watermark pixels and sparse row bridges while finding systems, but Music keeps its existing safer threshold.
- Ultra removes all safety padding from its own output, measures the exact ink bounds of every detected system, and concatenates those systems left-to-right. Pages remain in source order, page ribbons have zero gap, and the viewport stays white with no page chrome.
- Kept the source PDF immutable and retained the two-render queue, nearby-page scheduling, normalized crop-plan reuse, stale-render cancellation, and 12-raster memory bound.
- Added tests for per-system bounds, exact normalized scaling, pale-watermark filtering, and sparse-bridge filtering. The Canvas/music suite now contains 13 tests; all .NET state and PDF validation tests also pass.
- The final Release build completed with 0 warnings and 0 errors. The installed real-score smoke passed with exit code 0 and no new crash entry after verifying all 16 pages were analyzed, Ultra found more systems than Music, the ribbon became shorter and narrower than its untrimmed equivalent, computed gap/padding were zero, the background was white, and Horizontal/Vertical/200% zoom/two-axis pan still worked.
- Verified the desktop shortcut still targets `C:\Users\rocky\AppData\Local\Programs\PDF Reader\PdfReader.exe`, opened the real score through that exact target, invoked the actual installed `Ultra` button through Windows UI Automation, confirmed its selected state, and visually inspected the captured one-row score ribbon.
