#!/usr/bin/env bash
# Builds Effekseer's WebGL library (libEffekseerUnity.bc) with the compiler that ships with Unity.
# Effekseer's repository does not contain this file; its releases do.
# Usage: tools/effekseer/build_web.sh <work folder>   (about 7 minutes with 3 jobs)
# Needs: git, cmake, ninja, Unity 6000.3 with WebGL support (set UNITY_EDITOR if it lives elsewhere).
set -euo pipefail
[ $# -eq 1 ] || { sed -n 2,5p "$0"; exit 2; }
COMMIT=3f7faa8a8a1805aa16d50ab26ca595244b92bd14   # Effekseer for Unity, tested with Unity 6000.3.31f1
E="${UNITY_EDITOR:-/root/Unity/Hub/Editor/6000.3.31f1/Editor}/Data/PlaybackEngines/WebGLSupport/BuildTools/Emscripten"
[ -d "$E" ] || { echo "Unity's WebGL compiler not found: $E" >&2; exit 1; }
mkdir -p "$1"; W="$(cd "$1" && pwd)"
export GIT_LFS_SKIP_SMUDGE=1
if [ ! -d "$W/src/.git" ]; then
  git init -q "$W/src"
  git -C "$W/src" remote add origin https://github.com/effekseer/EffekseerForUnity
fi
git -C "$W/src" fetch -q --depth 1 origin "$COMMIT"
git -C "$W/src" checkout -q "$COMMIT"
git -C "$W/src" submodule update --init --depth 1 Dev/Effekseer
cat > "$W/em_config" <<EOF
LLVM_ROOT='$E/llvm'
BINARYEN_ROOT='$E/binaryen'
NODE_JS='$E/node/node'
CACHE='$W/cache'
EOF
export EM_CONFIG="$W/em_config" PATH="$E/emscripten:$PATH"
mkdir -p "$W/out"
cd "$W/out"
emcmake cmake -G Ninja -DCMAKE_BUILD_TYPE=Release "$W/src/Dev/Cpp/webgl"
ninja -j"${JOBS:-3}"
echo "Built $W/out/libEffekseerUnity.bc"
echo "Copy it to unity/Assets/Effekseer/Plugins/WebGL/3.1.38-64bit/"
