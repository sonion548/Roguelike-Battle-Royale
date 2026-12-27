// Test bench: runs any single ability, upgrade, item, mastery or monster in the real simulation and prints
// what it did. Also used by test/sim-data.test.mjs.
//
//   node server/game/lab.js list                          every id you can pass
//   node server/game/lab.js ability warden_hammer         the ability, then every upgrade next to it
//   node server/game/lab.js upgrade warden_hammer:4:1     one upgrade (ability:tier:option), base vs upgraded
//   node server/game/lab.js item storm_conduit [stacks]   an item, without and with it
//   node server/game/lab.js mastery cinder                a mastery passive, without and with it
//   node server/game/lab.js monster golem                 a monster against a target that stands still, and one that dodges
//   add --events to see the event log (hits, effects) with timestamps
//
// Setup: flat arena. "me" (level 1, 60% health) holds the ability's button and aims at the nearest enemy. Scenes:
//   crowd   four enemies, 2.4 to 7.9 m away             far     four enemies, 12.5 to 24 m away
//   lone    a single enemy 4 m away, nobody else near (what an upgrade is worth in a 1v1)
//   duel    the same single enemy hits back, me with all four abilities (walks up to it, like in `lone`)
//   finish  enemies at 10-30% health, respawning          brawl   enemies hit back, me at 35% health
//   tease   one enemy 4 m away walks off; single presses (after 1.2 s, 4.8 s, then every 1.2 s), every second one goes past it,
//           movement always does; the other abilities are on cooldown, but for a utility or special the primary strikes in between
//   flee    one enemy runs away at full speed; one press every 2.5 s, right at the start
//   team    a wounded ally 4 m away                       combo   all four abilities when ready, for 20 s
//   siege   like duel at a walk, but what fights for me is shot at: turrets and beasts wear out; a Beastcaller calls his back now and then
//   roam    items only: run in circles, open a chest, gain a level, take a killing blow at 8 s
// Everybody is put back in place every 2.5 s so knockback and dashes cannot end the scene early.
import { fileURLToPath } from 'node:url';
import { BTN, DT, LIFE, MODES } from '../../shared/constants.js';
import { ABILITIES, CHARACTERS, CHAR_IDS, ITEMS, ITEM_IDS, MONSTER_IDS, defaultLoadout } from '../../shared/data/index.js';
import { applyStatus, clearStatuses, hurt, payToll, STATUS_IDS } from './combat.js';
import { updateBeasts } from './beasts.js';
import { runHooks } from './items.js';
import { Match } from './match.js';
import { spawnMonster } from './monsters.js';
import { takeUpgrade } from './offers.js';
import { recompute } from './stats.js';

const LAB_MODE = { ...MODES.solo, id: 'solo', map: 'arena', players: 6 };
const BUTTON = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
export const SCENES = ['crowd', 'lone', 'far', 'finish', 'brawl', 'team', 'combo', 'duel', 'tease', 'flee', 'skirmish', 'siege'];

export function charOf(abilityId) {
  return Object.keys(CHARACTERS).find((c) => CHARACTERS[c].abilities.some((l) => l.some((a) => a.id === abilityId)));
}

// opts: { char, abilities: [ids to equip], upgrades: ['id:tier:option'], items: {id: n}, mastery, level }
export function createLab(opts, seed = 7) {
  const loadout = defaultLoadout(opts.char);
  for (const id of opts.abilities || []) loadout[ABILITIES[id].slot] = id;
  const who = (id, team, charId, lo, mastery) => ({ id, name: `L${id}`, human: false, charId, loadout: lo, mastery, team });
  const m = new Match({
    id: 'lab', mode: LAB_MODE, seed,
    players: [who(1, 0, opts.char, loadout, !!opts.mastery), who(2, 0, 'warden'), who(3, 1, 'maren'), who(4, 2, 'maren'), who(5, 3, 'maren'), who(6, 4, 'maren')],
  });
  for (const p of m.players) p.brain = { think() {} };
  m.start();
  m.storm.t = 1e9;
  const [me, ally, ...foes] = m.players;
  for (const p of m.players) {
    p.dropping = false;
    p.gold = 0;
  }
  me.level = opts.level || 1;
  for (const k of opts.upgrades || []) {
    const [id, t, o] = k.split(':');
    if (!takeUpgrade(m, me, ABILITIES[id].slot, +t, +o)) throw new Error(`cannot take upgrade ${k}`);
  }
  for (const id in opts.items || {}) me.items.set(id, opts.items[id]);
  recompute(me);
  me.charges = me.specs.map((s, i) => s.charges + me.stats.charge[i]);
  if (me.pack || me.items.size) updateBeasts(m, DT); // his beasts are there from the first press
  const lab = { m, me, ally, foes, log: [], out: newOut() };
  // The lab has no human, so catch events where they are produced; deaths respawn instead of ending the match.
  m.push = (e) => lab.log.push({ t: m.time, ...e });
  m.fx = (s, a, x, y, z, x2, y2, z2, v) => lab.log.push({ t: m.time, k: 'fx', s, a, x, z, v });
  m.hitEvent = (src, u, v, s) => {
    const own = src === me || (src && src.owner === me);
    lab.log.push({ t: m.time, k: 'hit', a: src ? src.id : 0, b: u.id, v, s });
    if (!own) return;
    lab.out.damage += v;
    lab.out.hits++;
    lab.out.byTarget[u.id] = (lab.out.byTarget[u.id] || 0) + v;
  };
  m.die = (u, killer) => {
    if (u.life === LIFE.DEAD) return;
    u.lastSm = u.sm;
    clearStatuses(u);
    u.life = LIFE.DEAD;
    if (killer === me) lab.out.kills++;
    if (u === me) lab.out.deaths++;
    m.after(0.6, () => {
      u.life = LIFE.ALIVE;
      u.hp = u.maxHp * (u.respawnAt || 1);
      u.barrier = 0;
    });
  };
  return lab;
}

