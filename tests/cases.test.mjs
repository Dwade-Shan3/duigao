import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {api,fixtures,assertCli} from './case-api.mjs';
import {caseKey,expectedResult,evaluateCase,isCovered} from './case-format.mjs';

const directory=new URL('.',import.meta.url);
const files=readdirSync(directory).filter(s=>s.endsWith('.case.json')).sort();
const seen=new Set();
test('Community case filenames use the generated convention',()=>{
  for(const f of files)assert.match(f,/^duigao-[a-d]-[0-9a-f]{12}\.case\.json$/u);
});
for(const name of files){
  test('Regression data: '+name,()=>{
    assert.match(name,/^duigao-[a-d]-[0-9a-f]{12}\.case\.json$/u);
    const file=new URL(name,directory);
    const info=lstatSync(file);
    assert.ok(info.isFile() && info.size<=8192,'Expected a regular JSON file up to 8 KiB');
    const c=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/u,''));
    const key=caseKey(c);
    assert.ok(!seen.has(key) && !isCovered(c,fixtures),'Duplicate scenario');
    seen.add(key);
    const id=createHash('sha256').update(key).digest('hex').slice(0,12);
    assert.equal(name,'duigao-'+c.task.toLowerCase()+'-'+id+'.case.json');
    assert.deepEqual(evaluateCase(c,api),expectedResult(c));
    if(c.task==='D')assertCli(c.input,c.expected);
  });
}
