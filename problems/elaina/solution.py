"""Recover original-coordinate box sums from scrambled per-layer marginals."""
import sys

P = 1_000_000_007


def solve(read):
    n, r, m, q = map(int, read().split())
    # Current axis -> (original axis, sign, offset) for y = sign * x + offset.
    axes = [(i, 1, 0) for i in range(6)]
    for _ in range(m):
        op, a, *args = read().split()
        a = int(a) - 1
        if op == "SWAP":
            b = int(args[0]) - 1
            axes[a], axes[b] = axes[b], axes[a]
        else:
            i, s, t = axes[a]
            if op == "FLIP":
                axes[a] = i, -s, n - 1 - t
            else:
                axes[a] = i, s, (t + int(args[0])) % n

    layers = []
    for _ in range(r):
        prefixes = [None] * 6
        for i, s, t in axes:
            v = list(map(int, read().split()))
            prefix = [0]
            for x in range(n):
                prefix.append((prefix[-1] + v[(s*x + t) % n]) % P)
            prefixes[i] = prefix
        total = prefixes[0][-1]
        layers.append((pow(total, -5, P), prefixes))

    for _ in range(q):
        bounds = list(map(int, read().split()))
        ans = 0
        for weight, prefixes in layers:
            value = weight
            for i, prefix in enumerate(prefixes):
                value = value * (prefix[bounds[2*i+1]+1] - prefix[bounds[2*i]]) % P
            ans += value
        yield ans % P


if __name__ == "__main__":
    print(*solve(sys.stdin.readline), sep="\n")
