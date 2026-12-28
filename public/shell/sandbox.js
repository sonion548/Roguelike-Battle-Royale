// Development only (boot.js loads this on localhost with ?debug=...): stands in for the server, so that any
// single screen, effect, model, sound or biome can be opened directly and looked at.
// Everything goes through Bridge.receive, i.e. through the same code as in a real match.
import { generateWorld, BIOME } from '../../shared/worldgen.js';
import { ANIM, FLAG } from '../../shared/protocol.js';
import { KIND, MODES } from '../../shared/constants.js';

const YOU = 1;
const TICK_MS = 50;
const ISLAND_SEED = 4242;
const NAMES = ['Ashwright', 'Pell', 'Juno', 'Brakk', 'Sorrel', 'Tamsin', 'Oriel', 'Wick', 'Marrow', 'Hesper', 'Dov', 'Quill'];

export const SCREENS = [
  'auth', 'play', 'characters', 'achievements', 'leaderboard', 'settings', 'queue', 'party-queue', 'loading', 'pause',
  'results-win', 'results-loss', 'results-duel', 'full', 'party', 'lost', 'restarting', 'replaced', 'expired', 'version', 'toast',
];
export const HUDS = [
  'full', 'low', 'barrier', 'downed', 'spectate', 'storm', 'team', 'upgrade', 'draft-powerup', 'draft-item', 'duel',
  'countdown', 'round-end', 'cup', 'cup-draft', 'cup-team', 'cup-final', 'cup-draw', 'cup-watch', 'cup-result', 'scoreboard', 'chest', 'open', 'interrupt', 'need', 'loot', 'choice', 'signs', 'revive', 'item', 'announce', 'feed', 'hurt',
  'numbers', 'drop', 'last-mate', 'deck', 'deck-shuffle', 'deck-open',
];

// The Sfx enum in unity/Assets/Scripts/Audio/SoundBank.cs.
export const SOUNDS = [
  'Swing', 'Shoot', 'Fire', 'Frost', 'Water', 'Shadow', 'Zap', 'Beam', 'Explode', 'Slam', 'Impact', 'Dash',
  'Blink', 'Buff', 'Heal', 'Deploy', 'Revive', 'Block', 'LevelUp', 'Kill', 'Hurt', 'HitMark', 'CritMark',
  'MonsterDie', 'ChestOpen', 'Gold', 'Item', 'Jump', 'Land', 'Step', 'StepSand', 'StepSnow', 'StepStone',
  'Growl', 'UiMove', 'UiClick', 'UiBack', 'UiDeny', 'CardOffer', 'CardPick', 'StormWarning', 'Countdown',
  'Fight', 'Victory', 'Defeat', 'CardThrow', 'Shuffle', 'Dice', 'Coin', 'Reel', 'Jackpot', 'Bust',
];

const FROM_PLAYER = ['swing', 'shoot', 'cone', 'cone_fire', 'beam', 'beam_fire', 'tracer', 'chain', 'dash', 'blink', 'leap', 'pull'];
const WARNINGS = { telegraph: 3, telegraph_line: 1.2, telegraph_cone: 60 };
const ON_PLAYER = ['frost_ring', 'freeze_shots', 'clank', 'interrupt', 'buff', 'barrier', 'heal', 'stealth', 'block', 'levelup', 'revive', 'drop_land'];

export class Sandbox {
  constructor(bridge, data, what) {
    this.bridge = bridge;
    this.data = data;
    [this.kind, this.id = '', this.extra = ''] = what.split(':');
    this.tick = 0;
    this.time = 0;
    this.ents = [];
    this.events = [];
    this.gone = [];
    this.next = 100;
    bridge.fetch = async (path) => this.reply(path);
    bridge.token = () => (this.kind === 'screen' && this.id === 'auth' ? '' : 'sandbox');
    bridge.setToken = () => {};
    bridge.connection = { open: () => this.connected(), close() {}, send: (m) => this.fromClient(m) };
  }

  // ---- account data

  reply(path) {
    const body = (o, status = 200) => ({ status, text: async () => JSON.stringify(o) });
    if (path.startsWith('/api/leaderboard')) {
      return body({ by: 'wins', you: 4, youRow: { rank: 4, name: 'Sandbox', wins: 46, matches: 201, kills: 1019, bestPlace: 1, xp: 141700 }, rows: NAMES.map((name, i) => ({ rank: i + 1, name: i === 3 ? 'Sandbox' : name, wins: 61 - i * 5, matches: 240 - i * 13, kills: 1310 - i * 97, xp: 184000 - i * 14100, bestPlace: 1 })) });
    }
    if (path.startsWith('/api/status')) return body({ online: 23, queuing: 4, matches: 3 });
    if (path === '/api/auth/sessions') {
      const at = new Date().toISOString();
      return body({ sessions: ['Chrome on Windows', 'Safari on iPhone', 'Firefox on Linux'].map((device, i) => ({ id: `s${i}`, device, current: !i, createdAt: at, lastUsedAt: at })) });
    }
    if (path === '/api/auth/recovery-code') return body({ recoveryCode: 'QK4T7-9XWMB-2HCRE-V8NAP' });
    if (/register|upgrade|recover$/.test(path)) return body({ token: 'sandbox', recoveryCode: 'QK4T7-9XWMB-2HCRE-V8NAP', guest: { found: false }, user: this.profile() });
    if (path.startsWith('/api/me')) return body({ user: this.profile(), inMatch: false });
    return body({ error: 'sandbox', msg: 'This name and password do not match an account.' }, 401);
  }