function newOut() {
  return { damage: 0, hits: 0, kills: 0, deaths: 0, casts: 0, byTarget: {}, healed: 0, allyHealed: 0, barrier: 0, taken: 0, foeStatus: {}, selfStatus: {}, moved: 0, shoved: 0, projectiles: 0, zones: 0, deploys: 0, firstHit: 0, secs: 0, xp: 0, gold: 0, maxHp: 0, speed: 0, jump: 0 };
}

function place(m, p, x, z, frac) {
  p.x = x;
  p.z = z;
  p.y = m.world.groundAt(x, z, 1e3);
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
  p.dashT = 0;
  if (frac && p.life === LIFE.ALIVE) p.hp = p.maxHp * frac;
}

// Runs one scene and returns the totals. slot -1 = press nothing.
export function runScene(lab, scene, slot, secs = 10) {
  const { m, me, ally, foes } = lab;
  const o = (lab.out = newOut());
  const duel = scene === 'duel';
  const tease = scene === 'tease';
  const flee = scene === 'flee';
  const skirmish = scene === 'skirmish'; // an archer's fight: 28 m apart, sidestepping and jumping, with the primary all the time
  const siege = scene === 'siege'; // his machines are shot at and wear out
  const lone = scene === 'lone' || duel || tease || flee || skirmish || siege;
  const foeX = scene === 'far' ? [12.5, 14.5, 18, 24] : [2.4, 2.9, 5, 7.8];
  const foeHp = scene === 'finish' ? [0.15, 0.2, 0.1, 0.3] : [1, 1, 1, 1];
  const roam = scene === 'roam';
  if (scene === 'combo' || duel || roam) slot = [0, 1, 2, 3];
  const myHp = scene === 'brawl' ? 0.35 : 0.6;
  let turn = 0;
  let due = false;
  const reset = () => {
    place(m, me, -12, 0, myHp);
    place(m, ally, scene === 'team' ? -12 : -40, scene === 'team' ? 4 : 0, 0.4);
    foes.forEach((f, i) => {
      const hp = foeHp[(i + turn) % 4];
      f.respawnAt = hp;
      if (lone) place(m, f, i ? 40 : skirmish ? 16 : -8, i ? 30 + i * 3 : 0, hp);
      else place(m, f, -12 + foeX[i], [0, 1.7, -1.5, 1.2][i], hp);
    });
    turn++;
  };
  if (roam) me.gold = 120;
  if (tease) for (let s = 1; s < 4; s++) if (s !== slot) me.charges[s] = 0, me.cds[s] = 25;
  const before = { heal: me.rec.healing, ally: me.rec.healingAllies, bar: me.rec.barrier, casts: me.rec.casts || 0, taken: me.rec.damageTaken };
  const seen = new Set();
  reset();
  const ticks = Math.round((scene === 'combo' ? secs * 2 : secs) / DT);
  for (let i = 1; i <= ticks; i++) {
    const a = foes[0];
    const inp = me.input;
    inp.ax = a.x;
    inp.ay = a.y + 1;
    inp.az = a.z;
    inp.yaw = Math.atan2(a.x - me.x, a.z - me.z);
    inp.mx = roam ? Math.cos(i * 0.05) : 0;
    inp.mz = roam ? Math.sin(i * 0.05) : 0;
    if (tease) {
      a.input.mx = Math.sin(inp.yaw) * 0.6;
      a.input.mz = Math.cos(inp.yaw) * 0.6;
    }
    if (flee) {
      a.input.mx = Math.sin(inp.yaw);
      a.input.mz = Math.cos(inp.yaw);
    }
    if (lone && !flee && !skirmish && Math.hypot(a.x - me.x, a.z - me.z) > 3) {
      inp.mx = Math.sin(inp.yaw);
      inp.mz = Math.cos(inp.yaw);
    }
    if (roam && i === 40) runHooks(m, me, 'chest', { tgt: null, cost: 50, slot: -1 });
    if (roam && i === 60) m.giveXp(me, 60);
    if (roam && i === 160) hurt(m, foes[0], me, 1e4, { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false });
    const step = Math.floor(i / 25);
    const strike = tease && slot >= 2 && i % 50 === 12;
    if (tease && !strike && (step % 2 || slot === 2)) {
      inp.ax += Math.cos(inp.yaw) * (slot === 2 ? 14 : 3);
      inp.az -= Math.sin(inp.yaw) * (slot === 2 ? 14 : 3);
    }
    inp.btn = strike ? BTN.PRIMARY : slot < 0 || (tease && (i % 25 !== 24 || step === 1 || step === 2)) || (flee && i % 50 !== 3) ? 0 : typeof slot === 'number' ? BUTTON[slot] : slot.reduce((s, k) => s | BUTTON[k], 0);
    if (skirmish) {
      const side = Math.floor(i / 30) % 2 ? 1 : -1;
      inp.mx = Math.cos(inp.yaw) * side;
      inp.mz = -Math.sin(inp.yaw) * side;
      inp.jump = i % 24 < 2;
      inp.btn = BTN.PRIMARY | (slot === 0 ? (i % 60 === 30 ? BTN.UTILITY : 0) : i % 20 < 2 ? BUTTON[slot] : 0);
    }
    if (siege && me.pack && slot === 3 && i < 90) inp.btn = 0; // (his special waits until some have fallen)
    if (siege && me.pack && i % 40 > 37) inp.btn |= BTN.RELOAD; // he calls his beasts back now and then
    const px = me.x;
    const pz = me.z;
    const fp = foes.map((f) => [f.x, f.z]);
    m.tick();
    o.moved += Math.hypot(me.x - px, me.z - pz);
    foes.forEach((f, k) => (o.shoved += Math.hypot(f.x - fp[k][0], f.z - fp[k][1])));
    for (const [list, key] of [[m.projectiles, 'projectiles'], [m.zones, 'zones'], [m.deploys, 'deploys']]) {
      for (const e of list) {
        if (!seen.has(e.id)) {
          seen.add(e.id);
          o[key]++;
        }
      }
    }
    STATUS_IDS.forEach((id, b) => {
      for (const f of foes) if (f.sm & (1 << b)) o.foeStatus[id] = (o.foeStatus[id] || 0) + DT;
      if (me.sm & (1 << b)) o.selfStatus[id] = (o.selfStatus[id] || 0) + DT;
    });
    for (const f of foes) if (f.hushT > m.time) o.foeStatus.hush = (o.foeStatus.hush || 0) + DT;
    if (duel && i % 40 === 0) payToll(m, a); // the enemy uses an ability
    if (siege) Object.assign(a.input, { ax: me.x, ay: me.y + 1, az: me.z, yaw: Math.atan2(me.x - a.x, me.z - a.z), btn: BTN.PRIMARY }); // and he is under fire
    if (siege && i % 25 === 0) applyStatus(m, me, 'chill', 1.2, 0.3, foes[0], 1);
    if (siege && i % 10 === 0) for (const d of m.deploys) if (d.owner === me && !d.trap && !d.dead) hurt(m, foes[0], d, 270, { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false });
    if (siege && me.pack && i % 10 === 0) for (const b of m.beasts) if (!b.dead && b.def.role !== 'mount') hurt(m, foes[0], b, me.maxHp * 0.16, { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false }); // his beasts too
    if (scene === 'brawl' && i % 12 === 0) hurt(m, foes[(i / 12) % 4], me, 9, { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false });
    if (duel && i % 12 === 0) hurt(m, a, me, 7, { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false });
    if (o.damage > 0 && !o.firstHit) o.firstHit = i * DT;
    // (never in the middle of a dash or leap: it would not land)
    if (roam ? i === 120 : i % (skirmish ? 100 : 50) === 0) due = true;
    if (due && (roam || !me.dash)) {
      reset();
      due = false;
      me.dash = null;
    }
  }
  o.casts = (me.rec.casts || 0) - before.casts;
  o.healed = me.rec.healing - before.heal;
  o.allyHealed = me.rec.healingAllies - before.ally;
  o.barrier = me.rec.barrier - before.bar;
  o.taken = me.rec.damageTaken - before.taken;
  o.secs = ticks * DT;
  o.owed = me.cds.reduce((a, t, s) => a + (me.charges[s] < 1 ? t : 0), 0); // cooldown still to run at the end
  o.xp = me.level * 1000 + me.xp;
  o.gold = me.gold;
  o.maxHp = me.maxHp;
  o.speed = me.stats.speed;
  o.jump = me.stats.jump + me.stats.jumps;
  o.dmgUnit = CHARACTERS[me.charId].damage;
  return o;
}

