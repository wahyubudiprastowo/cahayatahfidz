import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const output='/tmp/cahaya-puzzle-drag';mkdirSync(output,{recursive:true});
const words=JSON.parse(execFileSync('node_modules/.bin/tsx',['-e',"import{readFileSync}from'node:fs';import{sanitizeWords}from'./src/data/quranData';const a=JSON.parse(readFileSync('public/data/quran.json','utf8'))['114'][0];console.log(JSON.stringify(sanitizeWords(a.words,a.arabicText||a.teksArab).map(w=>w.arabic)))"],{encoding:'utf8'}));
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),headless:true});const results=[];
try {
 for(const [width,height,touch] of [[320,568,true],[392,726,true],[740,360,true],[1280,800,false]]) {
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?account=guest');await page.locator('[data-puzzle-active=true]').waitFor();
  await page.getByRole('button',{name:'Pilihan permainan',exact:true}).click();await page.getByLabel('Surah permainan',{exact:true}).selectOption('114');await page.getByRole('button',{name:'Tutup pilihan',exact:true}).click();
  await page.locator('[aria-label="Pilihan kata"] button').filter({hasText:words[0]}).waitFor();
  const cdp=await context.newCDPSession(page);
  const heart=()=>page.locator('[aria-label^="Kesempatan:"]').getAttribute('aria-label').then(s=>Number(s.match(/\d+/)[0]));
  const filled=()=>page.locator('[data-puzzle-active=true] [data-filled=true]').count();
  const choice=word=>page.locator('[aria-label="Pilihan kata"] button').getByText(word,{exact:true});
  const center=async locator=>{const b=await locator.boundingBox();assert(b);return{x:b.x+b.width/2,y:b.y+b.height/2}};
  async function start(word){const p=await center(choice(word));if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:0}]});else{await page.mouse.move(p.x,p.y);await page.mouse.down()}return p}
  async function move(from,to){for(let i=1;i<=10;i++){const p={x:from.x+(to.x-from.x)*i/10,y:from.y+(to.y-from.y)*i/10};if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,id:0}]});else await page.mouse.move(p.x,p.y)}}
  const end=()=>touch?cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):page.mouse.up();
  async function drag(word,to){const from=await start(word);await move(from,to);await page.waitForTimeout(50);assert.equal(await page.locator('.puzzle-drag-ghost').count(),1);await end();await page.waitForTimeout(200);assert.equal(await page.locator('.puzzle-drag-ghost').count(),0)}
  let target=await center(page.locator('[data-puzzle-drop-target=true]'));
  const from=await start(words[0]);await move(from,target);await page.waitForTimeout(80);assert.equal(await page.locator('[data-drag-over=true]').count(),1);
  await page.screenshot({path:`${output}/${width}-lift.png`});await end();await page.waitForTimeout(150);assert.equal(await filled(),1);assert.equal(await heart(),5);
  // Dropping away from the target only returns a card; it cannot click Close or consume a heart.
  await drag(words[1],{x:24,y:24});assert.equal(await filled(),1);assert.equal(await heart(),5);assert.equal(await page.locator('[aria-label="Susun Ayat Al-Qur’an"]').count(),1);
  const wrong=await page.locator('[aria-label="Pilihan kata"] button').evaluateAll((buttons,correct)=>buttons.find(b=>b.textContent.trim()!==correct).textContent.trim(),words[1]);
  target=await center(page.locator('[data-puzzle-drop-target=true]'));await drag(wrong,target);assert.equal(await heart(),4,'Wrong drop costs exactly one heart');assert.equal(await filled(),1);
  if(touch){const p=await start(words[1]);await move(p,{x:p.x,y:p.y-30});await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForTimeout(220);assert.equal(await page.locator('.puzzle-drag-ghost').count(),0);assert.equal(await heart(),4)}
  // Keyboard/tap and drag share one validation/reward path.
  for(const word of words.slice(1)){await choice(word).waitFor();await choice(word).click()}
  await page.locator('[data-puzzle-success]').waitFor();assert.equal(await heart(),4);assert(await page.locator('[data-puzzle-success]').innerText().then(t=>t.includes('+5 XP')));
  await page.screenshot({path:`${output}/${width}-success.png`});assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  results.push({width,height,touch,correctDrop:true,wrongDropOneHeart:true,outsideReturns:true,pointerCancel:touch,tapAndRewards:true,errors});await context.close();
 }
 // A layout/settings change cancels the active lift and must not commit a stale card.
 const context=await browser.newContext({viewport:{width:392,height:726}});const page=await context.newPage();
 await page.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?account=guest');await page.locator('[data-puzzle-active=true]').waitFor();
 const first=page.locator('[data-puzzle-choice]').first();const box=await first.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y-25);
 assert.equal(await page.locator('.puzzle-drag-ghost').count(),1);await page.getByRole('button',{name:'Pilihan permainan',exact:true}).evaluate(b=>b.click());assert.equal(await page.locator('.puzzle-drag-ghost').count(),0);await page.mouse.up();
 await page.getByRole('button',{name:'Tutup pilihan',exact:true}).click();assert.equal(await page.locator('[data-filled=true]').count(),0);
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('[aria-label="Pilihan kata"] button').getByText(words[0],{exact:true}).focus();await page.keyboard.press('Enter');await page.waitForTimeout(100);
 assert.equal(await page.locator('[data-filled=true]').count(),1);
 const animation=await page.locator('.puzzle-word-placed').evaluateAll(elements=>elements.map(el=>getComputedStyle(el).animationName));assert(animation.every(name=>name==='none'));
 const nextCard=page.locator('[aria-label="Pilihan kata"] button').getByText(words[1],{exact:true});
 let r=await nextCard.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2,r.y-25);assert.equal(await page.locator('.puzzle-drag-ghost').count(),1);
 await page.setViewportSize({width:400,height:726});await page.waitForTimeout(100);assert.equal(await page.locator('.puzzle-drag-ghost').count(),0);await page.mouse.up();assert.equal(await page.locator('[data-filled=true]').count(),1);
 r=await nextCard.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2,r.y-25);assert.equal(await page.locator('.puzzle-drag-ghost').count(),1);
 await page.getByRole('button',{name:'Tutup Susun Ayat',exact:true}).evaluate(b=>b.click());assert.equal(await page.locator('.puzzle-drag-ghost').count(),0);await page.mouse.up();
 await context.close();
 writeFileSync(`${output}/results.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results));
} finally {await browser.close()}
