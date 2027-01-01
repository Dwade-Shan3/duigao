import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtures,api,assertCli} from './case-api.mjs';
import {validateCase,evaluateCase,expectedResult,caseKey} from './case-format.mjs';

test('A: Chinese ranges, full-width decimal forms, inclusive bounds and rejected inputs',()=>{
  for(const [args,want] of fixtures.A){
    if(want===null)assert.throws(()=>api.readPageRange(...args),/页/u);
    else assert.deepEqual([...api.readPageRange(...args)],want);
  }
});
test('B: sorted page union, non-page findings and decisions',()=>{
  for(const [[rows],want] of fixtures.B){
    const snapshot=JSON.stringify(rows);
    assert.equal(api.summarizeFixes(rows),want);
    assert.equal(JSON.stringify(rows),snapshot);
  }
});
test('B: malformed or unbounded ranges cannot leak text or grow the page index',()=>{
  const bad=[[-1,0],[1,361],[1,1e16],['private',8],[2,1],[3],{},undefined];
  const rows=bad.map(anonymous=>Object.freeze({anonymous,decision:'fix',filename:'private'}));
  assert.equal(api.summarizeFixes(Object.freeze(rows)),'需要修改 8 项。另有 8 项无页码。');
});
test('C: binary units, abbreviations, numbers and sanitized output',()=>{
  for(const [input,expected] of fixtures.C){
    const c={task:'C',input,expected,reason:'基线回归检查分类'};
    const doc=text=>({pages:[{number:1,lines:[{page:1,text,box:[.1,.45,.8,.6],size:12}]}],warnings:[],meta:[]});
    const r=api.compareDocs(doc(input[0]),doc(input[1]),{purpose:'revision'});
    assert.equal(r.issues.length,1);
    assert.equal(r.issues[0].kind,'change');
    assert.equal(r.issues[0].cue??'none',expected);
    assert.equal(api.sanitized(r).entries[0].cue??'none',expected);
    if(input.some(s=>/[KMGT]iB/iu.test(s)))assert.equal(evaluateCase(c,api),expected);
  }
});
test('D: resolver and CLI agree when invoked from another directory',()=>{
  for(const [input,expected] of fixtures.D){
    assert.equal(api.resolveCli(Object.freeze(input)),expected);
    assertCli(input,expected);
  }
  assert.equal(api.resolveCli(['A.pdf','B.pdf']),'anonymous');
  assert.equal(api.resolveCli(['--revision','A.pdf','B.pdf','rules.json']),'revision');
});
test('Data case format: no arbitrary arguments, extra fields, inconsistent types or control characters',()=>{
  const c={task:'D',input:['--version'],expected:'version',reason:'测试独立查询'};
  assert.equal(caseKey(c),caseKey({...c,reason:'版本号检查'}));
  for(const x of [{input:['--version','X.pdf']},{input:['A.pdf']},{input:['--help','--unknown extra']},
    {expected:'other'},{extra:true},{reason:'user@example.com'},{reason:'不可\u200b显示字符'},
    {task:'A',input:{pages:99,text:'第3页',extra:1},expected:null},
    {task:'B',input:['无','3-999'],expected:{pages:[3],missing:1}},
    {task:'B',input:['2','3'],expected:{pages:[3,2],missing:0}},
    {task:'C',input:['相同8 MiB','相同8 MiB'],expected:'unit'}]){
    assert.throws(()=>validateCase({...c,...x}));
  }
  assert.equal(expectedResult({task:'B',input:['无','!9','?8'],expected:{pages:[],missing:1},reason:'只计算待改条目'}),'需要修改 1 项。另有 1 项无页码。');
});
