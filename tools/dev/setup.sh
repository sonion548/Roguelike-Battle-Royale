#!/bin/bash
# Installs the heavy tools that are not in the repository. Nothing here is needed to play or deploy the game.
#   tools/dev/setup.sh             packages for the server and tests
#   tools/dev/setup.sh blender     + Blender as a Python module (about 1 GB)
#   tools/dev/setup.sh audio       + earshot for sounds (about 0.4 GB)
#   tools/dev/setup.sh unity       + Unity 6 with WebGL (about 14 GB); prints a sign-in link for the owner
#   tools/dev/setup.sh postgres    + a throwaway database on port 55432 for the server tests
set -e
cd "$(dirname "$0")/../.."
[ -d node_modules ] || npm ci --no-audit --no-fund
for part in "$@"; do case $part in
  blender) bash tools/blender/install.sh ;;
  audio) bash tools/audio/install.sh ;;
  unity)
    export PATH=$HOME/.local/bin:$PATH
    V=$(sed -n 's/m_EditorVersion: //p' unity/ProjectSettings/ProjectVersion.txt)
    command -v unity >/dev/null || { curl -fsSL https://unity.com/install.sh -o /tmp/unity-install.sh && bash /tmp/unity-install.sh; }
    unity analytics opt-out || true
    unity install "$V" -m webgl --yes --accept-eula --set-default
    echo "Now run: unity auth login   (the owner opens the link and signs in)"
    echo "Then:    unity license activate --personal --accept-eula" ;;
  postgres)
    B=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)
    [ -n "$B" ] || { apt-get update -qq && apt-get install -y -qq postgresql; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1); }
    D=/var/lib/postgresql/arena-test
    cd /tmp
    [ -d $D ] || { runuser -u postgres -- "$B/initdb" -D $D -A trust >/dev/null; }
    runuser -u postgres -- "$B/pg_ctl" -D $D -o "-p 55432" -l $D.log -w start
    runuser -u postgres -- "$B/createdb" -p 55432 arena 2>/dev/null || true
    echo 'export TEST_DATABASE_URL="postgres://postgres@127.0.0.1:55432/arena?sslmode=disable"' ;;
  *) echo "unknown part: $part"; exit 1 ;;
esac; done
