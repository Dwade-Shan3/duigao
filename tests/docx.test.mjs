import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {parser} from 'sax';
import {ZipReader,Uint8ArrayReader,ZipWriter,Uint8ArrayWriter,TextReader} from '@zip.js/zip.js/index-native.min.js';
import {root} from '../scripts/vendor.mjs';
import {readLocal,checkFiles} from '../scripts/local.mjs';
import {compareDocs,sanitized} from '../src/check.mjs';
import {limits,parseManuscript,manuscriptFormat} from '../src/reader.mjs';

const revision={purpose:'revision'};
const lib={ZipReader,Uint8ArrayReader,parser};
const file=name=>path.join(root,'examples',name);
const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const namespace='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const part=(tag,contents)=>'<w:'+tag+' xmlns:w="'+namespace+'">'+contents+'</w:'+tag+'>';
const main=body=>part('document','<w:body>'+body+'</w:body>');
const run=t=>'<w:r><w:t>'+t+'</w:t></w:r>';
const para=t=>'<w:p>'+run(t)+'</w:p>';
async function fixture(body,other={},level=6){
  const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false,level,dataDescriptor:false});
  const entries={'[Content_Types].xml':types,'word/document.xml':main(body),...other};
  for(const [name,xml] of Object.entries(entries))if(xml!=null){
    await writer.add(name,typeof xml==='string'?new TextReader(xml):new Uint8ArrayReader(xml));
  }
  return writer.close();
}
async function load(bytes){
  const {data,task}=await parseManuscript('docx',lib,bytes);
  await task.destroy();
  return data;
}
const draft=async(...args)=>load(await fixture(...args));
const resultFor=(a,b,rule)=>checkFiles(file(a),file(b),file(rule+'.json'));
const cli=(...args)=>spawnSync(process.execPath,[path.join(root,'scripts/cli.mjs'),...args],{encoding:'utf8',cwd:root});
const noProse=out=>assert.doesNotMatch(JSON.stringify(out),/图书馆|成功率|教学楼|94\.8|84\.8|48 ms|观测|汇总|江溪禾|许云舟|虚构|校园|步道|\.docx|\.pdf|林川|批注甲|校对乙|甲的原文/u);

test('Word and PDF in either slot: both purposes, fixed drafts and unambiguous coordinates',async()=>{
  for(const a of ['docx','pdf'])for(const b of ['docx','pdf']){
    const pair=(x,y,r)=>resultFor(x+'.'+a,y+'.'+b,r);
    const r=await pair('report','edited','revision');
    const out=sanitized(r,{1:'fix'});
    assert.deepEqual([out.items,out.gaps],[4,0]);
    assert.deepEqual(out.entries.map(x=>x.cue??x.operation),['number','unit','symbol','delete']);
    const unit=out.entries[1];
    assert.equal(unit.decision,'fix');
    assert.deepEqual(unit.normal,a==='pdf'?[2,2]:null);
    assert.deepEqual(unit.anonymous,b==='pdf'?[3,3]:null);
    assert.deepEqual(unit.normalParagraphs,a==='docx'?[11,11]:undefined);
    assert.deepEqual(unit.anonymousParagraphs,b==='docx'?[12,12]:undefined);
    assert.deepEqual(unit.normalCell,a==='docx'?[1,2,2]:undefined);
    assert.deepEqual(unit.anonymousCell,b==='docx'?[1,2,2]:undefined);
    if(a==='pdf'&&b==='pdf'){
      assert.equal(out.format,'duigao/1');assert.ok(!('formats' in out));
    }else{
      assert.equal(out.format,'duigao/2');assert.deepEqual(out.formats,[a,b]);
      assert.deepEqual(out.tables,[a==='docx'?1:null,b==='docx'?1:null]);
      assert.deepEqual(out.pages,[a==='pdf'?2:null,b==='pdf'?3:null]);
    }
    noProse(out);
    assert.equal(sanitized(await pair('report','corrected','revision')).items,0);
    const privacy=sanitized(await pair('original','anonymous','rules'));
    assert.deepEqual(privacy.byKind,{identity:1,author:1,change:2});
    assert.equal(privacy.gaps,0);noProse(privacy);
    assert.equal(sanitized(await pair('original','revised','rules')).items,0);
  }
});

