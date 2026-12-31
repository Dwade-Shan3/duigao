import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {align} from '../src/diff.mjs';
import {sentenceContext,dataCue} from '../src/cues.mjs';
import {compareDocs,sanitized} from '../src/check.mjs';
import {pdfOptions,limits,readDocument} from '../src/reader.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const call=(...args)=>spawnSync(process.execPath,['scripts/cli.mjs',...args],{cwd:root,encoding:'utf8'});
// Load just the checked-in, self-contained functions shared with the offline build.
const limitsAPI={};
for(const source of ['page-range','fix-summary']){
  vm.runInNewContext(readFileSync(path.join(root,'src',source+'.js'),'utf8'),limitsAPI);
}
const sentence=(s,breaks=[])=>({pages:[{number:1,lines:[{text:s,page:1,size:12,box:[.1,.4,.9,.43],breaks}]}]});
const revision={purpose:'revision'};

test('page input has inclusive bounds, trims spaces, refuses malformed or multiple intervals',()=>{
  for(const [str,want] of [['',[1,50]],[' 5 ',[5,5]],['3 至 9',[3,9]],['3—48',[3,48]],['1-50',[1,50]]]){
    assert.deepEqual([...limitsAPI.readPageRange(str,50)],want);
  }
  for(const str of ['0','2—1','51','1-7-9','1,3','29.7','1e1','-5','1 2','１页-foo','第a页','3/4']){
    assert.throws(()=>limitsAPI.readPageRange(str,50),/页/);
  }
  assert.throws(()=>limitsAPI.readPageRange('',0),/页/);
});

test('TXT summary is read-only and never copies supplied prose',()=>{
  const list=Object.freeze([Object.freeze({number:1,decision:'fix',normal:[1,1],anonymous:[2,2],extra:'私有名字'}),
    Object.freeze({number:2,decision:'pending'}),Object.freeze({number:3,decision:'accept'})]);
  const s=limitsAPI.summarizeFixes(list);
  assert.ok(s.includes('需要修改 1 项。')&&!s.includes('私有名字'));
  assert.equal(limitsAPI.summarizeFixes([]),'需要修改 0 项。');
});

test('each focus quote stops before an adjacent, independent numeric change',()=>{
  assert.deepEqual(sentenceContext({before:'导语。结果为',after:'。下一次耗时48 s。'},'94.8%'),{before:'结果为',after:'。'});
  assert.deepEqual(sentenceContext({before:'上句。',after:'下一句。'},'删句。'),{before:'',after:''});
  assert.deepEqual(sentenceContext({before:'上句。',after:'下一句。'},''),{before:'上句。',after:'下一句。'});
  assert.equal(dataCue('apple','sample',{before:'10 '},{before:'10 '}),undefined);
});
test('a broken or ambiguous boundary cannot silently choose another paragraph',()=>{
  const left=sentence('起点中间结束'),right=sentence('起点中间结束',[1]);
  const r=compareDocs(left,right,{...revision,regions:[['起点','结束']]});
  assert.equal(r.regions.length,0);assert.equal(sanitized(r).gaps,1);
  assert.equal(sanitized(compareDocs(left,right,{fields:[{value:'起点',keep:true}]})).byKind.keep_missing,undefined);
});
test('large gap outside the term never suppresses a real occurrence',()=>{
  for(const gap of [1,3,4]){
    const r=compareDocs(sentence('名江溪可见'),sentence('名江溪可见',[gap]),{fields:[{value:'江溪'}]});
    assert.equal(sanitized(r).byKind.identity,1);
  }
  const r=compareDocs(sentence('名江溪可见'),sentence('名江溪可见，江溪',[2]),{fields:[{value:'江溪'}]});
  const s=sanitized(r);assert.equal(s.byKind.identity,1);assert.equal(s.gaps,1);
});

test('partial document coverage remains visible in daily mode',()=>{
  const missing=sentence('数据');missing.pages[0].status='sparse_image';
  missing.warnings=[{type:'metadata'},{type:'vertical',page:1}];
  const s=sanitized(compareDocs(sentence('数据'),missing,revision));
  assert.equal(s.gaps,2);assert.equal(s.metadata,false);
  assert.deepEqual(s.entries.map(e=>e.detail),['sparse_image','vertical']);
});
test('invalid PDFs, size and page count are rejected before full parsing',async()=>{
  const pdfjs={VerbosityLevel:{ERRORS:0}};
  assert.throws(()=>pdfOptions(pdfjs,{},new Uint8Array([1,2,3])),/文件标记/);
  assert.throws(()=>pdfOptions(pdfjs,{},{length:limits.bytes+1}),/48/);
  await assert.rejects(()=>readDocument(pdfjs,{numPages:limits.pages+1}),/360/);
  await assert.rejects(()=>readDocument(pdfjs,{numPages:0}),/没有/);
});
test('offline reader requests only explicitly bundled resources',async()=>{
  const options=pdfOptions({VerbosityLevel:{ERRORS:0}},{'sample.bcmap':'AQI='},new TextEncoder().encode('%PDF-1.7'));
  assert.equal(options.useWorkerFetch,false);
  assert.equal(options.isEvalSupported,false);assert.equal(options.disableRange,true);
  const loader=new options.BinaryDataFactory();
  assert.deepEqual([...await loader.fetch({filename:'sample.bcmap'})],[1,2]);
  await assert.rejects(()=>loader.fetch({filename:'constructor'}),/资源/);
  await assert.rejects(()=>loader.fetch({filename:'../unknown'}),/资源/);
});
test('edits are non-overlapping and reconstruct both streams on deterministic small cases',()=>{
  let seed=20270101;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed;};
  const alphabet=['二','一','。','A','%','9','→','📑','三','？','12.5'];
  for(let n=0;n<1400;n++){
    const draft=()=>Array.from({length:random()%34},()=>alphabet[random()%alphabet.length]);
    const a=draft(), b=n%2?draft():a.slice();
    if(n%2===0)b.splice(random()%(b.length+1),random()%8,...draft().slice(0,random()%6));
    let ia=0,ib=0;const replay=[];
    for(const {i,j,k,l} of align(a,b)){
      assert.ok(ia<=i&&i<=j&&j<=a.length&&ib<=k&&k<=l&&l<=b.length&&((j-i)+(l-k))>0);
      assert.deepEqual(a.slice(ia,i),b.slice(ib,k));
      replay.push(...a.slice(ia,i),...b.slice(k,l));
      ia=j;ib=l;
    }
    assert.deepEqual(a.slice(ia),b.slice(ib));
    assert.deepEqual([...replay,...a.slice(ia)],b);
  }
});
test('CLI --revision supports positional files, rejects a conflicting rule and unknown switches',()=>{
  const files=['examples/report.pdf','examples/edited.pdf'];
  const v=call('--revision',...files);
  assert.equal(v.status,1);const s=JSON.parse(v.stdout);
  assert.equal(s.purpose,'revision');assert.equal(s.byKind.author,undefined);
  const fixed=call('--revision',files[0],'examples/corrected.pdf','examples/revision.json');
  assert.equal(fixed.status,0);
  const wrong=call('--revision',...files,'examples/rules.json');
  assert.equal(wrong.status,2);assert.equal(wrong.stdout,'');
  assert.equal(call('--unexpected',...files).status,2);
  assert.equal(call('--help').status,0);
});