  profile() {
    const { CHAR_IDS, ACHIEVEMENTS } = this.data;
    const done = (i) => i % 3 === 0;
    return {
      id: 'u', name: 'Sandbox', guest: false, wins: 23, matches: 118, kills: 402, bestPlace: 1, bestKills: 11, bestLevel: 18,
      xp: 48210, damage: 91000, seconds: 61000, masteryNeeded: 10,
      chars: CHAR_IDS.map((charId, i) => ({ charId, wins: [14, 9, 6, 3, 1, 0][i % 6], masteryWins: [10, 6, 4, 2, 0, 0][i % 6], matches: 20, kills: 60, bestPlace: 1, xp: 900, mastery: i % 6 === 0 })),
      unlocked: ACHIEVEMENTS.filter((a, i) => done(i)).map((a) => a.id),
      achievements: ACHIEVEMENTS.map((a, i) => ({ id: a.id, done: done(i), min: a.test.min || 1, value: done(i) ? a.test.min : Math.floor((a.test.min || 1) * ((i * 0.37) % 1)) })),
      stats: [],
    };
  }

  // ---- start

  connected() {
    this.send({ t: 'welcome', v: 1, userId: 'u', name: 'Sandbox' });
    setTimeout(() => this.open(), 400);
  }

  send(m) {
    this.bridge.receive(m);
  }

  view(v) {
    this.send({ t: '_view', page: '', dialog: '', tab: -1, sound: '', yaw: 999, pitch: 0, distance: 0, hud: true, held: '', speed: 1, hold: 0, assist: true, ...v });
  }

  open() {
    if (this.kind === 'screen') this.screen(this.id);
    else if (this.kind === 'sound') this.repeat(1.6, () => this.view({ sound: this.id }), true);
    else this.match();
  }

  repeat(seconds, fn, menu = false, first = 0) {
    if (!first) fn();
    if (menu) setInterval(fn, seconds * 1000);
    else this.loops.push({ every: seconds, left: first || seconds, fn });
  }

  screen(id) {
    const tab = ['play', 'characters', 'achievements', 'leaderboard', 'settings'].indexOf(id);
    if (tab >= 0) this.view({ page: 'menu', tab });
    else if (id === 'queue') this.send({ t: 'queued', mode: 'squad', humans: 7, need: 48, eta: 14 });
    else if (id === 'party-queue') {
      this.send({ t: 'party', code: 'K7QX', mode: 'duo', you: 1, members: [{ id: 1, name: 'Sandbox', charId: 'warden', leader: true, online: true }, { id: 2, name: 'Juno', charId: '', leader: false, online: true }] });
      this.send({ t: 'queued', mode: 'duo', humans: 1, need: 2, eta: -1, reason: 'party', ahead: 0 });
    } else if (id === 'full') this.send({ t: 'queued', mode: 'solo', humans: 3, need: 50, eta: -1, reason: 'full', ahead: 2 });
    else if (id === 'party') {
      this.view({ page: 'menu', tab: 0 });
      this.send({ t: 'party', code: 'K7QX', mode: 'squad', you: 1, members: [
        { id: 1, name: 'Sandbox', charId: '', leader: true, online: true }, { id: 2, name: 'Juno', charId: 'kestrel', leader: false, online: true },
        { id: 3, name: 'Brakk', charId: '', leader: false, online: false },
      ] });
    } else if (id === 'restarting') this.send({ t: '_net', state: 'lost', reason: 'restarting', attempt: 1, delay: 6, ping: 0 });
    else if (id === 'loading') this.view({ page: 'loading' });
    else if (id === 'toast') this.send({ t: 'error', code: 'party_full', msg: 'That party is full.' });
    else if (id === 'lost') this.send({ t: '_net', state: 'lost', attempt: 3, delay: 6, ping: 0 });
    else if (id === 'replaced' || id === 'version') this.send({ t: '_net', state: id, attempt: 0, delay: 0, ping: 0 });
    else if (id === 'expired') this.send({ t: '_net', state: 'auth', attempt: 0, delay: 0, ping: 0 });
    else this.match(); // pause and results are shown over a match
  }

  // ---- match

