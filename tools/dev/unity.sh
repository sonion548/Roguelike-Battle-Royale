#!/bin/bash
# Runs the Unity Editor once without a window. Only one Editor can use the project at a time.
#   tools/dev/unity.sh Fast    quick browser build for testing
#   tools/dev/unity.sh Run     full browser build into public/unity (this is the one to commit)
#   tools/dev/unity.sh Setup   scenes, prefabs and catalogues again
# The log is $LOG (default /tmp/unity.log) and ends with "exit <code>".
cd "$(dirname "$0")/../.." || exit 1
V=$(sed -n 's/m_EditorVersion: //p' unity/ProjectSettings/ProjectVersion.txt); LOG=${LOG:-/tmp/unity.log}; rm -f "$LOG"
"${UNITY:-$HOME/Unity/Hub/Editor/$V/Editor/Unity}" -batchmode -nographics -quit -buildTarget WebGL -projectPath "$PWD/unity" -logFile "$LOG" -executeMethod "BuildClient.${1:-Fast}"
c=$?; echo "exit $c" >> "$LOG"; grep -E "error CS|Error building|Build Finished|BuildFailed" "$LOG" | sort -u | head -20; exit $c
