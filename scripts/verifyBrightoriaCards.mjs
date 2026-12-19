import assert from'node:assert/strict';import{readFileSync,existsSync,readdirSync}from'node:fs';import{createHash}from'node:crypto';import{parseSync}from'rolldown/utils';
const root='public/games/brightoria/';const entries=JSON.parse(readFileSync('docs/BRIGHTORIA_CARD_IMPORTS.json'));assert.equal(entries.length,13);assert.equal(entries.filter(e=>e.family==='cards-3d').length,9,'nine active 3D card games');assert.equal(entries.filter(e=>e.family==='cards-v5').length,4,'four archived legacy 2D files retained for old links');
for(const e of entries){const html=readFileSync(root+e.family+'/'+e.file,'utf8');assert(html.length<100000);
 for(const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){if(script[1].includes('src=')){const src=script[1].match(/src="([^"]+)"/)[1];assert(existsSync('public'+src));}else assert.deepEqual(parseSync(e.file,script[2]).errors,[],e.file+' syntax');}
 assert(!html.includes('data:font/woff2;base64'));assert(!html.includes('window.__memClick ='));assert(!html.includes('window.__duelPickCorrect ='));assert(!html.includes('window.__rainSeek ='));assert(!html.includes('window.__bk3dHitTarget ='));
 if(e.family==='cards-3d'){
  assert(html.includes('Cahaya Tahfidz'));assert(html.includes('data-card-family="'+e.family+'"'));assert(html.includes("':profile:'+profile"));assert(html.includes('document.hidden'));assert(!html.includes('solve: function () { return ctrl'));
  assert(html.includes('var interval=1000/30;'));assert(html.includes('renderer.shadowMap.enabled = !window.__cahayaCards.mobile'));assert(html.includes('window.__cahayaCardPerformance'));assert(!html.includes('window.__ctrl ='));assert(!html.includes("'BRI'")); assert(!html.includes('\\u1F512'));assert(html.includes('loop._next=0'));assert(html.includes('frameMs+interval-'));assert(html.includes("webglcontextrestored"));assert(html.includes('if(!frameId)frameId=requestAnimationFrame(loop)'));assert(html.includes('api.setHearts(5, 5)'));
 }
 // cards-v5 are archived legacy duplicates hidden from UI; verify only archive integrity and syntax.
 if(e.family==='cards-v5'){assert(html.includes('data-card-family="'+e.family+'"'));assert(html.includes('viewport-fit=cover'));}
 console.log('PASS',e.family,e.file);
}
for(const f of readdirSync(root+'shared')){const buf=readFileSync(root+'shared/'+f);assert.equal(createHash('sha256').update(buf).digest('hex').slice(0,20),f.split('.')[0],'Shared asset content hash');}