  match() {
    const duel = this.id === 'duel' || this.id === 'countdown' || this.id === 'round-end' || this.id === 'results-duel' || this.id.startsWith('draft') || this.kind === 'arena';
    const cup = this.id.startsWith('cup');
    const mode = cup ? (this.id === 'cup-team' ? 'cup4' : 'cup') : duel ? 'duel' : this.id === 'team' || this.id === 'revive' || this.id === 'last-mate' ? 'squad' : 'solo';
    const map = cup ? 'coliseum' : duel ? 'arena' : 'island';
    this.mode = MODES[mode];
    this.world = generateWorld(map, ISLAND_SEED);
    this.loops = [];
    const c = this.data.CHAR_IDS;
    const roster = Array.from({ length: this.mode.players }, (_, i) => ({
      id: i + 1, name: i ? NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : '') : 'Sandbox',
      charId: this.kind === 'char' && i === 0 ? this.id : this.id.startsWith('deck') && i === 0 ? 'blackjack' : c[i % c.length], team: Math.floor(i / this.mode.teamSize) + 1, human: i < 2,
    }));
    const [x, z] = this.place();
    this.home = { x, z };
    this.me = this.freshMe(roster[0].charId);
    this.you = this.add(KIND.PLAYER, c.indexOf(roster[0].charId), 0, 0, { id: YOU, team: 1 });
    this.send({ t: 'match', matchId: 'sandbox', mode, map, seed: ISLAND_SEED, you: YOU, team: 1, tick: 0, roster });
    this.send({ t: 'move', id: 1, kind: 'teleport', x: this.you.x, y: this.you.y, z: this.you.z, dur: 0, fly: false });
    this.send({ t: 'storm', x: 0, z: 0, r: this.world.stormRadius, nx: x * 0.5, nz: z * 0.5, nr: this.world.stormRadius * 0.6, phase: 0, state: 'wait', left: 83 });
    this.ready = false; // setup() waits for the client: the first input says that the island is built
    setInterval(() => this.step(), TICK_MS);
  }

  freshMe(charId) {
    const ch = this.data.CHARACTERS[charId];
    const kit = ch.abilities.map((s) => s[0]);
    this.kit = kit;
    return {
      hp: ch.hp, maxHp: ch.hp, barrier: 0, gold: 47, level: 6, xp: 130, xpNext: 210, alive: true, kills: 3,
      cd: [0, 0, 0, 0], cdMax: kit.map((a) => a.cd), charges: kit.map((a) => a.charges || 1), speed: ch.speed, jumpMul: 1, extraJumps: 0,
      canMove: true, open: 0, items: ['ember_vial', 'trail_boots', 'storm_conduit'], itemCount: [2, 1, 1],
      upgrades: [`${kit[0].id}:1:0`, `${kit[0].id}:2:1`, `${kit[1].id}:1:1`, `${kit[2].id}:3:0`, `${kit[3].id}:1:2`], view: YOU, revive: 0, left: 31, teams: 31,
    };
  }

  // Level ground, away from big props, in the wanted biome.
  place() {
    if (this.kind === 'at') return this.id.split('/').map(Number); // at:x/z:yaw/pitch
    const w = this.world;
    if (w.pits) return [w.pits[1].x - 36, w.pits[1].z];
    const want = this.kind === 'biome' ? BIOME[this.id.toUpperCase()] : undefined;
    if (this.kind === 'camp' || this.kind === 'chest') {
      const list = this.kind === 'camp' ? w.camps.filter((c) => !this.id || c.tier === Number(this.id)) : w.chests.filter((c) => !this.id || c.type === Number(this.id));
      const at = list[Number(this.extra) || 0];
      return [at.x + (this.kind === 'camp' ? at.r + 6 : 2.4), at.z];
    }
    if (this.kind === 'lens' && this.id !== 'body') {
      const p = w.props.filter((q) => q.type === this.id)[Number(this.extra.split('/')[1]) || 0];
      return [p.x - 1, p.z + (Number(this.extra.split('/')[0]) || 4.2)];
    }
    let best = [0, 0];
    let score = -1e9;
    for (let i = 0; i < 2600; i++) {
      const r = w.half * 0.82 * Math.sqrt((i + 0.5) / 2600);
      const a = i * 2.399963;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (w.heightAt(x, z) < 1.4) continue;
      let same = 0;
      for (let k = 0; k < 8; k++) same += want === undefined || w.biomeAt(x + Math.sin(k) * 34, z + Math.cos(k) * 34) === want ? 1 : 0;
      if (want !== undefined && w.biomeAt(x, z) !== want) continue;
      const s = same * 2 - w.slopeAt(x, z) * 9 - (w.isClear(x, z, 3) ? 0 : 8) - r * 0.004 - this.blocked(x, z);
      if (s > score) {
        score = s;
        best = [x, z];
      }
    }
    return best;
  }

  // Props that would stand between the camera, the player and what is shown ahead of him.
  blocked(x, z) {
    let sum = 0;
    for (const p of this.world.props) {
      const dx = Math.abs(p.x - x);
      const dz = p.z - z;
      if (dx < 5 && dz > -9 && dz < 14 && p.type !== 'grass' && p.type !== 'flower') sum += 2.5;
    }
    return sum;
  }

  // dx = metres to the right, dz = metres ahead of the starting point (the camera looks along +z).
  add(kind, def, dx, dz, more = {}) {
    const x = this.home.x + dx;
    const z = this.home.z + dz;
    const e = {
      id: this.next++, kind, def, x, y: this.world.groundAt(x, z, 200), z, yaw: 0, pitch: 0, hp: 100, maxHp: 100, barrier: 0,
      team: 2, flags: 0, anim: 0, seq: 0, size: 1, ...more,
    };
    this.ents.push(e);
    return e;
  }

  remove(e) {
    this.ents.splice(this.ents.indexOf(e), 1);
    this.gone.push(e.id);
  }

  event(k, o = {}) {
    this.events.push({ k, a: 0, b: 0, x: 0, y: 0, z: 0, x2: 0, y2: 0, z2: 0, v: 0, s: '', ...o });
  }

  at(dx, dz, up = 0) {
    const x = this.home.x + dx;
    const z = this.home.z + dz;
    return { x, y: this.world.groundAt(x, z, 200) + up, z };
  }

  fx(id, from, to, size) {
    this.event('fx', { a: 2, ...from, x2: to.x, y2: to.y, z2: to.z, v: size, s: id });
  }

  setup() {
    const d = this.data;
    const show = (v) => setTimeout(() => this.view({ yaw: 0, pitch: -8, ...v }), 300);
    switch (this.kind) {
      case 'fx': {
        // The third part is the speed: fx:explode:0.2 is slow motion. With @ it is an age: fx:explode:@0.1 plays the
        // effect once and stops it when it is 0.1 s old.
        const hold = this.extra.startsWith('@') ? Number(this.extra.slice(1)) : 0;
        show({ hud: false, speed: Number(this.extra) || 1, hold });
        this.repeat(hold ? 1e6 : 1.6 / (Number(this.extra) || 1), () => {
          // Where it happens in a match: on the player, or some way ahead.
          if (WARNINGS[this.id]) {
            this.fx(this.id, this.at(1, 5), this.at(1, 12), WARNINGS[this.id]);
            this.fx('warn', this.at(1, 5, 1.8), this.at(1, 12), 1);
          } else if (FROM_PLAYER.includes(this.id)) this.fx(this.id, this.at(0, 0, 1.1), this.at(2.4, 11, 1.1), this.id.startsWith('cone') ? 7 : 3);
          else if (ON_PLAYER.includes(this.id)) this.fx(this.id, this.at(0, 0, 0.1), this.at(0, 0, 0.1), 3);
          else this.fx(this.id, this.at(2.6, 9, 0.5), this.at(5, 13, 1.1), 3);
        }, false, hold ? 2 : 0);
        break;
      }
      case 'projectile':
        show({ hud: false });
        this.repeat(1.4, () => {
          const p = this.at(-7, 9, 1.6);
          const e = this.add(KIND.PROJECTILE, d.PROJECTILE_IDS.indexOf(this.id), 0, 0, { ...p, yaw: Math.PI / 2, size: hitRadius(d.CHARACTERS, this.id) || hitRadius(d.MONSTERS, this.id) || 0.4, life: 1.2, vx: Number(this.extra) || 14 });
          e.y = p.y;
        });
        break;
      case 'zone':
        show({ hud: false, pitch: -16 });
        this.repeat(6, () => this.add(KIND.ZONE, d.ZONE_IDS.indexOf(this.id), 0, 11, { size: 4.5, hp: 1, maxHp: 1, life: 5.4, armIn: 1 }));
        break;
      case 'deploy':
        show({ hud: false });
        this.add(KIND.DEPLOY, d.DEPLOY_IDS.indexOf(this.id), 1.4, 5, { team: 1, anim: 1, yaw: 2.6 });
        break;
      case 'item':
        show({ hud: false });
        this.loot(this.id, 1.2, 4);
        break;
      case 'char':
        show({ hud: false, distance: 4.2, yaw: 150 });
        this.pose(this.you);
        break;
      case 'monster':
        show({ hud: false });
        this.pose(this.add(KIND.MONSTER, d.MONSTER_IDS.indexOf(this.id), 1.6, 6, { team: -1, yaw: Math.PI + 0.5 }));
        break;
      case 'beast':
        show({ hud: false });
        this.pose(this.add(KIND.BEAST, d.BEAST_IDS.indexOf(this.id), 1.2, 5, { yaw: Math.PI + 0.7 }));
        break;
      case 'coming': // a character that nobody can pick yet, from in front and from behind, with the animals that have a model
        show({ hud: false });
        this.pose(this.add(KIND.PLAYER, d.CHAR_IDS.length + d.COMING_IDS.indexOf(this.id), 0.9, 4.5, { yaw: Math.PI + 0.4 }));
        [['scrub_hound', -2.4, 5], ['domehead', -4.6, 7], ['glass_raptor', 2.8, 4.5], ['ember_drake', 4.6, 7], ['mossback', -6.5, 9.5], ['long_elk', 7.2, 9], ['loam_digger', 0.9, 7.5],
          ['bristle_boar', -1.2, 7], ['marsh_lynx', -3, 9], ['yap_jackal', 2.8, 8], ['stripe_skunk', -1.2, 3.6], ['dust_hare', 2, 3.4], ['river_otter', -2.3, 3.3], ['thistle_hog', 0, 2.8], ['moss_toad', 1, 2.7],
          ['nine_tails', -5, 5], ['white_unicorn', 5, 10], ['three_horn', 4.4, 5]]
          .forEach(([b, x, z]) => this.pose(this.add(KIND.BEAST, d.BEAST_IDS.indexOf(b), x, z, { yaw: Math.PI + 0.5 })));
        break;
      case 'herd': // herd:0 to herd:4: nine beasts at a time, the big ones behind
        show({ hud: false });
        d.BEAST_IDS.slice(+this.id * 9, +this.id * 9 + 9).sort((a, b) => d.BEASTS[a].height - d.BEASTS[b].height)
          .forEach((b, i) => this.pose(this.add(KIND.BEAST, d.BEAST_IDS.indexOf(b), (i % 3 - 1) * (2.2 + 1.5 * Math.floor(i / 3)), 4 + 4 * Math.floor(i / 3), { yaw: Math.PI + 0.6 })));
        break;
      case 'aim': { // one enemy in the open, to measure the aim assist (tools/dev/aim.cjs); aim:off = without it
        const foe = this.add(KIND.PLAYER, 1, 0, 14, { yaw: Math.PI, team: 2 });
        this.aim = { foe, log: [] };
        globalThis.aimTest = this.aim;
        show({ yaw: 0, pitch: 0, assist: this.id !== 'off' });
        break;
      }
      case 'hunt': { // the Beastcaller's things: true forms beside the plain beasts, his shots, the den, his row in the HUD
        show({ hud: true });
        const list = d.BEAST_IDS.filter((b) => d.BEASTS[b].role === 'attack').slice(+this.id * 3, +this.id * 3 + 3);
        list.forEach((b, i) => {
          this.pose(this.add(KIND.BEAST, d.BEAST_IDS.indexOf(b), i * 3.4 - 4.6, 6, { yaw: Math.PI + 0.6 }));
          this.pose(this.add(KIND.BEAST, d.BEAST_IDS.indexOf(b), i * 3.4 - 3, 8.5, { yaw: Math.PI + 0.6, size: d.BEAST_RULES.truth.size }));
        });
        this.add(KIND.DEPLOY, d.DEPLOY_IDS.indexOf('beast_den'), 6.2, 8, { yaw: Math.PI + 0.3 });
        ['beast_bone', 'hawk', 'storm_eagle'].forEach((q, i) => this.add(KIND.PROJECTILE, d.PROJECTILE_IDS.indexOf(q), i * 1.6 - 1.2, 3.6, { y: this.you.y + 1.9, yaw: Math.PI + 0.7, size: i === 2 ? 0.8 : 0.4 }));
        this.repeat(3, () => this.fx('beast_true', this.at(-3, 8.5), this.at(-3, 8.5), 3));
        const all = ['scrub_hound', ...list, 'mossback', 'long_elk', 'wild_aurochs'];
        this.send({ t: 'pack', beasts: all, units: all.map((b, i) => (i === 3 || i === 6 ? 0 : 90 + i)), hp: [70, 20, 100, 0, 200, 90, 0], maxHp: all.map((b, i) => [73, 100, 140, 0, 240, 100, 0][i]), orders: [2, 0, 1, 0, 3, 0, 0], back: [0, 0, 0, 7, 0, 0, 0], rage: [8, 26, 20, 3, 0, 0, 0], light: 0, stay: false });
        break;
      }
      case 'status': {
        show({ hud: false });
        const e = this.id === 'guard' ? this.add(KIND.MONSTER, 0, 1.4, 5, { yaw: Math.PI, team: -1 }) : this.add(KIND.PLAYER, 1, 1.4, 5, { yaw: Math.PI });
        if (this.id === 'swift') {
          this.repeat(0.5, () => this.add(KIND.PROJECTILE, d.PROJECTILE_IDS.indexOf('arrow'), 1.4, 5, { y: e.y + 1.3, yaw: -Math.PI / 2, size: 0.25, life: 0.8, vx: -20 }));
        }
        e.flags = FLAG[this.id.toUpperCase()] || 0;
        break;
      }
      case 'stress':
        // Twenty at once, again and again, to measure what an effect costs: compare with stress:none.
        show({ hud: false });
        this.repeat(1, () => {
          for (let i = 0; i < 20 && this.id !== 'none'; i++) this.fx(this.id, this.at((i % 5) * 2.4 - 5, 5 + Math.floor(i / 5) * 3, 0.1), this.at((i % 5) * 2.4 - 5, 5 + Math.floor(i / 5) * 3, 0.1), 2);
        });
        break;
      case 'at': {
        const [yaw = 0, pitch = -4] = this.extra.split('/').map(Number);
        show({ hud: false, yaw, pitch, distance: 6 });
        break;
      }
      case 'biome':
      case 'arena':
        show({ hud: false, yaw: Number(this.extra) || 0, pitch: -4, distance: 6 });
        break;
      case 'lens':
        // What the camera does when a prop (lens:tent:4.2/0 = metres behind you / which one) or a body is where it wants to be.
        show({ hud: false, pitch: -4 });
        if (this.id === 'body') this.add(KIND.PLAYER, 0, 1, -4, { hp: 100 });
        break;
      case 'camp':
        show({ hud: this.id === '', yaw: 270, pitch: -8 });
        break;
      case 'chest':
        show({ hud: false, yaw: 290, pitch: -14 });
        this.repeat(4, () => {});
        setTimeout(() => {
          const c = this.world.chests.find((q) => Math.abs(q.x + 2.4 - this.home.x) < 0.01);
          this.event('chest', { a: 2, b: c.id, x: c.x, y: c.y, z: c.z, v: c.type, s: 'storm_conduit' });
        }, 5000);
        break;
      default:
        show({});
        this.hud(this.id || 'full');
    }
  }

  // Plays the clip in the third part of the query, or runs through all of them.
  pose(e) {
    const one = ANIM.indexOf(this.extra);
    let i = one >= 0 ? one : 0;
    this.repeat(2.2, () => {
      e.anim = i;
      e.seq++;
      if (one < 0) i = (i + 1) % ANIM.length;
    });
  }

  // A pickup as the server sends it: epic and legendary ones need E, `choice` = one of two.
  loot(id, dx, dz, more = {}) {
    const rare = ['epic', 'legendary'].includes(this.data.ITEMS[id].rarity);
    return this.add(KIND.PICKUP, this.data.ITEM_IDS.indexOf(id), dx, dz, { team: -1, hp: 90, maxHp: 90, seq: rare ? 1 : 0, ...more });
  }

  // What a dead player is told about the one they watch.
  target(id, scope, count, index) {
    const c = this.data.CHARACTERS[this.data.CHAR_IDS[(id - 1) % this.data.CHAR_IDS.length]];
    const kit = c.abilities.map((s) => s[0]);
    return {
      t: 'target', id, name: NAMES[id - 1], charId: c.id, scope, count, index, hp: c.hp * 0.7, maxHp: c.hp, barrier: 20, level: 9, gold: 84, kills: 5,
      cd: [0, 1.4, 0, 9], cdMax: kit.map((a) => a.cd), charges: [1, 0, 1, 0], items: ['iron_scale', 'mirror_mask'], itemCount: [1, 1], upgrades: [`${kit[0].id}:1:0`],
    };
  }

  crowd() {
    const foes = [this.add(KIND.PLAYER, 1, -3, 12, { hp: 60, yaw: 3 }), this.add(KIND.MONSTER, 0, 3, 9, { team: -1, hp: 40, yaw: 3 })];
    foes[0].id = this.mode.teamSize + 1; // the first rival in the roster
    return foes;
  }

  hud(id) {
    const m = this.me;
    const { UPGRADE, POWERUP, ITEM } = this.offers();
    const over = { pause: 'pause', 'results-win': 'results', 'results-loss': 'results', 'results-duel': 'results' }[id];
    if (over) {
      if (over === 'pause') setTimeout(() => this.view({ dialog: 'pause' }), 500);
      else {
        const won = id === 'results-win';
        this.send({ t: 'result', place: won ? 1 : id === 'results-loss' ? 14 : 2, total: this.mode.players, won, kills: 6, damage: 4210, level: 12, seconds: 742, xp: won ? 940 : 310, unlocked: won ? [this.data.ACHIEVEMENTS[1].name] : [], masteryWins: 4 });
      }
      return;
    }
    const foes = this.crowd();
    if (id.startsWith('deck')) {
      const ids = Object.keys(this.data.CHARACTERS.blackjack.cards).slice(0, 12);
      const busy = id === 'deck-shuffle';
      this.send({ t: 'deck', ids, copies: ids.map((_, i) => (i ? 1 : 2)), added: ids[11] });
      const hand = { t: 'hand', next: busy ? '' : ids[9], gold: id === 'deck-open', left: busy ? 0 : 6, size: 13, reload: busy ? 2 : 0, reloadMax: 2, remain: ids.map((_, i) => (busy ? 0 : i % 2)), hand: 1, rank: '',
        run: 2, bonus: 0.03, count: 14, crowns: 0, hot: 0.08, dice: [], coin: [1], pot: 0, trick: '', reels: [], rolling: 0, stand: 0, standCards: 0, limit: 0 };
      this.send(hand);
      if (busy) this.repeat(2.5, () => { this.send({ ...hand, count: Math.random() }); this.event('fx', { a: YOU, x: this.you.x, y: this.you.y + 1, z: this.you.z, v: 2, s: 'shuffle' }); });
      if (id === 'deck-open') setTimeout(() => this.view({ held: 'scores' }), 600);
    } else if (id === 'full') {
      m.cd = [0, 3.2, 0, 14];
      m.charges = [1, 0, 2, 0];
    } else if (id === 'low') m.hp = m.maxHp * 0.17;
    else if (id === 'barrier') m.barrier = m.maxHp * 0.3;
    else if (id === 'downed') {
      this.you.flags = FLAG.DOWNED;
      this.you.anim = ANIM.indexOf('Downed');
      m.revive = 0.4;
      m.canMove = false;
    } else if (id === 'spectate') {
      m.alive = false;
      m.view = foes[0].id;
      this.remove(this.you);
      this.repeat(0.2, () => this.send(this.target(foes[0].id, 'all', 31, 4)));
    } else if (id === 'last-mate') {
      m.alive = false;
      m.view = 2;
      this.remove(this.you);
      this.add(KIND.PLAYER, 1, 0, 0, { id: 2, team: 1, hp: 70 });
      this.repeat(0.2, () => this.send(this.target(2, 'team', 1, 0)));
    } else if (id === 'loot') {
      ['trail_boots', 'storm_conduit', 'mirror_mask', 'twin_moon'].forEach((it, i) => this.loot(it, i * 2.2 - 3, 4 + i * 0.6, { anim: i === 3 ? 1 : 0 }));
    } else if (id === 'choice') {
      this.loot('storm_conduit', -1.1, 1.6, { seq: 2, team: 1, hp: 25, maxHp: 25 });
      this.loot('mirror_mask', 1.3, 1.6, { seq: 2, team: 1, hp: 25, maxHp: 25 });
    } else if (id === 'signs') {
      const { DEPLOY_IDS } = this.data;
      this.add(KIND.DEPLOY, DEPLOY_IDS.indexOf('turret'), -2.5, 7, { team: 1, yaw: 0.5 });
      this.add(KIND.DEPLOY, DEPLOY_IDS.indexOf('turret'), 2.5, 7, { team: 2, yaw: Math.PI });
      this.add(KIND.DEPLOY, DEPLOY_IDS.indexOf('banner'), -6, 26, { team: 1 });
      this.add(KIND.DEPLOY, DEPLOY_IDS.indexOf('flame_totem'), 6, 26, { team: 2 });
    } else if (id === 'storm') {
      this.send({ t: 'storm', x: this.home.x, z: this.home.z + 120, r: 100, nx: this.home.x, nz: this.home.z + 130, nr: 40, phase: 2, state: 'shrink', left: 38 });
    } else if (id === 'team' || id === 'revive') {
      for (let i = 1; i < 4; i++) this.add(KIND.PLAYER, i + 1, i * 2 - 4, 4.5, { id: i + 1, team: 1, hp: 90 - i * 22 });
      const mate = this.ents.find((e) => e.id === 2);
      if (id === 'revive') {
        Object.assign(mate, { x: this.you.x + 1.2, z: this.you.z + 1.6, flags: FLAG.DOWNED, anim: ANIM.indexOf('Downed') });
        this.repeat(4, () => { m.revive = 0; });
        this.reviving = true;
      }
    } else if (id === 'upgrade') this.send(UPGRADE);
    else if (id.startsWith('draft')) {
      this.send({ t: 'round', n: 2, scoreYou: 1, scoreFoe: 0, phase: 'pick', left: 25, last: 'won',
        foeItems: ['iron_scale', 'mirror_mask'], foeItemCount: [2, 1], foeUpgrades: this.target(2, 'all', 1, 0).upgrades, foeBoosts: ['boost_vigor', 'boost_vigor'] });
      this.send(id === 'draft-item' ? ITEM : POWERUP);
    } else if (id === 'duel') this.send({ t: 'round', n: 3, scoreYou: 1, scoreFoe: 1, phase: 'fight', left: 80 });
    else if (id === 'round-end') this.repeat(4, () => this.send({ t: 'round', n: 3, scoreYou: 2, scoreFoe: 1, phase: 'end', left: 3, last: 'won', foeItems: [], foeItemCount: [], foeUpgrades: [], foeBoosts: [] }));
    else if (id.startsWith('cup')) {
      const n = this.mode.players / this.mode.teamSize;
      const watch = id === 'cup-watch' || id === 'cup-result';
      const final = watch || id === 'cup-final' || id === 'cup-draw';
      const bracket = Array.from({ length: n }, (_, i) => i + 1);
      for (let k = n / 2, prev = bracket; k >= 1; k /= 2) {
        const known = final ? k > 1 : k === n / 2; // still running in the first stage: every third fight
        // A watcher lost the first fight; everybody else has won all of theirs.
        prev = Array.from({ length: k }, (_, i) => (!known || (!final && (id === 'cup-draft' || i % 3 === 2)) ? -1 : prev[2 * i + (watch && k === n / 2 && i === 0 ? 1 : (i % 2))]));
        bracket.push(...prev);
      }
      const phase = id === 'cup-draft' ? 'pick' : id === 'cup-watch' ? 'fight' : id === 'cup-final' || id === 'cup-draw' ? 'end' : 'wait';
      this.send({ t: 'round', n: final ? 5 : 1, scoreYou: final && !watch ? 1 : 0, scoreFoe: 0, phase, left: 25, last: id === 'cup-draft' || watch ? '' : id === 'cup-draw' ? 'draw' : 'won',
        foeItems: [], foeItemCount: [], foeUpgrades: [], foeBoosts: [],
        stage: final ? 'Final' : n === 16 ? 'Round of 16' : n === 8 ? 'Quarter-final' : 'Semi-final', toWin: final ? 2 : 1,
        foeTeam: watch ? -1 : final ? bracket[bracket.length - 2] : 2, fights: final ? (watch ? 1 : 0) : bracket.slice(n, n + n / 2).filter((t) => t < 0).length,
        bracket, finalWins: final ? [1, 0] : [] });
      if (watch) {
        m.alive = false;
        m.view = bracket[bracket.length - 3]; // one player in each team
        this.remove(this.you);
        if (!foes.some((f) => f.id === m.view)) this.add(KIND.PLAYER, 1, 0, 0, { id: m.view, team: m.view, hp: 70 });
        this.repeat(0.2, () => this.send(this.target(m.view, 'all', 2, 0)));
      }
      if (id === 'cup-result') this.send({ t: 'result', place: 9, total: this.mode.players, won: false, kills: 0, damage: 310, level: 3, seconds: 48, xp: 30, unlocked: [], masteryWins: 0 });
      if (id === 'cup-draft') this.send(POWERUP);
    } else if (id === 'countdown') this.repeat(4, () => this.send({ t: 'round', n: 3, scoreYou: 1, scoreFoe: 1, phase: 'countdown', left: 3 }));
    else if (id === 'scoreboard') {
      setTimeout(() => this.view({ held: 'scores' }), 600);
      for (let i = 0; i < 19; i++) this.event('kill', { a: 1 + (i * 7) % 11, b: 50 - i });
    } else if (id === 'chest' || id === 'open' || id === 'interrupt' || id === 'need') {
      const c = this.world.chests.find((q) => q.type === (id === 'chest' ? 1 : 2));
      if (id === 'need') this.repeat(3, () => this.event('need', { a: YOU, b: c.id, x: c.x, y: c.y, z: c.z, v: 93, s: 'gold' }));
      else if (id !== 'chest') {
        m.gold = 200;
        this.opening = true;
        this.repeat(2.6, () => {
          m.open = 0;
          this.fx('chest_open', c, c, 2);
        });
        if (id === 'interrupt') this.repeat(1.3, () => this.event('fx', { a: YOU, x: this.you.x, y: this.you.y, z: this.you.z, v: 0.5, s: 'interrupt' }));
      }
      const p = { x: c.x + 2, y: this.world.groundAt(c.x + 2, c.z, 200), z: c.z };
      this.send({ t: 'move', id: 2, kind: 'teleport', ...p, dur: 0, fly: false });
      setTimeout(() => this.view({ yaw: 290, pitch: -12 }), 700);
    } else if (id === 'item') this.repeat(5.5, () => this.event('item', { a: YOU, b: 1, s: 'void_crown' }));
    else if (id === 'announce') this.repeat(4, () => this.event('announce', { s: 'Ten players left' }));
    else if (id === 'feed') {
      this.repeat(1.5, () => this.event('feed', { a: this.tick % 3 ? 5 : YOU, b: 9, s: this.tick % 3 ? 'Juno eliminated Brakk' : 'Sandbox eliminated Wick' }));
    } else if (id === 'hurt') {
      this.repeat(1.2, () => this.event('hit', { a: foes[1].id, b: YOU, x: this.you.x, y: this.you.y + 1, z: this.you.z, v: 14 }));
    } else if (id === 'numbers') {
      const kinds = ['', '', 'crit', 'dot'];
      this.repeat(0.35, () => {
        const f = foes[this.tick % 2];
        this.event('hit', { a: YOU, b: f.id, x: f.x, y: f.y + 1.2, z: f.z, v: 8 + (this.tick % 40), s: kinds[this.tick % 4] });
      });
    } else if (id === 'drop') {
      this.you.flags = FLAG.DROPPING;
      const p = { x: this.you.x, y: this.you.y + 55, z: this.you.z };
      this.send({ t: 'move', id: 3, kind: 'teleport', ...p, dur: 0, fly: false });
      setTimeout(() => this.view({ yaw: 0, pitch: -24 }), 500);
    }
  }

  offers() {
    const kit = this.kit;
    const up = (slot, tier, i, over = []) => {
      const u = Object.values(kit[slot].upgrades[tier])[i];
      return { id: `${kit[slot].id}:${tier}:${i}`, name: u.name, desc: u.desc, tier, rarity: '', slot, icon: kit[slot].id, over: over.map((o) => `${kit[slot].id}:${o}`) };
    };
    const item = (id) => {
      const it = this.data.ITEMS[id];
      return { id, name: it.name, desc: it.desc, tier: 1, rarity: it.rarity, slot: -1, icon: id, over: [] };
    };
    const offer = (kind, cards, left) => ({ t: 'offer', offerId: 9, kind, cards, left });
    return {
      UPGRADE: offer('upgrade', [up(0, 1, 2), up(1, 3, 0, ['1:0', '1:2', '2:1']), up(3, 4, 0, ['4:1'])], -1),
      POWERUP: offer('powerup', [up(0, 2, 0), up(2, 3, 1), up(3, 1, 0)], 24),
      ITEM: offer('item', [item('iron_scale'), item('mirror_mask'), item('twin_moon')], 24),
    };
  }

  // ---- 20 times a second

  step() {
    const dt = TICK_MS / 1000;
    this.tick++;
    this.time += dt;
    for (const l of this.loops) {
      l.left -= dt;
      if (l.left > 0) continue;
      l.left += l.every;
      l.fn();
    }
    for (const e of [...this.ents]) {
      if (e.vx) e.x += e.vx * dt;
      if (e.armIn > 0) {
        e.armIn -= dt;
        if (e.armIn <= 0) e.anim = 1;
      }
      if (e.life !== undefined && (e.life -= dt) <= 0) this.remove(e);
    }
    if (this.opening) this.me.open = Math.min(1, this.me.open + dt / 2);
    if (this.reviving) this.me.revive = Math.min(1, this.me.revive + dt / 4);
    if (this.you.flags & FLAG.DROPPING && this.you.y < this.world.groundAt(this.you.x, this.you.z, 200) + 0.3) this.you.flags = 0;
    this.me.cd = this.me.cd.map((v, i) => (this.id === 'full' && v <= 0 && this.me.charges[i] === 0 ? this.me.cdMax[i] : Math.max(0, v - dt)));
    this.send({
      t: 'snap', tick: this.tick, ack: 0, gone: this.gone.splice(0), me: this.me, ev: this.events.splice(0),
      ents: this.ents.flatMap((e) => [e.id, e.kind, e.def, e.x, e.y, e.z, e.yaw, e.pitch, e.hp, e.maxHp, e.barrier, e.team, e.flags, e.anim, e.seq, e.size]),
    });
  }

  // Walking around works; abilities do not.
  fromClient(m) {
    if (m.t === 'input' && !this.ready) {
      this.ready = true;
      this.setup();
    }
    if (m.t === 'input' && this.you) Object.assign(this.you, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch });
    if (m.t === 'input' && this.aim) this.aim.log.push([performance.now(), m.x, m.y, m.z, m.yaw, m.pitch]);
    if (m.t === 'queue') this.send({ t: 'queued', mode: m.mode, humans: 1, need: MODES[m.mode].players, eta: 12 });
    else if (m.t === 'unqueue') this.send({ t: 'queued', mode: '', humans: 0, need: 0, eta: -1 });
    return true;
  }
}

