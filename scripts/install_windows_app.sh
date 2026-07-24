#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"$project_root/scripts/build_windows.sh"

powershell.exe \
  -NoProfile \
  -ExecutionPolicy Bypass \
  -File "$(wslpath -w "$project_root/scripts/install_windows_app.ps1")" \
  -ProjectPath "$(wslpath -w \
    "$project_root/src/PdfReader/PdfReader.csproj")"