// Everything a scene measured that differs between two runs of it: ['damage 12.0 > 15.2', ...].
export function compare(a, b) {
  const out = [];
  const diff = (k, x, y, tol) => Math.abs(x - y) > Math.max(tol, Math.abs(x) * 0.02) && out.push(`${k} ${+x.toFixed(2)} > ${+y.toFixed(2)}`);
  for (const k in a) if (typeof a[k] === 'number') diff(k, a[k], b[k], k === 'firstHit' || k === 'speed' || k === 'jump' ? 0.04 : 0.5);
  for (const g of ['foeStatus', 'selfStatus']) for (const k of new Set([...Object.keys(a[g]), ...Object.keys(b[g])])) diff(`${g === 'foeStatus' ? 'enemies' : 'me'} ${k} s`, a[g][k] || 0, b[g][k] || 0, 0.2);
  return out;
}

export function runAll(opts, slot, secs = 10) {
  const out = {};
  for (const s of opts.items ? [...SCENES, 'roam'] : SCENES) out[s] = runScene(createLab(opts), s, slot, secs);
  return out;
}

// ---- monsters --------------------------------------------------------------------------------

export function runMonster(type, dodge, secs = 20) {
  const lab = createLab({ char: 'maren' });
  const { m, me, ally, foes } = lab;
  for (const p of [ally, ...foes]) place(m, p, 45, 45, 1);
  place(m, me, -8, 0, 1);
  m.storm.r = 1e3;
  const mob = spawnMonster(m, type, 0, 0, null);
  let max = 0;
  const attacks = {};
  const act = mob.animSeq;
  for (let i = 0; i < secs / DT; i++) {
    const before = me.hp + me.barrier;
    if (dodge) {
      const a = Math.atan2(me.x - mob.x, me.z - mob.z) + 0.5 * Math.sign(Math.sin(i * 0.05));
      me.input.mx = Math.sin(a + 1.4) + (Math.hypot(me.x - mob.x, me.z - mob.z) < 7 ? Math.sin(a) : 0);
      me.input.mz = Math.cos(a + 1.4) + (Math.hypot(me.x - mob.x, me.z - mob.z) < 7 ? Math.cos(a) : 0);
    }
    const atk = mob.atk;
    m.tick();
    if (mob.atk && mob.atk !== atk) attacks[mob.atk.kind] = (attacks[mob.atk.kind] || 0) + 1;
    max = Math.max(max, before - me.hp - me.barrier);
    if (Math.hypot(me.x, me.z) > 30) place(m, me, -8, 0);
  }
  return { damage: me.rec.damageTaken, perSecond: me.rec.damageTaken / secs, share: me.rec.damageTaken / me.maxHp, worstHit: max, windups: mob.animSeq - act, attacks, log: lab.log };
}

