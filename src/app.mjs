import {compareDocs,sanitized,counts,isGap,kinds} from './check.mjs';
import {parseBytes,bytesFrom64,limits} from './reader.mjs';

const $=id=>document.getElementById(id);
const bundle=JSON.parse($('bundle').textContent);
let purpose='revision',labels=['原稿','修订稿'],replaceJob=null;
const isAnon=()=>purpose==='anonymous';
let files=[null,null],sources=[],activeTasks=[],gen=0,mode='full',example=false;
let result=null,index=0,visible=[],decisions={},timer,pdfPromise;
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
};
function svg(name){
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  s.setAttribute('class','icon');s.setAttribute('aria-hidden','true');
  use.setAttribute('href','#i-'+name);s.append(use);return s;
}
function control(name,cls,action,iconName,iconOnly=false){
  const b=el('button',cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);
  if(iconName) b.append(svg(iconName));
  if(!iconOnly) b.append(name);
  b.addEventListener('click',action);return b;
}
function toast(text){
  clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=false;
  timer=setTimeout(()=>{$('toast').hidden=true;},3500);
}
function view(name){
  for(const v of ['setup','loading','workspace']) $(v).hidden=(v!==name);
  $('reset').hidden=name==='loading'||!files.some(Boolean);
  window.scrollTo(0,0);
}
function modal(title,cls=''){
  const d=$('modal');d.className=cls;
  $('modalTitle').textContent=title;$('modalBody').replaceChildren();if(!d.open)d.showModal();
  d.scrollTop=0;
  return $('modalBody');
}
$('modal').addEventListener('close',()=>{$('modalBody').replaceChildren();});
$('dismiss').onclick=()=>$('modal').close();
$('modal').addEventListener('click',e=>{
  if(e.target!==$('modal'))return;
  const rect=e.target.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.target.close();
});
function modalText(m,...paragraphs) {
  for (const t of paragraphs)m.append(el(t.startsWith('#')?'h3':'p','',t.startsWith('#')?t.slice(1):t));
}
$('notices').onclick=()=>{
  const m=modal('开源组件与许可');
  modalText(m,'本文件在本机使用 Mozilla PDF.js '+bundle.pdfVersion+' 读取和显示 PDF，内含离线字符映射与标准字体资源。下方为依赖的许可文本。');
  m.append(el('pre','',bundle.licenses));
};
$('help').onclick=()=>{
  const m=modal('如何核对两份文稿');
  modalText(m,'#先试一份虚构样稿',
    '选“日常修订”或“匿名送审”，点“用示例试一遍”。先看清单，再点“复查修订稿”看修正后还有哪些差异。',
    '#日常修订',
    'A 放原稿，B 放修订稿。对照正文，可加必留词。此模式不查姓名与作者属性。“数字与单位”筛选包含阿拉伯数字的差异，以及数值附近部分单位、比较符号的变化。它不校验计算或语义，请回到全部提示检查遗漏。',
    '#匿名送审',
    'A 放普通稿，B 放匿名稿。输入作者、导师或学号等准确写法，英文别名请另外输入。隐名词按文本匹配，不自动识别人名。同名引用、示例和合理删改需本人判断。',
    '正文可选全文、按各自物理页码或在共同起止句之间对照。若封面、目录、成果和致谢允许变化，建议限定需要一致的正文区间。按起止句时不比较这两句本身，找不到唯一范围时会提示。',
    '隐名词会查匿名稿全文和选定的属性，保留词只检查是否出现，不能证明每一处都保留。正文可忽略疑似重复页边行。可在核对范围中查看被忽略的行，或关闭选项复跑。',
    '#逐项复核',
    '色带标记对应文字行，增删项的虚线指向另一稿附近的文字。用 J、K 浏览下一项和上一项，或点击页码旁的按钮翻页。可标记“符合预期”或“需要修改”。导出清单只保留类型、页码、数量和标记，供自己复查。',
    '改完源文档后重新导出。点击“复查修订稿”更换 B 稿，沿用 A 稿和核对词。若页码范围变了，请先调整范围。重新核对成功后会重置标记，请先保存需要的清单。两轮提示数只用于参考。',
    '#哪些内容仍需人工确认',
    '不做 OCR，不判断学校政策，不检测查重率，也不会修改或遮盖正文。空白、换行和部分不可见字符会归一化。图片、公式、扫描件、复杂分栏、页眉页脚、批注、附件、书签、隐藏图层和文件名请另查。文本提取顺序可能不同于阅读顺序。',
    '仅检查常见作者、标题、主题、关键词及生成器等属性。工具不能保证完全匿名。页面没有提示也需人工检查最终文件。',
    '#本机处理',
    '直接打开本文件即可使用，不发送文稿，不调用在线模型，不在浏览器存储中写入核对内容。页面打开期间文件会在内存中处理。清空或关闭会移除当前会话的可见结果，已下载的文件由你保管。请只打开来源可信、你有权使用的 PDF。');
};
function setMode(next){
  mode=next;
  for(const b of $('scopes').querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.scope===mode));
  $('pageFields').hidden=mode!=='pages';$('markerFields').hidden=mode!=='markers';
  $('scopeHelp').textContent=({full:'全文按 PDF 实际页序读取。',pages:'页码按 PDF 实际页序从 1 计，包含首尾两页。',markers:'只比较起止句之间的文字，起止句应在两稿中都能唯一定位。'})[mode]+(isAnon()?'隐名词始终查整份匿名稿，包括页眉页脚。':'只对照正文和保留词，不检查身份信息或文件属性。');
}
for(const b of $('scopes').querySelectorAll('button')) b.addEventListener('click',()=>setMode(b.dataset.scope));
$('options').onclick=()=>{
  $('optionFields').hidden=!$('optionFields').hidden;
  $('options').setAttribute('aria-expanded',String(!$('optionFields').hidden));
};
function showError(msg=''){
  $('problem').textContent=msg;$('problem').hidden=!msg;
  if(msg) $('problem').scrollIntoView({block:'nearest'});
}
function syncFiles(){
  files.forEach((file,n)=>{
    const label=$('slot'+n),name=label.querySelector('.file-name');
    name.textContent=file?file.name:'选择或拖入'+labels[n]+' PDF';
    name.title=file?.name||'';
    label.classList.toggle('ready',!!file);
    label.querySelector('.select span').textContent=file?'更换文件':'选择文件';
  });
  $('run').disabled=!files.every(Boolean);$('swap').disabled=!files.some(Boolean);
  $('reset').hidden=!files.some(Boolean)&&!$('private').value&&!$('keep').value;
  $('exampleHint').hidden=!example;
}
function setPurpose(next) {
  if(next!==purpose&&example)clearAll();
  purpose=next;
  const anon=isAnon();
  labels=anon?['普通稿','匿名稿']:['原稿','修订稿'];
  for(const button of $('purposes').querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(next===button.dataset.purpose));
  }
  $('setupTitle').textContent=anon?'匿名稿里，哪些地方变了？':'改完这一版，哪里变了？';
  $('setupText').textContent=anon?'对照两份 PDF，查找残留的姓名、作者属性和不应改动的正文。':
    '对照两份 PDF，定位改动的数字、单位和漏句，回到两份原页复核。';
  $('brandNote').textContent=anon?'PDF 匿名送审':'PDF 修订核对';
  $('privateField').hidden=$('metadataField').hidden=!anon;
  $('wordFields').classList.toggle('single',!anon);
  $('keep').placeholder=anon?'例如论文题目、关键术语':'例如报告标题、固定术语，多个词用逗号隔开';
  $('swap').setAttribute('aria-label','交换'+labels[0]+'和'+labels[1]);
  labels.forEach((label,n)=>{
    const slot=$('slot'+n);
    slot.querySelector('.sheet-title').textContent=label;
    slot.querySelector('.paper span').textContent=anon?'学位论文':'体验周报';
    slot.querySelector('.paper em').textContent=anon?(n?'匿名':'作者'):(n?'84.8%':'94.8%');
    $('file'+n).setAttribute('aria-label','选择'+label);
    $('pages'+n).parentElement.firstChild.textContent=label+'页码';
  });
  showError();setMode(mode);syncFiles();
}
for(const b of $('purposes').querySelectorAll('button'))b.onclick=()=>setPurpose(b.dataset.purpose);
function choose(n,file){
  if(!file) return;
  if(example) clearAll();
  showError();
  if(!/\.pdf$/iu.test(file.name))showError('请选择扩展名为 .pdf 的文件。');
  else if(file.size===0||file.size>limits.bytes) showError('文件为空或超过 48 MB，请换一份 PDF。');
  else files[n]=file;
  syncFiles();
}
for(let n=0;n<2;n++){
  const slot=$('slot'+n),input=$('file'+n);
  input.onchange=()=>{choose(n,input.files[0]);input.value='';};
  slot.ondragover=e=>{e.preventDefault();slot.classList.add('dragging');};
  slot.ondragleave=()=>slot.classList.remove('dragging');
  slot.ondrop=e=>{
    e.preventDefault();slot.classList.remove('dragging');
    if(e.dataTransfer.files.length!==1) return showError('请向每一栏分别拖入一份 PDF，避免两稿次序颠倒。');
    choose(n,e.dataTransfer.files[0]);
  };
}
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>e.preventDefault());
$('form').addEventListener('input',()=>{showError();$('reset').hidden=false;});
$('swap').onclick=()=>{
  files.reverse();[$('pages0').value,$('pages1').value]=[$('pages1').value,$('pages0').value];
  showError();syncFiles();
};
function dispose(){
  gen++;
  for(const t of activeTasks) t.destroy().catch(()=>{});
  sources=[];activeTasks=[];result=null;visible=[];decisions={};index=0;
  $('pairName').removeAttribute('title');
  $('rerunSummary').replaceChildren();$('rerunSummary').hidden=true;
  $('rerun')?.remove();
  for(const id of ['items','previews','issueDetail','issueTitle','stat','pairName','empty','decision','modalBody'])$(id).replaceChildren();
}
function clearAll(){
  if($('modal').open)$('modal').close();
  dispose();files=[null,null];example=false;$('form').reset();
  $('file0').value='';$('file1').value='';setMode('full');$('optionFields').hidden=true;
  $('options').setAttribute('aria-expanded','false');showError();view('setup');syncFiles();
  $('toast').hidden=true;
}
$('reset').onclick=clearAll;
$('cancel').onclick=()=>{
  if(replaceJob){
    const old=replaceJob;replaceJob=null;
    old.task?.destroy().catch(()=>{});
    view('workspace');syncFiles();toast('已取消。上次的原页和标记已保留。');return;
  }
  dispose();view('setup');syncFiles();showError('已取消，可以更换文件或重新核对。');
};
$('back').onclick=()=>{dispose();view('setup');syncFiles();};
function fileOf(i){
  const names=['示例普通稿.pdf','示例匿名稿.pdf','修订匿名稿.pdf','示例原稿.pdf','示例修订稿.pdf','修订完成稿.pdf'];
  return new File([bytesFrom64(bundle.sample[i])],names[i],{type:'application/pdf'});
}
function sample(revised=false,priorCounts=null) {
  const start=isAnon()?0:3;
  clearAll();example=true;files=[fileOf(start),fileOf(start+(revised?2:1))];
  const r=isAnon()?bundle.rule:bundle.revision;
  $('private').value=r.fields.filter(f=>!f.keep).map(f=>f.value).join('，');
  $('keep').value=r.fields.filter(f=>f.keep).map(f=>f.value).join('，');
  [$('start').value,$('end').value]=r.regions[0];setMode('markers');syncFiles();runReview(priorCounts);
}
$('demo').onclick=()=>{
  if(files.some(Boolean)||$('private').value||$('keep').value){
    const m=modal('改用虚构样稿');
    modalText(m,'示例会替换本页已选择的文稿和输入项，磁盘上的原文件不受影响。');
    m.append(control('打开示例','primary',()=>sample()));return;
  }
  sample();
};
function rulesFor(docs){
  const split=id=>[...new Set($(id).value.split(/[,，、；;\n]/u).map(x=>x.trim()).filter(Boolean))];
  const names=isAnon()?split('private'):[],keep=split('keep');
  if(names.some(x=>keep.some(y=>x.replace(/\s/g,'')===y.replace(/\s/g,''))))throw new Error('同一个词不能同时要求隐藏和保留。');
  const rule={purpose,fields:[...names.map(value=>({value,role:'隐名词'})),...keep.map(value=>({value,keep:true,role:'保留词'}))],
    checkMetadata:isAnon()&&$('meta').checked,ignoreMargins:$('trim').checked};
  if(mode==='markers')rule.regions=[[$('start').value.trim(),$('end').value.trim()]];
  if(mode==='pages')rule.pageRanges=docs.map((doc,n)=>readPageRange($('pages'+n).value,doc.pages.length));
  return rule;
}
function library(){
  if(!pdfPromise) pdfPromise=(async()=>{
    const url=source=>URL.createObjectURL(new Blob([bytesFrom64(source)],{type:'text/javascript'}));
    const code=url(bundle.pdf);
    const pdfjs=await import(code);
    URL.revokeObjectURL(code);
    if(pdfjs.version!==bundle.pdfVersion)throw new Error('本地阅读器的版本不一致，请重新获取完整文件。');
    pdfjs.GlobalWorkerOptions.workerSrc=url(bundle.worker);
    return pdfjs;
  })();
  return pdfPromise;
}
$('form').onsubmit=e=>{e.preventDefault();runReview();};
async function runReview(priorCounts=null){
  if(!files.every(Boolean))return;
  showError();dispose();const own=gen;
  view('loading');$('progress').value=0;$('progressLabel').textContent='正在打开本地阅读器';
  let which='';
  try{
    const pdfjs=await library();
    if(own!==gen)return;
    let prior=null;
    for(let s=0;s<2;s++){
      which=labels[s];
      const data=new Uint8Array(await files[s].arrayBuffer());
      if(own!==gen)return;
      if(s===1 && data.length===prior.length && data.every((v,i)=>prior[i]===v))
        throw new Error('两份文件的内容完全相同，请检查是否误选了同一稿。');
      if(s===0 && files[0].size===files[1].size)prior=data.slice();
      else if(s===0)prior={length:-1};
      const parsed=await parseBytes(pdfjs,bundle.assets,data,(n,total)=>{
        if(gen!==own)return;
        $('progress').value=46*s+46*n/total;
        $('progressLabel').textContent='正在读'+labels[s]+'　第 '+n+' / '+total+' 页';
      },task=>activeTasks.push(task));
      if(own!==gen)return;
      sources.push(parsed);
    }
    which='';$('progressLabel').textContent='正在对齐正文和页码';$('progress').value=95;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(own!==gen)return;
    const docs=sources.map(s=>s.data);
    const rule=rulesFor(docs);
    result=compareDocs(...docs,rule);
    view('workspace');renderWorkspace(priorCounts);
  }catch(err){
    if(own!==gen)return;
    const message=err?.message||'';
    dispose();view('setup');syncFiles();
    showError((which?which+'　':'')+(/[\u4e00-\u9fff]/.test(message)?message:'未能完成解析。请用新版浏览器打开完整 HTML，或将原文档重新导出为可选中文字的 PDF 后重试。'));
  }
}

