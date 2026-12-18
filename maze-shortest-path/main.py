import os

# Translate table: walls and row separators become 1 (blocked),
# every open cell (., S, E) becomes 0.
_TABLE = bytes(1 if c in (35, 10) else 0 for c in range(256))


def _grid(maze, width):
    """Padded 0/1 grid as bytearray; LF row ends and the pad rows block
    every move off the edge or around a row end, so neighbour indices
    p-1, p+1, p-stride, p+stride are always in range."""
    pad = b"#" * width + b"\n"
    return bytearray((pad + maze + b"\n" + pad).translate(_TABLE))


def _bfs(maze, width, stride, as_list):
    """Plain level-by-level BFS from S. as_list uses a list of ints for
    the grid (faster indexing on large mazes, slower to build)."""
    if as_list:
        pad = b"#" * width + b"\n"
        grid = list((pad + maze + b"\n" + pad).translate(_TABLE))
    else:
        grid = _grid(maze, width)
    start = maze.find(b"S") + stride
    goal = maze.find(b"E") + stride
    grid[start] = 1
    grid[goal] = 4  # sentinel: stepping here finishes
    frontier = [start]
    dist = 0
    while frontier:
        dist += 1
        nxt = []
        append = nxt.append
        for p in frontier:
            n = p - 1
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
            elif v == 4:
                return dist
            n = p + 1
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
            elif v == 4:
                return dist
            n = p - stride
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
            elif v == 4:
                return dist
            n = p + stride
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
            elif v == 4:
                return dist
        frontier = nxt
    return -1


def _exit_component(maze, width, stride, limit=2000):
    """BFS out of E, giving up after `limit` cells. Returns the distance
    if S is reached, -1 if E's whole component is smaller than the limit
    and S is not in it (E is walled in), else None."""
    grid = _grid(maze, width)
    start = maze.find(b"E") + stride
    goal = maze.find(b"S") + stride
    grid[start] = 1
    grid[goal] = 4
    frontier = [start]
    dist = 0
    seen = 1
    while frontier:
        dist += 1
        nxt = []
        append = nxt.append
        for p in frontier:
            n = p - 1
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
                seen += 1
            elif v == 4:
                return dist
            n = p + 1
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
                seen += 1
            elif v == 4:
                return dist
            n = p - stride
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
                seen += 1
            elif v == 4:
                return dist
            n = p + stride
            v = grid[n]
            if v == 0:
                grid[n] = 1
                append(n)
                seen += 1
            elif v == 4:
                return dist
        if seen > limit:
            return None
        frontier = nxt
    return -1


def _astar(maze, width, stride):
    """Bucket A* (Manhattan heuristic, LIFO within a bucket so equal-f
    nodes go depth-first: on open ground it walks almost straight to E).
    Returns None when the search looks deceptive -- many expansions and
    f far above the Manhattan distance -- so the caller can fall back
    to BFS instead of paying A* overhead over the whole grid."""
    grid = _grid(maze, width)
    s = maze.find(b"S")
    e = maze.find(b"E")
    sx, sy = s % stride, s // stride
    gx, gy = e % stride, e // stride
    start = s + stride
    goal = e + stride
    manh = abs(sx - gx) + abs(sy - gy)
    buckets = [[] for _ in range(manh + 2)]
    buckets[manh].append((start << 24) | (sx << 12) | sy)
    f = manh
    remaining = 1
    expanded = 0
    while remaining:
        while f >= len(buckets) or not buckets[f]:
            f += 1
            if f >= len(buckets):
                buckets.extend([[] for _ in range(64)])
        code = buckets[f].pop()
        remaining -= 1
        p = code >> 24
        if grid[p] == 2:
            continue
        grid[p] = 2
        expanded += 1
        if p == goal:
            return f  # h = 0 at E, so f is the path length
        if expanded & 1023 == 0 and expanded > 10000 and f > manh + 100:
            return None
        if expanded > 70000:
            return None
        x = (code >> 12) & 4095
        y = code & 4095
        hx = x - gx
        hy = y - gy
        ahx = hx if hx >= 0 else -hx
        ahy = hy if hy >= 0 else -hy
        g = f - ahx - ahy + 1
        n = p - 1
        if grid[n] == 0:
            nf = g + (ahx - 1 if hx > 0 else ahx + 1) + ahy
            while nf >= len(buckets):
                buckets.extend([[] for _ in range(64)])
            buckets[nf].append((n << 24) | ((x - 1) << 12) | y)
            remaining += 1
        n = p + 1
        if grid[n] == 0:
            nf = g + (ahx - 1 if hx < 0 else ahx + 1) + ahy
            while nf >= len(buckets):
                buckets.extend([[] for _ in range(64)])
            buckets[nf].append((n << 24) | ((x + 1) << 12) | y)
            remaining += 1
        n = p - stride
        if grid[n] == 0:
            nf = g + ahx + (ahy - 1 if hy > 0 else ahy + 1)
            while nf >= len(buckets):
                buckets.extend([[] for _ in range(64)])
            buckets[nf].append((n << 24) | (x << 12) | (y - 1))
            remaining += 1
        n = p + stride
        if grid[n] == 0:
            nf = g + ahx + (ahy - 1 if hy < 0 else ahy + 1)
            while nf >= len(buckets):
                buckets.extend([[] for _ in range(64)])
            buckets[nf].append((n << 24) | (x << 12) | (y + 1))
            remaining += 1
    return -1


def solve(maze):
    """Shortest S->E path length in moves, or -1. maze: bytes, rows joined by LF.

    Strategy by shape: dense mazes (perfect mazes, serpentines -- long
    corridors where a heuristic misleads) get plain BFS; open mazes get
    bucket A*, which expands a tiny fraction of the grid there, with an
    abort-and-fall-back guard for deceptive layouts (a wall with one far
    gap, E behind a door) and a quick check for a walled-in E, which A*
    would otherwise discover only after searching everything."""
    nl = maze.find(b"\n")
    width = len(maze) if nl < 0 else nl
    stride = width + 1
    size = len(maze)
    if size < 3000:
        return _bfs(maze, width, stride, False)
    if maze.count(35) * 5 >= size * 2:  # at least 40% walls
        return _bfs(maze, width, stride, True)
    if size >= 20000:
        answer = _exit_component(maze, width, stride)
        if answer is not None:
            return answer
    answer = _astar(maze, width, stride)
    if answer is None:
        return _bfs(maze, width, stride, True)
    return answer


def main():
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR", "/input")
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    name = os.listdir(in_dir)[0]
    with open(os.path.join(in_dir, name), "rb") as f:
        data = f.read()
    answers = [str(solve(m)) for m in data.rstrip(b"\n").split(b"\n\n")]
    out_name = name[:-3] + ".out" if name.endswith(".in") else name + ".out"
    with open(os.path.join(out_dir, out_name), "w") as f:
        f.write("\n".join(answers) + "\n")


if __name__ == "__main__":
    main()
