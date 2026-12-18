# 32 Road Networks — fastest Python shortest paths

`main.py` (Python 3.13, stdlib only) reads the sole file in
`$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes `<id>.out` to
`$MAKEFUN_OUTPUT_DIR` (fallback `/output`): one line per map,
`<reachable count> <sum of shortest distances>` from the map's hubs.

Approach: multi-source Dijkstra per map with speed-focused details:

- All integers parsed in one C-level sweep (`map(int, data.split())`).
- `_heapq` (the C module) imported directly, skipping `heapq.py`'s
  compile cost in the read-only sandbox.
- Adjacency built via strided slices + `zip` (measured faster than
  manual index arithmetic); self-loops dropped.
- Tiny dense maps (`m > 4n²`, many parallel roads) are compressed to
  the cheapest road per ordered pair before Dijkstra; measured to pay
  only there, so larger maps skip the dict pass.
- Distances in a plain list with a sentinel; stale heap entries
  skipped by comparison; count/sum accumulated at settle time.

Verified byte-exact on all three kit examples (ex1-brief, ex2-edges,
p1-practice). Local timing (shared CPU, incl. interpreter start):
practice example ~0.10 s user; synthetic 75k-road test (two
5,000-node/25,000-road maps + one dense 300-node map) ~0.13 s user;
synthetic dense test (75k roads over 20/100/300-node maps) ~0.11 s —
well inside the 0.75 s cap.
