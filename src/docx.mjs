import {WordError,checkWordTypes,readWordPart,wordProperties} from './word-xml.mjs';

// Never expand images, embedded files or links. Check the actual output as
// well as the archive's declared size before handing selected XML to SAX.
const MiB=1024*1024;
const wordFileError='无法读取这份 Word 文件。请确认它是未加密的 .docx，或从 Word / WPS 重新另存。';
const sizeError='Word 内部内容过大或过于复杂，请按章节拆分后再核对。';
const extraParts=/^word\/(?:(header|footer)\d*|(comment|footnote|endnote)s)\.xml$/u;

async function wordXml(entry,budget,signal){
  if(!entry||entry.directory||![0,8].includes(entry.compressionMethod))throw new WordError(wordFileError);
  const size=entry.uncompressedSize;
  if(!Number.isSafeInteger(size)||size<0||size>budget)throw new WordError(sizeError);
  const data=new Uint8Array(size);
  let offset=0;
  await entry.getData(new WritableStream({write(chunk){
    if(offset+chunk.length>size)throw new WordError(sizeError);
    data.set(chunk,offset);offset+=chunk.length;
  }}),{signal});
  if(offset!==size)throw new WordError(wordFileError);
  const encoding=data[0]===0xff&&data[1]===0xfe?'utf-16le':data[0]===0xfe&&data[1]===0xff?'utf-16be':'utf-8';
  return new TextDecoder(encoding,{fatal:true}).decode(data);
}

export async function readDocx(bytes,{ZipReader,Uint8ArrayReader,parser},limits,progress=()=>{},signal){
  if(bytes.length>limits.bytes)throw new WordError('单份文件请控制在 48 MB 以内。');
  if(bytes[0]===0xd0&&bytes[1]===0xcf)
    throw new WordError('可能是加密文件或旧版 .doc。请用 Word 或 WPS 另存为你有权使用的无密码 .docx。');
  if(bytes[0]!==80||bytes[1]!==75)throw new WordError(wordFileError);
  const zip=new ZipReader(new Uint8ArrayReader(bytes),{
    strictness:'strict',useWebWorkers:false,checkCrc32:true,checkOverlappingEntry:true
  });
  const entries=new Map(),parts=[],warnings=new Set(),authors=new Set();
  let chars=0;
  const output={paragraphs:[],tables:0,grids:new Map(),extras:[],meta:[],
    warn:type=>warnings.add(type),
    addChars(n){
      chars+=n;
      if(chars>limits.chars)throw new WordError('文字超过 60 万字符。请按章节分成副本后再核对。');
    },
    author(key,value){
      const text=value?.trim();
      if(!text||authors.has(key+'\n'+text))return;
      if(authors.size>=100){warnings.add('metadata');return;}
      authors.add(key+'\n'+text);output.meta.push({key,text});
    }
  };
  try{
    signal?.throwIfAborted();
    progress(1,4);
    for await(const entry of zip.getEntriesGenerator()){
      const name=entry.filename;
      if(entries.size>=4096||name.length>1024)throw new WordError(sizeError);
      if(entry.encrypted||entries.has(name))throw new WordError(wordFileError);
      if(/(^|\/)vbaProject\.bin$/iu.test(name))throw new WordError('请另存为无宏的 .docx。');
      entries.set(name,entry);
      const hit=name.match(extraParts);
      if(hit)parts.push([hit[1]||hit[2],entry]);
    }
    checkWordTypes(parser,await wordXml(entries.get('[Content_Types].xml'),MiB,signal));
    progress(2,4);
    const body=await wordXml(entries.get('word/document.xml'),32*MiB,signal);
    readWordPart(parser,body,'body',output);
    progress(3,4);
    // A missing core part is valid. A present but unreadable part must
    // never be reported as proof that the author field was empty.
    if(entries.has('docProps/core.xml')){
      try{
        const xml=await wordXml(entries.get('docProps/core.xml'),MiB,signal);
        output.meta.push(...wordProperties(parser,xml));
      }catch{signal?.throwIfAborted();warnings.add('metadata');}
    }
    let budget=8*MiB;
    for(const [part,entry] of parts){
      const xml=await wordXml(entry,budget,signal);
      budget-=entry.uncompressedSize;
      readWordPart(parser,xml,part,output);
    }
    signal?.throwIfAborted();
    progress(4,4);
    const {paragraphs,tables,grids,extras,meta}=output;
    return {format:'docx',paragraphs,tables,grids,extras,meta,warnings:[...warnings].map(type=>({type}))};
  }catch(error){
    signal?.throwIfAborted();
    if(error instanceof WordError)throw error;
    throw new WordError(wordFileError);
  }finally{await zip.close();}
}
