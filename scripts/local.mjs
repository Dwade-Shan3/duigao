import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {resources,vendor} from './vendor.mjs';
import {parseBytes,limits} from '../src/reader.mjs';
import {compareDocs} from '../src/check.mjs';

const pdfjs=await import(pathToFileURL(path.join(vendor,'legacy/build/pdf.mjs')));
const assets=resources();
export async function readLocal(f) {
  const meta=fs.statSync(f);
  if(!meta.isFile()||meta.size>limits.bytes)throw new Error('Expected a PDF file under 48 MB');
  const input=new Uint8Array(fs.readFileSync(f));
  const {task,data}=await parseBytes(pdfjs,assets,input);
  await task.destroy();
  return data;
}
export async function checkFiles(a,b,r,purpose=null){
  if(r){
    const file=fs.statSync(r);
    if(!file.isFile()||file.size>256*1024)throw new Error('Rules must fit in 256 KiB');
  }
  const rules=r?JSON.parse(fs.readFileSync(r,'utf8').replace(/^\uFEFF/u,'')):{};
  if(purpose!==null){
    if(!rules||typeof rules!=='object'||Array.isArray(rules)||('purpose' in rules && rules.purpose!==purpose))
      throw new Error('Conflicting review mode or invalid rules');
    rules.purpose=purpose;
  }
  return compareDocs(await readLocal(a),await readLocal(b),rules);
}
