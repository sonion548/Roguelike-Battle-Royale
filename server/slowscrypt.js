// Standard scrypt (RFC 7914), the same result as crypto.scrypt, but done in short slices with pauses.
//
// crypto.scrypt cannot be interrupted. On a host that gives the server a fraction of a CPU core, one
// password check uses up the processor time of a second or more, and every running match stands still
// meanwhile. Here the work is spread out instead: the player who signs in waits a little longer, the
// matches go on. It runs as a worker thread (see hasher.js), one job at a time.
import { pbkdf2Sync } from 'node:crypto';
import { parentPort } from 'node:worker_threads';

const rotl = (a, b) => (a << b) | (a >>> (32 - b));

// One Salsa20/8 step of BlockMix: prev ^= inp[ii...], permute, write to out[oi...].
/* eslint-disable one-var, one-var-declaration-per-line, no-param-reassign */
function salsa(prev, pi, inp, ii, out, oi) {
  const y00 = prev[pi++] ^ inp[ii++], y01 = prev[pi++] ^ inp[ii++], y02 = prev[pi++] ^ inp[ii++], y03 = prev[pi++] ^ inp[ii++];
  const y04 = prev[pi++] ^ inp[ii++], y05 = prev[pi++] ^ inp[ii++], y06 = prev[pi++] ^ inp[ii++], y07 = prev[pi++] ^ inp[ii++];
  const y08 = prev[pi++] ^ inp[ii++], y09 = prev[pi++] ^ inp[ii++], y10 = prev[pi++] ^ inp[ii++], y11 = prev[pi++] ^ inp[ii++];
  const y12 = prev[pi++] ^ inp[ii++], y13 = prev[pi++] ^ inp[ii++], y14 = prev[pi++] ^ inp[ii++], y15 = prev[pi++] ^ inp[ii++];
  let x00 = y00, x01 = y01, x02 = y02, x03 = y03, x04 = y04, x05 = y05, x06 = y06, x07 = y07;
  let x08 = y08, x09 = y09, x10 = y10, x11 = y11, x12 = y12, x13 = y13, x14 = y14, x15 = y15;
  for (let i = 0; i < 8; i += 2) {
    x04 ^= rotl((x00 + x12) | 0, 7); x08 ^= rotl((x04 + x00) | 0, 9); x12 ^= rotl((x08 + x04) | 0, 13); x00 ^= rotl((x12 + x08) | 0, 18);
    x09 ^= rotl((x05 + x01) | 0, 7); x13 ^= rotl((x09 + x05) | 0, 9); x01 ^= rotl((x13 + x09) | 0, 13); x05 ^= rotl((x01 + x13) | 0, 18);
    x14 ^= rotl((x10 + x06) | 0, 7); x02 ^= rotl((x14 + x10) | 0, 9); x06 ^= rotl((x02 + x14) | 0, 13); x10 ^= rotl((x06 + x02) | 0, 18);
    x03 ^= rotl((x15 + x11) | 0, 7); x07 ^= rotl((x03 + x15) | 0, 9); x11 ^= rotl((x07 + x03) | 0, 13); x15 ^= rotl((x11 + x07) | 0, 18);
    x01 ^= rotl((x00 + x03) | 0, 7); x02 ^= rotl((x01 + x00) | 0, 9); x03 ^= rotl((x02 + x01) | 0, 13); x00 ^= rotl((x03 + x02) | 0, 18);
    x06 ^= rotl((x05 + x04) | 0, 7); x07 ^= rotl((x06 + x05) | 0, 9); x04 ^= rotl((x07 + x06) | 0, 13); x05 ^= rotl((x04 + x07) | 0, 18);
    x11 ^= rotl((x10 + x09) | 0, 7); x08 ^= rotl((x11 + x10) | 0, 9); x09 ^= rotl((x08 + x11) | 0, 13); x10 ^= rotl((x09 + x08) | 0, 18);
    x12 ^= rotl((x15 + x14) | 0, 7); x13 ^= rotl((x12 + x15) | 0, 9); x14 ^= rotl((x13 + x12) | 0, 13); x15 ^= rotl((x14 + x13) | 0, 18);
  }
  out[oi++] = (y00 + x00) | 0; out[oi++] = (y01 + x01) | 0; out[oi++] = (y02 + x02) | 0; out[oi++] = (y03 + x03) | 0;
  out[oi++] = (y04 + x04) | 0; out[oi++] = (y05 + x05) | 0; out[oi++] = (y06 + x06) | 0; out[oi++] = (y07 + x07) | 0;
  out[oi++] = (y08 + x08) | 0; out[oi++] = (y09 + x09) | 0; out[oi++] = (y10 + x10) | 0; out[oi++] = (y11 + x11) | 0;
  out[oi++] = (y12 + x12) | 0; out[oi++] = (y13 + x13) | 0; out[oi++] = (y14 + x14) | 0; out[oi++] = (y15 + x15) | 0;
}
/* eslint-enable one-var, one-var-declaration-per-line, no-param-reassign */

// Even blocks go to the first half of the output, odd ones to the second.
function blockMix(inp, ii, out, oi, r) {
  let head = oi;
  let tail = oi + 16 * r;
  for (let i = 0; i < 16; i++) out[tail + i] = inp[ii + (2 * r - 1) * 16 + i];
  for (let i = 0; i < r; i++, head += 16) {
    salsa(out, tail, inp, ii, out, head);
    ii += 16;
    if (i > 0) tail += 16;
    salsa(out, head, inp, ii, out, tail);
    ii += 16;
  }
}

// pause() is awaited after every slice of about sliceMs.
export async function slicedScrypt(password, salt, keyLength, { N, r, p }, sliceMs, pause) {
  const size = 32 * r; // words in one block
  const B = pbkdf2Sync(password, salt, 1, p * 128 * r, 'sha256');
  const words = new Uint32Array(B.buffer.slice(B.byteOffset, B.byteOffset + B.length)); // little-endian, like every platform Node runs on
  const V = new Uint32Array(size * N);
  const tmp = new Uint32Array(size);
  let end = performance.now() + sliceMs;
  const rest = async () => {
    await pause();
    end = performance.now() + sliceMs;
  };
  for (let part = 0; part < p; part++) {
    const X = words.subarray(part * size, (part + 1) * size);
    V.set(X, 0);
    for (let i = 1; i < N; i++) {
      blockMix(V, (i - 1) * size, V, i * size, r);
      if (i % 32 === 0 && performance.now() > end) await rest();
    }
    blockMix(V, (N - 1) * size, X, 0, r);
    for (let i = 0; i < N; i++) {
      const j = (X[size - 16] & (N - 1)) * size;
      for (let k = 0; k < size; k++) tmp[k] = X[k] ^ V[j + k];
      blockMix(tmp, 0, X, 0, r);
      if (i % 32 === 31 && performance.now() > end) await rest();
    }
  }
  return pbkdf2Sync(password, Buffer.from(words.buffer), 1, keyLength, 'sha256');
}

if (parentPort) {
  parentPort.on('message', async ({ id, password, salt, keyLength, params, sliceMs, pauseMs }) => {
    try {
      const key = await slicedScrypt(password, salt, keyLength, params, sliceMs, () => new Promise((r) => setTimeout(r, pauseMs)));
      parentPort.postMessage({ id, key });
    } catch (err) {
      parentPort.postMessage({ id, error: err.message });
    }
  });
}
