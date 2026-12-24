#!/usr/bin/env bash
# Installs earshot (https://github.com/Leonxlnx/earshot, MIT): renders game sounds in code, on the CPU.
# Usage afterwards: tools/audio/.venv/bin/earshot make "wooden treasure chest opening" -o chest.ogg --seed 1
set -euo pipefail
cd "$(dirname "$0")"
command -v uv >/dev/null || { echo "uv is required: https://docs.astral.sh/uv/"; exit 1; }
uv venv --clear --python 3.12 .venv
uv pip install --python .venv/bin/python "earshot @ git+https://github.com/Leonxlnx/earshot@613c867"
.venv/bin/earshot --help >/dev/null && echo "earshot installed"
