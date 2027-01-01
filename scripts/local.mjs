import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {resources,vendor} from './vendor.mjs';
import {parseManuscript,manuscriptFormat,limits} from '../src/reader.mjs';
import {compareDocs} from '../src/check.mjs';

const libraries={};
async function library(format){
  if(format==='docx'){
    const {ZipReader,Uint8ArrayReader}=await import('@zip.js/zip.js/index-native.min.js');
    const {parser}=await import('sax');
    return {ZipReader,Uint8ArrayReader,parser};
  }
  return {pdfjs:await import(pathToFileURL(path.join(vendor,'legacy/build/pdf.mjs'))),assets:resources()};
}
export async function readLocal(f) {
  const meta=fs.statSync(f);
  if(!meta.isFile()||meta.size>limits.bytes)throw new Error('Expected a PDF or DOCX file under 48 MB');
  const format=manuscriptFormat(f);
  const input=new Uint8Array(fs.readFileSync(f));
  const lib=await (libraries[format]??=library(format));
  const {task,data}=await parseManuscript(format,lib,input);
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