// The real hit radius of a projectile: the `r` next to the first `projectile: id` in the game data.
function hitRadius(o, id) {
  if (!o || typeof o !== 'object') return 0;
  if (o.projectile === id && o.r) return o.r;
  for (const v of Object.values(o)) {
    const r = hitRadius(v, id);
    if (r) return r;
  }
  return 0;
}

// Every value that ?debug= understands. Shown as a list of links for an empty value.
export function listAll(data) {
  const of = (kind, ids) => ids.map((id) => `${kind}:${id}`);
  return {
    Screens: of('screen', SCREENS),
    HUD: of('hud', HUDS),
    Biomes: [...of('biome', Object.keys(BIOME).map((b) => b.toLowerCase())), 'arena'],
    Camps: ['camp:1', 'camp:2', 'camp:3'],
    Chests: ['chest:0', 'chest:1', 'chest:2'],
    Camera: ['lens:tent', 'lens:hut', 'lens:tower', 'lens:oak', 'lens:pine', 'lens:wall', 'lens:body'],
    Characters: of('char', data.CHAR_IDS),
    Monsters: of('monster', data.MONSTER_IDS),
    Beasts: [...of('beast', data.BEAST_IDS), ...of('coming', data.COMING_IDS)],
    Effects: of('fx', data.FX_IDS),
    Projectiles: of('projectile', data.PROJECTILE_IDS),
    Zones: of('zone', data.ZONE_IDS),
    Deployables: of('deploy', data.DEPLOY_IDS),
    'Status looks': of('status', Object.keys(FLAG).map((f) => f.toLowerCase())),
    Load: ['stress:none', 'stress:levelup', 'stress:explode'],
    'Items on the ground': of('item', data.ITEM_IDS),
    Sounds: of('sound', SOUNDS),
  };
}

export function showIndex(data, into) {
  into.classList.add('sandbox-index');
  into.replaceChildren(...Object.entries(listAll(data)).flatMap(([title, values]) => {
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    for (const v of values) {
      const a = document.createElement('a');
      a.href = `?debug=${v}`;
      a.textContent = v;
      p.append(a, ' ');
    }
    return [h, p];
  }));
}
