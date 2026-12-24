// Rules for names and passwords, and recovery codes. Pure functions, no storage.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ApiError } from './errors.js';

export const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{2,15}$/;
const RESERVED = /^(guest|admin|administrator|moderator|mod|server|system|support|bot)([-_0-9]|$)/i;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

// ---- names ----

// Public names appear on the leaderboard and above characters, so the crudest words are refused. The
// lists are short on purpose: a filter that also hits ordinary names annoys more people than it helps.
// SOLID words are refused anywhere in a name, ALONE words only as a whole part of it, because they are
// inside ordinary words (grape, therapist, cocktail).
const SOLID = [
  'fuck', 'shithead', 'bullshit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'asshole', 'arsehole', 'motherfuck',
  'dickhead', 'wanker', 'hitler', 'childporn', 'blowjob', 'kkk',
];
const ALONE = new Set([
  'shit', 'fag', 'fags', 'slut', 'sluts', 'rape', 'raper', 'rapist', 'dicks', 'cock', 'cocks', 'penis', 'vagina', 'pussy', 'porn', 'nazi',
  'nazis', 'twat', 'cum', 'anal', 'retard', 'spic', 'kike', 'paki', 'tranny', 'pedo', 'paedo', 'jizz', 'tits', 'ass', 'arse',
]);
const FINE = /scunthorpe|penistone|shitake/g;
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };

export function isAbusive(name) {
  // "F_u_c_k" is one word in single letters; "Bush_Itay" is two words and no hit.
  const parts = [];
  for (const text of [name, name.replace(/([a-z])([A-Z])/g, '$1_$2')]) {
    let single = false;
    for (const w of text.toLowerCase().split(/[_-]+/).filter(Boolean)) {
      if (w.length === 1 && single) parts[parts.length - 1] += w;
      else parts.push(w);
      single = w.length === 1;
    }
  }
  const words = [...parts, name.toLowerCase().replace(/[_-]/g, '')];
  return words.some((raw, i) => {
    const whole = i === words.length - 1;
    const forms = [raw.replace(/[0-9]/g, (d) => SWAPS[d] || d), raw.replace(/[0-9]/g, '')];
    return forms.some((form) => [form, form.replace(/(.)\1{2,}/g, '$1$1'), form.replace(/(.)\1{2,}/g, '$1')].some((f) => {
      const w = f.replace(FINE, '');
      // The joined name only counts as a whole: across a word boundary, ordinary names make bad words.
      return ALONE.has(w) || (whole ? SOLID.includes(w) : SOLID.some((s) => w.includes(s)));
    }));
  });
}

export function checkName(name) {
  if (typeof name !== 'string' || !NAME.test(name)) {
    throw new ApiError(400, 'bad_username', 'Usernames are 3 to 16 letters, digits, _ or -, starting with a letter or digit.');
  }
  if (RESERVED.test(name)) throw new ApiError(400, 'bad_username', 'That username is reserved.');
  if (isAbusive(name)) throw new ApiError(400, 'bad_username', 'Please choose another username.');
  return name;
}

// ---- passwords ----

// The 19,640 most common passwords, from Django's CommonPasswordValidator (list by Royce Williams).
const COMMON = new Set(readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8').split('\n').filter(Boolean));
for (const w of ['roguelike', 'battleroyale', 'warden', 'kestrel', 'cinder', 'rivet']) COMMON.add(w);

function isCommon(password) {
  const p = password.toLowerCase();
  // "Password1!" and "dragon12" are what guessing programs try right after the list itself.
  const base = p.replace(/[^\p{L}]{1,4}$/u, '');
  return COMMON.has(p) || COMMON.has(p.replace(/[^\p{L}\p{N}]/gu, '')) || (base.length >= 4 && COMMON.has(base));
}

export function checkPassword(password, name) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new ApiError(400, 'bad_password', 'Passwords need 8 to 128 characters.');
  }
  if (CONTROL.test(password)) throw new ApiError(400, 'bad_password', 'Passwords cannot contain control characters.');
  if (new Set(password).size < 4 || (name.length > 3 && password.toLowerCase().includes(name.toLowerCase())) || isCommon(password)) {
    throw new ApiError(400, 'bad_password', 'That password is too easy to guess.');
  }
  return password;
}

// What somebody types into a login form. Only things that can never be right are refused here.
// `what` names the second secret in the message.
export function checkLogin(username, password, what = 'password') {
  if (typeof username !== 'string' || typeof password !== 'string') throw new ApiError(400, 'bad_request', `Username and ${what} are required.`);
  if (CONTROL.test(username) || CONTROL.test(password)) throw new ApiError(400, 'bad_request', 'Control characters are not allowed.');
}

// ---- recovery codes ----

// Without an email address this code is the only way back into an account whose password is forgotten.
// 100 random bits: nobody can guess it, so a fast hash is enough to store it.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789'; // no I, L, O, U
const sha = (s) => createHash('sha256').update(s).digest('hex');

export function newRecoveryCode() {
  const chars = [...randomBytes(20)].map((b) => CODE_CHARS[b & 31]).join('');
  const code = chars.match(/.{5}/g).join('-');
  return { code, hash: hashRecoveryCode(code) };
}

export function hashRecoveryCode(code) {
  const clean = String(code).slice(0, 64).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  return sha(`recovery:${clean}`);
}
