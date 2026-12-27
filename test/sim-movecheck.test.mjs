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

test('nobody is locked inside a tent by a correction', () => {
  const S = make({ mode: 'solo', seed: 17, rs: 3, delay: 40, jitter: 8 });
  land(S);
  const { m, p, ctl } = S;
  const tents = m.world.colliders.filter((c) => c.circle && !c.stand && c.r > 1 && c.top < m.world.heightAt(c.x, c.z) + 6).slice(0, 6);
  assert.ok(tents.length > 3);
  for (const c of tents) {
    ctl[0] = ctl[1] = 0;
    m.teleport(p, c.x + 0.2, m.world.heightAt(c.x + 0.2, c.z), c.z); // where the way straight down from above it ends
    S.run(1500);
    ctl[0] = 1;
    S.run(5000);
    assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > c.r + 1, 'still in there');
  }
});

test('ignoring pushes is not worth it', () => {
  const S = make({ mode: 'duel', seed: 3, rs: 3, delay: 40, jitter: 8 });
  land(S);
  const { m, p, motor } = S;
  const take = motor.onMove.bind(motor);
  motor.onMove = (g) => g.kind === 'impulse' || take(g);
  let moved = 0;
  for (let k = 0; k < 8; k++) {
    m.teleport(p, 0, m.world.groundAt(0, 10, 99) + 0.05, 10);
    S.run(1500);
    const { x, z } = p;
    combat.knock(m, p, x - Math.cos(k), z - Math.sin(k), 14, 0);
    S.run(1500);
    if (Math.hypot(p.x - x, p.z - z) > 1.5) moved++;
  }
  assert.ok(moved >= 7, `moved by ${moved} of 8`);
});
