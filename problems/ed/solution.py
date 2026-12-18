"""ED reference solution. Polynomials over GF(2) use bit i for x**i."""
import sys
from math import gcd

MOD = 998244353

def rem(a, b):
    while a.bit_length() >= b.bit_length():
        a ^= b << (a.bit_length() - b.bit_length())
    return a

def pgcd(a, b):
    while b:
        a, b = b, rem(a, b)
    return a

def quo(a, b):
    q = 0
    while a:
        k = a.bit_length() - b.bit_length()
        q |= 1 << k
        a ^= b << k
    return q

# Spread coefficients 16 bits apart. Every convolution coefficient is <= 1024.
MASKS = []
for j in range(10):
    h = 1 << j
    mask = ((1 << h)-1) * (((1 << 16384)-1)//((1 << (16*h))-1))
    MASKS.append((15*h,mask))

def spread(a):
    for k,mask in reversed(MASKS):
        if a.bit_length() > k//15:
            a = (a | (a << k)) & mask
    return a

def compact(a):
    a &= MASKS[0][1]
    for j in range(10):
        a = (a | (a >> MASKS[j][0])) & (MASKS[j+1][1] if j<9 else (1<<1024)-1)
    return a

def mul(a,b):
    if not a or not b: return 0
    if a.bit_count()>b.bit_count(): a,b=b,a
    if a.bit_count()<40:
        w=0
        while a:
            v=a & -a
            w ^= b << (v.bit_length()-1)
            a-=v
        return w
    z=spread(a)*spread(b)
    return compact(z) | (compact(z >> 16384) << 1024)

def mm(A,B,n):
    a,b,c,d=A
    e,f,g,h=B
    z=(mul(a,e)^mul(b,g),mul(a,f)^mul(b,h),
       mul(c,e)^mul(d,g),mul(c,f)^mul(d,h))
    mask=(1<<n)-1
    return tuple((v&mask)^(v>>n) for v in z)

def power(A,k,n):
    R=(1,0,0,1)
    while k:
        if k&1: R=mm(R,A,n)
        k>>=1
        if k: A=mm(A,A,n)
    return R

def subsets(n, primes):
    out=[(1,1)]
    for p in primes:
        if n%p==0:
            out += [(x*p,-s) for x,s in out]
    return out

def count(n,k,s,b,A,alpha=0,beta=0):
    # Work modulo one more power of MOD than occurs in the orbit size.
    stride=(1<<alpha)*MOD**beta
    precision=MOD**(beta+1)
    # Each projected solution set has size 2**dimension for each fixed color.
    def lift(dim):
        v=pow(2,dim*stride,precision)
        if beta:
            v-=pow(2,dim*(stride//MOD),precision)
        return v
    spatial=[(n//h,mu) for h,mu in subsets(n,[p for p in range(2,n+1) if n%p==0 and all(p%q for q in range(2,int(p**0.5)+1))])]
    temporal=subsets(k,[2,3,5,7,11])
    rad=temporal[-1][0]
    base=power(A,k//rad,n)
    ans=0
    for h,mu in temporal:
        g=gcd(n,h)
        if s%g or (b and h%2==0): continue
        first=(s//g)*pow(h//g,-1,n//g)%(n//g)
        colors=(b,) if h%2 else (0,1)
        F=power(base,rad//h,n)
        for d,sign in spatial:
            z=(1<<d)|1
            ones=(1<<d)-1
            u,v,w,y=[rem(x,z) for x in F]
            anti=n//d%2==1 and d%2==0
            if anti:
                m=d//2
                half=(1<<m)-1
                # One fixed anti-periodic representative per channel.
                r0=mul(u^v,half)
                r1=mul(w^y,half)
                r0=(r0&ones)^(r0>>d)
                r1=(r1&ones)^(r1>>d)
            def contributions(a,c,e,f,r,targets):
                # Index ideal of the 2 by 4 matrix [L | r I].
                det=mul(a,f)^mul(c,e)
                g1=pgcd(pgcd(pgcd(pgcd(r,a),c),e),f)
                g2=pgcd(r,quo(det,g1))
                index=mul(g1,g2)
                ways=lift(index.bit_length()-1)
                acc=0
                for x0,x1 in targets:
                    if x0 or x1:
                        if rem(x0,g1) or rem(x1,g1): continue
                        if rem(mul(x0,f)^mul(c,x1),index):continue
                        if rem(mul(a,x1)^mul(x0,e),index):continue
                    acc+=ways
                return acc
            step=n//g
            unique=d//gcd(d,step)
            subtotal=0
            for j in range(unique):
                t=(first+j*step)%d
                a,f=u^(1<<t),y^(1<<t)
                subtotal+=contributions(a,v,w,f,z,[(o*ones,o*ones) for o in colors])
                if anti:
                    shift=half<<t
                    shift=(shift&ones)^(shift>>d)
                    targets=[((r0^shift^o*ones)&half,(r1^shift^o*ones)&half) for o in colors]
                    subtotal-=contributions(*[(x&half)^(x>>m) for x in (a,v,w,f)],(1<<m)|1,targets)
            ans+=mu*sign*subtotal*(g//unique)
    ans%=precision
    assert ans%(MOD**beta)==0
    return ans//(MOD**beta)*pow(2*n*(1<<alpha),-1,MOD)%MOD

from heapq import heapify, heappop, heappush


def quarter(items):
    rows = [(0,0,0)]
    for v,c in items:
        rows = [(s,w,m*2) for s,w,m in rows] + [((s+v)%MOD,w+c,m*2+1) for s,w,m in rows]
    return sorted(rows)


def stream(left, right, right_size, target=None):
    # Each row is a cyclic permutation of a sorted list. Merge lazily.
    if target is not None:
        left=sorted(((target-s)%MOD,c,m) for s,c,m in left)
        right=sorted(((-s)%MOD,c,m) for s,c,m in right)
    size=len(right)
    queue=[]
    j=size
    for i,(v,_,_) in enumerate(left):
        while j and v+right[j-1][0]>=MOD:
            j-=1
        start=j%size
        queue.append(((v+right[start][0])%MOD,i,start,size))
    heapify(queue)
    prev=-1
    while queue:
        residue,i,j,todo=heappop(queue)
        a,c,m=left[i]
        _,d,u=right[j]
        cost=c+d
        code=(m<<right_size)|u
        if residue!=prev:
            if prev!=-1: yield prev,best,num,first
            prev,best,num,first=residue,cost,1,code
        elif cost<best:
            best,num,first=cost,1,code
        elif cost==best:
            num+=1
            first=min(first,code)
        if todo>1:
            j=(j+1)%size
            heappush(queue,((a+right[j][0])%MOD,i,j,todo-1))
    yield prev,best,num,first


def ledger(items,target):
    n=len(items)
    groups=[items[n*i//4:n*(i+1)//4] for i in range(4)]
    a,b,c,d=map(quarter,groups)
    right=stream(c,d,len(groups[3]),target)
    y=next(right)
    opt=None
    for key,cost,ways,mask in stream(a,b,len(groups[1])):
        while y[0]<key:
            y=next(right,None)
            if y is None: return opt
        if key!=y[0]: continue
        val=cost+y[1]
        word=(mask<<(n-n//2))|y[3]
        if opt is None or val<opt[0]:
            opt=val,ways*y[2]%MOD,word
        elif val==opt[0]:
            opt=val,(opt[1]+ways*y[2])%MOD,min(word,opt[2])
    return opt


def solve(read):
    n,alpha,beta,k,s,b,q,t=map(int,read().split())
    A=tuple(int(read().strip()[::-1],2) for _ in range(4))
    items=[tuple(map(int,read().split())) for _ in range(q)]
    number=count(n,k,s,b,A,alpha,beta)
    ans=ledger(items,(number+t)%MOD)
    if ans is None: return f"{number}\nNONE"
    return f"{number}\n{ans[0]} {ans[1]}\n{ans[2]:0{q}b}"


if __name__=="__main__":
    print(solve(sys.stdin.readline))
