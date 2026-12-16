from heapq import heappop, heappush
import sys

def solve(n, edges):
    graph = [[] for _ in range(n + 1)]
    for i, (a, b, t) in enumerate(edges):
        graph[a].append((b, t, i))
    parent = [-1] * (n + 1)

    def shortest(change):
        dist = [10**18] * (n + 1)
        dist[1] = 0
        heap = [(0, 1)]
        while heap:
            d, u = heappop(heap)
            if d != dist[u]:
                continue
            if u == n:
                return d
            for v, t, i in graph[u]:
                nd = d + (2 * t if i == change else t)
                if nd < dist[v]:
                    dist[v] = nd
                    if change == -1:
                        parent[v] = i
                    heappush(heap, (nd, v))

    best = shortest(-1)
    v = n
    while v != 1:
        i = parent[v]
        best = max(best, shortest(i))
        v = edges[i][0]
    return best

if __name__ == "__main__":
    read = sys.stdin.readline
    n, m = map(int, read().split())
    print(solve(n, [tuple(map(int, read().split())) for _ in range(m)]))
