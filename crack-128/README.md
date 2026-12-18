# Crack 128 Big Numbers — fastest Python factorer

`main.py` (Python 3.13, standard library only) reads the one file in
`$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes the matching `.out`
file in `$MAKEFUN_OUTPUT_DIR` (fallback `/output`): one line per input
integer, its prime factors in non-decreasing order with multiplicity.

## Approach

1. **Strip 2s and deduplicate.** The exponent of 2 comes from the
   trailing-zero count; repeated inputs are factored once.
2. **Batch small-factor sieve.** `table.bin` (8 KiB) holds the primorial
   of the odd primes up to 20,000 and that prime list. One reduction of
   the primorial modulo the product of all odd parts, then one gcd per
   number, reveals every distinct prime factor ≤ 20,000 simultaneously —
   far cheaper than trial-dividing each number by 2,261 primes. The
   small gcd is trial-divided to name the primes, which are then divided
   out of the number with multiplicity.
3. **Primality.** A cofactor with no factor ≤ 20,000 is prime outright
   when ≤ 20,000². Above that, deterministic Miller–Rabin with the base
   set shrunk by proven size thresholds: {2, 7, 61} below 2³², the first
   prime bases below their smallest strong pseudoprimes, and the seven
   bases that decide every integer below 2⁶⁴ above that. Strong
   pseudoprimes and Carmichael numbers are therefore factored, not
   passed as prime.
4. **Perfect powers.** Squares are split with `isqrt` and cubes with a
   float cube root corrected exactly, so prime squares/cubes never pay
   Pollard-rho prices.
5. **Pollard rho, Brent blocks.** Remaining composites use Brent's
   doubling blocks with the anchor at the block start checked
   immediately (no separate advance phase), a gcd every 32 steps, and
   the difference product accumulated four steps at a time before a
   modular reduction — the fastest inner-loop shape measured in
   CPython. Parameters derive deterministically from n; an over-long
   run or an exact repeat restarts with the next polynomial, so repeat
   runs write identical bytes.

## Local timing (Python 3.12, shared CPU; grader runs 3.13)

Whole-process runs including interpreter start, outputs verified by
re-multiplying factors and primality-checking each one:

- Brief example (3 numbers): exact match, ~70 ms.
- Edge example (15 numbers incl. 2⁶²−1, largest prime below 2⁶², 2⁶¹,
  3³⁹, a prime square, pseudoprimes 2047 and 3215031751, 561): exact
  match, ~100 ms.
- One product of two ~2³¹ primes: ~29 ms of rho time (the rules quote
  ~40 ms for a plain Pollard–Brent on a grader-like machine).
- A synthetic 128-number mix at the rules' stated hard-number limits
  (5 semiprimes with both factors > 2²⁸, 6 more with both > 2²⁴,
  40 mid-sized products, 40 triple products, 37 primes): ~0.26–0.45 s
  in-process on this noisy shared CPU, inside the 0.75 s cap.
