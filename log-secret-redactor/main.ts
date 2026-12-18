// Fastest log secret redactor.
//
// The three patterns are pure ASCII and every match is ASCII, while the
// input is valid UTF-8 with non-ASCII only outside matches. Decoding the
// file as latin1 maps each byte to one code unit, so ASCII bytes keep
// their identity, multi-byte sequences become runs of non-word code
// units (exactly how \b treats the decoded characters: neither is a
// word character), and re-encoding as latin1 reproduces every untouched
// byte exactly. That skips UTF-8 decode/encode validation entirely.
//
// Keys and cards use V8's native replace (a few ms on the practice log).
// The email pattern is the expensive one: its greedy local part makes
// the regex engine retry from every position inside long word runs
// (~90 ms on the practice log). It is replaced by an equivalent scan
// anchored on '@' via indexOf:
//
//   * A match's local part is the maximal run of [\w.%+-] ending at the
//     '@' (bounded by where the previous match ended): the regex takes
//     the leftmost start that can reach this '@', which is the run's
//     start, and no match can use an earlier '@' once this one is the
//     first that works, since neither side of the pattern admits '@'.
//   * The domain is the maximal run of [A-Za-z0-9.-] after the '@'.
//     Greedy backtracking picks the rightmost '.' in that run with at
//     least one domain character before it and at least two letters
//     after it; the match ends after the full letter run following
//     that dot (so a@b.co1 -> [EMAIL]1, a@b.com.x@y.org matches
//     a@b.com then .x@y.org).
//   * If either side fails, scanning resumes after this '@'; a later
//     match may still start inside this domain run (a@b.c@y.org).
//
// Equivalence was fuzz-checked against the regex on random strings
// over the pattern's alphabet plus the brief's edge cases.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Character classes as 256-entry tables (latin1 code units).
const LOCAL = new Uint8Array(256); // [\w.%+-]
const DOMAIN = new Uint8Array(256); // [A-Za-z0-9.-]
const LETTER = new Uint8Array(256); // [A-Za-z]
for (let c = 48; c <= 57; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; } // 0-9
for (let c = 65; c <= 90; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; LETTER[c] = 1; } // A-Z
for (let c = 97; c <= 122; c++) { LOCAL[c] = 1; DOMAIN[c] = 1; LETTER[c] = 1; } // a-z
LOCAL[95] = 1; // _
LOCAL[46] = 1; DOMAIN[46] = 1; // .
LOCAL[37] = 1; // %
LOCAL[43] = 1; // +
LOCAL[45] = 1; DOMAIN[45] = 1; // -

function redactEmails(text) {
  const n = text.length;
  let parts = null;
  let last = 0; // end of the previous match; output before it is settled
  let from = 0; // where to search for the next '@'
  for (;;) {
    const at = text.indexOf('@', from);
    if (at < 0) break;
    let start = at;
    while (start > last && LOCAL[text.charCodeAt(start - 1)]) start--;
    if (start === at) { from = at + 1; continue; }
    let runEnd = at + 1;
    while (runEnd < n && DOMAIN[text.charCodeAt(runEnd)]) runEnd++;
    let end = -1;
    // Rightmost '.' with >=1 domain char before it (p > at + 1) and
    // >=2 letters after it.
    for (let p = runEnd - 1; p > at + 1; p--) {
      if (text.charCodeAt(p) === 46 && p + 2 < n &&
          LETTER[text.charCodeAt(p + 1)] && LETTER[text.charCodeAt(p + 2)]) {
        end = p + 3;
        while (end < n && LETTER[text.charCodeAt(end)]) end++;
        break;
      }
    }
    if (end < 0) { from = at + 1; continue; }
    if (!parts) parts = [];
    parts.push(text.slice(last, start), '[EMAIL]');
    last = end;
    from = end;
  }
  if (!parts) return text;
  parts.push(text.slice(last));
  return parts.join('');
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];

let text = readFileSync(join(inDir, name), 'latin1');
if (text.includes('_')) {
  text = text.replace(/(?:[sp]k|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');
}
if (text.includes('@')) {
  text = redactEmails(text);
}
text = text.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

writeFileSync(join(outDir, name.replace(/\.in$/, '.out')), text, 'latin1');
