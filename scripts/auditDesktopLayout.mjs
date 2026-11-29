import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true });
const context = await browser.newContext({ viewport:{width:1366,height:900}, deviceScaleFactor:1 });
const page = await context.newPage();
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const rows=[];
try {
 await page.goto('https://cahayatahfidz.brightacademy.sch.id/#/beranda');
 await page.locator('[data-puzzle-entry]').waitFor({timeout:30000});
 for(const [width,height] of [[320,640],[393,760],[740,360],[1366,900],[1920,1080]]) {
  await page.setViewportSize({width,height});
  for(const route of ['tahfiz/hafalan','tahfiz/ziadah_config','alquran/tafsir']) {
   await page.evaluate(route=>{location.hash='#/'+route},route);
   await page.waitForTimeout(400);
   await page.waitForFunction(()=>{const main=document.querySelector('main');return main&&main.innerText.length>80&&!main.innerText.includes('Menyiapkan halaman')},null,{timeout:20000});
   const state=await page.evaluate(()=>{
    const shell=document.querySelector('#root>div>div'),r=shell.getBoundingClientRect();
    const n=document.querySelector('[data-desktop-navigation]');
    return {width:innerWidth,height:innerHeight,shell:r.toJSON(),overflow:document.documentElement.scrollWidth>innerWidth+1,error:!!document.querySelector('[data-route-load-error]'),
     navigation:innerWidth>=1280?[...n.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.innerText,visible:r.left>=0&&r.right<=innerWidth,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}):[]};
   });
   if(state.overflow||state.error||state.shell.left<0||state.shell.right>width+1||Math.abs(state.shell.height-height)>2||state.navigation.some(b=>!b.visible||!b.hit))throw Error(JSON.stringify({route,state}));
   rows.push({route,...state});
   if(width===1366&&route==='alquran/tafsir') await page.screenshot({path:'artifacts/android/desktop-chrome-navigation.png'});
  }
 }
 await page.setViewportSize({width:1366,height:900});
 await page.evaluate(()=>location.hash='#/beranda');await page.locator('[data-puzzle-entry]').waitFor();await page.locator('[data-puzzle-entry]').click();
 await page.locator('[data-puzzle-active=true]').waitFor();await page.screenshot({path:'artifacts/android/puzzle-desktop-reading-width.png'});
 const panel=await page.locator('[aria-label="Susun Ayat Al-Qur’an"]>div').boundingBox();
 if(panel.width>897)throw Error('Desktop Quran paper exceeds comfortable reading width');
 if(errors.length)throw Error(JSON.stringify(errors));
 writeFileSync('artifacts/android/desktop-layout-audit.json',JSON.stringify({rows,errors,puzzlePanel:panel},null,2));console.log(`PASS real Chrome: ${rows.length} route/viewport cases, five desktop tabs accessible, puzzle panel ${panel.width}px`);
} finally { await browser.close(); }
