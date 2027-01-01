// Contract for small, public, data-only regression cases.
// The browser form and the Node runner load this same module.
const scenarioArgs = ['--version','--help','--revision','--unknown','A.pdf','B.pdf','rules.json'];
const plain = s => typeof s === 'string' && s.length > 0 && s.length <= 96 && s === s.trim()
  && !/[\p{Cc}\p{Cf}]|https?:|@|[\\]/iu.test(s);
const integer = n => Number.isInteger(n) && n >= 1 && n <= 360;
const exact = (obj,keys) => obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k));
function need(condition,message) {
  if (!condition) throw new Error(message);
}
function toRow(token) {
  need(typeof token==='string' && /^(?:!|\?)?(?:无|[1-9]\d{0,2}(?:-[1-9]\d{0,2})?)$/u.test(token),
    '每项写单页、起止页或“无”。用逗号隔开，已接受的项可在开头加 !，待复核项加 ?。');
  const decision=token.startsWith('!')?'accept':token.startsWith('?')?'pending':'fix';
  const raw=token.replace(/^[!?]/u,'');
  if(raw==='无')return {decision,anonymous:null};
  const [first,last=first]=raw.split('-').map(Number);
  need(integer(first) && integer(last) && last>=first,'每个区间须在 1 到 360 页之间，末页不能小于首页。');
  return {decision,anonymous:[first,last]};
}
export function validateCase(c) {
  need(exact(c,['task','input','expected','reason']) && ['A','B','C','D'].includes(c.task),'用例仅包含 task、input、expected 和 reason。');
  const {task,input:x,expected:y,reason}=c;
  need(plain(reason) && reason.length>=4 && /[\p{L}]/u.test(reason),
    '用一句话说明这个例子能防止什么错误。请用 4 到 96 个字，不写姓名、联系方式或链接。');
  if(task==='A'){
    need(exact(x,['pages','text']) && integer(x.pages),'文档总页数应为 1 到 360 的整数。');
    need(plain(x.text) && x.text.length<=24 && /^[0-9０-９第至页段到零一二三四五六七八九十百①-⑨—–~～－,\u3000，、.。\u0020\-]+$/u.test(x.text),
      '请填最多 24 字的虚构页码写法，保留数字、中文页码词和分隔符即可。');
    need(y===null || (Array.isArray(y) && y.length===2 && y.every(integer) && y[0]<=y[1] && y[1]<=x.pages),
      '预期写实际页码，如 2 或 2-4。若认为应该拒绝，请选“应拒绝”。');
  }
  if(task==='B'){
    need(Array.isArray(x) && x.length>=2 && x.length<=12,'用逗号分隔 2 到 12 项，试试跨页、重复、无页码或不同标记。');
    x.forEach(toRow);
    need(exact(y,['pages','missing']) && Array.isArray(y.pages) && y.pages.length<=360
      && y.pages.every((n,i)=>integer(n) && (!i || n>y.pages[i-1]))
      && Number.isInteger(y.missing) && y.missing>=0 && y.missing<=x.length,
      '请用逗号列出从小到大、不重复的页码。没有待改页时填“无”。无页码项数应为非负整数。');
  }
  if(task==='C'){
    need(Array.isArray(x) && x.length===2 && x.every(s=>plain(s) && s.length<=64) && x[0]!==x[1],
      '请写两句不同的虚构短句，每句最多 64 字。不要用联系方式、链接或真实文稿。');
    need(x.some(s=>/[KMGT]iB/iu.test(s)),'请让至少一句包含 KiB、MiB、GiB、TiB 之一，也可以测试带 /s 或容易误识别的拼写。');
    need(['number','unit','symbol','none'].includes(y),'请先判断这处改动应归到哪一类。');
  }
  if(task==='D'){
    need(Array.isArray(x) && x.length>=1 && x.length<=6 && x.every(t=>scenarioArgs.includes(t))
      && (x.includes('--version') || x.includes('--help')),
      '请用页面上的选项组合 1 到 6 个参数，至少含 --version 或 --help。');
    need(['version','help','invalid'].includes(y),'请先判断应该显示版本、帮助还是报参数错误。');
  }
  return c;
}
export function caseKey(c) {
  validateCase(c);
  // Stability does not depend on whitespace, property order, expectation or author.
  const x=c.task==='A'?[c.input.pages,c.input.text]:c.input;
  return JSON.stringify([c.task,x]);
}
export function expectedResult(c) {
  validateCase(c);
  const {task,input:x,expected:y}=c;
  if(task!=='B')return y;
  const count=x.filter(t=>!t.startsWith('!') && !t.startsWith('?')).length;
  return '需要修改 '+count+' 项。'+(y.pages.length?'B 稿第 '+y.pages.join('、')+' 页。':'')
    +(y.missing?'另有 '+y.missing+' 项无页码。':'');
}
export function evaluateCase(c,api) {
  validateCase(c);
  const {task,input:x}=c;
  if(task==='A'){
    try { return [...api.readPageRange(x.text,x.pages)]; }
    catch(e) {
      if(e?.name==='Error' && String(e.message).includes('页'))return null;
      throw e;
    }
  }
  if(task==='B')return api.summarizeFixes(x.map(toRow));
  if(task==='C'){
    const doc=text=>({pages:[{number:1,lines:[{page:1,text,box:[.1,.45,.8,.6],size:12}]}],warnings:[],meta:[]});
    const result=api.compareDocs(doc(x[0]),doc(x[1]),{purpose:'revision'});
    const entries=api.sanitized(result).entries;
    need(result.issues.length===1 && result.issues[0].kind==='change' && entries.length===1,
      '程序没有找到唯一一处正文差异。请让两句共用相同上下文，仅改一个地方。若与你的预期不符，可直接反馈。');
    const cue=result.issues[0].cue??'none';
    need(cue===(entries[0].cue??'none'),'界面与导出分类不一致，请反馈这对虚构句。');
    return cue;
  }
  return api.resolveCli(x);
}

// Avoid submitting a reference example again. Reviewers still check whether
// a new case adds meaningful coverage beyond a cosmetic input change.
export function isCovered(c,fixtures){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const {task,input:x}=c;
  return fixtures[task].some(([value])=>{
    if(task==='A')return value[0]===x.text && value[1]===x.pages;
    if(task==='B'){
      const rows=value[0].map(r=>{
        const prefix=r.decision==='fix'?'':r.decision==='accept'?'!':'?';
        const pages=r.anonymous;
        return prefix+(!pages?'无':pages[0]===pages[1]?String(pages[0]):pages.join('-'));
      });
      return same(rows,x);
    }
    return same(value,x);
  });
}
