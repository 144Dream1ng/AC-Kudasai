from solution import *
from random import Random
from pathlib import Path
from time import perf_counter

def dense(n,seed):
    rng=Random(seed)
    A=[rng.getrandbits(n) for _ in range(4)]
    return tuple(x^((x.bit_count()+i//2+i%2+1)%2) for i,x in enumerate(A))

def create(name,n,a,b,k,s,f,A,t,items):
    assert all((A[i]^A[i+1]).bit_count()%2 for i in (0,2))
    assert s%2==0 and 0<=s<n and n%2==0
    lines=[' '.join(map(str,[n,a,b,k,s,f,len(items),t]))]+[f'{v:0{n}b}'[::-1] for v in A]+[f'{x} {y}' for x,y in items]
    Path('tests/'+name+'.in').write_bytes(('\n'.join(lines)+'\n').encode())

def random_items(q,seed):
    r=Random(seed)
    return [(r.randrange(MOD),r.randint(-1000000,1000000)) for i in range(q)]

if __name__=="__main__":
    create('sample1',2,0,0,1,0,0,(1,0,0,1),0,[(1,3),(1,3),(2,8),(0,0)])
    create('sample2',4,0,0,1,2,1,(0,1,1,0),MOD-1,[(1,1),(MOD-1,-4),(0,0)])
    create('sample3',4,0,0,2,0,0,(0,1,1,0),0,[(1,2),(2,3)])
    create('hidden1',6,0,0,10,0,1,(3,1,1,0),MOD-80,[(MOD-1,-2),(1,-3),(1,-3),(0,0),(MOD-1,7)])
    create('hidden2',12,3,1,12,0,0,(1,0,0,2),0,[(1<<i,(-1)**i*i) for i in range(30)])
    create('hidden3',840,60,2,840,0,0,(1,0,0,2),507,random_items(38,320))
    create('hidden4',1024,60,2,1024,0,0,dense(1024,10),507,random_items(48,507))
    create('extra',210,17,1,2310*2**180,0,0,dense(210,45),0,[(0,0)]*34)