test('Word joins runs and hyperlink labels, skips empty paragraphs and keeps exact mark offsets',async()=>{
  const h='<w:p>'+run('甲&amp;乙 ')+
    '<w:hyperlink>'+run('48')+'</w:hyperlink><w:r><w:tab/><w:t>m</w:t></w:r>'+run('s')+
    '<w:r><w:br/><w:t>e&#x301;。</w:t></w:r></w:p>';
  const a=await draft('<w:p/>'+para(' ')+h,{},0);
  const b=await draft(h.replace('>m<','><'));
  assert.deepEqual(a.paragraphs,[{paragraph:1,text:'甲&乙 48\tms\né。'}]);
  const item=compareDocs(a,b,revision).issues[0];
  assert.equal(item.cue,'unit');
  assert.equal(a.paragraphs[0].text.slice(item.left.begin,item.left.finish),'ms');
  assert.equal(b.paragraphs[0].text.slice(item.right.begin,item.right.finish),'s');
  const normal=await draft(para('项目AlphaBeta。'));
  const hit=compareDocs(normal,normal,{fields:[{value:'Beta'}]}).issues[0];
  assert.equal(normal.paragraphs[0].text.slice(hit.right.begin,hit.right.finish),'Beta');
});

test('strict namespaces, alternative prefixes, UTF-16 and stored XML work without layout guesses',async()=>{
  const strict=main(para('测量 30 ℃')).replace(namespace,'http://purl.oclc.org/ooxml/wordprocessingml/main')
    .replaceAll('w:','alt:').replace('xmlns:w','xmlns:alt');
  const doc=await draft('',{'word/document.xml':Buffer.from('\uFEFF'+strict,'utf16le')},0);
  assert.equal(doc.paragraphs[0].text,'测量 30 ℃');
  assert.equal(doc.pages,undefined);
});

test('grid spans, multiple paragraphs, empty cells and nested tables retain structural addresses',async()=>{
  const cell=t=>'<w:tc>'+t+'</w:tc>';
  const table=t=>'<w:tbl><w:tr>'+t+'</w:tr></w:tbl>';
  const doc=await draft(table(cell('<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>'+para('标题'))+
    cell('<w:p/>')+cell(para('内文')+table(cell(para('嵌套')))+para('续文')))+para('表后'));
  assert.equal(doc.tables,2);
  assert.equal(doc.grids.size,0);
  assert.deepEqual(doc.paragraphs.map(p=>p.cell&&[p.cell.table,p.cell.row,p.cell.column]),
    [[1,1,1],[1,1,4],[2,1,1],[1,1,4],undefined]);
  const merged=await draft(table(cell(para('林'))+cell(para('川'))));
  const single=await draft('<w:p>'+run('林')+run('川')+'</w:p>');
  const out=sanitized(compareDocs(single,merged,{fields:[{value:'林川'}]}));
  assert.equal(out.byKind.identity,undefined);
  assert.equal(out.entries[0].detail,'word_gap');
  assert.deepEqual(out.entries[0].anonymousParagraphs,[1,2]);
  noProse(out);
});

test('identical words shifted into an empty table cell still need review',async()=>{
  const row=(a,b)=>'<w:tbl><w:tr><w:tc>'+para(a)+'</w:tc><w:tc>'+para(b)+'</w:tc></w:tr></w:tbl>';
  const a=await draft(row('48 ms','')),b=await draft(row('','48 ms'));
  const out=sanitized(compareDocs(a,b,revision));
  assert.equal(out.gaps,1);assert.equal(out.entries[0].detail,'word_cell');
  assert.deepEqual(out.entries[0].normalCell,[1,1,1]);assert.deepEqual(out.entries[0].anonymousCell,[1,1,2]);
  assert.equal(a.grids.size,0);noProse(out);
  const sample=await readLocal(file('report.docx'));
  assert.deepEqual(sample.grids.get(1),{start:7,columns:2,rows:3});
  assert.equal(sanitized(compareDocs(sample,sample,revision)).items,0);
});

