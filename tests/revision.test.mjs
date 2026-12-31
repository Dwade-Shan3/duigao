import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readLocal,checkFiles} from '../scripts/local.mjs';
import {root} from '../scripts/vendor.mjs';
import {compareDocs,sanitized} from '../src/check.mjs';

const file=n=>path.join(root,'examples',n);
const doc=text=>({pages:[{number:1,lines:[{page:1,text,box:[.1,.5,.75,.6],size:12}]}],
  warnings:[],meta:[{key:'Author',text:'不能写进清单的名字'}]});
const rev={purpose:'revision'};
const pair=(a,b,r=rev)=>compareDocs(doc(a),doc(b),r);
test('revision mode compares text without implicit privacy checks',()=>{
  const r=pair('河边散步','河边散步');
  assert.equal(r.issues.length,0);assert.equal(r.metadata,false);
  assert.equal(sanitized(r).purpose,'revision');
  const b=pair('河边散步','河边散步',{});
  assert.deepEqual(b.issues.map(i=>i.kind),['author','warning']);
  assert.equal(sanitized(b).purpose,'anonymous');
});
test('mode conflicts are errors, not silent reductions in coverage',()=>{
  for(const settings of [{purpose:'bad'},{...rev,fields:[{value:'小雨'}]},
    {...rev,checkMetadata:true},{...rev,empty_author:true},{...rev,require_blind:['某人']}]){
    assert.throws(()=>pair('改稿之前','改稿之后',settings));
  }
  assert.equal(pair('会议纪要','会议记录',{...rev,fields:[{keep:true,value:'纪要'}]}).issues[0].kind,'keep_missing');
});
test('a quantity may have changed even when no digit changed',()=>{
  for(const [before,after,cue] of [
    ['耗时48 ms。','耗时48 s。','unit'],['产品质量6公斤。','产品质量6克。','unit'],
    ['阈值≥60。','阈值≤60。','symbol'],['温度-5℃。','温度+5℃。','symbol'],
    ['投入3万元。','投入3亿元。','unit'],['一共７人。','一共８人。','number'],
    ['比例9%。','比例9‰。','number'],['距离1.02。','距离1.2。','number']]){
    const r=pair(before,after);
    assert.ok(r.issues.some(i=>i.cue===cue),JSON.stringify([before,after,r.issues]));
  }
  for(const [before,after] of [['二次校准。','二次标定。'],['人物甲。','人物乙。'],['ms data','s data'],['10人等待。','10人完成。']]){
    assert.ok(!pair(before,after).issues.some(i=>i.cue),before);
  }
});
test('number swap keeps both physical occurrences and distinct contexts',()=>{
  const r=pair('甲组正确率91%，乙组正确率88%。','甲组正确率88%，乙组正确率91%。');
  assert.deepEqual(r.issues.map(i=>[i.old,i.new,i.cue]),[['91%','88%','number'],['88%','91%','number']]);
});
test('revision example and its corrected copy use identical criteria',async()=>{
  const run=n=>checkFiles(file('report.pdf'),file(n),file('revision.json'));
  const r=await run('edited.pdf'), a=sanitized(r);
  assert.equal(a.items,4);assert.equal(a.gaps,0);
  assert.deepEqual(a.entries.map(i=>i.cue),['number','unit','symbol',undefined]);
  assert.ok(a.entries.every(i=>i.normal[0]===2&&i.anonymous[0]===3));
  assert.equal(a.entries[3].operation,'delete');
  assert.ok(!/84\.8|校园|48|教学楼|汇总|溪/.test(JSON.stringify(a)));
  assert.equal(sanitized(await run('corrected.pdf')).items,0);
});
test('a large visual gap is not counted as a contiguous personal name',async()=>{
  const single=await readLocal(file('contiguous.pdf')), split=await readLocal(file('columns.pdf'));
  const r={fields:[{value:'江溪'}]};
  const a=sanitized(compareDocs(single,split,r));
  assert.equal(a.byKind.identity,undefined);
  assert.ok(a.entries.some(i=>i.detail==='wide_gap'&&i.incomplete&&i.anonymous[0]===1));
  assert.equal(sanitized(compareDocs(single,single,r)).byKind.identity,1);
  assert.ok(sanitized(compareDocs(single,split,{fields:[{value:'江溪',keep:true}]})).gaps);
});
