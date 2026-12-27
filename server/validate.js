// Checks every client message (shared/protocol.js) and copies out only the known fields, so nothing a
// client invents can reach the simulation.
import { BTN, MODES } from '../shared/constants.js';

const ALL_BUTTONS = Object.values(BTN).reduce((a, b) => a | b, 0);
const num = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const str = (v, max) => typeof v === 'string' && v.length <= max;
const ID = /^[\w-]{1,48}$/;
const id = (v) => typeof v === 'string' && ID.test(v);
// Offer and move ids are whatever the match handed out: a small integer or a short string.
const ref = (v) => int(v, 0, Number.MAX_SAFE_INTEGER) || id(v);

const INPUT = [
  ['x', 1e5], ['y', 1e5], ['z', 1e5], ['vx', 1e4], ['vy', 1e4], ['vz', 1e4], ['yaw', 1e4], ['pitch', 1e4],
  ['ax', 1e5], ['ay', 1e5], ['az', 1e5],
];

const CHECKS = {
  hello: (m) => int(m.v, 0, 1e6) && str(m.token, 200) && { v: m.v, token: m.token },
  queue: (m) => {
    const loadout = m.loadout ?? [];
    const party = m.party ?? '';
    return typeof m.mode === 'string' && Object.hasOwn(MODES, m.mode) && id(m.charId)
      && Array.isArray(loadout) && loadout.length <= 4 && loadout.every(id) && str(party, 12)
      && { mode: m.mode, charId: m.charId, loadout: [...loadout], party: party.trim().toUpperCase() };
  },
  unqueue: () => ({}),
  party: (m) => ['create', 'join', 'leave', 'kick'].includes(m.op) && str(m.code ?? '', 12) && int(m.member ?? 0, 0, 1e9)
    && (m.op !== 'kick' || m.member > 0) && { op: m.op, code: (m.code ?? '').trim().toUpperCase(), member: m.member ?? 0 },
  input: (m) => {
    if (!int(m.seq, 0, Number.MAX_SAFE_INTEGER) || !int(m.btn, 0, ALL_BUTTONS)) return null;
    const out = { seq: m.seq, btn: m.btn };
    for (const [k, lim] of INPUT) {
      if (!num(m[k], lim)) return null;
      out[k] = m[k];
    }
    return out;
  },
  moveAck: (m) => ref(m.id) && { id: m.id },
  pick: (m) => ref(m.offerId) && int(m.index, 0, 2) && int(m.over ?? 0, 0, 2) && { offerId: m.offerId, index: m.index, over: m.over ?? 0 },
  ping: (m) => num(m.c, Number.MAX_SAFE_INTEGER) && { c: m.c },
  spectate: (m) => (m.dir === 1 || m.dir === -1) && { dir: m.dir },
  light: (m) => int(m.i, 0, 63) && typeof m.stay === 'boolean' && { i: m.i, stay: m.stay },
  leave: () => ({}),
};

// -> a clean message object, or null
export function parseMessage(data, isBinary) {
  if (isBinary) return null;
  let m;
  try {
    m = JSON.parse(data.toString('utf8'));
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string' || !Object.hasOwn(CHECKS, m.t)) return null;
  const clean = CHECKS[m.t](m);
  return clean ? { t: m.t, ...clean } : null;
}
