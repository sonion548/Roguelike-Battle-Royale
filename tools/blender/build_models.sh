#!/usr/bin/env bash
# Regenerates every model in public/assets/models and unity/Assets/Models from the Blender Python
# scripts. With names, only those models: build_models.sh hut chest_small warden
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x .venv/bin/python ]; then
  echo "Blender is not installed yet, installing..." >&2
  bash ./install.sh
fi

if [ $# -eq 0 ]; then
  .venv/bin/python build_props.py
  .venv/bin/python build_characters.py
  exit 0
fi

known=" $(.venv/bin/python build_props.py --list | tr '\n' ' ') "
props=() characters=()
for name in "$@"; do
  if [[ "$known" == *" $name "* ]]; then props+=("$name"); else characters+=("$name"); fi
done
[ ${#props[@]} -eq 0 ] || .venv/bin/python build_props.py "${props[@]}"
[ ${#characters[@]} -eq 0 ] || .venv/bin/python build_characters.py "${characters[@]}"
