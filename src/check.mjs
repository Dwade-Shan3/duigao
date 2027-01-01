import {dataCue} from './cues.mjs';
import {align} from './diff.mjs';

export const compact=s=>String(s??'').normalize('NFC').replace(/[\s\u200b\u00ad\ufeff]+/gu,'');
export const kinds={change:'正文差异',identity:'隐名线索',author:'文档属性',keep_missing:'保留内容',
  unexpected:'不应出现的文字',required_missing:'缺少指定内容',
  normal_missing:'原稿未找到',no_text:'页面待查',unverified_region:'范围待查',warning:'覆盖提醒'};
const risk=/[。！？；!?;，,、%％‰±≈≠≤≥=]|[0-9][.．][0-9]|(测量|浓度|阈值|气温|结果|误差率|样本数)|[0-9](个|次|秒|组|米|克|天|点|mm|cm|kg|ms|Hz)$/iu;
const folio=/^(?:[-—~·•|—–:：.（）()\[\]【】]+)?(?:第)?(?:[0-9０-９]+|[〇零一二三四五六七八九十百千两]+|[ivxlcdm]+)(?:页)?(?:[-—~·•|–:：.（）()\[\]【】]+)?$/i;
const stripCount=s=>s.replace(/第[0-9０-９一二三四五六七八九十]+页|(?:page|p\.)\d+|\d+(?:\/|／|共|of)\d+页?/gi,'')
  .replace(/^[0-9０-９]+|[0-9０-９]+$/g,'').replace(/[-~·•|｜/／—–:：.（）()\[\]【】〈〉《》・‖_─]+/g,'');
