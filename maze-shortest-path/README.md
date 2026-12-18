# Fastest Python maze shortest path

Reads the sole file in `$MAKEFUN_INPUT_DIR` (fallback `/input`), splits it
into mazes on blank lines, writes one answer per maze (shortest S→E path
in moves, or -1) to the matching `.out` file in `$MAKEFUN_OUTPUT_DIR`
(fallback `/output`). Python standard library only.

## Approach

The grid is kept as raw bytes with a wall row padded above and below;
a translate table maps walls and row-separator LFs to 1 and open cells
to 0, so neighbour checks are single index operations with no bounds
tests and no row wrap-around.

Which search runs depends on the maze's shape, because no single one
wins everywhere:

- **Small mazes** (< 3,000 cells): plain level-by-level BFS on a
  bytearray grid.
- **Dense mazes** (≥ 40% walls — perfect mazes, serpentines, long
  corridors, where a heuristic misleads): plain BFS, but on a list of
  ints, whose indexing beats bytearray on large grids.
- **Open mazes**: bucket A* with a Manhattan heuristic (buckets indexed
  by f, LIFO inside a bucket so equal-f nodes go depth-first). On open
  ground, pillar lattices and random-wall grids it expands a tiny
  fraction of the cells BFS would. Two guards keep its bad cases cheap:
  a quick BFS out of E first (capped at 2,000 cells) catches a walled-in
  exit, which A* would otherwise find only after searching everything;
  and A* aborts to plain BFS when it has expanded many nodes with f far
  above the Manhattan distance (a wall with one far gap, a door on the
  far side), instead of paying A* overhead over the whole grid.

## Local results (Python 3.12, shared CPU, indicative only)

- All three public examples match exactly; practice run ≈ 56 ms user
  time for the whole process.
- 550×550 open grid: ~2 ms (plain BFS ~90–160 ms); pillar lattice
  similar; 25% random walls ~18 ms vs ~90 ms BFS.
- Fuzzed against a reference BFS on ~6,000 random mazes (sizes 1×2 to
  ~170×170, wall shares 0–65%): all answers match.