// A revision replaces B only after a successful read and rule validation.
// Until then the current review, marks and page objects stay intact.
async function replaceRight(file) {
  if(replaceJob||!result)return;
  const job={task:null};replaceJob=job;
  view('loading');$('progress').value=0;$('progressLabel').textContent='正在读取替换稿';
  try{
    const pdfjs=await library();
    if(replaceJob!==job)return;
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(replaceJob!==job)return;
    if(files[0].size===file.size){
      const left=new Uint8Array(await files[0].arrayBuffer());
      if(replaceJob!==job)return;
      if(bytes.every((v,i)=>v===left[i]))throw new Error('替换稿与 A 稿完全相同，请确认文件。');
    }
    const parsed=await parseBytes(pdfjs,bundle.assets,bytes,(n,total)=>{
      if(replaceJob!==job)return;
      $('progress').value=92*n/total;$('progressLabel').textContent='正在读'+labels[1]+'　第 '+n+' / '+total+' 页';
    },task=>job.task=task);
    if(replaceJob!==job)return;
    const docs=[sources[0].data,parsed.data];
    const next=compareDocs(...docs,rulesFor(docs));
    const before=counts(result),old=sources[1];
    gen++;sources[1]=parsed;files[1]=file;activeTasks=[sources[0].task,parsed.task];
    old.task.destroy().catch(()=>{});
    replaceJob=null;result=next;decisions={};index=0;visible=[];
    syncFiles();view('workspace');renderWorkspace(before);
  }catch(err){
    if(replaceJob!==job)return;
    replaceJob=null;
    job.task?.destroy().catch(()=>{});
    view('workspace');syncFiles();
    const text=err?.message||'';
    const m=modal('未替换文件');
    modalText(m,/[\u4e00-\u9fff]/u.test(text)?text:'无法读取这份文件，请检查文件后重试。',
      '仍在查看上一次核对的两份稿件，已标记的项目没有丢失。');
    m.append(control('返回清单','primary',()=>$('modal').close()));
  }
}
