from pathlib import Path
from solution import solve
import re, random, json
from itertools import pairwise
rng = random.Random(20261216)

def oracle(n,e):
    # Enumerate every intervention, then use Bellman-Ford.
    ans=0
    for chosen in range(len(e)):
        d=[10**18]*(n+1)
        d[1]=0
        for _ in range(n-1):
            changed=False
            for i,(a,b,t) in enumerate(e):
                x=d[a]+t*(1+(i==chosen))
                if x<d[b]:
                    d[b]=x
                    changed=True
            if not changed: break
        ans=max(ans,d[n])
    return ans

def verify(n,e,expected=None):
    assert 2<=n<=500 and 1<=len(e)<=5000
    assert len({(a,b) for a,b,t in e})==len(e)
    assert all(1<=a<=n and 1<=b<=n and a!=b and 1<=t<=10**6 for a,b,t in e)
    result=solve(n,e)
    assert result==(oracle(n,e) if expected is None else expected), (n,e,result)
    return str(result)

def random_case(n):
    pairs=[(a,b) for a in range(1,n+1) for b in range(1,n+1) if a!=b]
    chosen=set(rng.sample(pairs,rng.randint(1,len(pairs))))
    chosen.update(pairwise([1]+rng.sample(range(2,n),rng.randrange(n-1))+[n]))
    return [(a,b,rng.randint(1,12)) for a,b in sorted(chosen)]

for _ in range(500):
    n=rng.randint(2,9)
    verify(n,random_case(n))

cases={}
def add(name,n,e,expected=None):
    answer=verify(n,e,expected)
    data='\n'.join([f'{n} {len(e)}']+[f'{a} {b} {t}' for a,b,t in e])
    cases[name]=[data,answer]
    p=Path('tests')/name
    p.parent.mkdir(exist_ok=True)
    p.with_suffix('.in').write_bytes((data+'\n').encode())
    p.with_suffix('.out').write_bytes((answer+'\n').encode())

blocks=re.findall(r'```text\n(.*?)\n```',Path('problem.md').read_text(encoding='utf8'),re.S)
assert len(blocks)==6
for i in range(3):
    rows=[tuple(map(int,line.split())) for line in blocks[2*i].splitlines()]
    n,m=rows.pop(0)
    assert len(rows)==m
    name=f'sample{i+1}'
    add(name,n,rows)
    assert cases[name]==blocks[2*i:2*i+2]
add('hidden1',4,[(1,2,9),(2,4,6),(1,3,5),(3,2,5)])
add('hidden2',6,[(1,2,2),(1,3,2),(2,4,3),(3,4,3),(4,6,7),(1,5,10),(5,6,6)])
add('hidden3',7,[(4,2,3),(2,7,5),(1,4,2),(2,4,1),(7,1,1),(1,7,18),(1,5,1),(5,1,1),(3,6,1),(4,7,11)])
add('hidden4',6,[(1,2,1000000),(2,3,999999),(3,4,999998),(4,5,999997),(5,6,999996)])
add('chain',500,[(a,a+1,1000000) for a in range(1,500)],500000000)
edges=[(a,a+1,1) for a in range(1,500)]
edges.extend((a,b,1) for a,b in rng.sample([(a,b) for a in range(2,501) for b in range(1,a)],4501))
rng.shuffle(edges)
add('dense',500,edges,500)
for i in range(1,11):
    n=rng.randint(6,18)
    add(f'random{i:02}',n,random_case(n))
selected=['sample1','hidden1','hidden2','hidden3','hidden4']
Path('ac-tests.json').write_text(json.dumps([cases[k] for k in selected],indent=2)+'\n')
print({k:v[1] for k,v in cases.items()})
