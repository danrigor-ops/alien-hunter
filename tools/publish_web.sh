#!/bin/bash
# Export the Web build and force-push it to the gh-pages branch (GitHub Pages serves it at
# https://danrigor-ops.github.io/alien-hunter/). Needs Godot 4.5.1 + its web template installed.
set -e
GODOT=${GODOT:-godot}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$ROOT/build/web" && touch "$ROOT/build/.gdignore"
"$GODOT" --headless --path "$ROOT" --export-release Web build/web/index.html
TMP=$(mktemp -d)
cp -r "$ROOT/build/web/." "$TMP/" && find "$TMP" -name "*.import" -delete && touch "$TMP/.nojekyll"
cd "$TMP" && git init -q -b gh-pages && git add -A
git commit -q -m "Web build $(grep -o 'config/version="[^"]*"' "$ROOT/project.godot" | cut -d'"' -f2)"
git push -f "$(git -C "$ROOT" remote get-url origin)" gh-pages
