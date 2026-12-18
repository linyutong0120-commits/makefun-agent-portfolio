"""Futoshiki solver: bitmask domains, queue propagation, MRV branching.

Propagation rules, applied to a fixed point at every search node:
  * a singleton cell removes its value from every row/column peer;
  * an inequality a < b trims a below b's largest remaining value and
    b above a's smallest remaining value (bounds flow through empty
    cells, so chains tighten without any cell being filled);
  * a value that fits in only one cell of a row/column (hidden single)
    is placed there.
Branching picks the open cell with the fewest candidates (MRV).
Domains are small ints (bit v-1 set = value v still possible), copied
per branch; the grid is at most 8x8 so a copy is at most 64 ints.
"""
import os

_POP = [bin(i).count("1") for i in range(256)]
_GEOM = {}


def _geometry(n):
    """Peers and row/column units for size n, cached across a batch."""
    got = _GEOM.get(n)
    if got is None:
        peers = []
        for r in range(n):
            for c in range(n):
                ps = [r * n + cc for cc in range(n) if cc != c]
                ps += [rr * n + c for rr in range(n) if rr != r]
                peers.append(tuple(ps))
        units = []
        for r in range(n):
            units.append(tuple(r * n + c for c in range(n)))
        for c in range(n):
            units.append(tuple(r * n + c for r in range(n)))
        got = (peers, units)
        _GEOM[n] = got
    return got


def solve(n, givens, ineqs):
    ncells = n * n
    full = (1 << n) - 1
    peers, units = _geometry(n)
    gt = [[] for _ in range(ncells)]   # gt[i]: cells that must exceed i
    lt = [[] for _ in range(ncells)]   # lt[i]: cells that must be below i
    for a, b in ineqs:
        gt[a].append(b)
        lt[b].append(a)
    gt = [tuple(x) for x in gt]
    lt = [tuple(x) for x in lt]

    # Chain bounds: a cell below a chain of k cells is at most n-k, etc.
    lo = [1] * ncells
    hi = [n] * ncells
    for _ in range(n):
        changed = False
        for a, b in ineqs:
            if lo[b] < lo[a] + 1:
                lo[b] = lo[a] + 1
                changed = True
            if hi[a] > hi[b] - 1:
                hi[a] = hi[b] - 1
                changed = True
        if not changed:
            break

    dom0 = []
    for i, g in enumerate(givens):
        if g:
            dom0.append(1 << (g - 1))
        else:
            dom0.append(full & ~((1 << (lo[i] - 1)) - 1) & ((1 << hi[i]) - 1))

    def propagate(dom, stack):
        """Shrink dom in place to the propagation fixed point.

        stack holds cells whose domain just changed.  Returns False on
        contradiction.  Singleton peer-removal runs once per cell per
        call (domains only shrink); inequality bounds re-run only when
        the cell's min or max actually moved.
        """
        inq = bytearray(ncells)
        for i in stack:
            inq[i] = 1
        single_done = bytearray(ncells)
        last_min = [-1] * ncells
        last_max = [-1] * ncells
        while True:
            while stack:
                i = stack.pop()
                inq[i] = 0
                d = dom[i]
                if not d:
                    return False
                if d & (d - 1) == 0:
                    if not single_done[i]:
                        single_done[i] = 1
                        nd = ~d
                        for p in peers[i]:
                            dp = dom[p]
                            if dp & d:
                                dp &= nd
                                if not dp:
                                    return False
                                dom[p] = dp
                                if not inq[p]:
                                    inq[p] = 1
                                    stack.append(p)
                mn = (d & -d).bit_length()      # smallest value
                mx = d.bit_length()             # largest value
                if mn != last_min[i]:
                    last_min[i] = mn
                    keep = full ^ ((1 << mn) - 1)   # values > mn
                    for j in gt[i]:
                        dj = dom[j]
                        nj = dj & keep
                        if nj != dj:
                            if not nj:
                                return False
                            dom[j] = nj
                            if not inq[j]:
                                inq[j] = 1
                                stack.append(j)
                if mx != last_max[i]:
                    last_max[i] = mx
                    keep = (1 << (mx - 1)) - 1      # values < mx
                    for j in lt[i]:
                        dj = dom[j]
                        nj = dj & keep
                        if nj != dj:
                            if not nj:
                                return False
                            dom[j] = nj
                            if not inq[j]:
                                inq[j] = 1
                                stack.append(j)
            # Hidden singles: a value fitting one cell of a unit goes there.
            placed = False
            for unit in units:
                once = 0
                twice = 0
                for i in unit:
                    d = dom[i]
                    twice |= once & d
                    once |= d
                if once != full:
                    return False
                hidden = once & ~twice
                while hidden:
                    bit = hidden & -hidden
                    hidden ^= bit
                    for i in unit:
                        if dom[i] & bit:
                            if dom[i] != bit:
                                dom[i] = bit
                                placed = True
                                if not inq[i]:
                                    inq[i] = 1
                                    stack.append(i)
                            break
            if not placed:
                return True

    def search(dom):
        # MRV: open cell with fewest candidates.
        best = -1
        best_cnt = 99
        for i, d in enumerate(dom):
            cnt = _POP[d]
            if 1 < cnt < best_cnt:
                best_cnt = cnt
                best = i
        if best < 0:
            return dom
        d = dom[best]
        while d:
            bit = d & -d
            d ^= bit
            child = dom[:]
            child[best] = bit
            if propagate(child, [best]):
                solved = search(child)
                if solved is not None:
                    return solved
        return None

    if not propagate(dom0, list(range(ncells))):
        return None
    solved = search(dom0)
    return [d.bit_length() for d in solved]


def main():
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name = os.listdir(in_dir)[0]
    with open(os.path.join(in_dir, name), "rb") as f:
        nums = list(map(int, f.read().split()))
    it = iter(nums)
    t = next(it)
    out_lines = []
    for _ in range(t):
        n = next(it)
        k = next(it)
        givens = [next(it) for _ in range(n * n)]
        ineqs = []
        for _ in range(k):
            r1 = next(it); c1 = next(it); r2 = next(it); c2 = next(it)
            ineqs.append((r1 * n + c1, r2 * n + c2))
        grid = solve(n, givens, ineqs)
        for r in range(n):
            out_lines.append(" ".join(map(str, grid[r * n:(r + 1) * n])))
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, name.rsplit(".", 1)[0] + ".out"), "w") as f:
        f.write("\n".join(out_lines) + "\n")


if __name__ == "__main__":
    main()