// ---- command line ----------------------------------------------------------------------------

const f1 = (v) => (Math.abs(v) < 0.05 ? '.' : (Math.round(v * 10) / 10).toString());
function row(name, o) {
  const st = (s) => Object.entries(s).map(([k, v]) => `${k} ${v.toFixed(1)}s`).join(', ') || '-';
  const c = o.dmgUnit;
  return `  ${name.padEnd(8)} dmg ${(o.damage / c).toFixed(1).padStart(6)}x (${(o.damage / c / o.secs).toFixed(2)}x/s) on ${Object.keys(o.byTarget).length} | casts ${String(o.casts).padStart(2)} kills ${o.kills} | heal ${f1(o.healed)} ally ${f1(o.allyHealed)} barrier ${f1(o.barrier)} taken ${f1(o.taken)} | shove ${f1(o.shoved)}m | proj ${o.projectiles} zones ${o.zones} deploy ${o.deploys}\n           enemies: ${st(o.foeStatus)} | me: ${st(o.selfStatus)}`;
}
function print(title, desc, res, base) {
  console.log(`\n${title}\n  "${desc}"`);
  for (const s in res) console.log(row(s, res[s]));
  if (!base) return;
  console.log('  CHANGED (before > after):');
  for (const s in res) console.log(`    ${s.padEnd(7)} ${compare(base[s], res[s]).join(', ') || 'nothing'}`);
}

