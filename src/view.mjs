import {sentenceContext} from './cues.mjs';
// The build places this companion immediately after app.mjs in one module.
// Document strings always enter the DOM as text, never as markup.
const cut=(t,n=48)=>!t?'':t.length<=n?t:t.slice(0,n)+'…';
const cueName={number:'涉及数字',unit:'单位待核',symbol:'符号待核'};
const gapNames={wide_gap:'核对词跨过大段空白',metadata:'文档属性未读取',vertical:'有旋转文字',frequent:'匹配过多',no_terms:'未设置隐名词',
  word_gap:'核对词跨段或跨单元格',word_cell:'相同文字的表格位置有变化',word_revisions:'Word 含修订记录',word_objects:'有图片、公式或嵌入内容',
  word_notes:'脚注或尾注需复核',word_margins:'页眉或页脚需复核',word_comments:'Word 含批注',word_hidden:'Word 含隐藏文字',
  overflow:'提示数量超出限制',error:'本页解析失败',encoding:'文字可能乱码',unreadable:'页面没有可提取的文字',
  sparse_image:'页面文字很少且有图片',markers:'起止句无法唯一定位',empty:'选定范围未读到正文'};
function locText(p,detail=false){
  if(p.part)return partLabels[p.part];
  const n=coordinate(p);
  const range=String(n)+(p.end>n?'–'+p.end:'');
  if(!p.paragraph)return range+' 页';
  return range+' 段'+(detail&&p.cell?' · '+cellLabel(p.cell):'');
}
function description(i) {
  const [a,b]=labels;
  switch(i.kind){
    case 'identity':return b+'仍含“'+cut(i.value,22)+'”';
    case 'author':return b+'的'+i.field+'属性'+(i.matched?'含隐名词':'有内容');
    case 'normal_missing':return a+'里没有找到“'+cut(i.value,20)+'”';
    case 'keep_missing':return b+'缺少“'+cut(i.value,20)+'”';
    case 'change':{
      if(i.uncertain)return '大段文字需人工比对';
      if(i.cue==='unit')return '数值旁的单位可能有变化';
      if(i.cue==='symbol')return '数值旁的符号可能有变化';
      if(i.op==='delete')return i.expected?b+'删除了隐名词':b+'少了一段文字';
      if(i.op==='insert')return b+'多了一段文字';
      return i.cue==='number'?'数字有变化':'两稿的表述有变化';
    }
    default:return gapNames[i.reason]||'此处请人工核实';
  }
}
function placement(i) {
  if(i.left||i.right)return [i.left?labels[0]+' '+locText(i.left):'',i.right?labels[1]+' '+locText(i.right):''].filter(Boolean).join(' / ');
  if(i.kind==='author')return labels[1]+' / 文件属性';
  return i.side?labels[i.side==='normal'?0:1]:'需人工核对';
}
const statusText=d=>({accept:'符合预期',fix:'需要修改'})[d]||'待复核';
function newRevision(){
  const m=modal('更换'+labels[1]+'并复查');
  modalText(m,'保留'+labels[0]+'、核对词和正文范围。'+(mode==='pages'?'当前按页码对照，请选 PDF。改用 Word 需先调整范围。':'可选择新的 Word（.docx）或 PDF 作为 B 稿。'),
    '成功替换后会清除已有标记。需要保留清单时，请先关闭此窗口并导出。');
  const input=el('input','revision-input'),msg=el('p','error');
  msg.hidden=true;msg.setAttribute('role','alert');
  input.type='file';input.accept=mode==='pages'?'.pdf,application/pdf':$('file1').accept;input.setAttribute('aria-label','选择新的'+labels[1]);
  const b=control('沿用设置重新核对','primary',()=>{
    const f=input.files[0];
    if(!f||b.disabled)return;
    $('modal').close();replaceRight(f);
  });
  b.disabled=true;
  input.onchange=()=>{
    const f=input.files[0];
    const problem=fileProblem(f)||(mode==='pages'&&isWordFile(f)?'按页码时请选择 PDF。使用 Word 前请先调整范围。':'');
    b.disabled=!!problem;
    msg.hidden=!f||!b.disabled;
    msg.textContent=msg.hidden?'':problem;
  };
  m.append(input,msg,b);
}
function renderWorkspace(previous=null){
  $('caution').textContent=hasWord()?'Word 从第一个非空段落开始计数，表内文字也计入段号。可复制原句，在 Word 中按 Ctrl+F 查找。'+
    (files.every(isWordFile)?'':'PDF 按实际页序定位。')+'虚线指向增删位置附近的文字。':
    '页码按 PDF 实际页序从 1 计。彩色标注指向原文所在行，虚线标出增删位置附近的文字。请以原件为准。';
  $('pairName').textContent=(example?'虚构样例　':'')+files.map(f=>f.name).join('　与　');
  $('pairName').title=$('pairName').textContent;
  const old=$('rerun');old?.remove();
  const again=example&&files[1].name.startsWith('修订');
  const btn=control(again?'查看原示例':'复查修订稿','quiet',example?
    ()=>sample(example,!again,again?null:counts(result)):newRevision,'flip');
  btn.id='rerun';$('coverage').before(btn);
  if(previous){
    const before=previous,now=counts(result),summary=$('rerunSummary');
    summary.textContent='上次 '+before.items+' 项提示，本次 '+now.items+' 项。'+
      (now.gaps?'其中 '+now.gaps+' 项涉及未覆盖的内容。':'')+
      '数量变化不能确认修改是否正确，请查看两稿原件。';
    summary.hidden=false;
  }
  $('filter').value='all';
  updateList(null,true);
  $('reviewTitle').focus({preventScroll:true});
}
function filterSet(key){
  return result.issues.filter(i=>key==='all'||(key==='identity'&&['identity','author','normal_missing','keep_missing'].includes(i.kind))
    ||(key==='data'&&!!i.cue)||(key==='text'&&i.kind==='change')||(key==='gaps'&&isGap(i))||(key==='todo'&&!decisions[i.id])||(key==='fix'&&decisions[i.id]==='fix'));
}
function updateList(prefer=null,initial=false){
  let filter=initial?'all':$('filter').value||'all';
  const total=result.issues.length,checked=Object.keys(decisions).length,gaps=counts(result).gaps;
  const pending=total-checked, fixes=filterSet('fix').length;
  $('stat').textContent='已复核 '+checked+' / '+total+'　'+(gaps?gaps+' 项覆盖待查':fixes?fixes+' 项需改':pending?pending+' 项待看':total?'已标记完毕':'无待核对项');
  $('bar').style.width=(total?checked*100/total:0)+'%';
  $('filter').replaceChildren();
  const signals=filterSet('data').length;
  const shortcut=$('dataFocus');
  shortcut.hidden=!signals;
  shortcut.textContent=filter==='data'?'返回全部提示':'数字与单位 · '+signals;
  shortcut.title='含数字或数值旁部分单位、符号的改动';
  shortcut.setAttribute('aria-pressed',String(filter==='data'));
  for(const [key,label] of Object.entries({all:'全部提示',todo:'待复核',data:'数字与单位',
    identity:isAnon()?'隐名与保留':'保留词',text:'正文差异',gaps:'覆盖待查',fix:'需要修改'})){
    const number=filterSet(key).length;
    const opt=el('option','',label+' ('+number+')');opt.value=key;
    $('filter').append(opt);
  }
  $('filter').value=filter;
  visible=filterSet(filter);
  index=prefer==null?0:visible.findIndex(v=>v.id===prefer);
  if(index<0) index=0;
  const list=$('items');list.replaceChildren();
  for(const [n,i] of visible.entries()){
    const btn=control(description(i),isGap(i)?'warn':i.kind,()=>chooseIssue(n));
    btn.replaceChildren();btn.setAttribute('aria-label',(n+1)+' '+description(i)+' '+placement(i));
    const row=el('span','itemtag');
    row.append(svg(isGap(i)?'alert':i.kind==='identity'?'user':i.kind==='change'?'change':'doc'),
      el('span','',cueName[i.cue]||kinds[i.kind]),el('span','',statusText(decisions[i.id])));
    const detail=i.kind==='change'?(i.op==='replace'?cut(i.old,24)+' → '+cut(i.new,24):cut(i.old||i.new,36)):description(i);
    btn.append(row,el('strong','',detail),el('small','',placement(i)));
    list.append(btn);
  }
  if(!visible.length) list.append(el('p','dim','当前没有此类提示。'));
  chooseIssue(index);
}
$('filter').onchange=()=>updateList();
$('dataFocus').onclick=()=>{
  $('filter').value=$('filter').value==='data'?'all':'data';
  updateList(visible[index]?.id);
};
function chooseIssue(n){
  if(!result)return;
  const any=visible.length>0;
  $('inspector').hidden=!any;$('empty').hidden=any;
  $('previews').replaceChildren();$('issueDetail').replaceChildren();
  if(!any){
    const m=$('empty');
    m.replaceChildren(el('h2','',result.issues.length?'当前筛选下没有提示':'在所选范围内未发现待核对项'));
    modalText(m,result.issues.length?'可切回全部提示查看其余项目。':'仍请核实原件中的图片、公式、批注和版式。当前结果仅针对已读取的文字及选定项目。'+(isAnon()?'请另查文件名、隐藏内容与学校要求。':'本次没有检查身份信息。'));
    if(result.issues.length)m.append(control('查看全部','secondary',()=>updateList(null,true)));
    else showPreviews(null);
    return;
  }
  index=Math.max(0,Math.min(visible.length-1,n));
  const i=visible[index],list=$('items');
  [...list.querySelectorAll('button')].forEach((b,k)=>b.setAttribute('aria-current',String(k===index)));
  const active=list.children[index];
  if(active){
    const a=active.getBoundingClientRect(),p=list.getBoundingClientRect();
    if(a.bottom>p.bottom)list.scrollTop+=a.bottom-p.bottom;
    if(a.top<p.top)list.scrollTop-=p.top-a.top;
    if(a.right>p.right)list.scrollLeft+=a.right-p.right;
    if(a.left<p.left)list.scrollLeft-=p.left-a.left;
  }
  $('prev').disabled=index===0;$('next').disabled=index===visible.length-1;
  $('pos').textContent=(index+1)+' / '+visible.length;
  $('issueTitle').textContent=description(i);
  $('accept').setAttribute('aria-pressed',String(decisions[i.id]==='accept'));
  $('fix').setAttribute('aria-pressed',String(decisions[i.id]==='fix'));
  $('undo').hidden=!decisions[i.id];
  $('decision').textContent=decisions[i.id]?'本项已标记为'+statusText(decisions[i.id]):placement(i);
  showDetail(i);showPreviews(i);
}
function snippet(name,loc,word,emptyMessage){
  const block=el('div','snippet');
  block.append(el('small','',name+(loc?(loc.part?'　':'　第 ')+locText(loc,true):'')));
  const q=el('p','quote');
  const context=sentenceContext(loc,word);
  if(context.before)q.append(el('span','',context.before));
  if(word) q.append(el('mark','',cut(word,235)));
  else q.append(el('span','void',emptyMessage));
  if(context.after)q.append(el('span','',context.after));
  block.append(q);
  if(word?.length>235) {
    const details=el('details','');
    details.append(el('summary','','展开本段 '+word.length+' 字'),el('p','quote',word));block.append(details);
  }
  return block;
}
function showDetail(i){
  const panel=$('issueDetail'),note=t=>panel.append(el('p','note',t));
  if(i.kind==='change'){
    const grid=el('div','snippets');
    grid.append(snippet(labels[0],i.left,i.old,'〔此处未出现〕'),snippet(labels[1],i.right,i.new,'〔此处未出现〕'));
    panel.append(grid);
    if(i.uncertain)note('变化范围较大，两端按区间提示。请对照整段内容，不能由此判断只有一处改动。');
    else if(i.expected)note('删除了指定的隐名词，可能符合匿名要求。请确认周围的正文完整。');
    else if(i.op!=='replace')note('没有对应文字的一侧标出相邻位置。请连同前后文核对。');
  }else if(i.kind==='identity'||i.kind==='keep_missing'){
    const grid=el('div','snippets');
    grid.append(snippet(labels[0],i.left,i.left?i.value:'','未匹配'),snippet(labels[1],i.right,i.right?i.value:'','未匹配'));
    panel.append(grid);
    note(i.kind==='identity'?'请核对是否为本人信息、同名引用或模板示例。相同文字可能跨行、跨页出现。':'词语可能已删除，也可能受文字提取方式影响，请检查原件。');
  }else if(i.kind==='author'){
    panel.append(el('p','quote',i.field+'　'+i.value));
    note('这是文件属性或署名信息，和正文分开保存。请在源文档中核实，修改后重新保存。属性没有对应的正文位置。');
  }else if(i.kind==='normal_missing'){
    note('请确认稿件是否放反、关键词是否写对，以及原稿中是否为图片文字。找不到原词时，不能由本项确认隐名是否成功。');
  }else{
    const info={
      markers:'请换用在两稿中都只出现一次、顺序一致的起句和止句，或改为全文。该区间未完成正文对照。',
      empty:'选定范围内没有足够的可读文字，本次无法对照正文。请检查文稿是否为空、扫描件或仅有图形。',
      word_gap:'该词分散在不同段落或单元格，无法据此判断文字是否连续。请核实原件。',
      word_cell:'这段文字按顺序读取时相同，但所在的行、列或表格范围变了。请核实数值对应的行列标题。每对表格只提示第一处位置变化。',
      word_revisions:'正文读取常见的插入和移入文字，跳过删除和移出文字。修订历史、段落合并与表格修订请在 Word 中另查。',
      word_objects:'图片、公式、文本框、特殊符号或嵌入对象未进入正文对照。请回到 Word 核实相关内容。',
      word_notes:'脚注和尾注没有进入正文对照，内容及编号请在 Word 中核实。',
      word_margins:'Word 页眉和页脚未参与正文对照，请在原件中检查各节的内容。',
      word_comments:'批注未参与正文对照。请在 Word 中复核批注内容、署名和已解决的讨论。',
      word_hidden:'检测到隐藏文字。请在 Word 中查看隐藏内容，核实后再提交。',
      unreadable:'该页有图形或其他绘制内容，但没有可提取的文字。请放大原页检查图片、签名和文字。',
      sparse_image:'该页含图片，可读文字较少，可能只读到页眉或页码。请放大原页查看签名、扫描正文或图中姓名。图片没有经过文字识别。',
      encoding:'读取时发现替代字符。原文可能存在编码问题，关键位置需手动确认。',
      error:'该页解析不完整，无法依赖相邻结果。请打开原件，必要时重新导出 PDF。',
      wide_gap:'匹配文字中间有大段空白，可能分属两栏或表格。请查看标出的整行，确认内容是否真的连在一起。',
      metadata:'文档属性未能正常读取，请手动检查匿名稿的属性。',
      vertical:'检测到旋转文字，当前按水平行提取，顺序可能与原稿不同。请结合版面复核。',
      no_terms:'没有输入作者、导师、学号等隐名词，本轮没有逐词检查姓名。可点“调整范围”补充后再运行。',
      frequent:'有核对词匹配超过 100 次，列表没有逐一显示。请换成更具体的词。',
      overflow:'已有 700 条提示，仅展示部分结果。请按章或页码缩小范围后重新核对。',
    };
    panel.append(el('p','',(i.missing?'涉及'+i.missing.map(k=>labels[k==='normal'?0:1]).join('和')+'。':'')+(info[i.reason]||'请查阅文稿原件。')));
  }
}
function marking(key){
  const current=visible[index];
  if(!current)return;
  if(!key)delete decisions[current.id];else decisions[current.id]=key;
  const before=index,chosen=current.id;
  const newSet=filterSet($('filter').value);
  const next=newSet.some(i=>i.id===chosen)?chosen:newSet[Math.min(before,newSet.length-1)]?.id;
  updateList(next);
  if(key && Object.keys(decisions).length===result.issues.length)toast('已逐项标记，可导出复核清单。');
}
$('accept').onclick=()=>marking('accept');$('fix').onclick=()=>marking('fix');$('undo').onclick=()=>marking(null);
$('prev').onclick=()=>chooseIssue(index-1);$('next').onclick=()=>chooseIssue(index+1);
document.addEventListener('keydown',e=>{
  if($('workspace').hidden||$('modal').open||e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,textarea,select'))return;
  if(e.key.toLowerCase()==='j')chooseIssue(index+1);
  if(e.key.toLowerCase()==='k')chooseIssue(index-1);
});
async function paint(host,s,n,loc,large=false){
  const ticket=gen;
  const pdf=sources[s]?.pdf;if(!pdf)return;
  const temp=el('p','dim','正在显示原页…');host.replaceChildren(temp);
  try{
    const page=await pdf.getPage(n);
    if(ticket!==gen||!host.isConnected||temp.parentNode!==host)return;
    const base=page.getViewport({scale:1});
    const wide=large?1750:1060;
    const scale=Math.min(wide/base.width,Math.sqrt(4400000/(base.width*base.height)),3600/base.height);
    if(!Number.isFinite(scale)||scale<=0)throw new Error('invalid page dimensions');
    const vp=page.getViewport({scale}),canvas=el('canvas');
    canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',labels[s]+'第'+n+'页预览');
    await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:vp,annotationMode:0}).promise;
    if(ticket!==gen||!host.isConnected||temp.parentNode!==host)return;
    host.replaceChildren(canvas);
    if(loc?.page===n)for(const [x,y,r,b] of loc.boxes??[]){
      const mark=el('span','hl'+(loc.empty?' virtual':''));
      Object.assign(mark.style,{left:Math.max(0,100*x-.45)+'%',top:Math.max(0,100*y-.30)+'%',
        width:Math.max(.6,100*(r-x)+.9)+'%',height:Math.max(.5,100*(b-y)+.60)+'%'});
      host.append(mark);
    }
  } catch{
    if(temp.parentNode===host)temp.textContent='本页无法预览，请直接打开原件核对。';
  }
}
function showPreviews(i){
  const host=$('previews');
  host.replaceChildren();
  for(const side of [0,1]){
    const loc=side?i?.right:i?.left;
    if(sources[side].data.format==='docx'){wordPreview(host,side,loc);continue;}
    const max=sources[side].pdf.numPages;
    let n=Math.min(max,loc?.page||i?.page||1);
    const pane=el('section','pdfpane'),nav=el('div','pdfnav'),toolbar=el('div','pager');
    const name=el('b','',labels[side]),pages=el('span',''),surface=el('div','paper-view');
    function show(){
      pages.textContent=n+' / '+max;
      prev.disabled=n<=1;next.disabled=n>=max;
      name.textContent=labels[side]+(loc&&n!==loc.page?'　浏览中':hasWord()?' · PDF':'');
      paint(surface,side,n,loc);
    }
    const prev=control(labels[side]+'上一页','square',()=>{n=Math.max(1,n-1);show();},'left',true);
    const next=control(labels[side]+'下一页','square',()=>{n=Math.min(max,n+1);show();},'right',true);
    const zoom=control('放大'+labels[side],'square',()=>{
      const m=modal(labels[side]+'　第 '+n+' 页','large'),target=el('div','paper-view');
      m.append(target);paint(target,side,n,loc,true);
    },'max',true);
    toolbar.append(prev,pages,next,zoom);
    if(loc)toolbar.append(control('回到'+labels[side]+'定位页','square',()=>{n=loc.page;show();},'flip',true));
    nav.append(name,toolbar);pane.append(nav,surface);host.append(pane);show();
  }
}
$('coverage').onclick=()=>{
  const m=modal('本次核对范围');
  const title={full:'全文',pages:'指定页码',markers:'共同起止句之间'}[result.scope];
  modalText(m,'#正文对照　'+title,
    isAnon()?'隐名词 '+result.terms+' 个，按全文查找。'+(result.metadata?'已启用常见文档属性检查。':'本次关闭了属性检查。'):'日常修订只核对正文和保留词，没有检查身份或文件属性。',
    '“数字与单位”包含阿拉伯数字的改动，也会提示部分单位和比较符号的变化。此筛选不能核实数据含义或覆盖所有计量表达。',
    '正文忽略空白和换行差异，合并部分连写字符。图片、批注和附件未自动检查。');
  if(!result.regions.length)modalText(m,'没有完成任何正文区间比较，请查看清单中的原因。');
  for(const r of result.regions){
    const ranges=r.ranges.map(([a,b],n)=>labels[n]+'第 '+(a===b?a:a+'–'+b)+(result.stats[n].format==='docx'?' 段':' 页'));
    modalText(m,ranges.join('与')+'进行了文字对照，发现 '+r.changes+' 处差异。');
  }
  result.stats.forEach((s,n)=>{
    if(s.format==='docx'){
      modalText(m,'#'+labels[n]+'　Word · '+s.paragraphs+' 个非空段落 · '+s.tables+' 张表格',
        '段号从 1 开始，包含表内非空段落。表号按读取顺序排列，合并单元格按起始列标注。Word 预览显示提取文字，不还原分页和版式。');
      return;
    }
    modalText(m,'#'+labels[n]+'　'+s.pages+' 页','未发现文字或绘制内容的页码为 '+(s.blank.join('、')||'无')+'。');
    const d=el('details'),sum=el('summary','','正文中忽略的页边行（'+s.excluded.length+'）');
    d.append(sum);
    for(const row of s.excluded)d.append(el('p','','第 '+row.page+' 页　'+row.text));
    m.append(d);
  });
  if(hasWord())modalText(m,'#Word 核对边界','页眉、页脚、脚注、尾注与批注未纳入正文对照。'+
    (isAnon()?'可提取的上述内容会补查隐名词。':'')+'请在原件中另查修订、自动编号、公式、文本框与隐藏内容。');
  if(files.some(f=>!isWordFile(f)))modalText(m,'#PDF 核对边界','页码从封面开始按 PDF 实际顺序计算。疑似页边行仅从正文比较中排除。若列表误含正文，请返回“更多选项”关闭页边过滤后重试。');
};
function saveText(name,type,text){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=el('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function fixSummary(out){
  return out.formats?.[1]==='docx'?summarizeWordFixes(out.entries,out.paragraphs[1]):summarizeFixes(out.entries);
}
function checklist(out){
  const span=p=>!p?'—':p[0]===p[1]?String(p[0]):p.join('–');
  function position(entry,side){
    const part=entry[side+'Part'],range=entry[side+'Paragraphs'],cell=entry[side+'Cell'];
    if(part)return partLabels[part];
    if(range)return span(range)+' 段'+(cell?'（表 '+cell[0]+' 第 '+cell[1]+' 行第 '+cell[2]+' 列）':'');
    return span(entry[side])+(entry[side]&&out.formats?' 页':'');
  }
  const amounts=labels.map((name,n)=>name+' '+(out.formats?.[n]==='docx'?'Word '+out.paragraphs[n]+' 段':out.pages[n]+' 页'));
  const unit=out.formats?'位置':'页码';
  return ['对稿 '+bundle.version+'　'+(isAnon()?'匿名送审':'日常修订')+'复核清单',
    amounts.join('，')+'。范围为'+({markers:'起止句之间',full:'全文',pages:'指定页码'})[out.scope]+'。',
    isAnon()?'隐名词 '+out.keywords+' 个。文档属性检查'+(out.metadata?'开启':'关闭')+'。':'未检查身份信息或文件属性。',
    '共 '+out.items+' 项提示，涉及覆盖限制 '+out.gaps+' 项。'+fixSummary(out),
    (out.formats?'Word 按非空段落编号，含表格。PDF 按实际页序。':'页码按 PDF 实际页序。')+'请另查图片、附件及批注。本清单仅供人工复核。','',
    '编号　提示　'+labels[0]+unit+'　'+labels[1]+unit+'　标记',
    ...out.entries.map(e=>[e.number,(cueName[e.cue]||kinds[e.type])+(e.operation?'（'+({insert:'新增',delete:'删除',replace:'改写'})[e.operation]+'）':'')+(e.detail?'（'+gapNames[e.detail]+'）':''),
      position(e,'normal'),position(e,'anonymous'),statusText(e.decision)].join('　'))].join('\r\n');
}
$('export').onclick=()=>{
  const out=sanitized(result,decisions),m=modal('导出本地复核清单');
  modalText(m,'共 '+out.items+' 项，已标记 '+Object.keys(decisions).length+' 项。'+fixSummary(out),
    '清单包含类型、位置、数量和你的标记，不含文件名、隐名词、正文或图片。仍可能反映稿件结构，请自行保管。');
  m.append(control('下载文本清单','primary',()=>saveText('对稿-复核清单.txt','text/plain;charset=utf-8','\uFEFF'+checklist(out)),'download'),
    control('下载 JSON','secondary',()=>saveText('duigao-review.json','application/json',JSON.stringify(out,null,2)),'download'));
};
setPurpose('revision');
