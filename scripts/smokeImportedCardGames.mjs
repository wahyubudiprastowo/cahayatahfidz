/** Read-only deployed export smoke: real assets/CSP, no answer injection. */
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const revision=JSON.parse(readFileSync('src/data/importedCardRelease.json')).revision;
const base=process.env.AUDIT_BASE_URL||'http://127.0.0.1:8793';
const entries=JSON.parse(readFileSync('docs/BRIGHTORIA_CARD_IMPORTS.json'));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const context=await browser.newContext({viewport:{width:392,height:726},isMobile:true,hasTouch:true});
 for(const game of entries){
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.__cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.__cspErrors.push(e.violatedDirective+':'+e.blockedURI));});
  const response=await page.goto(`${base}/games/brightoria/${game.family}/${game.file}?v=${revision}&profile=smoke-browser`,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  assert.match(response.headers()['cache-control'],/max-age=300/);
  await page.waitForFunction(()=>window.__gameReady===true,{},{timeout:30000});
  if(game.family==='cards-3d'){
   await page.getByRole('button',{name:'Mulai',exact:false}).first().tap();await page.locator('.lvl-card').first().tap();
   assert.equal(await page.evaluate(()=>__api.phase()),'playing');
   const before=await page.evaluate(()=>__cahayaCardPerformance());await page.waitForTimeout(400);
   const after=await page.evaluate(()=>__cahayaCardPerformance());assert(after.frames>before.frames);assert.equal(after.pixelRatio,1);assert.equal(after.contextLost,false);
  }
  const csp=await page.evaluate(()=>window.__cspErrors);
  // Cloudflare injects optional analytics outside our asset build; keep it blocked.
  const gameCsp=csp.filter(e=>!/^script-src-elem:https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/|$)/.test(e));
  if(csp.length>gameCsp.length)console.log('INFO optional injected Cloudflare analytics blocked by CSP');
  assert.deepEqual(gameCsp,[]);assert.deepEqual(errors,[]);
  console.log('PASS deployed assets/CSP/boot',game.family,game.file);await page.close();
 }
 await context.close();
}finally{await browser.close()}