// Identify a varying folio only when its step matches the physical page
// distance. Repeated data at a page edge is not by itself a page counter.
function counter(text){
  const numbers=[...text.matchAll(/[0-9０-９]+/gu)];
  const hit=numbers.length?numbers:[...text.matchAll(/[〇零一二三四五六七八九十]+/gu)];
  if(hit.length!==1) return null;
  const {index}=hit[0],value=hit[0][0],digits='零一二三四五六七八九';
  const t=value.normalize('NFKC').replaceAll('〇','零');
  let n=Number(t);
  if(!Number.isInteger(n)){
    if(t.length===1 && digits.includes(t)) n=digits.indexOf(t);
    else if(/^[一二三四五六七八九]?十[一二三四五六七八九]?$/u.test(t)){
      const [a,b]=t.split('十'); n=(a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0);
    }
  }
  return Number.isInteger(n)&&n>0?{n,form:text.slice(0,index)+'#'+text.slice(index+value.length)}:null;
}
function agrees(row,peers){
  const c=counter(row.t);
  return c && peers.some(o=>{
    const q=counter(o.t);
    return q && q.form===c.form && (q.n-c.n===o.row.page-row.row.page ||
      (row.rank!=null && q.n-c.n===o.rank-row.rank));
  });
}
export function marginSet(doc,markers=[]) {
  const ignore=new Set(),edges=[];
  if(doc.format==='docx')return ignore;
  // Bound manuscripts sometimes insert completely blank, unnumbered leaves.
  // Evaluate folio progression with and without those leaves. Display and
  // report locations remain physical page numbers in either convention.
  let rank=0;
  const ranks=new Map(doc.pages.map(p=>[p.number,p.status==='blank'?rank:++rank]));
  for(const page of doc.pages) {
    if(page.lines.length<2) continue;
    for(const [side,row] of [['head',page.lines[0]],['foot',page.lines.at(-1)]]){
      const t=compact(row.text);
      if(!t || t.length>64 || risk.test(t) || markers.some(key=>key&&(t.includes(key)||(t.length>4&&key.includes(t))))) continue;
      const y=(row.box[1]+row.box[3])/2;
      if(side==='head'?y>.119:y<.865) continue;
      const stem=stripCount(t);
      edges.push({row,y,t,stem,side,folio:folio.test(t),rank:ranks.get(row.page)});
    }
  }
  for(const e of edges){
    const peers=edges.filter(o=>o!==e && e.side===o.side && Math.abs(o.y-e.y)<.011 &&
      Math.abs(e.row.size-o.row.size)<1.8);
    // Require spatial repetition, even for bare folios. Never remove any
    // content from the raw identity check or from the preview.
    if(!peers.length) continue;
    // Stripping arbitrary trailing digits hides data such as two different
    // plot identifiers. Repetition must match the actual text, unless the
    // number advances with the page or has an explicit page label.
    const repeated=e.stem && peers.some(o=>o.t===e.t);
    if(e.folio && (agrees(e,peers)||(/^[-—·]*[ivxlcdm]+[-—·]*$/i.test(e.t) && peers.some(o=>o.folio)))) ignore.add(e.row);
    else if(e.side==='foot' && e.y>.925 && !/[0-9０-９]{4}/u.test(e.t) && agrees(e,peers)) ignore.add(e.row);
    else if(repeated && (e.side==='head'||e.y>.90||e.t!==e.stem)) ignore.add(e.row);
    else if(e.y>.906 && /第[0-9０-９一二三四五六七八九十]+页|(?:page|p\.)\d+|\d+(?:\/|／|共|of)\d+页?/i.test(e.t)) ignore.add(e.row);
  }
  // An added proof stamp may sit below a template's own folio. Only remove a
  // second row when the outer row was identified and the inner number advances.
  const underlying=[];
  for(const page of doc.pages) {
    const row=page.lines.at(-2);
    if(page.lines.length<3 || !ignore.has(page.lines.at(-1)) || row.box[1]<.89) continue;
    const t=compact(row.text);
    if(!folio.test(t)||markers.includes(t))continue;
    underlying.push({row,t,y:row.box[1],rank:ranks.get(row.page)});
  }
  for(const e of underlying)
    if(agrees(e,underlying.filter(o=>o!==e&&Math.abs(o.y-e.y)<.007)))ignore.add(e.row);
  return ignore;
}
function* documentLines(doc,range){
  if(doc.format==='docx'){yield* doc.paragraphs;return;}
  for(const page of doc.pages)if(!range||(page.number>=range[0]&&page.number<=range[1]))yield* page.lines;
}
const coordinate=line=>line.paragraph??line.page;
function stream(doc,omit,range) {
  const words=[],lines=[],offsets=[],spaced=new Set(),breaks=[];
  const positions=[];
  let text='';
  for (const l of documentLines(doc,range)) {
      if(omit?.has(l)) continue;
      const line=l.text.normalize('NFC');
      // Runs in one Word paragraph are contiguous. Joining unrelated
      // paragraphs or cells is insufficient evidence for a positive match.
      if(l.paragraph&&words.length)breaks.push(text.length);
      let cutIndex=0;
      for (const hit of line.matchAll(/[0-9]+(?:\.[0-9]+)*%?|[a-zA-Z]+|[^\s\u00ad\u200b\ufeff]/gu)) {
        if(words.length && /^[a-zA-Z0-9]/u.test(hit[0]) && /[a-zA-Z0-9%]$/u.test(words.at(-1)) &&
          (lines.at(-1)!==l || /\s/u.test(line[hit.index-1]||''))) spaced.add(words.length);
        while (l.breaks && cutIndex<l.breaks.length && l.breaks[cutIndex]<=hit.index) {
          breaks.push(text.length);cutIndex++;
        }
        offsets.push(text.length);
        if(l.paragraph)positions.push(hit.index);
        words.push(hit[0]);lines.push(l);text+=hit[0];
      }
  }
  offsets.push(text.length);
  function at(position) {
    let lo=0,hi=offsets.length-1;
    while(lo<hi){const m=(lo+hi+1)>>>1;if(offsets[m]<=position)lo=m;else hi=m-1;}
    return lo;
  }
  function excerpt(start,end){
    let str='';
    for(let k=start;k<end;k++)str+=(k>start && spaced.has(k)?' ':'')+words[k];
    return str;
  }
  // Find a large horizontal gap strictly inside the candidate match.
  function spansGap(start,end){
    let lo=0,hi=breaks.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(breaks[mid]<=start)lo=mid+1;else hi=mid;
    }
    return lo<breaks.length && breaks[lo]<end;
  }
  return {text,words,lines,offsets,positions,at,spaced,excerpt,spansGap};
}
function locations(s,i,j,from=s.offsets[i],to=s.offsets[j]) {
  if(!s.words.length) return null;
  const start=Math.max(0,Math.min(i,s.lines.length-1));
  const end=Math.max(start,Math.min(j-1,s.lines.length-1));
  const first=s.lines[start],lastLine=s.lines[end];
  const context={empty:i===j,
    before:s.excerpt(Math.max(0,i-22),i).slice(-46)+(s.spaced.has(i)?' ':''),
    after:(s.spaced.has(j)?' ':'')+s.excerpt(j,Math.min(s.words.length,j+22)).slice(0,46)};
  if(first.paragraph){
    const begin=s.positions[start]+from-s.offsets[start];
    const finish=s.positions[end]+to-s.offsets[end];
    return {paragraph:first.paragraph,end:lastLine.paragraph,cell:first.cell,begin,finish,...context};
  }
  const p=first.page;
  const boxes=[];
  let last=null;
  for(let k=start;k<=end && s.lines[k].page===p && boxes.length<32;k++){
    const line=s.lines[k];
    if(line!==last){ boxes.push(line.box); last=line; }
  }
  return {page:p,end:lastLine.page,boxes,...context};
}
// A value can move into an empty cell without changing the flattened text.
// When the tokens agree throughout the interval, their pairing is known.
// Report the first changed address per table pair, without inferring a cause.
function checkCellPositions(a,b,x,X,y,add){
  const flagged=new Set();
  for(let i=x;i<X;){
    const k=y+i-x,one=a.lines[i],two=b.lines[k],left=one.cell,right=two.cell;
    let j=i+1;
    while(j<X&&a.lines[j]===one&&b.lines[y+j-x]===two)j++;
    if(left?.row!==right?.row||left?.column!==right?.column){
      const pair=(left?.table??0)+'/'+(right?.table??0);
      if(!flagged.has(pair)){
        add({kind:'warning',reason:'word_cell',left:locations(a,i,j),right:locations(b,k,y+j-x)});
        flagged.add(pair);
      }
    }
    i=j;
  }
}
function findAll(s,needle,max=110) {
  const results=[];
  if(!needle)return results;
  let from=0;
  while(results.length<max){
    const pos=s.text.indexOf(needle,from);
    if(pos<0) break;
    const i=s.at(pos),j=s.at(pos+needle.length-1)+1;
    results.push({i,j,loc:locations(s,i,j,pos,pos+needle.length),pos,wide:s.spansGap(pos,pos+needle.length)});
    from=pos+1;
  }
  return results;
}
// Supplemental Word parts do not enter the body diff or satisfy a required
// body term. Scan each independently for names in anonymous mode.
function extraMatches(doc,needle,limit){
  const hits=[];
  for(const [index,{part,text}] of (doc.extras??[]).entries()){
    if(hits.length>=limit)break;
    const value=compact(text),pos=value.indexOf(needle);
    if(pos<0)continue;
    hits.push({loc:{part,extra:index+1,before:value.slice(Math.max(0,pos-22),pos),
      after:value.slice(pos+needle.length,pos+needle.length+22)}});
  }
  return hits;
}
function interval(s,start,end) {
  function candidates(key){
    const hits=findAll(s,key,12);
    if(hits.some(h=>h.wide))return [];
    if(hits.length<2 || hits.length>=12) return hits;
    // A complete line is stronger evidence than a quotation inside a note.
    // Never pick between two independent standalone headings.
    const whole=hits.filter(h=>s.lines[h.i]===s.lines[h.j-1] && compact(s.lines[h.i].text)===key);
    const quoted=hits.filter(h=>/[「《“‘『"'【(（]$/u.test(s.text[h.pos-1]||'') &&
      /[」》”’』"'】)）]/u.test(s.text[h.pos+key.length]||''));
    return whole.length===1 && quoted.length===hits.length-1?whole:hits;
  }
  const left=candidates(start),right=candidates(end);
  const matches=[];
  for(const a of left) for(const b of right)
    if(a.j<b.i && s.offsets[a.j]===a.pos+start.length && s.offsets[b.i]===b.pos) matches.push([a.j,b.i]);
  return left.length<3 && right.length<3 && matches.length===1?matches[0]:null;
}
export function validateRule(rule,docs) {
  if(!rule || typeof rule!=='object'||Array.isArray(rule))throw new Error('请提供一份 JSON 规则对象。');
  const allowed=['purpose','fields','regions','pageRanges','ignoreMargins','checkMetadata',
    'require_blind','forbid_normal','forbid_blind','empty_author'];
  if(Object.keys(rule).some(k=>!allowed.includes(k))) throw new Error('规则中有未支持的选项，请参照样例。');
  if('purpose' in rule && !['revision','anonymous'].includes(rule.purpose))
    throw new Error('核对方式应为 revision 或 anonymous。');
  if(rule.purpose==='revision' && (rule.checkMetadata===true || rule.empty_author ||
     ['require_blind','forbid_blind','forbid_normal'].some(key=>key in rule) ||
     (Array.isArray(rule.fields) && rule.fields.some(f=>!f?.keep))))
    throw new Error('日常修订仅支持保留词与正文对照。隐名或属性检查请使用匿名送审。');
  for(const key of ['ignoreMargins','checkMetadata','empty_author'])
    if(key in rule && typeof rule[key]!=='boolean') throw new Error('属性和页边选项应为布尔值。');
  if(rule.empty_author && rule.checkMetadata===false)throw new Error('要求作者为空时必须启用属性检查。');
  for(const key of ['fields','regions','pageRanges','require_blind','forbid_normal','forbid_blind'])
    if(key in rule && !Array.isArray(rule[key]))throw new Error('规则中的列表请使用数组。');
  if(rule.pageRanges&&docs.some(d=>d.format==='docx') ||
     docs[1].format==='docx'&&rule.require_blind?.some(t=>t?.page!==undefined) ||
     rule.fields?.some(f=>f?.page!==undefined&&(docs[0].format==='docx'||f.keep&&docs[1].format==='docx')))
    throw new Error('Word 没有固定页码，请使用全文或共同起止句，并移除针对 Word 的页码条件。');
  const validTerm=t=>typeof t==='string' && compact(t).length>0 && t.length<=180;
  for(const key of ['require_blind','forbid_normal','forbid_blind']){
    const entries=rule[key]??[];
    if(entries.length>36)throw new Error('每组模板约束最多 36 项。');
    for(const obj of entries){
      if(validTerm(obj))continue;
      if(key==='require_blind' && obj && typeof obj==='object' && validTerm(obj.text)
        && Object.keys(obj).every(k=>['text','page'].includes(k))
        && (!('page' in obj)||(Number.isInteger(obj.page)&&obj.page>=1&&obj.page<=docs[1].pages.length)))continue;
      throw new Error('模板约束中的文字或页码无效。');
    }
  }
  if(!Array.isArray(rule.fields??[]) || (rule.fields?.length??0)>36) throw new Error('两类核对词合计最多 36 个。');
  for(const f of rule.fields??[]) {
    if(!f || typeof f!=='object' || Object.keys(f).some(k=>!['role','value','keep','page'].includes(k))
      || typeof f.value!=='string'||!compact(f.value)||f.value.length>180 ||
      ('role' in f && (typeof f.role!=='string'||f.role.length>40)) ||
      ('keep' in f && typeof f.keep!=='boolean') ||
      ('page' in f && (!Number.isInteger(f.page)||f.page<1))) throw new Error('请检查核对词格式，每条需为 1 至 180 个字符。');
  }
  if(!Array.isArray(rule.regions??[]) || (rule.regions?.length??0)>10 ||
     rule.regions?.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(x=>typeof x!=='string'||!compact(x)||x.length>300)))
    throw new Error('请完整填写起句与止句，每句不超过 300 字。');
  if(rule.pageRanges!=null) {
    if(rule.regions?.length)throw new Error('页码和起止句只能选择一种。');
    if(!Array.isArray(rule.pageRanges)||rule.pageRanges.length!==2||rule.pageRanges.some((pair,n)=>
      !Array.isArray(pair)||pair.length!==2||!pair.every(Number.isInteger)||pair[0]<1||pair[0]>pair[1]||pair[1]>docs[n].pages.length))
      throw new Error('页码范围无效。请按 PDF 从 1 开始的实际页序填写，并检查末页没有超出。');
  }
}
const metaLabels={Author:'作者',Title:'标题',Subject:'主题',Keywords:'关键词',Creator:'创作工具',Producer:'生成器',
  Description:'说明',Category:'类别',LastModifiedBy:'最后修改者',CommentAuthor:'批注作者',RevisionAuthor:'修订者',
  'dc:creator':'XMP 作者','dc:title':'XMP 标题','dc:description':'XMP 描述','pdf:keywords':'XMP 关键词'};
export function compareDocs(normal,blind,rule={}) {
  const docs=[normal,blind]; validateRule(rule,docs);
  const purpose=rule.purpose??'anonymous';
  const metadata=purpose==='anonymous' && rule.checkMetadata!==false;
  const markers=(rule.regions||[]).flat().map(compact);
  const omitted=docs.map(d=>rule.ignoreMargins===false?new Set():marginSet(d,markers));
  const body=docs.map((d,n)=>stream(d,omitted[n],rule.pageRanges?.[n]));
  const raw=docs.map((d,n)=>!rule.pageRanges&&!omitted[n].size?body[n]:stream(d));
  const full=docs.map((d,n)=>rule.pageRanges?stream(d,omitted[n]):body[n]);
  const issues=[],regions=[],fields=rule.fields||[];
  let overflow=false;
  function add(item){
    if(issues.length>=700){overflow=true;return;}
    issues.push(item);
  }
  // Extra assertions for template authors. These are scoped to the specified
  // output only. A blind-only placeholder need not occur in the normal PDF.
  if(rule.require_blind?.length || rule.forbid_blind?.length || rule.forbid_normal?.length){
    const perPage=docs.map(d=>d.format==='docx'?d.paragraphs.map(p=>compact(p.text)):
      d.pages.map(p=>compact(p.lines.map(l=>l.text).join(''))));
    for(const e of rule.require_blind??[]){
      const key=compact(typeof e==='string'?e:e.text),page=e.page;
      if(!perPage[1].some((line,i)=>(!page||page===i+1)&&line.includes(key)))
        add({kind:'required_missing',side:'blind',expectedPage:page});
    }
    for(const [n,side,terms] of [[0,'normal',rule.forbid_normal],[1,'blind',rule.forbid_blind]]){
      for(const term of terms??[]){
        const key=compact(term);
        perPage[n].forEach((line,i)=>{
          if(!line.includes(key))return;
          const word=docs[n].format==='docx';
          const loc=word?{paragraph:i+1,end:i+1,cell:docs[n].paragraphs[i].cell}:{page:i+1,end:i+1,boxes:[]};
          add({kind:'unexpected',side,page:loc.page,[n?'right':'left']:loc});
        });
      }
    }
  }
  for(const f of fields) {
    const key=compact(f.value),role=f.role|| (f.keep?'保留词':'隐名词');
    const matches=raw.map((s,n)=>{
      const hits=findAll(s,key);
      if(omitted[n].size) {
        const seen=new Set(hits.map(h=>h.loc.page+'/'+h.loc.end+'/'+h.loc.boxes[0]?.[1]));
        for(const h of findAll(full[n],key)) {
          const tag=h.loc.page+'/'+h.loc.end+'/'+h.loc.boxes[0]?.[1];
          if(!seen.has(tag)) {seen.add(tag);hits.push(h);}
        }
      }
      return hits;
    });
    if(!f.keep)for(const n of [0,1])matches[n].push(...extraMatches(docs[n],key,110-matches[n].length));
    const ambiguous=matches.map(hits=>hits.some(h=>h.wide&&(!f.page||h.loc.page===f.page)));
    for(const n of [0,1]) {
      const flagged=new Set();
      for(const h of matches[n])if(h.wide && !flagged.has(coordinate(h.loc))){
        flagged.add(coordinate(h.loc));
        add({kind:'warning',reason:h.loc.paragraph?'word_gap':'wide_gap',side:n?'blind':'normal',page:h.loc.page,
          [n?'right':'left']:h.loc});
      }
      matches[n]=matches[n].filter(h=>!h.wide);
    }
    const src=matches[0].find(h=>!f.page || h.loc.page===f.page)?.loc??null;
    if(!src&&!ambiguous[0]) add({kind:'normal_missing',role,value:f.value,page:f.page,side:'normal'});
    if(f.keep){
      if(!ambiguous[1]&&!matches[1].some(h=>!f.page||h.loc.page===f.page))add({kind:'keep_missing',role,value:f.value,page:f.page,left:src});
    }else{
      for(const h of matches[1].slice(0,100)) add({kind:'identity',role,value:f.value,page:h.loc.page,
        end_page:h.loc.end,left:src,right:h.loc});
    }
    if(matches.some(list=>list.length>100)) add({kind:'warning',reason:'frequent'});
  }
  if(metadata) {
    for(const {key,text} of blind.meta??[]) {
      const hits=fields.filter(f=>!f.keep && compact(text).includes(compact(f.value)));
      if(hits.length || (['Author','dc:creator','LastModifiedBy','CommentAuthor','RevisionAuthor'].includes(key)&&text.trim()))
        add({kind:'author',field:metaLabels[key]||'属性',value:text.slice(0,160),matched:!!hits.length,side:'blind'});
    }
  }
  for(let n=0;n<2;n++){
    const side=n?'blind':'normal';
    for(const p of docs[n].pages??[]) {
      if(p.status && p.status!=='blank') add({kind:'no_text',side,page:p.number,reason:p.status,
        [n?'right':'left']:{page:p.number,end:p.number,boxes:[]}});
    }
    for(const w of docs[n].warnings??[]){
      if(w.type==='metadata'&&!metadata)continue;
      add({kind:'warning',side,page:w.page,reason:w.type,
        ...(w.page?{[n?'right':'left']:{page:w.page,end:w.page,boxes:[]}}:{})});
    }
  }
  if(purpose==='anonymous'&&!fields.some(f=>!f.keep)) add({kind:'warning',reason:'no_terms'});
  const [a,b]=body;
  for(const pair of rule.regions?.length?rule.regions:[null]){
    const ranges=body.map(s=>pair?interval(s,...pair.map(compact)):(s.words.length?[0,s.words.length]:null));
    if(ranges.some(r=>r===null)){
      add({kind:'unverified_region',reason:pair?'markers':'empty',
        missing:ranges.flatMap((r,i)=>r?[]:[i?'blind':'normal'])});continue;
    }
    const [[x,X],[y,Y]]=ranges;
    const changes=align(a.words.slice(x,X),b.words.slice(y,Y));
    if(!changes.length&&docs.every(d=>d.format==='docx'))checkCellPositions(a,b,x,X,y,add);
    const spans=body.map((s,n)=>[coordinate(s.lines[ranges[n][0]]),coordinate(s.lines[ranges[n][1]-1])]);
    regions.push({pages:spans.map((v,n)=>docs[n].format==='docx'?null:v),ranges:spans,
      lengths:[X-x,Y-y],changes:changes.length});
    for(const c of changes){
      const i=x+c.i,j=x+c.j,k=y+c.k,l=y+c.l;
      const left=locations(a,i,j),right=locations(b,k,l);
      const old=a.excerpt(i,j),now=b.excerpt(k,l);
      const op=i===j?'insert':k===l?'delete':'replace';
      const uncertain=!!c.coarse||Math.max(j-i,l-k)>420;
      const expected=op==='delete' && fields.some(f=>!f.keep && compact(f.value)===compact(old));
      add({kind:'change',op,old,new:now,cue:dataCue(old,now,left,right),normal_page:left.page,blind_page:right.page,left,right,uncertain,expected});
      if(overflow) break;
    }
    if(overflow) break;
  }
  if(overflow) issues.unshift({kind:'warning',reason:'overflow'});
  issues.forEach((i,n)=>{i.id=n;});
  const stats=docs.map((d,n)=>({format:d.format??'pdf',pages:d.pages?.length??null,paragraphs:d.paragraphs?.length??null,
    tables:d.tables??null,blank:(d.pages??[]).filter(p=>p.status==='blank').map(p=>p.number),
    excluded:[...omitted[n]].map(l=>({page:l.page,text:l.text})),tokens:body[n].words.length}));
  return {issues,stats,regions,terms:fields.filter(f=>!f.keep).length,
    purpose,metadata,scope:rule.pageRanges?'pages':rule.regions?.length?'markers':'full'};
}
export function isGap(i) {
  return ['warning','no_text','unverified_region','normal_missing'].includes(i.kind)||!!i.uncertain;
}
export function counts(result) {
  const byKind={};
  for(const i of result.issues) byKind[i.kind]=(byKind[i.kind]||0)+1;
  return {items:result.issues.length,byKind,gaps:result.issues.filter(isGap).length};
}
// This is an allow-list. Never serialize the internal result or rule to a file.
function wordLocation(loc,side){
  if(['header','footer','footnote','endnote','comment'].includes(loc?.part))
    return {[side+'Part']:loc.part};
  if(!Number.isInteger(loc?.paragraph))return {};
  const values={[side+'Paragraphs']:[loc.paragraph,loc.end]};
  if(loc.cell){
    const {table,row,column}=loc.cell;
    if([table,row,column].every(n=>Number.isSafeInteger(n)&&n>0))values[side+'Cell']=[table,row,column];
  }
  return values;
}
export function sanitized(result,decisions={}) {
  const word=result.stats.some(s=>s.format==='docx');
  return {format:word?'duigao/2':'duigao/1',purpose:result.purpose,scope:result.scope,pages:result.stats.map(s=>s.pages),
    ...(word?{formats:result.stats.map(s=>s.format),paragraphs:result.stats.map(s=>s.paragraphs),
      tables:result.stats.map(s=>s.tables)}:{}),
    blankPages:result.stats.map(s=>s.blank),ignoredLines:result.stats.map(s=>s.excluded.length),
    keywords:result.terms,metadata:result.metadata,...counts(result),
    entries:result.issues.map(i=>({number:i.id+1,type:i.kind,operation:i.op||undefined,
      cue:['number','unit','symbol'].includes(i.cue)?i.cue:undefined,
      normal:i.left?.page?[i.left.page,i.left.end]:null,anonymous:i.right?.page?[i.right.page,i.right.end]:null,
      ...wordLocation(i.left,'normal'),...wordLocation(i.right,'anonymous'),
      expectedPage:i.expectedPage,side:['normal','blind'].includes(i.side)?i.side:undefined,
      detail:i.reason||undefined,incomplete:isGap(i),decision:['accept','fix'].includes(decisions[i.id])?decisions[i.id]:'pending'}))};
}
