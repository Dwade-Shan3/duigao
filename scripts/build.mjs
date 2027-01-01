import path from 'node:path';
import fs from 'node:fs';
import {root,vendor,notices,resources,pdfVersion} from './vendor.mjs';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const embedded=name=>fs.readFileSync(new URL(import.meta.resolve(name))).toString('base64');
const samples=ext=>['original','anonymous','revised','report','edited','corrected']
  .map(s=>fs.readFileSync(path.join(root,'examples',s+'.'+ext)).toString('base64'));
const data={pdfVersion,version:JSON.parse(read('package.json')).version,
  pdf:fs.readFileSync(path.join(vendor,'build/pdf.min.mjs')).toString('base64'),
  worker:fs.readFileSync(path.join(vendor,'build/pdf.worker.min.mjs')).toString('base64'),
  zip:embedded('@zip.js/zip.js/index-native.min.js'),sax:embedded('sax'),
  assets:resources(),
  sample:{pdf:samples('pdf'),docx:samples('docx')},
  rule:JSON.parse(read('examples/rules.json')),revision:JSON.parse(read('examples/revision.json')),licenses:notices()
};
const code=['page-range.js','fix-summary.js','diff.mjs','cues.mjs','check.mjs','word-xml.mjs','docx.mjs',
  'reader.mjs','app.mjs','word-view.mjs','view.mjs']
  .map(n=>read('src/'+n)
  .replace(/^import [^\n]* from '\.\/[^']*\.mjs';\r?$/gm,'')).join('\n');
if(/<\/script/i.test(code)) throw new Error('Invalid inline code');
const html=read('src/index.html')
  .replaceAll('__VERSION__',data.version)
  .replace('__CSS__',()=>read('src/style.css'))
  .replace('__BUNDLE__',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
  .replace('__CODE__',()=>code);
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist','对稿.html'),html);
console.log('Built offline HTML',Buffer.byteLength(html),'bytes and',Object.keys(data.assets).length,'local font resources.');
