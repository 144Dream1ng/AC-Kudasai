from solution import *
import solution
from pathlib import Path
from random import Random
from collections import Counter
from itertools import product
rng=Random(831)
def slow(a,b):
    x=0
    for i in range(a.bit_length()):
        if a>>i&1: x^=b<<i
    return x

def brute(n,A):
    universe=range(1<<n)
    mask=(1<<n)-1
    def rot(x,t):return ((x<<t)|(x>>(n-t)))&mask
    def nxt(x,y):
        return tuple(sum(1<<i for i in range(n) if sum(((z>>((i-j)%n))&1)*((A[2*r+l]>>j)&1) for l,z in enumerate((x,y)) for j in range(n))%2) for r in range(2))
    table={x:nxt(*x) for x in product(universe,repeat=2)}
    answers=Counter()
    for X in table:
        orb={tuple(rot(v,t)^(c*mask) for v in X):(t,c) for t in range(n) for c in range(2)}
        if len(orb)<2*n or X!=min(orb):continue
        seen=set()
        Y=X
        while Y not in seen:
            seen.add(Y)
            Y=table[Y]
            if Y in orb:
                answers[len(seen),*orb[Y]]+=1
                break
    return answers

def run():
    for _ in range(100):
        n=rng.randint(65,1024)
        a,b=rng.getrandbits(n),rng.getrandbits(n)
        assert slow(a,b)==mul(a,b),n
    checked=0
    for n in range(1,6):
        for _ in range(10):
            A=[]
            for j in range(2):
                a,b=rng.getrandbits(n),rng.getrandbits(n)
                if (a^b).bit_count()%2==0: b^=1
                A.extend((a,b))
            ans=brute(n,A)
            for k in set([1,2,3,4,5,6,8,10,12,30]+[x[0] for x in ans if 2310%x[0]==0]):
                for s,b in product(range(n),range(2)):
                    val=count(n,k,s,b,A)
                    assert val==ans[k,s,b],(n,k,s,b,A,val,ans)
                    checked+=1
    print(checked,"brute comparisons OK")

def lift_test():
    for n,alpha,beta in [(2,1,0),(2,0,1)]:
        scale=2**alpha*3**beta
        for A in [(1,0,0,1),(0,1,1,0),(1,0,0,2),(3,1,1,0)]:
            expanded=[sum(((v>>i)&1)<<(scale*i) for i in range(n)) for v in A]
            answers=brute(n*scale,expanded)
            for k in [1,2,4,5,8,10]:
                for b in range(2):
                    try:
                        solution.MOD=3
                        assert count(n,k,0,b,A,alpha,beta)==answers[k,0,b]%3
                    finally: solution.MOD=MOD
    print('96 scaled comparisons OK')

def check_ledger():
    for _ in range(250):
        q=rng.randint(1,11)
        items=[(rng.randint(-4,4)%MOD,rng.randint(-5,5)) for _ in range(q)]
        target=rng.randint(-6,6)%MOD
        opts=[]
        for a in product(range(2),repeat=q):
            if sum(x*b for (x,y),b in zip(items,a))%MOD!=target:continue
            opts.append((sum(y*b for (x,y),b in zip(items,a)),int(''.join(map(str,a)),2)))
        if opts:
            cost,word=min(opts)
            expect=cost,sum(x==cost for x,y in opts),word
        else:expect=None
        assert ledger(items,target)==expect
    print('250 exhaustive ledgers OK')

def certify(path):
    # Enumerate changes from the unconstrained minimum. At least one side
    # contributes at most half the total allowable increase.
    lines=path.read_text().splitlines()
    q,t=map(int,lines[0].split()[-2:])
    entries=[tuple(map(int,x.split())) for x in lines[5:]]
    out=path.with_suffix('.out').read_text().split()
    goal=(int(out[0])+t)%MOD
    base=0
    flips=[]
    for i,(v,c) in enumerate(entries):
        if c<0:goal-=v;base+=c
        flips.append((abs(c),v if c>=0 else -v,1<<(q-i-1),c<0))
    if out[1]=='NONE':
        assert q<16
        assert not any(sum(x*b for (x,y),b in zip(entries,a))%MOD==goal%MOD for a in product(range(2),repeat=q))
        return
    allowed=int(out[1])-base
    halves=[sorted(flips)[i::2] for i in range(2)]
    def walk(items,start,budget,res=0,cost=0,mask=0):
        yield res%MOD,cost,mask
        for j in range(start,len(items)):
            d,v,x,neg=items[j]
            if d>budget:break
            yield from walk(items,j+1,budget-d,res+v,cost+d,mask^x)
    winners=set()
    initial=sum(x for d,v,x,neg in flips if neg)
    for i in range(2):
        table={}
        for res,cost,bits in walk(halves[i],0,allowed//2):
            table.setdefault(res,[]).append((cost,bits))
        for r,c,m in walk(halves[1-i],0,allowed):
            for a,b in table.get((goal-r)%MOD,()):
                if c+a<=allowed:
                    assert c+a==allowed
                    winners.add(initial^m^b)
    assert (len(winners)%MOD,min(winners))==(int(out[2]),int(out[3],2))

if __name__=="__main__":
    run()
    lift_test()
    check_ledger()
    for path in sorted(Path("tests").glob("*.in")):
        if path.stem=='extra':
            assert path.with_suffix('.out').read_text().split()==['0','0',str(2**34%MOD),'0'*34]
        else:certify(path)
        print(path,'cost certificate OK',flush=True)
