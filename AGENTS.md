# PDF Reader Agent Instructions

- This is a clean project. Do not restore or copy code, configuration, launchers, or architecture from either discarded implementation.
- Keep source and project records under `/home/rokdbest/projects/pdf-reader`.
- This application is a Windows-native .NET desktop app because the user needs a dependable Windows desktop shortcut. Windows tooling is allowed only for the .NET build, test, publish, and launch flow.
- Keep the product deliberately small: open a local PDF, display it, zoom
  in/out/reset, switch Canvas perspective, optionally compact sheet-music
  whitespace, and close reliably.
- PDFs stay local. Never upload or modify a source PDF.
- Music compaction must remain a reversible view transformation. Never crop,
  rewrite, or save over the source PDF.
- The accepted Music behavior is the edge-to-edge implementation from commit
  `2bcfa05`: vertically ordered musical regions, left-to-right pages, zero
  presentation gap, and the original conservative ink detection.
- The `Ultra` horizontal system ribbon was rejected after hands-on review.
  Do not restore or reintroduce it unless the user explicitly requests a new
  experiment.
- The later watermark-resistant Music border experiment was also rejected as
  visually worse. Do not change the accepted crop threshold/band detection
  without an explicit new request.
- Repository history contains the rejected Ultra experiment in `eafb858`, but
  the accepted branch tip must keep the Ultra UI/rendering removed and retain
  the `2bcfa05` Music behavior.
- Use one native Windows frame. Never create duplicate minimize, maximize, or close controls.
- Do not claim success until the published `.exe` has been launched through the exact desktop shortcut target and has opened a real PDF.
- Add automated tests for non-UI state and file validation. Record durable decisions and verification evidence in `docs/WORKLOG.md`.
