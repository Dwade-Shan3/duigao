import {readDocx} from './docx.mjs';
// The web build and the CLI share this reader. It receives bytes, never a URL.
export const limits = Object.freeze({bytes: 48*1024*1024, pages: 360, chars: 600000});
export function manuscriptFormat(name){
  if(/\.docx$/iu.test(name))return 'docx';
  if(/\.pdf$/iu.test(name))return 'pdf';
  if(/\.(doc|docm|wps)$/iu.test(name))throw new Error('请先用 Word 或 WPS 另存为无宏的 .docx 文件，直接改后缀无效。');
  throw new Error('请选择 PDF 或 Word（.docx）文件。');
}
export async function parseManuscript(format,lib,bytes,progress,register){
  if(format==='pdf')return parseBytes(lib.pdfjs,lib.assets,bytes,progress,register);
  if(format!=='docx')throw new Error('不支持的文件格式。');
  const controller=new AbortController();
  const task={async destroy(){controller.abort();}};
  register?.(task);
  const data=await readDocx(bytes,lib,limits,progress,controller.signal);
  return {data,task};
}
export function bytesFrom64(encoded) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(encoded);
  const s=atob(encoded), out=new Uint8Array(s.length);
  for (let i=0;i<s.length;i++) out[i]=s.charCodeAt(i);
  return out;
}
export function pdfOptions(pdfjs, assets, bytes) {
  if (bytes.length>limits.bytes) throw new Error('单份文件请控制在 48 MB 以内。');
  if (!new TextDecoder('latin1').decode(bytes.subarray(0,1024)).includes('%PDF-'))
    throw new Error('没有找到 PDF 文件标记。请直接选择导出的 PDF。');
  class LocalData {
    async fetch({filename}) {
      if (!Object.hasOwn(assets, filename)) throw new Error('本地字库缺少所需资源。');
      return bytesFrom64(assets[filename]);
    }
  }
  return {data:bytes, useWorkerFetch:false, BinaryDataFactory:LocalData, cMapPacked:true,
    isEvalSupported:false, useWasm:false, enableXfa:false, stopAtErrors:true,
    maxImageSize:24000000, disableAutoFetch:true, disableStream:true, disableRange:true,
    useSystemFonts:true, verbosity:pdfjs.VerbosityLevel.ERRORS};
}
function makeLines(pdfjs, page, content) {
  const vp=page.getViewport({scale:1}), {width:w,height:h}=vp;
  const segments=[];
  let vertical=false;
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const t=pdfjs.Util.transform(vp.transform,item.transform);
    const ht=Math.max(1,Math.hypot(t[2],t[3]));
    const wd=Math.max(1, item.width*vp.scale);
    if(Math.abs(t[1])>Math.abs(t[0])) vertical=true;
    segments.push({text:item.str.normalize('NFC'),x:t[4],y:t[5],height:ht,end:t[4]+wd});
  }
  // Merge runs only inside one baseline band. A run's original coordinates
  // survive trimming so the reviewer can inspect the entire line on the PDF.
  segments.sort((a,b)=>a.y-b.y || a.x-b.x);
  const bands=[];
  for (const s of segments) {
    let row=bands.at(-1);
    if(!row || Math.abs(row.y-s.y)>Math.min(2.4,s.height*.26)){
      row={y:s.y,runs:[]}; bands.push(row);
    }
    row.runs.push(s);
  }
  const lines=bands.map(({runs,y},i)=>{
    runs.sort((a,b)=>a.x-b.x);
    let text='',left=runs[0].x,right=left,ht=1;
    const breaks=[];
    for (const run of runs){
      if(text && run.x-right>Math.max(2.8*run.height,w*.07)){
        // Store a text offset only. A gap is a reason to inspect, not a layout inference.
        breaks.push(text.normalize('NFC').trimStart().length);
      }
      if(text && run.x-right>run.height*.18) text+=' ';
      right=Math.max(right,run.end); ht=Math.max(ht,run.height);
      text+=run.text;
    }
    return {page:page.pageNumber,index:i,text:text.trim(),size:ht,...(breaks.length?{breaks}:{}),
      box:[Math.max(0,left/w),Math.max(0,(y-.93*ht)/h),Math.min(1,right/w),Math.min(1,(y+.26*ht)/h)]};
  });
  return {number:page.pageNumber,lines,width:w,height:h,vertical};
}
async function hasMarks(pdfjs,page,imagesOnly=false) {
  const names=['paintImageXObject','paintImageMaskXObject','paintInlineImageXObject',
    'paintInlineImageXObjectGroup','paintImageMaskXObjectRepeat','paintImageMaskXObjectGroup',
    'paintSolidColorImageMask','paintImageXObjectRepeat'];
  if(!imagesOnly)names.push('paintFormXObjectBegin','shadingFill','stroke','fill','eoFill',
    'fillStroke','eoFillStroke','constructPath','showText','showSpacedText');
  const marks=new Set(names.map(n=>pdfjs.OPS[n]).filter(Number.isInteger));
  const ops=await page.getOperatorList();
  return ops.fnArray.some(n=>marks.has(n));
}
export async function readDocument(pdfjs,doc,progress=()=>{}) {
  if(doc.numPages>limits.pages) throw new Error('单份 PDF 最多支持 360 页。请先用较短的副本核对。');
  if(!doc.numPages) throw new Error('PDF 没有可读取的页面。');
  let samples=0;
  const pages=[],meta=[],warnings=[];
  try{
    const {info,metadata}=await doc.getMetadata();
    for(const key of ['Author','Title','Subject','Keywords','Creator','Producer']){
      const val=info?.[key];
      if(typeof val==='string' && val.trim()) meta.push({key,text:val.trim()});
    }
    for(const key of ['dc:creator','dc:title','dc:description','pdf:keywords']){
      const raw=metadata?.get(key),val=Array.isArray(raw)?raw.join(' '):raw;
      if(typeof val==='string' && val.trim()) meta.push({key,text:val.trim()});
    }
  }catch{ warnings.push({type:'metadata'}); }
  for(let n=1;n<=doc.numPages;n++) {
    progress(n,doc.numPages);
    let page,data;
    try {
      page=await doc.getPage(n);
      const content=await page.getTextContent();
      data=makeLines(pdfjs,page,content);
      if(!data.lines.length) data.status=(await hasMarks(pdfjs,page))?'unreadable':'blank';
      else if(data.lines.some(l=>/[\uFFFD\u0000]/u.test(l.text))) data.status='encoding';
      else if(data.lines.reduce((n,l)=>n+l.text.length,0)<64 && await hasMarks(pdfjs,page,true))
        data.status='sparse_image';
      if(data.vertical) warnings.push({type:'vertical',page:n});
    } catch {
      data={number:n,lines:[],width:1,height:1,status:'error'};
    }
    pages.push(data);
    for(const l of data.lines) samples+=l.text.length;
    if(samples>limits.chars) throw new Error('文字超过 60 万字符。请按章节分成副本后再核对。');
    page?.cleanup();
  }
  return {pages,meta,warnings};
}
export async function parseBytes(pdfjs,assets,bytes,progress,register) {
  const task=pdfjs.getDocument(pdfOptions(pdfjs,assets,bytes));
  register?.(task);
  try{
    const pdf=await task.promise;
    const data=await readDocument(pdfjs,pdf,progress);
    return {pdf,data,task};
  }catch(err){
    await task.destroy().catch(()=>{});
    if(err?.name==='PasswordException') throw new Error('这是加密的 PDF。请使用你有权打开且无需密码的副本。');
    if(err?.name==='InvalidPDFException') throw new Error('无法读取这份 PDF 的结构。请从原文档重新导出。');
    throw err;
  }
}
