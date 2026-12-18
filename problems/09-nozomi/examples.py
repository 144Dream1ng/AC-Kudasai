"""Small-example oracle only. Not a full-constraint solution."""
from itertools import product,combinations,chain
from pathlib import Path
import numpy as np
rng=np.random.default_rng(1729)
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

def oracle(L,T,K,J,records,scores):
    n=len(records)
    best=None
    for tail in product("LR",repeat=T-1):
        D="R"+"".join(tail)
        turns=sum(a!=b for a,b in zip(D,D[1:]))
        if turns>J: continue
        p=[0]
        for c in D: p.append(p[-1]+(1 if c=="R" else -1))
        if min(p)<0 or max(p)>L:continue
        for letters in product("HNX",repeat=n):
            A="".join(letters)
            if A[-1]=="X" or A.count("X")>K:continue
            keep=[i for i,a in enumerate(A) if a!="X"]
            cost=sum(max(0,32-scores[i]*(1 if A[i]=="N" else -1)) for i in keep)
            for times in combinations(range(T+1),len(keep)):
                if any(abs(t-records[i][0])>records[i][1] for i,t in zip(keep,times)): continue
                err=max(abs(records[i][2]-(p[t] if A[i]=="N" else L-p[t])) for i,t in zip(keep,times))
                key=(err,cost,turns,A.count("X"),A,D,times)
                if best is None or key<best:best=key
    return best

def photo():
    return ''.join(map(str,rng.integers(0,3,64)))
def make(num,E,L,T,K,J,trainset,records):
    scores=train([x for y,x in trainset],[y for y,x in trainset],E,[r[3] for r in records])
    key=oracle(L,T,K,J,records,scores)
    print(num,scores,key)
    data='\n'.join(' '.join(map(str,line)) for line in [(len(trainset),E,L,T,len(records),K,J),*trainset,*records])
    out=' '.join(map(str,key[:4]))+'\n'+key[4]+'\n'+key[5]+'\n'+' '.join(map(str,key[6]))
    for ext,s in [('in',data),('out',out)]:
        Path(f'sample{num}.'+ext).write_bytes((s+'\n').encode())
if __name__=='__main__':
    black='0'*64
    white='2'*64
    make(1,1,5,3,0,0,[(1,white),(-1,black)],[(1,0,1,white),(3,0,2,black)])
    make(2,7,4,6,1,3,[(y,photo()) for y in [1,-1,-1,1]],[(1,1,3,photo()),(2,0,2,photo()),(2,0,1,photo()),(4,1,2,photo()),(6,0,4,black)])
