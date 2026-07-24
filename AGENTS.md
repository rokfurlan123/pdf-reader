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
- Use one native Windows frame. Never create duplicate minimize, maximize, or close controls.
- Do not claim success until the published `.exe` has been launched through the exact desktop shortcut target and has opened a real PDF.
- Add automated tests for non-UI state and file validation. Record durable decisions and verification evidence in `docs/WORKLOG.md`.
