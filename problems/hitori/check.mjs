import {enqueue} from '../../judge.mjs';
import {readFileSync,readdirSync} from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8').trim();
const tests = JSON.parse(read('ac-tests.json'));
const names=['sample1','hidden1','hidden2','hidden3','hidden4'];
const pair = name => ['in','out'].map(ext=>read('tests/'+name+'.'+ext));
if (JSON.stringify(tests)!==JSON.stringify(names.map(pair))) throw Error('Test mismatch');
const extra=readdirSync(new URL('tests/',import.meta.url)).filter(x=>x.endsWith('.in')).map(x=>x.slice(0,-3)).filter(x=>!names.includes(x));
let fail=false;
for(const group of [names,extra]){
 const result=await enqueue({id:group[0],tests:group.map(pair),code:read('solution.py'),signal:new AbortController().signal,notify:()=>{}});
 result.forEach((r,i)=>console.log(group[i],r.kind,r.ms));
 fail ||= result.some(r=>!r.pass);
}
process.exit(fail?1:0);

