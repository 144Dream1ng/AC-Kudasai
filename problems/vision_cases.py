from pathlib import Path
from subprocess import check_output
import sys, json

def save(name, cases):
    path = Path(__file__).parent / name
    pairs = []
    for data in cases:
        result = check_output([sys.executable, path/'solution.py'],input=data.encode()).decode().strip().replace('\r','')
        pairs.append([data,result])
    (path/'ac-tests.json').write_text(json.dumps(pairs[:1]+pairs[3:],indent=2),encoding='utf8')
    (path/'samples.json').write_text(json.dumps(pairs[:3],indent=2),encoding='utf8')
    print(name,[b[:36] for a,b in pairs])

def chest(pic, pattern='#../##./...'):
    rows = pic.split('/')
    assert all(len(row)==len(rows[0]) for row in rows)
    return f'{len(rows)} {len(rows[0])}\n'+(pic+'/'+pattern).replace('/','\n')

save('frieren',[
    chest('#...##./##..#../.......'),
    chest('####/####/####','###/###/###'),
    chest('..#/.##/...'),
    chest('##/##'),
    chest('#####/#####/#####/#####','###/###/###'),
    chest('..#..../.##..../......./....##./.....#./.......'),
    chest('/'.join(['.'*120]*117+['.'*117+'.##','.'*117+'.#.','.'*120]),'#../##./...')
])

def miku(pic,k,a,b):
    colors = dict(zip('.#ABCD',['FFFFFF','00CCCC','50A0BE','51A0BE','009FA0','00A0BF']))
    rows = pic.split('/')
    return '\n'.join([f'{len(rows)} {len(rows[0])} {k}',a,b]+[' '.join(colors[c] for c in row) for row in rows])

save('miku',[
    miku('#.#.#/#...#',2,'0 0','0 4'),
    miku('###/###/###',1,'0 0','2 2'),
    miku('#./.#',2,'0 0','1 1'),
    miku('AAAB/CD.D/.###',3,'0 1','2 3'),
    miku('#####/#...#/#...#/#...#/#####',16,'0 0','4 4'),
    miku('##.###/..####/##.###',3,'0 0','2 0'),
    miku('/'.join(['#'*36]*36),1296,'0 0','35 35')
])

def scan(f,s,t,m=1,flags=(0,0,0)):
    out=[f'{len(f.split("/"))} {m}']
    for src,flag in zip((f,s,t),flags):
        rows=src.split('/')
        out.append(f'{flag//4} {flag%4}')
        if flag>=4: rows=[row[::-1] for row in rows]
        for _ in range(flag%4):
            rows=[''.join(col) for col in zip(*rows[::-1])]
        out.extend(rows)
    return '\n'.join(out)

save('yuuka',[
    scan('.#./###/###','.#./###/###','###/###/###'),
    scan('#./..','#./..','../.#'),
    scan('#./.#','.#/.#','../##',2,(1,4,7)),
    scan('#../.##/..#','..#/##./.#.','.#./.##/#..',39,(5,3,6)),
    scan('##/..','#./..','#./..',7,(2,1,4)),
    scan('.','.','.',100),
    scan(*(['/'.join(['#'*48]*48)]*3),1000000,(3,5,2))
])
