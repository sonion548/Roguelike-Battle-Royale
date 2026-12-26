export const BOT_NAMES = `Ash Basil Birch Bramble Briar Cobalt Comet Copper Coral Crow Dart Dusk Echo Elm Ember Fable Falcon Fern
Finch Flint Fog Frost Gale Garnet Ghost Glade Grove Hail Hawk Hazel Heron Indigo Iris Ivy Jade Jasper Jinx Juniper Kestrel
Kite Lark Lichen Lotus Lynx Maple Marsh Mica Midge Mint Mist Moss Moth Nettle Nova Oak Obi Onyx Opal Orca Otter Pepper Pike
Pine Pip Pixel Plum Quill Quartz Rain Raven Reed Ridge Rook Rowan Rust Sable Sage Scout Shale Sleet Slate Sorrel Spark
Sparrow Spruce Storm Swift Tansy Teal Thistle Thorn Topaz Tundra Umber Vale Vesper Wasp Willow Wren Yarrow Yew Zephyr Zinc`
  .split(/\s+/);

// `n` different names that no human in the match is using.
export function pickBotNames(n, taken) {
  const used = new Set(taken.map((s) => s.toLowerCase()));
  const pool = BOT_NAMES.filter((b) => !used.has(b.toLowerCase()));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return Array.from({ length: n }, (_, i) => pool[i % pool.length] + (i >= pool.length ? Math.floor(i / pool.length) + 1 : ''));
}
