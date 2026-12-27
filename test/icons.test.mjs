// Every upgrade and every item has its own icon, and every picture an icon uses exists (tools/icons/build.py writes the file).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ABILITIES, BEAST_IDS, CHARACTERS, COMING_IDS, ITEM_IDS } from '../shared/data/index.js';

const [, motifText, iconText] = readFileSync(new URL('../unity/Assets/Scripts/UI/UpgradeGlyphs.cs', import.meta.url), 'utf8').split('new Dictionary<string, string>\n');
const entries = (s) => new Map([...s.matchAll(/^ +\{ "([^"]+)", "([^"]+)" \},$/gm)].map((m) => [m[1], m[2]]));

test('all upgrades and items have an icon of their own', () => {
  const icons = entries(iconText), motifs = entries(motifText);
  const coming = new Set(COMING_IDS.flatMap((c) => CHARACTERS[c].abilities.flat().map((a) => a.id))); // (their icons are made with their models)
  const ids = Object.values(ABILITIES).filter((a) => !coming.has(a.id)).flatMap((a) => Object.entries(a.upgrades).flatMap(([tier, list]) => list.map((_, i) => `${a.id}:${tier}:${i}`)));
  assert.equal(ids.length, 96 * (Object.keys(CHARACTERS).length - COMING_IDS.length));
  ids.push(...ITEM_IDS, ...BEAST_IDS.map((b) => `beast_${b}`)); // (the beasts: his row in the HUD)
  assert.deepEqual([...icons.keys()].sort(), ids.sort());
  assert.equal(new Set([...icons].filter(([k]) => !k.startsWith('beast_')).map(([, v]) => v)).size, ids.length - BEAST_IDS.length, 'no two are the same');
  for (const [id, text] of icons) {
    for (const part of text.split('|')) {
      assert.match(part, /^\S+( -?[\d.]+){4}$/, id);
      assert.ok(motifs.has(part.split(' ')[0]), `${id}: ${part}`);
    }
  }
  for (const [name, text] of motifs) for (const layer of text.split('|')) assert.match(layer, /^[0-9a-f]{6} (-?\d+ -?\d+( -?\d+ -?\d+){2,}Z?)+$/, name);
});
