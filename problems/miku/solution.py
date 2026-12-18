h, w, k = map(int, input().split())
seeds = [tuple(map(int, input().split())) for _ in range(2)]
hair = set()
for r in range(h):
    for c, color in enumerate(input().split()):
        red, green, blue = bytes.fromhex(color)
        if red <= 80 and min(green, blue) >= 160 and abs(green - blue) <= 30:
            hair.add((r, c))

def neighbors(r, c):
    return ((r-1, c), (r+1, c), (r, c-1), (r, c+1))

keep = set()
for seed in seeds:
    if seed not in hair:
        continue
    group = [seed]
    hair.remove(seed)
    for pixel in group:
        for p in neighbors(*pixel):
            if p in hair:
                group.append(p)
                hair.remove(p)
    if len(group) >= k:
        keep.update(group)
edge = sorted((c, h-1-r) for r, c in keep
              if any(p not in keep for p in neighbors(r, c)))
print(len(edge))
for x, y in edge:
    print(x, y)
