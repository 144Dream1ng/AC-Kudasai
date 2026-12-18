n, mass = map(int, input().split())

def read_view():
    flip, turns = map(int, input().split())
    rows = [input() for _ in range(n)]
    for _ in range(turns):
        rows = list(zip(*rows))[::-1]
    if flip:
        rows = [row[::-1] for row in rows]
    return {(r, c) for r in range(n) for c in range(n) if rows[r][c] == '#'}

front, side, top = read_view(), read_view(), read_view()
f, s, t = set(), set(), set()
volume = 0
for y, x in front:
    for z in range(n):
        if (y, z) in side and (z, x) in top:
            volume += 1
            f.add((y, x))
            s.add((y, z))
            t.add((z, x))
print(volume * mass * 343 if (f, s, t) == (front, side, top) else -1)
