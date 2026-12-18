def solve(values, target):
    rest, one, two = 0, -1, -1
    for x in values:
        rest, one, two = max(rest, one, two), rest + x, one + x if one >= 0 else -1
    best = max(rest, one, two)
    return best if best >= target else -1


if __name__ == "__main__":
    n, k = map(int, input().split())
    print(solve(map(int, input().split()), k))
