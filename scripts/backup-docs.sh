#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="$HOME/Documents/BROC-backup"
stamp="$(date '+%Y%m%d-%H%M%S')"
mkdir -p "$dest"
for f in BROC_KNOWLEDGE.local.md BROC_ROADMAP.local.md BROC_LOGS.local.md escrita-humana.md; do
  cp -p "$f" "$dest/$f.$stamp.bak"
  cmp -s "$f" "$dest/$f.$stamp.bak" || { echo "ERRO: cópia diferente em $f"; exit 1; }
  echo "ok $f"
done
