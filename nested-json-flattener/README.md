# Nested JSON flattener

`main.ts` (Node 22, stdlib only) reads the sole file in `/input`, flattens
each row object to dotted column names, sorts columns in JS default string
order, and writes RFC-4180-style CSV (LF endings, quotes only where needed)
to `/output/<id>.out`.

Approach: single-pass text scanner instead of `JSON.parse` + traversal.
Unescaped strings/numbers are sliced raw; escaped strings are decoded via
`JSON.parse` on that token only; arrays are copied as compact text.
Column paths are interned in a key tree; rows emit with comma gaps.

Verified byte-exact on all kit examples (incl. practice) and fuzzed against
a JSON.parse-based reference implementation.
