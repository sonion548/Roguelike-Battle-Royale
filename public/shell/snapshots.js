// Queue of server snapshots, copied into flat buffers when C# asks for them.
import { SNAP, SNAP_STRIDE } from '../../shared/protocol.js';
import { HEADER, ME, EVENT, EVENT_KINDS } from './layouts.js';

const KIND_CODE = new Map(EVENT_KINDS.map((k, i) => [k, i]));
const MAX_QUEUED = 30; // 1.5 s; more than this means the tab was hidden

// Event strings repeat a lot (effect ids, item ids), so C# reads each distinct one only once.
export class StringTable {
  constructor() {
    this.ids = new Map([['', 0]]);
    this.list = [''];
  }
  id(s) {
    const key = s || '';
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.list.length;
      this.ids.set(key, id);
      this.list.push(key);
    }
    return id;
  }
  get(id) {
    return this.list[id] ?? '';
  }
}

export class SnapshotQueue {
  constructor(strings) {
    this.strings = strings;
    this.queue = [];
    this.skipped = 0;
    this.buildKey = '';
  }

  clear() {
    this.queue.length = 0;
    this.skipped = 0;
    this.buildKey = '';
  }

  push(snap) {
    this.queue.push(snap);
    if (this.queue.length > MAX_QUEUED) this._dropOldest();
  }

  // One-off effects in old snapshots are worthless, but the last state of an entity and its removal
  // must survive: the server may leave out what did not change.
  _dropOldest() {
    const old = this.queue.shift();
    this.skipped++;
    const next = this.queue[0];
    const known = new Set(next.gone || []);
    const present = rowIds(next.ents);
    const removed = (old.gone || []).filter((id) => !present.has(id));
    for (const id of present) known.add(id);
    const kept = [];
    for (let i = 0; i < old.ents.length; i += SNAP_STRIDE) {
      if (!known.has(old.ents[i + SNAP.ID])) kept.push(...old.ents.slice(i, i + SNAP_STRIDE));
    }
    if (kept.length) next.ents = next.ents.concat(kept);
    if (removed.length) next.gone = [...new Set([...(next.gone || []), ...removed])];
  }

  // Item and upgrade lists change rarely, so they travel as a JSON message only when they differ.
  buildMessage(me) {
    if (!me || !me.items) return null;
    const msg = { t: '_build', items: me.items, itemCount: me.itemCount || [], upgrades: me.upgrades || [] };
    const key = JSON.stringify(msg);
    if (key === this.buildKey) return null;
    this.buildKey = key;
    return msg;
  }

  // Copies the oldest queued snapshot. Returns false when there is none.
  next(header, ents, gone, events, me) {
    const s = this.queue.shift();
    if (!s) return false;
    const entCount = Math.min((s.ents.length / SNAP_STRIDE) | 0, (ents.length / SNAP_STRIDE) | 0);
    const rows = entCount * SNAP_STRIDE;
    for (let i = 0; i < rows; i++) ents[i] = s.ents[i];
    const g = s.gone || [];
    const goneCount = Math.min(g.length, gone.length);
    for (let i = 0; i < goneCount; i++) gone[i] = g[i];
    const ev = s.ev || [];
    const evCount = Math.min(ev.length, (events.length / EVENT.STRIDE) | 0);
    for (let i = 0; i < evCount; i++) this._event(ev[i], events, i * EVENT.STRIDE);

    header[HEADER.TICK] = s.tick;
    header[HEADER.ACK] = s.ack || 0;
    header[HEADER.ENTS] = entCount;
    header[HEADER.GONE] = goneCount;
    header[HEADER.EVENTS] = evCount;
    header[HEADER.HAS_ME] = s.me ? 1 : 0;
    header[HEADER.SKIPPED] = this.skipped;
    this.skipped = 0;
    if (s.me) writeMe(s.me, me);
    return true;
  }

  _event(e, out, o) {
    out[o + EVENT.KIND] = KIND_CODE.get(e.k) || 0;
    out[o + EVENT.A] = e.a;
    out[o + EVENT.B] = e.b;
    out[o + EVENT.X] = e.x;
    out[o + EVENT.Y] = e.y;
    out[o + EVENT.Z] = e.z;
    out[o + EVENT.X2] = e.x2;
    out[o + EVENT.Y2] = e.y2;
    out[o + EVENT.Z2] = e.z2;
    out[o + EVENT.V] = e.v;
    out[o + EVENT.S] = this.strings.id(e.s);
  }
}

function rowIds(ents) {
  const ids = new Set();
  for (let i = 0; i < ents.length; i += SNAP_STRIDE) ids.add(ents[i + SNAP.ID]);
  return ids;
}

function writeMe(me, out) {
  out[ME.HP] = me.hp;
  out[ME.MAX_HP] = me.maxHp;
  out[ME.BARRIER] = me.barrier || 0;
  out[ME.GOLD] = me.gold || 0;
  out[ME.LEVEL] = me.level || 1;
  out[ME.XP] = me.xp || 0;
  out[ME.XP_NEXT] = me.xpNext || 0;
  out[ME.ALIVE] = me.alive ? 1 : 0;
  out[ME.KILLS] = me.kills || 0;
  for (let i = 0; i < 4; i++) {
    out[ME.CD + i] = me.cd?.[i] || 0;
    out[ME.CD_MAX + i] = me.cdMax?.[i] || 0;
    out[ME.CHARGES + i] = me.charges?.[i] || 0;
  }
  out[ME.SPEED] = me.speed || 0;
  out[ME.JUMP_MUL] = me.jumpMul || 1;
  out[ME.EXTRA_JUMPS] = me.extraJumps || 0;
  out[ME.CAN_MOVE] = me.canMove ? 1 : 0;
  out[ME.VIEW] = me.view || 0;
  out[ME.REVIVE] = me.revive || 0;
  out[ME.LEFT] = me.left || 0;
  out[ME.TEAMS] = me.teams || 0;
  out[ME.OPEN] = me.open || 0;
}