function main(args) {
  const events = args.includes('--events');
  const [cmd, id, extra] = args.filter((a) => a !== '--events');
  const showLog = (opts, slot, scene = 'crowd') => {
    if (!events) return;
    const lab = createLab(opts);
    runScene(lab, scene, slot, 5);
    for (const e of lab.log.slice(0, 120)) console.log(`   ${e.t.toFixed(2)}s ${e.k} ${e.s || ''} a=${e.a} b=${e.b ?? ''} v=${typeof e.v === 'number' ? e.v.toFixed(1) : ''}`);
  };
  if (cmd === 'list') {
    for (const a of Object.values(ABILITIES)) {
      console.log(`ability ${a.id}  "${a.name}"${a.unlock ? ` (alternate, ${a.unlock})` : ''}`);
      for (const t in a.upgrades) a.upgrades[t].forEach((u, o) => console.log(`  upgrade ${a.id}:${t}:${o}  "${u.name}"`));
    }
    for (const i of ITEM_IDS) console.log(`item ${i}  "${ITEMS[i].name}" ${ITEMS[i].rarity}`);
    for (const c of CHAR_IDS) console.log(`mastery ${c}  "${CHARACTERS[c].mastery.name}"`);
    for (const x of MONSTER_IDS) console.log(`monster ${x}`);
  } else if (cmd === 'ability') {
    const a = ABILITIES[id];
    const opts = { char: charOf(id), abilities: [id] };
    const base = runAll(opts, a.slot);
    print(`${a.name} [${a.id}] cd ${a.cd}s x${a.charges}`, a.desc, base);
    showLog(opts, a.slot);
    for (const t in a.upgrades) a.upgrades[t].forEach((u, o) => print(`T${t} ${u.name} [${id}:${t}:${o}]`, u.desc, runAll({ ...opts, upgrades: [`${id}:${t}:${o}`] }, a.slot), base));
  } else if (cmd === 'upgrade') {
    const [aid, t, o] = id.split(':');
    const a = ABILITIES[aid];
    const u = a.upgrades[t][o];
    const opts = { char: charOf(aid), abilities: [aid] };
    const base = runAll(opts, a.slot);
    print(`BASE ${a.name}`, a.desc, base);
    print(`T${t} ${u.name}`, u.desc, runAll({ ...opts, upgrades: [id] }, a.slot), base);
    showLog({ ...opts, upgrades: [id] }, a.slot);
  } else if (cmd === 'item') {
    const opts = { char: extra && CHARACTERS[extra] ? extra : 'kestrel' };
    const n = Number(extra) || 1;
    const base = runAll({ ...opts, items: {} }, [0, 1, 2, 3]);
    print('WITHOUT', 'all four abilities on cooldown rotation', base);
    print(`WITH ${n}x ${ITEMS[id].name} (${ITEMS[id].rarity})`, ITEMS[id].desc, runAll({ ...opts, items: { [id]: n } }, [0, 1, 2, 3]), base);
    showLog({ ...opts, items: { [id]: n } }, [0, 1, 2, 3], 'brawl');
  } else if (cmd === 'mastery') {
    const M = CHARACTERS[id].mastery;
    const base = runAll({ char: id }, [0, 1, 2, 3]);
    print('WITHOUT', 'all four abilities on cooldown rotation', base);
    print(`WITH ${M.name}`, M.desc, runAll({ char: id, mastery: true }, [0, 1, 2, 3]), base);
  } else if (cmd === 'monster') {
    for (const d of [false, true]) {
      const r = runMonster(id, d);
      console.log(`${id} vs a level 1 Maren ${d ? 'who circles and dodges' : 'standing still'}, 20s: ${r.damage.toFixed(0)} damage (${r.perSecond.toFixed(1)}/s, ${(r.share * 100).toFixed(0)}% of her health), worst hit ${r.worstHit.toFixed(0)}, ${r.windups} wind-ups ${JSON.stringify(r.attacks)}`);
      if (events) for (const e of r.log.slice(0, 80)) console.log(`   ${e.t.toFixed(2)}s ${e.k} ${e.s || ''} a=${e.a} b=${e.b ?? ''} v=${typeof e.v === 'number' ? e.v.toFixed(1) : ''}`);
    }
  } else console.log('usage: see the comment at the top of server/game/lab.js');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
