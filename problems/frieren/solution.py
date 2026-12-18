h, w = map(int, input().split())
photo = [input() for _ in range(h)]
mark = [input() for _ in range(3)]
patterns = set()
for _ in range(4):
    patterns.add(tuple(mark))
    mark = [''.join(row) for row in zip(*mark[::-1])]
answer = 0
for r in range(h - 2):
    for c in range(w - 2):
        piece = tuple(row[c:c+3] for row in photo[r:r+3])
        answer += piece in patterns
print(answer)
