// Expensive work done early, so that the first seconds of a match do not stutter on a small CPU.
import { randomInt } from 'node:crypto';
import { MODES } from '../shared/constants.js';
import { generateWorld } from '../shared/worldgen.js';

const BR_MAP = MODES.solo.map;
const newSeed = () => randomInt(1, 2 ** 31 - 1);
const pause = () => new Promise((r) => setImmediate(r));

// Plays a throwaway match before the server takes players. JavaScript code runs several times slower until
// the engine has seen it work for a while; without this, that happens during the first real match.
export async function warmUp({ Match, catalog, log, ms }) {
  if (!(ms > 0)) return;
  const t0 = performance.now();
  const left = () => ms - (performance.now() - t0);
  let ticks = 0;
  const play = async (mode, count, limit) => {
    const n = MODES[mode].players;
    const players = Array.from({ length: n }, (_, i) => {
      const charId = catalog.charIds[i % catalog.charIds.length];
      const human = i < Math.min(3, n);
      return { id: i + 1, name: `warm-up ${i}`, human, charId, loadout: catalog.randomLoadout(charId), mastery: false, team: Math.floor(i / MODES[mode].teamSize) };
    });
    const match = new Match({
      id: `warm-up-${mode}`, mode, seed: newSeed(), players, onPlayerDone() {}, onEnd() {},
      send: (pid, msg) => {
        JSON.stringify(msg);
        if (msg.t === 'offer') match.handle(pid, { t: 'pick', offerId: msg.offerId, index: 0 });
      },
    });
    match.start();
    for (let i = 0; i < count && !match.over && left() > limit; i++, ticks++) {
      match.tick();
      if (i % 5 === 4) await pause(); // lets the engine install what it has optimised, and signals arrive
    }
  };
  try {
    await play('duel', 200, ms * 0.9);
    await play('solo', 800, 0);
    log.info('warmed up', { ticks, ms: Math.round(performance.now() - t0) });
  } catch (err) {
    log.warn('warm-up failed; the first match may stutter', { err });
  }
}

// Keeps battle royale maps ready. Making one takes a noticeable moment and cannot be split, so it is done
// while no match is running, or, when all are used up, while players are still waiting in the queue.
// A map is found again by its seed in the cache of generateWorld; a Match that accepts `world` gets it directly.
export class WorldStock {
  constructor({ size, delayMs, log }) {
    Object.assign(this, { size, delayMs, log });
    this.ready = []; // {seed, world}
    this.timer = null;
  }

  make() {
    const seed = newSeed();
    const t0 = performance.now();
    this.ready.push({ seed, world: generateWorld(BR_MAP, seed, true) });
    this.log.info('map prepared', { ready: this.ready.length, ms: Math.round(performance.now() - t0) });
  }

  // For a new match. Duel arenas are tiny and made on the spot.
  take(map) {
    return (map === BR_MAP && this.ready.shift()) || { seed: newSeed(), world: undefined };
  }

  // Players started to queue: they need one in any case.
  need() {
    if (this.size > 0 && !this.ready.length) this.make();
  }

  // One map at a time, with pauses, as long as idle() says that nobody is playing.
  refill(idle) {
    if (this.timer || this.ready.length >= this.size) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!idle()) return; // asked again when the last match ends
      this.make();
      this.refill(idle);
    }, this.delayMs);
    this.timer.unref();
  }

  stop() {
    clearTimeout(this.timer);
    this.size = 0;
  }
}
