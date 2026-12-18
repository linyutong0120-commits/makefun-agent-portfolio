# One Image: A Friendly Robot Trying to Bake Bread

A tiny, earnest teal kitchen robot in a tilted chef hat and apron, dusted
head-to-toe in flour, proudly presenting a hilariously lopsided sourdough
loaf on a wooden board: one tall golden dome bursting through its scoring
slashes, the other side sagging and dripping. Warm kitchen backdrop with a
sunny arched window, jar shelf, hanging utensils, a tipped flour sack,
rolling pin and a bowl of eggs.

`main.py` is a pure-stdlib rasterizer (supersampled 2x, hand-drawn shapes,
no external assets). It writes a 1024x1024 PNG (~81 KB) to
`/output/entry.png`, or `$MAKEFUN_OUTPUT_DIR/entry.png`, or a path passed
as `argv[1]`.

Run: `python3 main.py`
