# Fastest Bulk IBAN Checksum Validator

`main.ts` (plain JavaScript, Node 22 standard library only) reads the
sole file in `$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes one
`CC VALID` / `CC INVALID` / `XX INVALID` line per input line to the
matching `.out` file in `$MAKEFUN_OUTPUT_DIR` (fallback `/output`).

## Approach

- **Raw bytes, one pass.** No string decoding and no per-line
  allocation. A 256-entry table classifies each byte: digit 0–9,
  letter 50–75 (IBAN value A=10…Z=35, stored +40; lower case maps the
  same), space, or "other". Punctuation and every byte of a non-ASCII
  letter are "other": such a line can never match the pattern, and a
  non-ASCII first/second character is not an ASCII letter, so
  byte-wise handling gives exactly the character-wise answers.
- **Deferred mod 97.** The body (from character 5) is accumulated in
  a double — `acc*10+d` for digits, `acc*100+v` for letters — and
  reduced mod 97 only when it passes 1e13 (`acc*100 < 1e15` stays
  exact), so most characters cost a multiply-add instead of a modulo.
  The first four characters are held back and folded in last, which
  is precisely the IBAN rearrangement.
- **Early exit.** A line's scan stops as soon as its answer is
  decided: bad leading letters (XX), a letter in the check digits, an
  illegal character, or a 35th character. Line ends are found with
  the native memchr behind `Buffer.indexOf`.
- **Byte output.** Answers are written directly into a preallocated,
  doubling buffer; no string building or joining.

## Verification

- All three kit examples (`ex1-brief`, `ex2-edges`, `p1-practice`,
  ~95k lines) reproduce the reference outputs byte-for-byte.
- A 10,000-line fuzz (generated valid IBANs in mixed case/spacing
  plus random junk with punctuation and non-ASCII letters) matches an
  independent Python reference implementation with zero mismatches.
- Practice file (~95k lines, 2.7 MB) runs in ~340 ms wall locally
  including Node startup, on a throttled shared CPU.
