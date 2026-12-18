# Fastest Log Secret Redactor

`main.ts` (plain JavaScript, Node 22 stdlib only) reads the sole file in
`$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes the redacted log to
`$MAKEFUN_OUTPUT_DIR/<id>.out` (fallback `/output`), applying the brief's
three replacements in order: API keys, then emails, then cards.

## Why it is fast

- **Latin1 byte mapping.** All patterns and matches are ASCII; non-ASCII
  appears only outside matches. Decoding as latin1 maps each byte to one
  code unit, multi-byte sequences become non-word runs (the same `\b`
  behaviour as the decoded characters), and re-encoding reproduces every
  untouched byte exactly — no UTF-8 decode/encode validation.
- **Email scan anchored on `@`.** The email regex dominates the reference
  (~90 ms of ~85–200 ms on the 1.8 MB practice log locally, depending on
  CPU contention): its greedy local part retries from every position in
  long word runs. The replacement scan uses `indexOf('@')`, expands the
  local part left over `[\w.%+-]` (the leftmost start that reaches this
  `@`), expands the domain run right over `[A-Za-z0-9.-]`, and picks the
  rightmost dot with ≥1 domain char before it and ≥2 letters after it —
  exactly where greedy backtracking lands — ending after the following
  letter run. Failed `@`s resume scanning after them, so a later match
  can still start inside a failed domain (`a@b.c@y.org`).
- Keys and cards keep V8's native `replace` (a few ms each), with cheap
  `includes` probes skipping the key/email passes when they cannot match.

## Verification

- Byte-exact (`cmp`) on all 4 public examples, including the 1.8 MB
  practice log.
- Email scan fuzz-checked against the regex: 20,000 random strings over
  the pattern alphabet plus the brief's edge cases (`a@b.co1`,
  `a@b.com.x@y.org`, `a@.com`, `a@..com`, …), zero mismatches.
- Full pipeline fuzzed against the three-regex reference on ~350 KB of
  random text seeded with real keys/emails/cards: byte-identical.
- In-process timing on the practice log (shared, contended CPU, best of
  30): ~10.5–11.8 ms vs ~197–277 ms for the UTF-8 three-replace
  reference measured beside it.