test('tracked changes read the final text, omit deleted rows, and surface unreviewed content',async()=>{
  const markup='<w:p>'+run('耗时48 ')+
    '<w:del w:author="校对乙"><w:r><w:delText>ms</w:delText></w:r></w:del>'+
    '<w:ins w:author="校对乙">'+run('s')+'</w:ins>'+
    '<w:moveFrom>'+run('甲的原文')+'</w:moveFrom><w:moveTo>'+run('。')+'</w:moveTo>'+
    '<w:r><w:rPr><w:vanish/></w:rPr><w:t>林川</w:t></w:r>'+
    '<w:r><w:instrText>林川</w:instrText><w:drawing><w:txbxContent>'+para('林川')+'</w:txbxContent></w:drawing></w:r>'+
    '<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>3</m:t></m:r></m:oMath></w:p>'+
    '<w:tbl><w:tr><w:trPr><w:del/></w:trPr><w:tc>'+para('删除行')+'</w:tc></w:tr></w:tbl>';
  const a=await draft(para('耗时48 ms。')),b=await draft(markup);
  assert.deepEqual(b.paragraphs.map(p=>p.text),['耗时48 s。']);
  const out=sanitized(compareDocs(a,b,revision));
  assert.equal(out.gaps,3);assert.deepEqual(out.byKind,{warning:3,change:1});
  assert.deepEqual(out.entries.slice(0,3).map(e=>e.detail).sort(),['word_hidden','word_objects','word_revisions']);
  assert.equal(out.entries.at(-1).cue,'unit');
  assert.equal(sanitized(compareDocs(a,b,{fields:[{value:'校对乙'}]})).byKind.author,1);
  noProse(out);
});

test('Word identity checks include supplementary parts, authors and last editor without leaking text',async()=>{
  const core='<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '+
    'xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>林川</dc:creator><cp:lastModifiedBy>校对乙</cp:lastModifiedBy>'+
    '<dc:title>林川的标题</dc:title></cp:coreProperties>';
  const copy=para('林川'),text=para('正文。');
  const doc=await draft(text,{
    'docProps/core.xml':core,'word/header1.xml':part('hdr',copy),'word/footer2.xml':part('ftr',copy),
    'word/footnotes.xml':part('footnotes','<w:footnote w:id="5">'+copy+'</w:footnote>'),
    'word/endnotes.xml':part('endnotes','<w:endnote w:id="5">'+copy+'</w:endnote>'),
    'word/comments.xml':part('comments','<w:comment w:author="批注甲">'+copy+'</w:comment>')
  });
  const src=await draft(copy+text);
  const rule={fields:[{value:'林川'}]};
  const out=sanitized(compareDocs(src,doc,rule));
  assert.equal(out.byKind.author,4);
  assert.deepEqual(out.entries.filter(e=>e.type==='identity').map(e=>e.anonymousPart).sort(),
    ['comment','endnote','footer','footnote','header']);
  assert.equal(out.entries[0].anonymous,null);noProse(out);
  const off=sanitized(compareDocs(src,doc,{...rule,checkMetadata:false}));
  assert.equal(off.byKind.author,undefined);assert.equal(off.byKind.identity,5);
  const daily=sanitized(compareDocs(src,doc,{...revision,fields:[{keep:true,value:'林川'}]}));
  assert.equal(daily.byKind.keep_missing,1);
  assert.equal(daily.byKind.identity,undefined);noProse(daily);
});

test('Word page rules fail, markers, whole-body and non-page template rules remain valid',async()=>{
  const word=await draft(para('起点。')+para('内部标记')+para('终点。'));
  const pdf=await readLocal(file('report.pdf'));
  for(const rule of [{pageRanges:[[1,1],[1,1]]},{require_blind:[{page:1,text:'甲'}]},{fields:[{page:1,value:'甲'}]}]){
    assert.throws(()=>compareDocs(word,word,rule),/Word/);
  }
  assert.throws(()=>compareDocs(pdf,word,{fields:[{page:1,keep:true,value:'甲'}]}),/Word/);
  const r=compareDocs(word,word,{fields:[{value:'内部标记',keep:true}],require_blind:['缺少'],forbid_blind:['内部标记'],
    regions:[['起点。','终点。']]});
  assert.deepEqual(r.regions[0].ranges,[[2,2],[2,2]]);
  const out=sanitized(r);
  assert.equal(out.byKind.required_missing,1);
  assert.deepEqual(out.entries.find(e=>e.type==='unexpected').anonymousParagraphs,[2,2]);
  assert.ok(!JSON.stringify(out).includes('内部标记'));
  assert.equal(sanitized(compareDocs(word,word,{...revision,regions:[['起点。内','终点。']]})).gaps,1);
});

