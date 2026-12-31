import {sanitized} from '../src/check.mjs';
import {checkFiles} from './local.mjs';

const args=process.argv.slice(2);
const revision=args[0]==='--revision';
if(revision)args.shift();
if(args.includes('--help')||![2,3].includes(args.length)||args.some(a=>a.startsWith('--'))){
  console.log('node scripts/cli.mjs [--revision] A.pdf B.pdf [rules.json]\n'+
    'Default: anonymous review. --revision: text and required terms only.\n'+
    '0 no review items, 1 review items, 2 invalid or incomplete check');
  process.exitCode=args.includes('--help')?0:2;
}else {
  try{
    const result=sanitized(await checkFiles(args[0],args[1],args[2],revision?'revision':null));
    process.stdout.write(JSON.stringify(result,null,2)+'\n');
    process.exitCode=result.gaps?2:result.items?1:0;
  }catch{
    process.stderr.write('Unable to complete the local check. Verify PDF inputs, page limits, review mode and JSON rules.\n');
    process.exitCode=2;
  }
}
