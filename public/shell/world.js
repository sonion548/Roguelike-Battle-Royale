// Generates the match world with the server's own code and flattens it for C#.
import { generateWorld, PROP_DEFS } from '../../shared/worldgen.js';
import { WATER_LEVEL } from '../../shared/constants.js';
import { WORLD_INFO, PROP, CHEST, CAMP } from './layouts.js';

const PROP_TYPES = Object.keys(PROP_DEFS);

export class WorldView {
  constructor(mapId, seed) {
    this.world = generateWorld(mapId, seed);
  }

  info(out) {
    const w = this.world;
    out[WORLD_INFO.N] = w.n;
    out[WORLD_INFO.SIZE_M] = w.size;
    out[WORLD_INFO.CELL] = w.cell;
    out[WORLD_INFO.HALF] = w.half;
    out[WORLD_INFO.STORM_R] = w.stormRadius;
    out[WORLD_INFO.PROPS] = w.props.length;
    out[WORLD_INFO.CHESTS] = w.chests.length;
    out[WORLD_INFO.CAMPS] = w.camps.length;
    out[WORLD_INFO.WATER] = WATER_LEVEL;
  }

  // Names that only exist as text: prop types (index = PROP.TYPE) and points of interest.
  metaJson() {
    const w = this.world;
    return JSON.stringify({
      mapId: w.mapId,
      seed: w.seed,
      checksum: w.checksum(),
      props: PROP_TYPES.map((type) => ({ type, model: PROP_DEFS[type].model })),
      pois: w.pois.map((p) => ({ name: p.name, kind: p.kind, x: p.x, z: p.z, r: p.r })),
    });
  }

  copyHeights(out) {
    out.set(this.world.heights);
  }

  // One biome id per height sample.
  copyBiomes(out) {
    const w = this.world;
    for (let j = 0, k = 0; j < w.n; j++) {
      const z = -w.half + j * w.cell;
      for (let i = 0; i < w.n; i++, k++) out[k] = w.biomeAt(-w.half + i * w.cell, z);
    }
  }

  copyProps(out) {
    const props = this.world.props;
    for (let i = 0, o = 0; i < props.length; i++, o += PROP.STRIDE) {
      const p = props[i];
      out[o + PROP.TYPE] = PROP_TYPES.indexOf(p.type);
      out[o + PROP.X] = p.x;
      out[o + PROP.Y] = p.y;
      out[o + PROP.Z] = p.z;
      out[o + PROP.ROT] = p.rot;
      out[o + PROP.SCALE] = p.s;
    }
  }

  copyChests(out) {
    const chests = this.world.chests;
    for (let i = 0, o = 0; i < chests.length; i++, o += CHEST.STRIDE) {
      const c = chests[i];
      out[o + CHEST.ID] = c.id;
      out[o + CHEST.X] = c.x;
      out[o + CHEST.Y] = c.y;
      out[o + CHEST.Z] = c.z;
      out[o + CHEST.ROT] = c.rot;
      out[o + CHEST.TYPE] = c.type;
    }
  }

  copyCamps(out) {
    const camps = this.world.camps;
    for (let i = 0, o = 0; i < camps.length; i++, o += CAMP.STRIDE) {
      const c = camps[i];
      out[o + CAMP.ID] = c.id;
      out[o + CAMP.X] = c.x;
      out[o + CAMP.Z] = c.z;
      out[o + CAMP.R] = c.r;
      out[o + CAMP.TIER] = c.tier;
    }
  }
}
