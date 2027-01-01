import {readFileSync} from 'node:fs';
import {resolveCli} from './cli-options.mjs';

const args=process.argv.slice(2);
const action=resolveCli(args);
if(action==='version'){
  const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  process.stdout.write(version+'\n');
}else if(action==='invalid'||action==='help'){
  console.log('node scripts/cli.mjs [--revision] A B [rules.json]\n'+
    'A and B can each be .pdf or .docx. Page ranges require two PDFs.\n'+
    'node scripts/cli.mjs --version\n'+
    'Default: anonymous review. --revision: text and required terms only.\n'+
    '0 no review items, 1 review items, 2 invalid or incomplete check');
  process.exitCode=action==='help'?0:2;
}else {
  try{
    const {sanitized}=await import('../src/check.mjs');
    const {checkFiles}=await import('./local.mjs');
    const revision=action==='revision';
    const files=revision?args.slice(1):args;
    const result=sanitized(await checkFiles(files[0],files[1],files[2],revision?'revision':null));
    process.stdout.write(JSON.stringify(result,null,2)+'\n');
    process.exitCode=result.gaps?2:result.items?1:0;
  }catch{
    process.stderr.write('Unable to complete the local check. Verify PDF / DOCX inputs, ranges, review mode and JSON rules.\n');
    process.exitCode=2;
  }
}
