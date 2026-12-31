import test from 'node:test';
import assert from 'node:assert/strict';
import {align} from '../src/diff.mjs';
import {compareDocs,marginSet,sanitized,validateRule} from '../src/check.mjs';

const doc=(...pages)=>({pages:pages.map((s,i)=>({number:i+1,status:s===''?'blank':undefined,
  lines:s?s.split('\n').map((text,j)=>({page:i+1,text,box:[.1,.25+.05*j,.7,.27+.05*j],size:12})):[]})),meta:[]});
function checkReconstruction(a,b){
  const edits=align(a,b); let x=0,y=0;const z=[];
  for(const e of edits){
    assert.ok(e.i>=x&&e.i<=e.j&&e.j<=a.length&&e.k>=y&&e.k<=e.l&&e.l<=b.length);
    assert.deepEqual(a.slice(x,e.i),b.slice(y,e.k));
    z.push(...a.slice(x,e.i),...b.slice(e.k,e.l));x=e.j;y=e.l;
  }
  z.push(...a.slice(x));assert.deepEqual(z,b);
}
test('reconstruction of mixed edits across 1200 deterministic pairs',()=>{
  let state=801;
  const rand=mx=>{state=(1664525*state+1013904223)>>>0;return state%mx;};
  const make=()=>Array.from({length:rand(54)},()=>['。','A','木','图','2','3','5%','甲','乙','！'][rand(10)]);
  for(let i=0;i<1200;i++)checkReconstruction(make(),make());
});
test('repeated beginnings retain a whole deletion and the next physical page',()=>{
  const left=doc('开始。','先看木桥。','先看石桥。完结。');
  const right=doc('开始。','','','先看石桥。完结。');
  const r=compareDocs(left,right,{regions:[['开始。','完结。']]});
  const d=r.issues.find(i=>i.kind==='change');
  assert.deepEqual([d.old,d.new,d.normal_page,d.blind_page],['先看木桥。','',2,4]);
});
test('end marker supplies the page even when the last sentence disappears',()=>{
  const r=compareDocs(doc('起。内容。后一句。止。'),doc('起。内容。','','止。'),{regions:[['起。','止。']]});
  assert.equal(r.issues.find(i=>i.kind==='change').blind_page,3);
});
test('a quoted line is not a standalone end marker',()=>{
  const p=doc('起。','浓度为23%。','止。','注「止。」');
  const q=doc('起。','浓度为24%。','止。','注「止。」');
  const r=compareDocs(p,q,{regions:[['起。','止。']]});
  assert.equal(r.issues.find(i=>i.kind==='change').new,'24%');
});
test('repeated independent headings require a manual decision',()=>{
  const d=doc('起。','文本。','止。','起。','文本。','止。');
  const r=compareDocs(d,d,{regions:[['起。','止。']]});
  assert.ok(r.issues.some(i=>i.kind==='unverified_region'));
});
test('numeric replacement plus lost or added sentence can be reviewed independently',()=>{
  const plain=doc('起。比例为96.8%。固定采样间隔为17毫秒。止。');
  const blind=doc('起。比例为98.6%。止。');
  const changes=(a,b)=>compareDocs(a,b,{regions:[['起。','止。']]}).issues
    .filter(i=>i.kind==='change').map(i=>[i.old,i.new]);
  assert.deepEqual(changes(plain,blind),[['96.8%','98.6%'],['固定采样间隔为17毫秒。','']]);
  assert.deepEqual(changes(blind,plain),[['98.6%','96.8%'],['','固定采样间隔为17毫秒。']]);
  const a=['甲','12','。','乙','。','丙'],b=['甲','13','。','丙'];
  checkReconstruction(a,b);checkReconstruction(b,a);
});
test('page-scoped comparison also checks out-of-scope identities',()=>{
  const d=doc('作者 林川','相同','林','','川');
  const q=doc('匿名','相同','林','','川');
  const r=compareDocs(d,q,{fields:[{value:'林川'}],pageRanges:[[2,2],[2,2]]});
  assert.deepEqual(r.issues.map(i=>[i.kind,i.page,i.end_page]),[['identity',3,5]]);
});
test('identity checks include excluded running heads',()=>{
  const x=doc('林川\n正文甲。','林川\n正文乙。');
  x.pages.forEach(p=>p.lines[0].box=[.1,.04,.3,.06]);
  const r=compareDocs(x,x,{fields:[{value:'林川'}]});
  assert.equal(r.issues.length,2);
  assert.equal(r.stats[0].excluded.length,2);
});
test('changing measurements at the bottom are reviewed',()=>{
  const d=doc('正文\n小组12人。','正文\n小组13人。');
  d.pages.forEach(p=>p.lines[1].box=[.2,.95,.3,.97]);
  assert.equal(marginSet(d).size,0);
});
test('blank leaves may be outside a sequence of page numbers',()=>{
  const d=doc('正文\n1','','正文\n2');
  d.pages.filter(p=>p.lines.length).forEach(p=>p.lines.at(-1).box=[.2,.92,.3,.94]);
  assert.equal(marginSet(d).size,2);
});
test('similar numbers in the margin are not automatically running page labels',()=>{
  const rows=v=>{
    const d=doc('正文\n样点'+v,'续页\n样点2040');
    d.pages.forEach(p=>p.lines[1].box=[.1,.95,.5,.98]);
    return d;
  };
  const r=compareDocs(rows(2020),rows(2021));
  const c=r.issues.find(i=>i.kind==='change');
  assert.deepEqual([c.old,c.new],['2020','2021']);
  assert.equal(marginSet(rows(2039)).size,0);
});
test('a change in the boundaries of English words remains visible to a reviewer',()=>{
  const a=doc('the data set changed.'),b=doc('the dataset changed.');
  const c=compareDocs(a,b).issues.find(i=>i.kind==='change');
  assert.deepEqual([c.old,c.new],['data set','dataset']);
  assert.equal(c.left.before+c.old+c.left.after,'the data set changed.');
});
test('redacted output excludes all text, supplied field names and author metadata',()=>{
  const a=doc('学生 合成词甲。','编号3094003'),b=doc('合成词甲','编号3094004');
  b.meta=[{key:'Author',text:'合成词甲'}];
  const r=compareDocs(a,b,{fields:[{role:'私密字段',value:'合成词甲'},{value:'3094003',keep:true}]});
  assert.ok(r.issues.some(i=>i.kind==='keep_missing'));
  assert.ok(r.issues.some(i=>i.kind==='author'));
  const s=JSON.stringify(sanitized(r,{0:'accept',1:'合成词甲'}));
  for(const t of ['合成词甲','3094003','3094004','私密字段','原稿','学生','编号'])assert.ok(!s.includes(t));
});
test('empty/image-only pages cannot pass as verified',()=>{
  const a=doc(''),b=doc('');b.pages[0].status='unreadable';
  const r=compareDocs(a,b);
  assert.ok(r.issues.some(i=>i.kind==='no_text'));assert.ok(sanitized(r).gaps>=2);
});
test('template-only checks inspect specific output and page, safely redact expected strings',()=>{
  const a=doc('姓名柳鹭，行业导师林某','普通稿正文');
  const b=doc('行业导师×××','正文');
  const r={fields:[{value:'柳鹭'}],empty_author:true,require_blind:[{text:'行业导师×××',page:1}],
    forbid_blind:['仅内部'],forbid_normal:['×××']};
  const actual=compareDocs(a,b,r).issues.filter(i=>i.kind!=='change');
  assert.deepEqual(actual,[]);
  const c=doc('匿名。','行业导师×××，仅内部');
  const s=sanitized(compareDocs(a,c,r));
  assert.equal(s.byKind.required_missing,1);assert.equal(s.byKind.unexpected,1);
  assert.equal(s.entries.find(i=>i.type==='required_missing').expectedPage,1);
  assert.deepEqual(s.entries.find(i=>i.type==='unexpected').anonymous,[2,2]);
  assert.ok(!/×××|仅内部|姓名|行业导师/.test(JSON.stringify(s)));
});
test('template rule errors and incompatible settings stop explicitly',()=>{
  const docs=[doc('甲'),doc('乙')];
  for(const rule of [{empty_author:true,checkMetadata:false},{require_blind:[{text:'占位',page:2}]},
    {require_blind:[{value:'甲'}]},{forbid_normal:[' ']},{forbid_blind:42},{fields:null}])
    assert.throws(()=>validateRule(rule,docs));
});
test('unsupported and impossible rules fail visibly',()=>{
  const docs=[doc('正文'),doc('正文')];
  for(const rule of [{region:[]},{pageRanges:[[1,2],[1,1]]},{regions:[['','尾']]},{fields:[{value:0}]},{fields:[{value:'甲',keep:'true'}]},{ignoreMargins:'false'}])
    assert.throws(()=>validateRule(rule,docs));
});
test('long alignment recovers scattered edits and bounds unrelated text',()=>{
  const a=Array.from({length:15000},(_,i)=>String(i)),b=[...a];
  b.splice(12000,3,'甲','乙');b.splice(5000,0,'新增');b.splice(18,1);
  checkReconstruction(a,b);
  assert.ok(align(a,b).length>=3);
  assert.ok(align(Array(2400).fill('甲'),Array(2400).fill('乙'))[0].coarse);
});
test('cap is explicit rather than silently dropping review items',()=>{
  const a=doc('甲。'.repeat(850)),b=doc('乙。'.repeat(850));
  const r=compareDocs(a,b);
  assert.ok(r.issues.some(i=>i.reason==='overflow')||r.issues.some(i=>i.uncertain));
});
