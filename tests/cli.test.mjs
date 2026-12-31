import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {checkFiles} from '../scripts/local.mjs';
import {sanitized} from '../src/check.mjs';
import {root} from '../scripts/vendor.mjs';
import path from 'node:path';

const sample=n=>path.join(root,'examples',n);
const args=[sample('original.pdf'),sample('anonymous.pdf'),sample('rules.json')];
function invoke(items){
  return spawnSync(process.execPath,[path.join(root,'scripts/cli.mjs'),...items],{cwd:root,encoding:'utf8'});
}
test('fictional first and corrected drafts use the exact same settings',async()=>{
  const r=await checkFiles(...args);
  const s=sanitized(r);
  assert.deepEqual(s.byKind,{identity:1,author:1,change:2});
  const c=r.issues.find(i=>i.op==='replace');
  assert.deepEqual([c.normal_page,c.blind_page,c.old,c.new],[2,3,'94.8%','84.8%']);
  assert.equal(r.issues.find(i=>i.op==='delete').old,'两次观察之间保留五分钟间隔。');
  assert.equal(sanitized(await checkFiles(args[0],sample('revised.pdf'),args[2])).items,0);
});
test('CLI codes 0, 1 and 2 are distinct, outputs contain no paper text',()=>{
  const one=invoke(args);assert.equal(one.status,1);assert.equal(JSON.parse(one.stdout).items,4);
  assert.ok(!/94\.8|江溪禾|许云舟|校园步道|anonymous\.pdf|original\.pdf/.test(one.stdout));
  const zero=invoke([args[0],sample('revised.pdf'),args[2]]);assert.equal(zero.status,0);
  const fail=invoke([args[0],args[2],args[2]]);assert.equal(fail.status,2);assert.ok(!fail.stderr.includes(args[2]));
  const gap=invoke(args.slice(0,2));assert.equal(gap.status,2);
  assert.ok(JSON.parse(gap.stdout).entries.some(e=>e.detail==='no_terms'&&e.incomplete));
});
