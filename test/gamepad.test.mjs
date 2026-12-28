// Controllers that the browser does not know (public/shell/gamepad.js).
import assert from 'node:assert/strict';
import { moved, valueOf, standard, sameSource } from '../public/shell/gamepad.js';

const raw = (buttons, axes) => ({ buttons, axes });
const pressed = (n) => Array.from({ length: 12 }, (_, i) => (i === n ? 1 : 0));
const rest = raw(pressed(-1), [0, 0, 0, 0, -1, 3.28]);

assert.deepEqual(moved(rest, rest), null);
assert.deepEqual(moved(raw(pressed(6), rest.axes), rest), { b: 6 }, 'a button');
const trigger = moved(raw(pressed(-1), [0, 0, 0, 0, 1, 3.28]), rest);
assert.deepEqual(trigger, { x: 4, s: 1, r: -1 }, 'a trigger that is an axis');
assert.equal(valueOf(trigger, rest), 0);
assert.equal(valueOf(trigger, raw([], [0, 0, 0, 0, 0, 0])), 0.5);
const down = moved(raw(pressed(-1), [0, -1, 0, 0, -1, 3.28]), rest, true);
assert.equal(valueOf(down, raw([], [0, 0.7]), true), -0.7, 'a stick that is upside down');

// a cross on one axis: up -1, right -0.43, down 0.14, left 0.71, corners between
const hat = (v) => raw(pressed(-1), [0, 0, 0, 0, -1, v]);
const [up, right, dn, left] = [-1, -3 / 7, 1 / 7, 5 / 7].map((v) => moved(hat(v), rest));
assert.ok(!sameSource(up, right));
const cross = (v) => [up, right, dn, left].map((s) => valueOf(s, hat(v))).join('');
assert.equal(cross(3.28), '0000');
assert.equal(cross(-1), '1000');
assert.equal(cross(-3 / 7), '0100');
assert.equal(cross(1 / 7), '0010');
assert.equal(cross(5 / 7), '0001');
assert.equal(cross(-5 / 7), '1100', 'up and right');
assert.equal(cross(1), '1001', 'up and left');

const pad = standard({ id: 'x', index: 1, connected: true, timestamp: 5, buttons: pressed(3).map((value) => ({ value, pressed: value > 0 })), axes: [0, 0] }, { buttons: { 0: { b: 3 } }, axes: {} });
assert.equal(pad.mapping, 'standard');
assert.equal(pad.buttons.length, 17);
assert.ok(pad.buttons[0].pressed && !pad.buttons[3].pressed);
console.log('gamepad.test ok');
