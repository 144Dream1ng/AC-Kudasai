from pathlib import Path
from itertools import product
from random import Random
from math import prod
from io import StringIO
import json
from solution import solve

P = 1000000007
rng = Random(20261216)
root = Path(__file__).parent
tests = root / "tests"
tests.mkdir(exist_ok=True)


def make(factors, ops, queries, dense=False):
    n = len(factors[0][0])
    assert 1 <= n <= 1000 and 1 <= len(factors) <= 8
    assert len(ops) <= 10000 and 1 <= len(queries) <= 1000
    assert all(len(q)==12 and all(0<=l<=h<n for l,h in zip(q[::2],q[1::2])) for q in queries)
    lines = [f"{n} {len(factors)} {len(ops)} {len(queries)}"]
    lines += [" ".join(map(str,op)) for op in ops]
    expected = [0]*len(queries)
    for layer in factors:
        assert len(layer)==6 and all(len(v)==n and sum(v)%P for v in layer)
        # Apply each command physically to vectors, independently of the solution.
        f = layer.copy()
        for op, a, *args in ops:
            i = a-1
            if op=="SWAP":
                j=args[0]-1
                f[i],f[j]=f[j],f[i]
            elif op=="FLIP":
                f[i]=f[i][::-1]
            else:
                k=args[0]%n
                f[i]=f[i][-k:]+f[i][:-k]
        backup = [[x*prod(sum(f[j]) for j in range(6) if j!=i)%P for x in v] for i,v in enumerate(f)]
        if dense:
            # Enumerate all original cells, move their coordinates and add their values.
            brute = [[0]*n for _ in range(6)]
            for point in product(range(n),repeat=6):
                value=prod(v[x] for v,x in zip(layer,point))%P
                dst=list(point)
                for op,a,*args in ops:
                    i=a-1
                    if op=="SWAP":
                        j=args[0]-1
                        dst[i],dst[j]=dst[j],dst[i]
                    elif op=="FLIP":
                        dst[i]=n-1-dst[i]
                    else:
                        dst[i]=(dst[i]+args[0])%n
                for i,x in enumerate(dst):
                    brute[i][x]=(brute[i][x]+value)%P
                for j,q in enumerate(queries):
                    if all(l<=x<=h for l,h,x in zip(q[::2],q[1::2],point)):
                        expected[j]+=value
            assert brute==backup
        else:
            for j,q in enumerate(queries):
                expected[j]+=prod(sum(v[l:h+1]) for v,l,h in zip(layer,q[::2],q[1::2]))
        lines.extend(" ".join(map(str,v)) for v in backup)
    lines.extend(" ".join(map(str,q)) for q in queries)
    data="\n".join(lines)
    out=[x%P for x in expected]
    assert list(solve(StringIO(data).readline))==out
    return [data,"\n".join(map(str,out))]


def random_case(n,r,m,q,dense=False):
    layers=[]
    for _ in range(r):
        layer=[]
        for _ in range(6):
            v=[rng.randrange(P) for _ in range(n)]
            if not sum(v)%P: v[0]=(v[0]+1)%P
            layer.append(v)
        layers.append(layer)
    ops=[]
    for _ in range(m):
        a,b=rng.sample(range(1,7),2)
        ops.append(rng.choice([("SWAP",a,b),("FLIP",a),("SHIFT",a,rng.randint(-10**18,10**18))]))
    qs=[[0,n-1]*6]
    for _ in range(q-1):
        qs.append([z for _ in range(6) for z in sorted([rng.randrange(n),rng.randrange(n)])])
    return make(layers,ops,qs,dense)


def write(name,pair):
    for ext,x in zip(["in","out"],pair):
        (tests/(name+"."+ext)).write_bytes((x+"\n").encode())
    return pair


def main():
    s1=write("sample1",make([[[1,2],[3,4]]+[[1,0]]*4],[("SWAP",1,2)],[[0,1]*6,[1,1,0,0]+[0,0]*4,[1,1,1,1]+[0,0]*4],True))
    write("sample2",make([[[2,3,5]]+[[1,0,0]]*5],[("SHIFT",1,1),("FLIP",1),("SWAP",1,6)],[[0,1]+[0,2]*5,[2,2]+[0,0]*5,[0,2]*5+[1,2]],True))
    write("sample3",make([[[1,1]]*6,[[2,0]]+[[1,0]]*5],[],[[0,1]*6,[0,0]*6,[1,1]*6],True))
    hidden=[
        make([[[P-1]]+[[1]]*5,[[1]]*6],[("SHIFT",6,-10**18),("SWAP",1,6),("FLIP",2)],[[0,0]*6],True),
        make([[[P-1,2,0],[1,3,4],[0,1,9],[3,0,4],[0,0,5],[2,4,1]]],
             [("SHIFT",1,-10**18),("SWAP",1,5),("FLIP",5),("SHIFT",5,1),("SHIFT",3,10**18),("FLIP",3),("SWAP",2,6)],
             [[0,2]*6,[0,1]+[0,2]*5,[0,0,0,0,1,1,0,0,2,2,0,0],[0,2]*4+[0,1,0,2],[1,2]*6],True),
        random_case(17,4,57,64),
        random_case(1000,8,10000,1000)]
    for i,pair in enumerate(hidden,1):
        write(f"hidden{i}",pair)
    (root/"ac-tests.json").write_text(json.dumps([s1,*hidden],indent=2)+"\n",encoding="utf8")
    for _ in range(100):
        random_case(rng.choice([1,2,3]),rng.randint(1,3),rng.randrange(13),6,True)
    print("100 dense randomized cases passed; seven files verified")
    for path in sorted(tests.glob("*.out")):
        print(path.name,path.stat().st_size,path.read_text().splitlines()[:5])


if __name__=="__main__":
    main()
