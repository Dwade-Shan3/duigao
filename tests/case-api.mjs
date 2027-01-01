import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {compareDocs, sanitized} from '../src/check.mjs';
import {resolveCli} from '../scripts/cli-options.mjs';

export const fixtures=JSON.parse(readFileSync(new URL('./fixtures/baseline.json',import.meta.url),'utf8'));
export const api={compareDocs,sanitized,resolveCli};
for(const source of ['page-range','fix-summary']){
  vm.runInNewContext(readFileSync(new URL('../src/'+source+'.js',import.meta.url),'utf8'),api);
}
const cli=fileURLToPath(new URL('../scripts/cli.mjs',import.meta.url));
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
export function assertCli(args,action){
  // Only called for help, version and invalid invocations. No shell, no real inputs.
  const r=spawnSync(process.execPath,[cli,...args],{
    cwd:fileURLToPath(new URL('.',import.meta.url)),encoding:'utf8',timeout:10000
  });
  assert.ifError(r.error);
  assert.equal(r.status,action==='invalid'?2:0);
  assert.equal(r.stderr,'');
  if(action==='version')assert.equal(r.stdout,version+'\n');
  else{
    assert.match(r.stdout,/--version/u);
    assert.match(r.stdout,/--revision/u);
    assert.doesNotMatch(r.stdout,/--unknown|[A-Z]:[\\/]|\/home\/|\/Users\//u);
  }
}
