import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try {
 for (const width of [320,392,740]) {
  const context=await browser.newContext({viewport:{width,height:width===740?360:740}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.__qaSocketCount=0;
   const NativeWebSocket=window.WebSocket;
   class FailedDuelSocket {
    static OPEN=1;static CONNECTING=0;
    readyState=0;
    constructor(url,protocols){if(!url.includes('/ws/duel'))return new NativeWebSocket(url,protocols);window.__qaSocketCount++;setTimeout(()=>{this.readyState=1;this.onopen?.()},50)}
    send(){setTimeout(()=>{this.onmessage?.({data:JSON.stringify({type:'ERROR',payload:{error:'QA session expired'}})});this.close(1000)},50)}
    close(code){this.readyState=3;this.onclose?.({code})}
   }
   window.WebSocket=FailedDuelSocket;
  });
  await page.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?account=guest&view=duel');
  const start=page.getByRole('button',{name:'Mulai Tanding Kilat!'});
  await start.waitFor();await page.waitForTimeout(250);
  for(let attempt=0;attempt<2;attempt++){
   await start.click();await page.waitForTimeout(250);
   await start.waitFor();assert.equal(await start.isEnabled(),true,'Failed connection must release matchmaking control');
   assert(await page.locator('main').innerText().then(t=>/terputus|belum|kembali|Masuk/.test(t)));
  }
  assert(await page.evaluate(()=>window.__qaSocketCount)>=3,'Retry must create a new duel connection');
  await page.getByRole('button',{name:'🏆 Peringkat',exact:true}).click();
  assert(await page.locator('main').innerText().then(t=>t.includes('Belum ada posisi')&&t.includes('Masuk untuk melihat')));
  assert(!await page.locator('main').innerText().then(t=>t.includes('Reset dalam')||t.includes('+100 Bintang')));
  const geometry=await page.locator('main').evaluate(m=>({overflow:document.documentElement.scrollWidth>innerWidth+1||m.scrollWidth>m.clientWidth+1,small:[...m.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.height&&(r.width<44||r.height<44)}).map(b=>b.textContent)}));
  assert.equal(geometry.overflow,false);assert.deepEqual(geometry.small,[]);assert.deepEqual(errors,[]);
  results.push({width,retries:2,noStuckSearch:true,truthfulEmptyRank:true,touchTargets:true,errors});
  await context.close();
 }
 writeFileSync('/tmp/cahaya-duel-recovery.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
} finally {await browser.close()}
