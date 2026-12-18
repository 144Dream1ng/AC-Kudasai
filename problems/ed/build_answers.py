from solution import solve
from time import perf_counter
from pathlib import Path
for f in sorted(Path('tests').glob('*.in')):
 t=perf_counter()
 with f.open() as data: out=solve(data.readline)
 f.with_suffix('.out').write_bytes((out+'\n').encode())
 print(f,round(perf_counter()-t,3),repr(out),flush=True)
import json
def pair(stem):
    return [Path('tests/'+stem+'.'+ext).read_text().strip() for ext in ('in','out')]
Path('ac-tests.json').write_text(json.dumps([pair('sample1')]+[pair(f'hidden{i}') for i in range(1,5)],indent=2)+'\n')
