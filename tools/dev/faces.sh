#!/bin/bash
# Close-ups of the faces (front, three-quarter, side) without exporting anything: tools/dev/faces.sh <out dir> [character ...]
cd "$(dirname "$0")/../.." || exit 1
O=$1; shift; mkdir -p "$O"; export O
one() {
  case $1 in rivet) f=1.40;; nyx) f=1.46;; kestrel) f=1.50;; *) f=1.52;; esac
  tools/blender/.venv/bin/python tools/blender/characters/preview.py "$1" "$O/$1.png" rest@0 rest@35 rest@90 cols=3 cell=0.42,0.42 px=420 focus=$f > "$O/$1.log" 2>&1 || tail -4 "$O/$1.log"
}
export -f one
printf '%s\n' "${@:-warden kestrel cinder rivet nyx maren blackjack}" | tr ' ' '\n' | xargs -P 3 -I{} bash -c 'one {}'
