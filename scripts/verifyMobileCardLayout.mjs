/** Reproduce competing dashboard actions with isolated guest/Free/Pro fixtures. */
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const out=process.env.AUDIT_OUTPUT||'/tmp/cahaya-mobile-layout-audit/cards';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
const rows=[];
try {
 for(const width of [320,360,393,740])for(const account of ['guest','free','pro']){
  const context=await browser.newContext({viewport:{width,height:width===740?360:760},isMobile:true,hasTouch:true});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:5175/tools/ui-audit/index.html?account=${account}&view=dashboard`);const card=page.locator('[data-smart-goal]');await card.waitFor();await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>{window.__layoutClicks=[];for(const name of ['qa-calendar-open','qa-goal-open'])window.addEventListener(name,()=>window.__layoutClicks.push(name))});
  const geometry=await card.evaluate(e=>{const h=e.querySelector('h3'),p=h.parentElement.parentElement.querySelector('p'),r=h.getBoundingClientRect(),desc=p.getBoundingClientRect();return {width:e.clientWidth,titleWidth:h.parentElement.parentElement.clientWidth,titleHeight:r.height,line:parseFloat(getComputedStyle(h).lineHeight),descriptionWidth:desc.width,overflow:document.documentElement.scrollWidth>innerWidth+1,buttons:[...e.querySelectorAll('button')].map(b=>{const a=b.getBoundingClientRect();return {label:b.textContent.trim(),width:a.width,height:a.height,top:a.top,titleBottom:r.bottom}})}});
  assert(!geometry.overflow);assert(geometry.titleWidth>=160,JSON.stringify({width,account,geometry}));assert(geometry.titleHeight<=geometry.line*3+.5);assert(geometry.descriptionWidth>=160);
  for(const b of geometry.buttons){assert(b.width>=44&&b.height>=44);if(width<640)assert(b.top>=b.titleBottom)}
  for(const name of ['Ganti target','Kalender'])await card.getByRole('button',{name,exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.__layoutClicks),['qa-goal-open','qa-calendar-open']);
  await card.screenshot({path:`${out}/goal-${account}-${width}.png`});assert.deepEqual(errors,[]);rows.push({account,viewport:width,...geometry,callbacks:true});await context.close();
 }
 writeFileSync(`${out}/regression.json`,JSON.stringify(rows,null,2));console.log(`PASS ${rows.length} dashboard layouts: readable title, separate mobile actions, >=44px buttons, callbacks and no overflow`);
}finally{await browser.close()}
