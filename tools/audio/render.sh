#!/usr/bin/env bash
# Renders every sound effect of the client with Earshot (tools/audio/install.sh installs it).
#
#   tools/audio/render.sh              all sounds
#   tools/audio/render.sh Step Shoot   only these
#
# Output: unity/Assets/Audio/<Sfx>_<take>.ogg. <Sfx> is a name from the enum in
# unity/Assets/Scripts/Audio/SoundBank.cs; the client picks a random take each time.
# Fields: sound = a design from `earshot sounds`, recipe = layers of several designs, n = takes,
# lufs = loudness. One-shots share one loudness, so the mix is made in one place: AudioDirector.cs.
set -euo pipefail
cd "$(dirname "$0")/../.."
EARSHOT=tools/audio/.venv/bin/earshot
OUT=${OUT:-unity/Assets/Audio}
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

cat > "$WORK/all.json" <<'JSON'
{"sounds": [
  {"name": "Swing", "sound": "whoosh/blade", "n": 4},
  {"name": "Shoot", "sound": "bow/shot", "n": 4},
  {"name": "Fire", "sound": "fire/whoosh", "n": 3, "dur": 1.1},
  {"name": "Frost", "n": 3, "recipe": {"name": "frost", "says": "ice snapping", "layers": [
    {"sound": "ice/crack"}, {"sound": "whoosh/soft", "gain": -8}]}},
  {"name": "Water", "sound": "splash/small", "n": 4},
  {"name": "Shadow", "n": 2, "recipe": {"name": "shadow", "says": "a breath sucked in and thrown out", "layers": [
    {"sound": "whoosh/long", "pitch": 3, "cut": [0.4, 1.3], "decay": 0.35},
    {"sound": "sigh/person", "pitch": -9, "lowpass": 1800, "gain": -5, "cut": [0, 0.9]}]}},
  {"name": "Zap", "n": 3, "recipe": {"name": "zap", "says": "a short electric snap", "layers": [
    {"sound": "slapstick/crack", "pitch": 3}, {"sound": "water/sizzle", "highpass": 1500, "gain": -7, "cut": [0, 0.4], "decay": 0.16},
    {"sound": "fly/buzz", "pitch": -8, "cut": [0, 0.35], "decay": 0.15, "gain": -5}]}},
  {"name": "Beam", "n": 2, "recipe": {"name": "beam", "says": "a hot hum", "layers": [
    {"sound": "fly/buzz", "pitch": -10, "cut": [0, 0.5], "decay": 0.3}, {"sound": "water/sizzle", "gain": -6, "cut": [0, 0.5], "decay": 0.25}]}},
  {"name": "Explode", "sound": "explosion/near", "n": 4},
  {"name": "Slam", "n": 3, "recipe": {"name": "slam", "says": "something huge hitting the ground", "layers": [
    {"sound": "heavy_drop/floor", "pitch": -4}, {"sound": "break/rock", "gain": -7, "pitch": -3, "cut": [0, 0.7]}]}},
  {"name": "Impact", "sound": "punch/body", "n": 4},
  {"name": "Dash", "sound": "whoosh/fast", "n": 3},
  {"name": "Blink", "n": 2, "recipe": {"name": "blink", "says": "air closing behind someone", "layers": [
    {"sound": "whoosh/fast", "reverse": true, "gain": -2}, {"sound": "cork/bottle", "at": 0.26, "pitch": -5}]}},
  {"name": "Buff", "sound": "power_up/synth", "voice": "harp", "n": 1},
  {"name": "Heal", "sound": "heal/glow", "n": 1},
  {"name": "Deploy", "n": 3, "recipe": {"name": "deploy", "says": "a machine locked into place", "layers": [
    {"sound": "lock/latch", "pitch": -4}, {"sound": "metal/drop", "pitch": -3, "gain": -9, "at": 0.08}]}},
  {"name": "Revive", "sound": "heal/chime", "n": 1},
  {"name": "Block", "sound": "hit/metal", "n": 3},
  {"name": "LevelUp", "want": "level up on a harp", "n": 1},
  {"name": "Kill", "n": 2, "recipe": {"name": "kill", "says": "a heavy final hit", "layers": [
    {"sound": "punch/body", "pitch": -4}, {"sound": "kick/deep", "gain": -4}]}},
  {"name": "Hurt", "n": 4, "recipe": {"name": "hurt", "says": "a dull hit on the own body", "layers": [
    {"sound": "punch/body", "pitch": -5, "lowpass": 2500}]}},
  {"name": "HitMark", "sound": "tick/key", "n": 4},
  {"name": "CritMark", "n": 2, "recipe": {"name": "crit", "says": "a sharper tick with a ring", "layers": [
    {"sound": "tick/key"}, {"sound": "glass/tap", "pitch": 2, "gain": -5}]}},
  {"name": "MonsterDie", "n": 3, "recipe": {"name": "monster_die", "says": "a creature giving up", "layers": [
    {"sound": "pig/oink", "pitch": -10}, {"sound": "land/dirt", "at": 0.25, "gain": -4}]}},
  {"name": "Growl", "n": 3, "recipe": {"name": "growl", "says": "a short low growl", "layers": [
    {"sound": "lion/roar", "pitch": -3, "cut": [0, 0.9], "decay": 0.5, "lowpass": 4000}]}},
  {"name": "Whistle", "sound": "whistle/person", "n": 3},
  {"name": "HawkCry", "n": 3, "recipe": {"name": "hawk_cry", "says": "a bird of prey cries once, high and falling", "layers": [
    {"sound": "cat/hiss", "pitch": 7, "highpass": 1800, "gain": -9, "cut": [0, 0.5], "decay": 0.3}, {"sound": "elephant/trumpet", "pitch": 12, "cut": [0, 0.8], "decay": 0.45}]}},
  {"name": "Bark", "sound": "dog/bark", "n": 4},
  {"name": "Snarl", "n": 4, "recipe": {"name": "snarl", "says": "a large animal snaps", "layers": [
    {"sound": "bear/growl", "pitch": 1, "cut": [0, 0.7], "decay": 0.35}, {"sound": "dog/bark", "pitch": -7, "gain": -5}]}},
  {"name": "Hooves", "n": 2, "recipe": {"name": "hooves", "says": "a herd runs past over earth", "layers": [
    {"sound": "horse/trot", "pitch": -4, "cut": [0, 2.0], "decay": 1.4}, {"sound": "horse/trot", "pitch": -7, "at": 0.11, "gain": -2, "cut": [0.2, 2.0], "decay": 1.3}, {"sound": "cow/moo", "pitch": -3, "at": 0.3, "gain": -16, "cut": [0, 1.0], "decay": 0.5}]}},
  {"name": "TrueForm", "n": 2, "recipe": {"name": "true_form", "says": "an animal becomes something larger and roars", "layers": [
    {"sound": "whoosh/long", "pitch": -4, "gain": -6, "cut": [0.2, 1.2], "decay": 0.6}, {"sound": "lion/roar", "pitch": -5, "at": 0.12, "cut": [0, 1.9], "decay": 1.2}, {"sound": "fire/whoosh", "pitch": -5, "at": 0.1, "gain": -9}]}},
  {"name": "ChestOpen", "sound": "chest/open", "n": 2},
  {"name": "Gold", "sound": "coin/cup", "n": 4},
  {"name": "Item", "want": "an item pickup on a marimba", "n": 1},
  {"name": "Jump", "n": 3, "recipe": {"name": "jump", "says": "clothes pulled along", "layers": [
    {"sound": "cloth/rustle", "cut": [0.18, 0.5], "decay": 0.2}, {"sound": "step/grass", "gain": -6}]}},
  {"name": "Land", "sound": "land/dirt", "n": 3},
  {"name": "Step", "sound": "step/grass", "n": 4},
  {"name": "StepSand", "sound": "step/gravel", "n": 4},
  {"name": "StepSnow", "sound": "step/snow", "n": 4},
  {"name": "StepStone", "sound": "step/stone", "n": 4},
  {"name": "UiMove", "sound": "hover/fingertip", "n": 2},
  {"name": "UiClick", "sound": "switch/panel", "n": 3},
  {"name": "UiBack", "sound": "book/shut", "n": 2},
  {"name": "UiDeny", "sound": "error/knock", "n": 1},
  {"name": "CardOffer", "sound": "next/page", "n": 2},
  {"name": "CardPick", "n": 2, "recipe": {"name": "stamp", "says": "a card stamped", "layers": [
    {"sound": "stapler/desk"}, {"sound": "thump/door", "gain": -3}]}},
  {"name": "StormWarning", "sound": "thunder/clap", "n": 1, "dur": 5},
  {"name": "CardThrow", "n": 4, "recipe": {"name": "cardthrow", "says": "a playing card flicked away", "layers": [
    {"sound": "next/page", "pitch": 4, "cut": [0.12, 0.4], "decay": 0.12}, {"sound": "whoosh/fast", "pitch": 5, "gain": -9, "at": 0.03}]}},
  {"name": "Shuffle", "n": 3, "recipe": {"name": "shuffle", "says": "a deck riffled and squared", "layers": [
    {"sound": "next/page", "pitch": 5, "cut": [0.12, 0.3], "decay": 0.08}, {"sound": "next/page", "pitch": 6, "cut": [0.12, 0.3], "decay": 0.08, "at": 0.07},
    {"sound": "next/page", "pitch": 5, "cut": [0.12, 0.3], "decay": 0.08, "at": 0.14}, {"sound": "next/page", "pitch": 7, "cut": [0.12, 0.3], "decay": 0.08, "at": 0.2},
    {"sound": "next/page", "pitch": 6, "cut": [0.12, 0.3], "decay": 0.08, "at": 0.26}, {"sound": "tap/fingertip", "at": 0.42, "gain": -3}]}},
  {"name": "Dice", "sound": "dice/throw", "n": 4},
  {"name": "Coin", "n": 3, "recipe": {"name": "coinflip", "says": "a coin flipped off a thumb", "layers": [
    {"sound": "tick/metal", "pitch": 3}, {"sound": "tick/metal", "pitch": 7, "gain": -6, "at": 0.09}, {"sound": "tick/metal", "pitch": 7, "gain": -10, "at": 0.17}]}},
  {"name": "Reel", "n": 3, "recipe": {"name": "reel", "says": "a slot machine reel locking in", "layers": [
    {"sound": "lock/latch"}, {"sound": "tick/metal", "gain": -8, "at": 0.03}]}},
  {"name": "Jackpot", "n": 1, "recipe": {"name": "jackpot", "says": "a till ringing while coins pour out", "layers": [
    {"sound": "cash_register/open", "cut": [0, 1.5], "decay": 0.9}, {"sound": "coins/floor", "at": 0.25, "gain": -3}, {"sound": "coins/floor", "at": 0.6, "gain": -6, "pitch": 2}]}},
  {"name": "Bust", "n": 2, "recipe": {"name": "bust", "says": "two falling notes and a dull thud", "layers": [
    {"sound": "error/fall", "pitch": -5}, {"sound": "thump/door", "at": 0.18, "gain": -2}]}},
  {"name": "Countdown", "sound": "tom/high", "n": 1},
  {"name": "Fight", "sound": "tom/floor", "n": 1},
  {"name": "Victory", "sound": "win/fanfare", "voice": "marimba", "n": 1},
  {"name": "Defeat", "sound": "lose/descend", "voice": "felt_piano", "n": 1},
  {"name": "WindLoop", "sound": "wind/trees", "dur": 12, "loop": true, "lufs": -24},
  {"name": "StormLoop", "sound": "wind/gale", "dur": 12, "loop": true, "lufs": -24}
]}
JSON

# Keeps the asked-for names, gives every one-shot the same loudness, and turns "n" takes of a recipe
# into n entries, because Earshot takes a recipe one seed at a time.
python3 -I - "$WORK/all.json" "$WORK/spec.json" "$@" <<'PY'
import json, sys
source, target, *only = sys.argv[1:]
sounds = []
for s in json.load(open(source))["sounds"]:
    if only and s["name"] not in only:
        continue
    s.setdefault("lufs", -18)
    takes = s.pop("n", 1)
    for take in range(takes):
        sounds.append({**s, "name": f"{s['name']}_{take + 1}", "seed": take})
json.dump({"sounds": sounds}, open(target, "w"))
PY

mkdir -p "$OUT"
"$EARSHOT" make --spec "$WORK/spec.json" -o "$WORK/out" --format wav
# Mono and small: 3D sounds have no use for a second channel.
for f in "$WORK"/out/*.wav; do
  ffmpeg -loglevel error -y -i "$f" -ac 1 -ar 44100 -c:a libvorbis -q:a 4 "$OUT/$(basename "${f%.wav}").ogg"
done
du -ch "$OUT"/*.ogg | tail -1
