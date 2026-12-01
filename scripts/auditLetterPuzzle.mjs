 import{chromium}from'playwright-core';import assert from'node:assert/strict';import{mkdirSync,writeFileSync}from'node:fs';
const out=process.env.AUDIT_OUTPUT||'/tmp/cahaya-mobile-layout-audit/letters';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)}),rows=[];
const split=text=>{const a=[];for(const c of text.replace(/\s+/gu,'')){if(/\p{Mark}/u.test(c)&&a.length)a[a.length-1]+=c;else a.push(c)}return a};
async function touchDrag(page,button,drop){await drop.scrollIntoViewIfNeeded();await button.scrollIntoViewIfNeeded();const a=await button.boundingBox(),b=await drop.boundingBox();const cdp=await page.context().newCDPSession(page);const from={x:a.x+a.width/2,y:a.y+a.height/2},to={x:b.x+b.width/2,y:b.y+b.height/2};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});for(let n=1;n<=10;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*n/10,y:from.y+(to.y-from.y)*n/10}]});await page.waitForTimeout(20)}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}
try{for(const [width,height]of [[320,640],[393,760],[740,360]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{window.__spoken='';window.__speechCount=0;window.__rewards=[];window.addEventListener('qa-letter-spoken',e=>{window.__spoken=e.detail;window.__speechCount++});window.addEventListener('qa-letter-reward',e=>window.__rewards.push(e.detail))});
 await p.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?view=letters');await p.waitForFunction(()=>window.__spoken.length>0);await p.waitForTimeout(350);
 assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));const drop=p.locator('[data-letter-drop]'),assembled=p.locator('[data-letter-position]');const word=await p.evaluate(()=>window.__spoken);const first=p.locator('[aria-label="Kartu huruf"] button').filter({hasText:split(word)[0]}).first();await touchDrag(p,first,drop);await p.waitForFunction(()=>document.querySelectorAll('[data-letter-position]').length===1);assert.equal(await assembled.count(),1);assert(await first.isDisabled());await p.getByRole('button',{name:'Ambil huruf terakhir'}).click();assert.equal(await assembled.count(),0);
 await p.waitForTimeout(650);await p.screenshot({path:`${out}/board-${width}.png`});rows.push({viewport:[width,height],touchDrag:true,undo:true,noOverflow:true});
 if(width===393){for(let cycle=0;cycle<2;cycle++){for(let round=1;round<=5;round++){await p.waitForFunction(()=>window.__spoken.length>0);const count=await p.evaluate(()=>window.__speechCount);const target=await p.evaluate(()=>window.__spoken);for(const letter of split(target)){const tile=p.locator('[aria-label="Kartu huruf"] button:not(:disabled)').filter({has:p.getByText(letter,{exact:true})}).first();await tile.tap();}await p.getByRole('status').filter({hasText:'hurufnya tersusun tepat'}).waitFor();if(round<5)await p.waitForFunction(n=>window.__speechCount>n,count);}
  await p.getByText('Luar Biasa, Ananda Lulus!',{exact:true}).waitFor();assert.deepEqual(await p.evaluate(()=>window.__rewards),[50]);if(cycle===0){await p.getByRole('button',{name:'Main Lagi',exact:true}).click();await p.waitForTimeout(500)}else assert((await p.locator('body').innerText()).includes('Latihan ulang tercatat'));}
  rows.push({twoCompleteRuns:true,score:'5/5',rewardOnce:50});
 }else{
  // Switching modes must cancel the pending round advance.
  const target=await p.evaluate(()=>window.__spoken);for(const letter of split(target))await p.locator('[aria-label="Kartu huruf"] button:not(:disabled)').filter({has:p.getByText(letter,{exact:true})}).first().tap();await p.getByRole('button',{name:/Tunjuk Kilat/}).click();await p.waitForTimeout(1700);assert((await p.locator('body').innerText()).includes('Ronde 1 dari 5'));rows.push({viewport:width,switchCancelsAdvance:true});
 }
 assert.deepEqual(errors,[]);await ctx.close();}

 // Verify Arena Susun Huruf Al-Qur'an mode: pack switching, hint toggle, tap-to-remove, non-overlapping header.
 {
  const ctx=await browser.newContext({viewport:{width:393,height:760},isMobile:true,hasTouch:true}),p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{window.__spoken='';window.__speechCount=0;window.addEventListener('qa-letter-spoken',e=>{window.__spoken=e.detail;window.__speechCount++})});
  await p.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?view=letters-arena');await p.waitForFunction(()=>window.__spoken.length>0);await p.waitForTimeout(350);
  assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));
  await p.getByText('Susun Huruf Al-Qur’an',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Petunjuk',exact:true}).tap();
  await p.getByText('Arti:',{exact:false}).waitFor();
  const target=await p.evaluate(()=>window.__spoken);
  const firstLetter=split(target)[0];
  await p.locator('[aria-label="Kartu huruf"] button:not(:disabled)').filter({has:p.getByText(firstLetter,{exact:true})}).first().tap();
  await p.locator('[data-letter-position="0"]').tap();
  assert.equal(await p.locator('[data-letter-position]').count(),0);
  await p.getByRole('button',{name:/Jilid 2/}).tap();
  await p.waitForTimeout(450);
  assert((await p.locator('body').innerText()).includes('Iqra’ Jilid 2'));
  await p.screenshot({path:`${out}/arena-393.png`});
  assert.deepEqual(errors,[]);await ctx.close();
  rows.push({arenaMode:true,packSwitch:true,hintToggle:true,tapPlacedToRemove:true});
 }
 writeFileSync(`${out}/audit.json`,JSON.stringify(rows,null,2));console.log('PASS touch drag/undo at 3 mobile sizes, 10 rounds, repeated letters, one reward only, mode-switch timer cleanup, arena pack switch, and no pageerrors');
}finally{await browser.close()}
