// The server's movement check with the real browser motor: honest players keep their place, a stun cannot be ignored.
import test from 'node:test';
import assert from 'node:assert/strict';
import { combat, land, make, walker } from './net.mjs';

const aim = (S, x, z) => {
  const l = Math.hypot(x, z) || 1;
  S.ctl[0] = x / l;
  S.ctl[1] = z / l;
};

test('pushed off a pillar they were running into', () => {
  const S = make({ mode: 'duel', delay: 40, fps: 60, rs: 5, seed: 17 });
  land(S);
  const { m, p } = S;
  const pillars = m.world.props.filter((q) => q.type === 'pillar');
  for (let k = 0; k < 24; k++) {
    const q = pillars[k % pillars.length];
    const a = S.r() * 6.28;
    p.hp = p.maxHp;
    S.ctl[0] = S.ctl[1] = 0;
    const [x, z] = [q.x + Math.sin(a) * 3.5, q.z + Math.cos(a) * 3.5];
    m.teleport(p, x, m.world.groundAt(x, z, 50) + 0.05, z);
    S.run(1300);
    aim(S, q.x - p.x, q.z - p.z);
    S.run(500);
    combat.knock(m, p, p.x + S.ctl[0], p.z + S.ctl[1], 16, 0);
    S.run(900);
  }
  assert.equal(S.rej.length, 0);
});

test('a push and a stun in the same tick', () => {
  const S = make({ delay: 25, fps: 60, rs: 32 });
  land(S);
  S.frame = walker(S);
  let next = 0;
  let n = 0;
  S.tick = () => {
    S.p.hp = S.p.maxHp;
    if (S.m.time < next) return;
    next = S.m.time + 5.2;
    n++;
    const a = S.r() * 6.28;
    combat.knock(S.m, S.p, S.p.x + Math.cos(a), S.p.z + Math.sin(a), 12, 0);
    combat.applyStatus(S.m, S.p, 'stun', 0.8, -1, S.m.players[1]);
  };
  S.run(300000);
  assert.ok(S.rej.length <= n * 0.08, `${S.rej.length} corrections in ${n}`);
});

test('whoever never answers a stun stops all the same', () => {
  const S = make({ delay: 30, fps: 60, rs: 3 });
  land(S);
  const { m, p, motor } = S;
  const onMove = motor.onMove.bind(motor);
  motor.onMove = (msg) => (msg.kind === 'root' ? 0 : onMove(msg));
  const snap = motor.onSnapshot.bind(motor);
  motor.onSnapshot = (s) => {
    snap(s);
    motor.inp.canMove = true;
    motor.inp.speed = 10.3;
  };
  let sum = 0;
  for (let k = 0; k < 20; k++) {
    p.hp = p.maxHp;
    p.ccCount = 0;
    p.ccTime = -99;
    S.ctl[0] = S.ctl[1] = 0;
    m.teleport(p, 10, m.world.groundAt(10, 10, 90) + 0.05, 10);
    S.run(1000);
    aim(S, Math.cos(k), Math.sin(k));
    S.run(500);
    const [x, z] = [p.x, p.z];
    combat.applyStatus(m, p, 'stun', 0.7, -1, m.players[1]);
    S.run(700);
    sum += Math.hypot(p.x - x, p.z - z);
  }
  assert.ok(sum / 20 < 4.5, `${(sum / 20).toFixed(1)} m`); // an honest player slides 1.3 m; before this check it was 7.2
});
