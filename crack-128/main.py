"""Factor up to 128 integers below 2^62, fast.

Pipeline:
  1. Strip factors of 2 by trailing-zero count; deduplicate inputs.
  2. One batch gcd against the primorial of the odd primes <= 20000
     (table.bin): P mod (product of all odd parts), then a gcd per number,
     reveals every distinct prime factor <= 20000 at once.  Those primes
     are identified by trial-dividing the (small) gcd, and divided out
     with multiplicity.
  3. A remaining cofactor with no factor <= 20000 is prime if it is
     <= 20000^2; otherwise a deterministic Miller-Rabin test decides,
     with the base set shrunk by the proven thresholds for its size
     (2,7,61 below 2^32; first prime bases below their smallest strong
     pseudoprimes; the seven bases that decide everything below 2^64
     above that).
  4. Perfect squares/cubes are split with isqrt / a float cube root
     corrected exactly, so prime powers never reach rho.
  5. Anything else composite goes to Pollard's rho with Brent's
     doubling blocks (anchor at the block start, checked immediately),
     a gcd every 32 steps, and the difference product accumulated four
     steps at a time without a modular reduction in between, which is
     measurably faster in CPython than reducing every step.  Parameters
     are derived deterministically from n, and an over-long run restarts
     with the next polynomial, so both graded runs write identical bytes.
"""
import os
from math import gcd, isqrt

# Odd primes <= 20000 and their primorial, built by a tiny sieve at startup
# (a few ms) so the entry is pure source text with no binary table file.
def _sieve(limit=20000):
    flags = bytearray(b"\x01") * (limit + 1)
    flags[0:2] = b"\x00\x00"
    for i in range(2, int(limit ** 0.5) + 1):
        if flags[i]:
            flags[i * i::i] = b"\x00" * len(flags[i * i::i])
    return [i for i in range(3, limit + 1, 2) if flags[i]]


_PRIMES = _sieve()
_PRIMORIAL = 1
for _p in _PRIMES:
    _PRIMORIAL *= _p
_B2 = 20000 * 20000


def _is_prime(n):
    """Deterministic for n < 2^64; n odd, > 20000^2, no factor <= 20000."""
    d = n - 1
    s = (d & -d).bit_length() - 1
    d >>= s
    if n < 4294967296:
        bases = (2, 7, 61)
    elif n < 2152302898747:
        bases = (2, 3, 5, 7, 11)
    elif n < 3474749660383:
        bases = (2, 3, 5, 7, 11, 13)
    else:
        bases = (2, 325, 9375, 28178, 450775, 9780504, 1795265022)
    for a in bases:
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(s - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def _rho(n):
    """A proper factor of composite n (no factor <= 20000)."""
    c = 1 + n % 999983
    y = 2 + (n >> 32) % 1000003
    while True:  # restart with the next polynomial if a run drags
        r = 32
        g = 1
        while g == 1 and r <= 262144:
            x = y
            k = 0
            while k < r:
                ys = y
                q = 1
                # 32 steps: difference product reduced every 4 steps.
                for _ in range(8):
                    y = (y * y + c) % n
                    d = x - y
                    y = (y * y + c) % n
                    d *= x - y
                    y = (y * y + c) % n
                    d *= x - y
                    y = (y * y + c) % n
                    q = q * d * (x - y) % n
                g = gcd(q, n)
                if g != 1:
                    break
                k += 32
            r <<= 1
        if g == 1:
            c += 1
            y += 1
            continue
        if g == n:  # both factors landed in one segment: replay it
            g = 1
            while g == 1:
                ys = (ys * ys + c) % n
                g = gcd(x - ys, n)
            if g == n:  # exact repeat mod n; try another polynomial
                c += 1
                y += 1
                continue
        return g


def _factor_cofactor(m, out):
    """Append prime factors of m; m has no prime factor <= 20000."""
    stack = [m]
    while stack:
        m = stack.pop()
        if m == 1:
            continue
        if m <= _B2:
            out.append(m)
            continue
        r = isqrt(m)
        if r * r == m:
            stack.append(r)
            stack.append(r)
            continue
        # Perfect cube (prime cubes would otherwise cost rho ~sqrt(p)).
        r = int(m ** (1.0 / 3.0)) + 1
        while r * r * r > m:
            r -= 1
        while (r + 1) * (r + 1) * (r + 1) <= m:
            r += 1
        if r * r * r == m:
            stack.append(r)
            stack.append(r)
            stack.append(r)
            continue
        if _is_prime(m):
            out.append(m)
            continue
        d = _rho(m)
        stack.append(d)
        stack.append(m // d)


def _factor_all(values):
    """Map each distinct input value to its sorted list of prime factors."""
    result = {}
    odd = {}
    for v in values:
        if v in result or v in odd:
            continue
        e = (v & -v).bit_length() - 1
        odd[v] = (v >> e, e)
    # Batch gcd: one big reduction, then a small gcd per number.
    prod = 1
    for m, _ in odd.values():
        if m > 1:
            prod *= m
    rem = _PRIMORIAL % prod if prod > 1 else 0
    primes = _PRIMES
    for v, (m, e) in odd.items():
        out = [2] * e
        if m > 1:
            g = gcd(m, rem % m)
            if g > 1:
                # Identify the distinct small primes inside g, divide out.
                rest = g
                for p in primes:
                    if p * p > rest:
                        break
                    if rest % p == 0:
                        while rest % p == 0:
                            rest //= p
                        while m % p == 0:
                            out.append(p)
                            m //= p
                if rest > 1:  # leftover of g is prime
                    while m % rest == 0:
                        out.append(rest)
                        m //= rest
            if m > 1:
                _factor_cofactor(m, out)
        out.sort()
        result[v] = out
    return result


def main():
    indir = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    outdir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name = os.listdir(indir)[0]
    with open(os.path.join(indir, name), "rb") as f:
        nums = list(map(int, f.read().split()))
    values = nums[1:1 + nums[0]]
    factors = _factor_all(values)
    text = "\n".join(" ".join(map(str, factors[v])) for v in values) + "\n"
    os.makedirs(outdir, exist_ok=True)
    outname = name[:-3] + ".out" if name.endswith(".in") else name + ".out"
    with open(os.path.join(outdir, outname), "w") as f:
        f.write(text)


if __name__ == "__main__":
    main()
