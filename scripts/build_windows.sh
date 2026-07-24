#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
solution="$(wslpath -w "$project_root/PdfReader.slnx")"
tests="$(wslpath -w \
  "$project_root/tests/PdfReader.Tests/PdfReader.Tests.csproj")"

python3 "$project_root/tools/create_icon.py"
npm --prefix "$project_root" ci --ignore-scripts --no-audit
npm --prefix "$project_root" run vendor:pdfjs
npm --prefix "$project_root" run test:canvas
dotnet.exe build "$solution" -c Release --nologo
dotnet.exe run --project "$tests" -c Release --no-build
