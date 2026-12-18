"""Independent check of the register totals in the supplied files."""
from math import gcd
from itertools import product
from pathlib import Path
from verify import brute
P=998244353

def sqfree(x):
    parts=[(1,1)]
    for p in range(2,1025):
        if x%p:continue
        while x%p==0:x//=p
        parts.extend([(k*p,-m) for k,m in parts])
    assert x==1
    return parts

def rotate(a,k,n):
    return ((a<<k)|(a>>(n-k)))&((1<<n)-1)

def compose(A,B,n):
    z=[0]*4
    for i,j,k in product(range(2),repeat=3):
        a=A[i*2+j]
        while a:
            bit=a&-a
            z[2*i+k]^=rotate(B[2*j+k],bit.bit_length()-1,n)
            a-=bit
    return z

def dimension(F,n,d,t,c,anti):
    # Add explicit GF(2) equations, including periodicity, to a row basis.
    piv={}
    def insert(row):
        while row>1:
            k=row.bit_length()
            if k not in piv:
                piv[k]=row
                return True
            row^=piv[k]
        return row==0
    for j in range(2):
        for i in range(n):
            v=1<<(1+j*n+i)
            if not insert(v^(1<<(1+j*n+(i+d)%n))):return None
            if anti and not insert(v^(1<<(1+j*n+(i+n//2)%n))^1):return None
    for a in range(2):
        coeff=[]
        for b in range(2):
            x=F[2*a+b]^((1<<t) if a==b else 0)
            coeff.append(sum(((x>>i)&1)<<((-i)%n) for i in range(n)))
        for i in range(n):
            row=(rotate(coeff[0],i,n) | (rotate(coeff[1],i,n)<<n))<<1
            if not insert(row|c):return None
    return 2*n-len(piv)

def check(p):
    lines=p.read_text().splitlines()
    n,a,b,k,s,c,q,t=map(int,lines[0].split())
    A=[int(x[::-1],2) for x in lines[1:5]]
    # For ordinary return, a 2-part > 2**ceil(log2(2*n)) is impossible
    # by multiplicities of the minimal polynomial on each independent strand.
    if s==c==0 and (k&-k) > 1<<((2*n-1).bit_length()): return 0
    if n<=6 and not a and not b:return brute(n,A)[k,s,c]
    B=2**a*P**b
    mod=P**(b+1)
    total=0
    powers=[A]
    for _ in range(k.bit_length()-1):
        powers.append(compose(powers[-1],powers[-1],n))
    for h,mu in sqfree(k):
        F=[1,0,0,1]
        for j,matrix in enumerate(powers):
            if (k//h)>>j&1:F=compose(F,matrix,n)
        for shift in range(n):
            if shift*h%n!=s:continue
            for flip in range(2):
                if flip*h%2!=c:continue
                for div,sign in sqfree(n):
                    d=n//div
                    for anti in range(1+div%2):
                        if F[1]==F[2]==0 and F[0].bit_count()==F[3].bit_count()==1:
                            # Two pure rotations. A length-g orbit of coordinates
                            # may alternate signs only when its cycle length is even.
                            dim=0
                            for index in [0,3]:
                                step=F[index].bit_length()-1-shift
                                g=gcd(d,step)
                                if flip and d//g%2:break
                                if anti and (d//g)%2:
                                    # Half turn pairs two different translation cycles.
                                    dim+=g//2
                                    continue
                                if anti and not (flip and (d//g)%4==2):break
                                dim+=g
                            else:
                                total+=mu*sign*(-1)**anti*(pow(2,dim*B,mod)-(pow(2,dim*(B//P),mod) if b else 0))
                            continue
                        dim=dimension(F,n,d,shift,flip,anti)
                        if dim is not None:
                            total+=mu*sign*(-1)**anti*(pow(2,dim*B,mod)-(pow(2,dim*(B//P),mod) if b else 0))
    return ((total%mod)//P**b)*pow(2*n*2**a,-1,P)%P

if __name__=="__main__":
    for p in sorted(Path('tests').glob('*.in')):
        result=check(p)
        assert result==int(p.with_suffix('.out').read_text().split()[0]),(p,result)
        print(p,result,flush=True)
