# Futoshiki Blitz entry

`main.py` (Python 3.13, standard library only) reads the sole file in
`$MAKEFUN_INPUT_DIR` (fallback `/input`) and writes the solved grids to
`$MAKEFUN_OUTPUT_DIR/<id>.out` (fallback `/output`), one grid after
another in input order, N lines of N space-separated numbers each.

## Approach

Bitmask CSP with queue-driven propagation and MRV branching:

- Each cell's domain is a small int (bit v-1 set = value v possible).
  Inequality chains seed initial bounds (a cell below a chain of k
  cells is at most N-k, and symmetrically for the lower bound).
- Propagation runs to a fixed point at every node: a singleton removes
  its value from all row/column peers; an inequality a < b trims a
  below b's largest remaining value and b above a's smallest, so
  bounds flow through empty cells; a value that fits in only one cell
  of a row/column (hidden single) is placed there. A work queue holds
  cells whose domain shrank, and inequality bounds re-run only when a
  cell's min or max actually moved.
- Branching picks the open cell with the fewest candidates (full MRV
  scan; on generated hard puzzles this beat stopping at the first
  2-candidate cell), tries values ascending, and copies the domain
  list (at most 64 ints) per branch.
- Row/column geometry is cached per grid size across the batch.

## Verification

- All three public examples (`ex1-brief`, `ex2-edges`, `p1-practice`)
  match the reference outputs byte for byte.
- 12 self-generated minimal-clue 8x8 puzzles (random Latin square,
  adjacent inequalities, givens and inequalities greedily removed
  while the solution stayed unique; 4-11 givens, 20-30 inequalities)
  all solve to the generating square in ~0.08-0.12 s total locally
  (Python 3.12, shared CPU). Removing the hidden-single rule made the
  same set roughly ten times slower, so it is kept despite its scan
  cost.
