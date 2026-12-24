// Local player prediction. Runs shared/movement.js at frame rate, sends input 20 times a second and
// applies (and acknowledges) the forced moves the server sends.
import { makeMoveState, startDash, addImpulse, stepMove } from '../../shared/movement.js';
import { DT, PLAYER_RADIUS, PLAYER_HEIGHT } from '../../shared/constants.js';
import { SNAP, SNAP_STRIDE } from '../../shared/protocol.js';
import { CONTROL, MOTOR } from './layouts.js';

const MAX_STEP = 1 / 30; // longer frames are split so a slow frame cannot tunnel through a wall
const MAX_FRAME = 0.25;
const DRIFT_LIMIT = 14; // metres away from the server's position...
const DRIFT_SNAPS = 20; // ...for this many snapshots in a row before giving in

const round = (v) => Math.round(v * 1000) / 1000;

export class Motor {
  // send(msg) writes to the server.
  constructor(send) {
    this.send = send;
    this.seq = 0; // never restarts: after a reconnect the server still knows the old numbers
    this.inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, jumpEdge: false, extraJumps: 0, jumpMul: 1 };
    this.reset();
  }

  reset() {
    this.world = null;
    this.you = 0;
    this.state = makeMoveState(0, 0, 0);
    this.state.radius = PLAYER_RADIUS;
    this.state.height = PLAYER_HEIGHT;
    this.ready = false;
    this.alive = true;
    this.rootT = 0;
    this.warped = false;
    this.sinceSend = 0;
    this.btn = 0;
    this.drift = 0;
    this.pending = [];
  }

  begin(world, you) {
    const pending = this.pending;
    this.reset();
    this.world = world;
    this.you = you;
    this.pending = pending;
  }

  place(x, y, z) {
    const s = this.state;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = s.vy = s.vz = 0;
    s.dashT = 0;
    s.dashFly = false;
    s.grounded = false;
    this.warped = true;
    this.drift = 0;
  }

  // Server state: movement stats, first placement, and a last-resort position correction.
  onSnapshot(snap) {
    const me = snap.me;
    if (me) {
      this.alive = !!me.alive;
      this.inp.speed = me.speed || 0;
      this.inp.canMove = !!me.canMove;
      this.inp.extraJumps = me.extraJumps || 0;
      this.inp.jumpMul = me.jumpMul || 1;
    }
    const e = snap.ents;
    for (let i = 0; i < e.length; i += SNAP_STRIDE) {
      if (e[i + SNAP.ID] !== this.you) continue;
      this._onOwnEntity(e[i + SNAP.X], e[i + SNAP.Y], e[i + SNAP.Z]);
      return;
    }
  }

  _onOwnEntity(x, y, z) {
    if (!this.ready) {
      this.place(x, y, z);
      this.ready = true;
      for (const m of this.pending.splice(0)) this.onMove(m);
      return;
    }
    const s = this.state;
    const d2 = (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2;
    this.drift = d2 > DRIFT_LIMIT * DRIFT_LIMIT ? this.drift + 1 : 0;
    if (this.drift >= DRIFT_SNAPS) this.place(x, y, z);
  }

  onMove(m) {
    if (!this.ready && m.kind !== 'teleport') {
      this.pending.push(m);
      return;
    }
    const s = this.state;
    if (m.kind === 'dash') startDash(s, m.x, m.y, m.z, m.dur, m.fly);
    else if (m.kind === 'impulse') addImpulse(s, m.x, m.y, m.z);
    else if (m.kind === 'root') this.rootT = m.dur;
    else if (m.kind === 'teleport') {
      this.place(m.x, m.y, m.z);
      this.ready = true;
    }
    this.send({ t: 'moveAck', id: m.id });
  }

  step(dt, control, out) {
    if (this.world && this.ready) {
      const frame = Math.min(dt, MAX_FRAME);
      if (this.alive) this._simulate(frame, control);
      this._sendInput(frame, control);
    }
    this._write(out);
  }

  _simulate(frame, c) {
    const inp = this.inp;
    const active = c[CONTROL.ACTIVE] > 0;
    const allowed = inp.canMove;
    this.rootT = Math.max(0, this.rootT - frame);
    inp.mx = active ? c[CONTROL.MX] : 0;
    inp.mz = active ? c[CONTROL.MZ] : 0;
    inp.jump = active && c[CONTROL.JUMP] > 0;
    inp.jumpEdge = active && c[CONTROL.JUMP_EDGE] > 0;
    inp.canMove = allowed && this.rootT <= 0;
    const steps = Math.max(1, Math.ceil(frame / MAX_STEP));
    for (let i = 0; i < steps; i++) {
      stepMove(this.state, inp, frame / steps, this.world);
      inp.jumpEdge = false; // one press is one jump, however many sub-steps the frame has
    }
    inp.canMove = allowed;
  }

  _sendInput(frame, c) {
    this.btn |= c[CONTROL.BTN]; // keep taps that begin and end between two sends
    this.sinceSend += frame;
    if (this.sinceSend < DT) return;
    this.sinceSend = this.sinceSend > 2 * DT ? 0 : this.sinceSend - DT;
    const s = this.state;
    this.send({
      t: 'input', seq: ++this.seq,
      x: round(s.x), y: round(s.y), z: round(s.z), vx: round(s.vx), vy: round(s.vy), vz: round(s.vz),
      yaw: round(c[CONTROL.YAW]), pitch: round(c[CONTROL.PITCH]),
      btn: c[CONTROL.ACTIVE] > 0 ? this.btn : 0,
      ax: round(c[CONTROL.AX]), ay: round(c[CONTROL.AY]), az: round(c[CONTROL.AZ]),
    });
    this.btn = 0;
  }

  _write(out) {
    const s = this.state;
    out[MOTOR.X] = s.x;
    out[MOTOR.Y] = s.y;
    out[MOTOR.Z] = s.z;
    out[MOTOR.VX] = s.vx;
    out[MOTOR.VY] = s.vy;
    out[MOTOR.VZ] = s.vz;
    out[MOTOR.GROUNDED] = s.grounded ? 1 : 0;
    out[MOTOR.SWIM] = s.swim ? 1 : 0;
    out[MOTOR.DASH] = Math.max(0, s.dashT);
    out[MOTOR.READY] = this.ready ? 1 : 0;
    out[MOTOR.ROOTED] = this.rootT;
    out[MOTOR.WARP] = this.warped ? 1 : 0;
    this.warped = false;
  }
}
