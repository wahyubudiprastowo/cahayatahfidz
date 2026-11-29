import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,existsSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=mkdtempSync(join(tmpdir(),'cahaya-asset-ci-'));
try{
 mkdirSync(join(root,'scripts'),{recursive:true});mkdirSync(join(root,'node_modules/vite/bin'),{recursive:true});
 copyFileSync(resolve('scripts/buildWithAssetHistory.mjs'),join(root,'scripts/buildWithAssetHistory.mjs'));
 writeFileSync(join(root,'scripts/stampServiceWorker.mjs'),'');
 writeFileSync(join(root,'node_modules/vite/bin/vite.js'),`const f=require('node:fs');const n=Number(f.readFileSync('build-number','utf8'));f.rmSync('dist',{recursive:true,force:true});f.mkdirSync('dist/assets',{recursive:true});f.writeFileSync('dist/index.html','<script src="/assets/entry-'+n+'.js"></script>');f.writeFileSync('dist/assets/entry-'+n+'.js','build '+n);`);
 for(let n=1;n<=5;n++){
  // A fresh checkout has only the restored archive, never the previous dist.
  rmSync(join(root,'dist'),{recursive:true,force:true});writeFileSync(join(root,'build-number'),String(n));
  execFileSync(process.execPath,['scripts/buildWithAssetHistory.mjs'],{cwd:root});
  assert.deepEqual(JSON.parse(readFileSync(join(root,'dist/.cahaya-current-assets.json'),'utf8')),[`assets/entry-${n}.js`]);
  for(let p=Math.max(1,n-3);p<n;p++)assert.ok(existsSync(join(root,`dist/assets/entry-${p}.js`)),`previous build ${p} missing after fresh CI build ${n}`);
 }
 assert.equal(existsSync(join(root,'dist/assets/entry-1.js')),false);
 assert.equal(readdirSync(join(root,'.cache/cahaya-asset-history')).length,4);
 console.log('Asset archive: fresh CI, previous three chunks, current-only manifest and pruning passed.');
}finally{rmSync(root,{recursive:true,force:true});}
