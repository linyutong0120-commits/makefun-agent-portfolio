// Fastest bulk IBAN checksum validator.
//
// One pass over the raw input bytes, no string decoding, no per-line
// allocation. A 256-entry table classifies each byte: digit 0-9,
// letter 50-75 (value+40, where the IBAN value A=10..Z=35), space -1,
// anything else -2 (punctuation and every byte of a non-ASCII letter:
// such a line can never match, and a non-ASCII first/second character
// is not an ASCII letter, so byte-wise handling gives the same answer
// as character-wise).
//
// The mod-97 remainder is accumulated in a double and only reduced
// when it grows past 1e13, so most characters cost a multiply-add and
// a predictable branch instead of a modulo. The first four characters
// are held back and folded in after the body, which is exactly the
// IBAN rearrangement. As soon as a line's answer is decided (bad
// leading letters, a letter in the check digits, an illegal character,
// a 35th character) the scan stops and the rest of the line is skipped
// with the native memchr behind Buffer.indexOf.
//
// Answers are written as bytes into a preallocated, doubling buffer.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Byte classification table.
const T = new Int8Array(256).fill(-2);
T[32] = -1; // space
for (let d = 0; d < 10; d++) T[48 + d] = d;
for (let i = 0; i < 26; i++) {
  T[65 + i] = 50 + i; // A-Z -> value 10+i, stored +40
  T[97 + i] = 50 + i; // a-z
}

let cap = n > 1048576 ? n : 1048576;
let out = Buffer.allocUnsafe(cap);
let o = 0;

const VALID = [32, 86, 65, 76, 73, 68, 10]; // " VALID\n"
const INVALID = [32, 73, 78, 86, 65, 76, 73, 68, 10]; // " INVALID\n"

let start = 0;
while (start < n) {
  let end = buf.indexOf(10, start);
  if (end === -1) end = n;

  let i = start;
  let c0 = 88; // 'X'
  let c1 = 88;
  let f0 = 0; // held-back first four: letter values, then check digits
  let f1 = 0;
  let f2 = 0;
  let f3 = 0;
  let pos = 0; // non-space characters seen
  let ok = true;

  // First character: must be an ASCII letter, else XX INVALID.
  while (i < end && buf[i] === 32) i++;
  if (i < end) {
    const b = buf[i];
    const t = T[b];
    if (t >= 50) { c0 = b & 223; f0 = t - 40; pos = 1; i++; }
  }
  // Second character: likewise; a lone letter is XX, not X + letter.
  if (pos === 1) {
    while (i < end && buf[i] === 32) i++;
    if (i < end) {
      const b = buf[i];
      const t = T[b];
      if (t >= 50) { c1 = b & 223; f1 = t - 40; pos = 2; i++; }
      else { c0 = 88; ok = false; }
    } else { c0 = 88; ok = false; }
  } else {
    ok = false;
  }
  // Check digits.
  if (ok) {
    while (i < end && buf[i] === 32) i++;
    if (i < end) {
      const t = T[buf[i]];
      if (t >= 0 && t <= 9) { f2 = t; pos = 3; i++; } else ok = false;
    } else ok = false;
  }
  if (ok) {
    while (i < end && buf[i] === 32) i++;
    if (i < end) {
      const t = T[buf[i]];
      if (t >= 0 && t <= 9) { f3 = t; pos = 4; i++; } else ok = false;
    } else ok = false;
  }
  // Body: tight loop, accumulate mod 97, reduce only past 1e13
  // (acc * 100 stays below 1e15, exact in a double).
  let acc = 0;
  if (ok) {
    for (; i < end; i++) {
      const b = buf[i];
      if (b === 32) continue;
      const t = T[b];
      if (t < 0) { ok = false; break; }
      if (acc >= 10000000000000) acc %= 97;
      acc = t <= 9 ? acc * 10 + t : acc * 100 + (t - 40);
      if (++pos > 34) { ok = false; break; }
    }
  }

  if (ok) {
    if (pos < 15) {
      ok = false;
    } else {
      let rem = acc % 97;
      rem = (rem * 100 + f0) % 97;
      rem = (rem * 100 + f1) % 97;
      rem = (rem * 10 + f2) % 97;
      rem = (rem * 10 + f3) % 97;
      ok = rem === 1;
    }
  }

  if (o + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger, 0, 0, o);
    out = bigger;
    cap *= 2;
  }
  out[o] = c0;
  out[o + 1] = c1;
  if (ok) {
    out.set(VALID, o + 2);
    o += 9;
  } else {
    out.set(INVALID, o + 2);
    o += 11;
  }

  start = end + 1;
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, out.subarray(0, o));
