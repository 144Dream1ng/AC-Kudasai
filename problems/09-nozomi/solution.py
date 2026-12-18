import numpy as np

def patches(images):
    return (np.array([list(x) for x in images],dtype=np.int64)-1).reshape(-1,4,2,4,2).transpose(0,1,3,2,4).reshape(-1,16,4)

def train(images,labels,epochs,obs):
    p=patches(images)
    y=np.array(labels)
    w=np.array([[1,1,1,1],[1,1,-1,-1],[1,-1,1,-1],[1,-1,-1,1]],dtype=np.int64)
    v=np.zeros((16,4),dtype=np.int64)
    for _ in range(epochs):
        z=p@w.T
        h=z.clip(min=0)
        g=np.where(y*(h*v).sum(axis=(1,2))<32,-y,0)[:,None,None]
        dw=(((g*v*(z>0)).transpose(0,2,1))@p).sum(0)
        dv=(g*h).sum(0)
        w,v=(w-np.sign(dw)).clip(-8,8),(v-np.sign(dv)).clip(-8,8)
    return ((patches(obs)@w.T).clip(min=0)*v).sum((1,2)).tolist()

def schedule(L, T, K, J, records, scores):
    n = len(records)

    def relax(table, state, value):
        if state not in table or value < table[state]:
            table[state] = value

    def search(limit):
        # 위치, 방향 전환 수, 처리한 사진 수, 제외 수 → 비용, 배정, 이동, 시각
        states = {(0, 0, 0, 0): (0, "", "", ())}
        for t in range(T + 1):
            after = {}
            for key, value in states.items():
                p, j, i, k = key
                cost, labels, route, times = value
                if n - i - (K - k) <= T - t:
                    relax(after, key, value)
                # 제외할 사진들은 다음 실제 촬영 직전에 한꺼번에 처리한다.
                for a in range(i, min(n, i + K - k + 1)):
                    stamp, delta, x = records[a]
                    if abs(t - stamp) > delta:
                        continue
                    options = []
                    if abs(x - (L - p)) <= limit:
                        options.append((max(0, 32 + scores[a]), "H"))
                    if abs(x - p) <= limit:
                        options.append((max(0, 32 - scores[a]), "N"))
                    if options:
                        fee, label = min(options)
                        relax(after, (p, j, a + 1, k + a - i),
                              (cost + fee, labels + "X" * (a - i) + label,
                               route, times + (t,)))
            if t == T:
                return min(((c, j, k, a, d, times)
                            for (_, j, i, k), (c, a, d, times) in after.items()
                            if i == n), default=None)
            states = {}
            for (p, j, i, k), (c, a, d, times) in after.items():
                for turns in range(j, min(J, j + int(t > 0)) + 1):
                    step = -1 if turns % 2 else 1
                    if 0 <= p + step <= L:
                        relax(states, (p + step, turns, i, k),
                              (c, a, d + ("R" if step == 1 else "L"), times))
            if not states:
                return None

    lo, hi = -1, L
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if search(mid) is None:
            lo = mid
        else:
            hi = mid
    result = search(hi)
    return None if result is None else (hi, *result)


if __name__ == "__main__":
    B, E, L, T, N, K, J = map(int, input().split())
    training = [input().split() for _ in range(B)]
    photos = [input().split() for _ in range(N)]
    scores = train([x for y, x in training], [int(y) for y, x in training],
                   E, [row[3] for row in photos])
    records = [tuple(map(int, row[:3])) for row in photos]
    err, cost, turns, removed, labels, route, times = schedule(L, T, K, J, records, scores)
    print(err, cost, turns, removed)
    print(labels)
    print(route)
    print(*times)