test('unsupported formats, malformed data and empty documents cannot pass as checked',async()=>{
  assert.equal(manuscriptFormat('报告.DOCX'),'docx');
  for(const bad of ['旧版.doc','宏.docm','稿件.wps','docx.zip','sample.txt'])assert.throws(()=>manuscriptFormat(bad),/docx/);
  for(const bytes of [new Uint8Array([0xd0,0xcf]),new Uint8Array([80,75,1,2]),new TextEncoder().encode('%PDF-1.7')])
    await assert.rejects(load(bytes),/Word|docx/);
  for(const bad of [{'[Content_Types].xml':null},{'word/document.xml':null},{'word/document.xml':'<broken>林川'},
    {'word/document.xml':'<!DOCTYPE document>'+main(para('甲'))},{'word/document.xml':main(para('甲')).replace(namespace,'urn:other')},
    {'word/vbaProject.bin':'placeholder'},{'[Content_Types].xml':types.replace('document.main','macroEnabled.main')}]){
    await assert.rejects(draft(para('甲'),bad),err=>/Word|docx/.test(err.message)&&!err.message.includes('林川'));
  }
  const empty=await draft('<w:p/>');
  assert.equal(sanitized(compareDocs(empty,empty,revision)).byKind.unverified_region,1);
  const partial=await draft(para('甲'),{'docProps/core.xml':'<bad>'});
  const out=sanitized(compareDocs(await draft(para('甲')),partial,{fields:[{value:'甲'}]}));
  assert.equal(out.byKind.warning,1);assert.ok(out.entries.some(e=>e.detail==='metadata'));
  assert.equal(sanitized(compareDocs(partial,partial,revision)).gaps,0);
});

test('Word size bounds, cancellation and a damaged stored part fail closed',async()=>{
  await assert.rejects(load({length:limits.bytes+1}),/48/);
  await assert.rejects(draft(para('字'.repeat(limits.chars+1))),/60 万/);
  const bytes=await fixture(para('uniqueTestMarker'),{},0);
  await assert.rejects(parseManuscript('docx',lib,bytes,undefined,t=>t.destroy()),{name:'AbortError'});
  const pos=Buffer.from(bytes).indexOf('uniqueTestMarker');
  assert.ok(pos>0);bytes[pos]=88;
  await assert.rejects(load(bytes),/Word/);
});

test('Word fix index merges only safe ordered paragraph ranges, outside the PDF page limit',()=>{
  const api={};
  vm.runInNewContext(readFileSync(path.join(root,'src/fix-summary.js'),'utf8'),api);
  const fix=anonymousParagraphs=>Object.freeze({decision:'fix',anonymousParagraphs,text:'林川'});
  const entries=Object.freeze([fix([401,410]),fix([4,4]),fix([400,402]),fix([1,1e12]),fix(['林川',9]),
    {decision:'accept',anonymousParagraphs:[2,4]}]);
  assert.equal(api.summarizeWordFixes(entries,500),'需要修改 5 项。B 稿第 4、400–410 段。另有 2 项无正文段号。');
});

test('CLI accepts mixed pairs and emits location-only JSON. Invalid input stays on stderr',()=>{
  const args=['--revision',file('report.docx'),file('edited.pdf'),file('revision.json')];
  const result=cli(...args);
  assert.equal(result.status,1);assert.equal(result.stderr,'');
  const report=JSON.parse(result.stdout);noProse(report);assert.equal(report.format,'duigao/2');
  assert.equal(cli(file('original.docx'),file('revised.docx'),file('rules.json')).status,0);
  const bad=cli(file('report.docx'),file('revision.json'));
  assert.equal(bad.status,2);assert.equal(bad.stdout,'');assert.ok(!bad.stderr.includes(root));
  assert.match(cli('--help').stdout,/docx/u);
});
