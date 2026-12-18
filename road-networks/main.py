"""Fastest multi-source Dijkstra over up to 32 directed weighted maps.

Reads the sole file in $MAKEFUN_INPUT_DIR (fallback /input), writes
<id>.out in $MAKEFUN_OUTPUT_DIR (fallback /output): one line per map,
"<reachable count> <sum of shortest distances>".

Speed choices:
- All integers parsed in one C-level sweep: map(int, data.split()).
- _heapq imported directly (the C module), skipping heapq.py's compile
  cost on every run in the read-only sandbox.
- Adjacency as list of lists of (v, w) tuples; distances in a plain list
  with a large sentinel; stale heap entries skipped by comparison.
- Dense maps (many parallel roads) are compressed to the cheapest road
  per ordered pair first, so Dijkstra scans far fewer edges.
"""
import os
from _heapq import heappop, heappush

_IN = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
_OUT = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
_name = os.listdir(_IN)[0]
with open(os.path.join(_IN, _name), "rb") as _f:
    _data = _f.read()

nums = list(map(int, _data.split()))
pos = 0
t = nums[0]
pos = 1
out_lines = []
INF = 1 << 62

for _ in range(t):
    n = nums[pos]
    m = nums[pos + 1]
    s = nums[pos + 2]
    pos += 3
    hubs = nums[pos:pos + s]
    pos += s
    end = pos + 3 * m

    adj = [[] for _ in range(n)]
    if m > 4 * n * n:  # measured: compression only pays for tiny dense maps
        # Dense: keep only the cheapest parallel road per ordered pair.
        best = {}
        get = best.get
        i = pos
        while i < end:
            u = nums[i]
            v = nums[i + 1]
            w = nums[i + 2]
            i += 3
            if u != v:
                key = u * n + v
                old = get(key)
                if old is None or w < old:
                    best[key] = w
        for key, w in best.items():
            u, v = divmod(key, n)
            adj[u].append((v, w))
    else:
        # Strided slices + zip beat manual index arithmetic in CPython.
        for u, v, w in zip(nums[pos:end:3], nums[pos + 1:end:3],
                           nums[pos + 2:end:3]):
            if v != u:
                adj[u].append((v, w))
    pos = end

    dist = [INF] * n
    heap = []
    for h in hubs:
        dist[h] = 0
        heap.append((0, h))
    # heap of distinct zero entries is already a valid heap
    total = 0
    count = 0
    pop = heappop
    push = heappush
    while heap:
        d, u = pop(heap)
        if d != dist[u]:
            continue
        count += 1
        total += d
        for v, w in adj[u]:
            nd = d + w
            if nd < dist[v]:
                dist[v] = nd
                push(heap, (nd, v))
    out_lines.append(f"{count} {total}")

os.makedirs(_OUT, exist_ok=True)
_out_name = _name[:-3] + ".out" if _name.endswith(".in") else _name + ".out"
with open(os.path.join(_OUT, _out_name), "w") as _f:
    _f.write("\n".join(out_lines) + "\n")
