from pathlib import Path
import json, random, runpy
base=Path(__file__).parent
def save(folder, cases):
    (base/folder/'ac-tests.json').write_text(json.dumps(cases,indent=2),encoding='utf8')

def peanut(pic):
    h,w=len(pic),len(pic[0])
    colors=dict(zip('.#ABCD',['FFFFFF','DB9732','B4641E','FFC864','B3641E','1E64B4']))
    data=[f'{h} {w}']+[' '.join(colors[c] for c in row) for row in pic]
    # The union of all solid 3x3 squares is exactly the opening.
    kept=set()
    for y in range(h-2):
        for x in range(w-2):
            square={(i,j) for i in range(x,x+3) for j in range(y,y+3)}
            if all(pic[j][i] in '#AB' for i,j in square):
                kept.update(square)
    boxes=[]
    while kept:
        comp=[kept.pop()]
        for x,y in comp:
            near={(i,j) for i in range(x-1,x+2) for j in range(y-1,y+2)} & kept
            comp.extend(near)
            kept-=near
        xs,ys=zip(*comp)
        boxes.append((min(xs),h-1-max(ys),max(xs)-min(xs)+1,max(ys)-min(ys)+1,len(comp)))
    return ['\n'.join(data),'\n'.join([str(len(boxes))]+[' '.join(map(str,b)) for b in sorted(boxes)])]

pics=[
    ['###.#','###..','###..','....#'],
    ['###...']*3+['...###']*3,
    ['##','##'],
    ['AAA.CCC.BBB','ABA.CCC.BAB','AAA.CCC.BBB','....DDD....','....DDD....','....DDD....'],
    ['###...###','###...###','#########','.........','###......','###......','###......'],
    ['#########']*3+['###...###']*3+['#########']*3,
    [''.join('#' if (x%5<3 and y%5<3) else '.' for x in range(48)) for y in range(48)]
]
cases=list(map(peanut,pics))
save('anya',cases[:1]+cases[3:])
p=base/'anya/problem.md'
s=p.read_text(encoding='utf8').split('## 예제 입력')[0].rstrip()
for i,((a,b),reason) in enumerate(zip(cases,['왼쪽 위의 3×3 영역만 남는다. 맨 아래 행이 y=0이므로 상자의 아래쪽은 y=1이다.','두 정사각형은 모서리로 이어져 있다. 상자는 36칸이지만 실제 면적은 18칸이다.','3×3 영역을 만들 수 없어 모든 픽셀이 사라진다.']),1):
    s+=f'\n\n## 예제 입력 {i}\n\n~~~text\n{a}\n~~~\n\n## 예제 출력 {i}\n\n~~~text\n{b}\n~~~\n\n{reason}'
p.write_text(s.replace('~~~',chr(96)*3)+'\n',encoding='utf8')

path=base/'09-nozomi'
ref=runpy.run_path(str(path/'examples.py'))
rng=random.Random(913)
def photo():
    return ''.join(rng.choices('012',k=64))
def train_case(L,T,K,J,records,E):
    train=[(y,photo()) for y in [1,-1,1,-1]]
    obs=[(*r,photo() if i<len(records)-1 else '0'*64) for i,r in enumerate(records)]
    scores=ref['train']([x for y,x in train],[y for y,x in train],E,[r[3] for r in obs])
    key=ref['oracle'](L,T,K,J,obs,scores)
    data='\n'.join(' '.join(map(str,line)) for line in [(len(train),E,L,T,len(obs),K,J),*train,*obs])
    return [data,' '.join(map(str,key[:4]))+'\n'+key[4]+'\n'+key[5]+'\n'+' '.join(map(str,key[6]))]
def long_route():
    # Three runs of at most 40 steps each must all use their full length.
    route = 'R'*40+'L'*40+'R'*40
    training = [(1 if i%2 else -1, photo()) for i in range(512)]
    obs = [photo() for _ in range(120)]+['0'*64]
    scores = ref['train']([x for _,x in training],[y for y,_ in training],64,obs)
    rows = [(512,64,40,120,121,0,2),*training]
    labels, cost, pos = '', 0, 0
    for t, score in enumerate(scores):
        if t:
            pos += 1 if route[t-1]=='R' else -1
        x = pos if t%3 else 40-pos
        fee, label = min((max(0,32-y*score),letter) for loc,y,letter in
                         [(pos,1,'N'),(40-pos,-1,'H')] if x==loc)
        cost += fee
        labels += label
        rows.append((t,0,x,obs[t]))
    data = '\n'.join(' '.join(map(str,row)) for row in rows)
    answer = f'0 {cost} 2 0\n{labels}\n{route}\n'+' '.join(map(str,range(121)))
    return [data,answer]

save('09-nozomi',[[ (path/('sample1.'+ext)).read_text().strip() for ext in ['in','out']],
    long_route(),
    train_case(4,5,1,3,[(0,0,2),(0,0,0),(3,1,1),(5,0,3)],7),
    train_case(5,5,0,2,[(1,1,3),(2,2,4),(3,2,1),(4,1,4)],11),
    train_case(3,6,2,3,[(1,1,2),(3,0,1),(3,0,3),(4,1,2),(6,0,0)],6)])
