#!/usr/bin/env sh
# Starts the game and the study apps used by the presentation on fixed ports.
# Run from the repository root:  sh presentation/tools/start-servers.sh
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
start() { (cd "$ROOT/$1" && npx vite --host 127.0.0.1 --port "$2" --strictPort > "$ROOT/presentation/tools/.server-$2.log" 2>&1 &) ; }
start game 4173
start study/all-assets 5101
start study/cat-anim 5102
start study/gray-reef-shark 5103
start study/sea-urchin 5104
start study/trash-can 5105
start study/coral-reef 5106
start study/harpoon 5107
