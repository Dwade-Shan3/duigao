import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=fileURLToPath(new URL('../', import.meta.url));
export const vendor=process.env.PDFJS_HOME || path.join(root,'node_modules','pdfjs-dist');
const version=JSON.parse(fs.readFileSync(path.join(vendor,'package.json'),'utf8')).version;
if(version!=='6.5.438') throw new Error('Expected pdfjs-dist 6.5.438');
export const pdfVersion=version;
export function resources(){
  const out=Object.create(null);
  for(const dir of ['cmaps','standard_fonts']) {
    for(const name of fs.readdirSync(path.join(vendor,dir))) {
      if(!/\.(bcmap|pfb|ttf|otf)$/i.test(name)) continue;
      out[name]=fs.readFileSync(path.join(vendor,dir,name)).toString('base64');
    }
  }
  return out;
}
export function notices(){
  const texts=['LICENSE','cmaps/LICENSE','standard_fonts/LICENSE_FOXIT','standard_fonts/LICENSE_LIBERATION']
    .map(name=>'pdfjs-dist/'+name+'\n\n'+fs.readFileSync(path.join(vendor,name),'utf8'));
  for(const [name,file] of [['@zip.js/zip.js','LICENSE'],['sax','LICENSE.md']]){
    const manifest=fileURLToPath(import.meta.resolve(name+'/package.json'));
    const {version}=JSON.parse(fs.readFileSync(manifest,'utf8'));
    texts.push(name+' '+version+'\n\n'+fs.readFileSync(path.join(path.dirname(manifest),file),'utf8'));
  }
  return texts.join('\n\n');
}
