import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const base='http://127.0.0.1:5175/tools/ui-audit/index.html';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
const words=JSON.parse(execFileSync('node_modules/.bin/tsx',['-e',"import{readFileSync}from'node:fs';import{sanitizeWords}from'./src/data/quranData';const a=JSON.parse(readFileSync('public/data/quran.json','utf8'))['114'][0];console.log(JSON.stringify(sanitizeWords(a.words,a.arabicText||a.teksArab).map(w=>w.arabic)))"],{encoding:'utf8'}));
try {
 for(const [account,count] of [['guest',4],['free',23],['foreign',23],['pro',114]]) {
  const context=await browser.newContext({viewport:{width:393,height:760}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}?account=${account}`);await page.locator('[data-puzzle-active=true]').waitFor();
  await page.getByRole('button',{name:'Pilihan permainan',exact:true}).click();
  const select=page.getByLabel('Surah permainan',{exact:true});
  assert.equal(await select.locator('option').count(),count,account);
  assert.equal(await page.locator('[aria-label="Pilihan Susun Ayat"] input[type=checkbox]').count(),0);
  const options=await select.locator('option').evaluateAll(elements=>elements.map(e=>Number(e.value)));
  if(account!=='pro') assert(!options.includes(78));
  await page.getByRole('button',{name:'Tutup pilihan',exact:true}).click();
  const ayahs=await page.locator('[data-ayah-number]').evaluateAll(elements=>elements.map(e=>Number(e.dataset.ayahNumber)));
  assert.deepEqual(ayahs,[...ayahs].sort((a,b)=>a-b));
  if(account==='free') {
   for(const word of words) await page.locator('[aria-label="Pilihan kata"] button').filter({hasText:word}).filter({visible:true}).getByText(word,{exact:true}).click();
   const toast=page.locator('[data-puzzle-celebration]');await toast.waitFor();
   assert((await toast.innerText()).includes('+5 XP santri'));
   const motion=await toast.locator('.puzzle-reward-enter').evaluate(e=>({animation:getComputedStyle(e).animationName,pointer:getComputedStyle(e.parentElement).pointerEvents}));
   assert.equal(motion.animation,'puzzle-reward-enter');assert.equal(motion.pointer,'none');
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.puzzle-reward-enter')).opacity)>.95);
   await page.screenshot({path:'artifacts/android/puzzle-xp-animation.png'});
   await page.waitForTimeout(2800);assert.equal(await toast.count(),0);
   await page.getByRole('button',{name:'Ayat berikutnya →',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-puzzle-active=true]')?.dataset.ayahNumber==='2');
   results.push({account,options:count,oldProCache:true,animation:motion,nextAyah:2,ayahOrder:'canonical'});
  } else {
   if(account==='pro') {
    await page.evaluate(()=>window.dispatchEvent(new Event('qa-tier-free')));
    await page.waitForFunction(()=>document.querySelector('[aria-label="Susun Ayat Al-Qur’an"] h2')?.innerText.includes('An-Nas'));
    await page.getByRole('button',{name:'Pilihan permainan',exact:true}).click();
    assert.equal(await page.getByLabel('Surah permainan',{exact:true}).locator('option').count(),23);
   }
   results.push({account,options:count,oldProCache:true,ayahOrder:'canonical',liveDowngrade:account==='pro'});
  }
  assert.deepEqual(errors,[]);await context.close();
 }
 const dashboard=[];
 for(const account of ['guest','free']) {
  const context=await browser.newContext({viewport:{width:393,height:760}});const page=await context.newPage();
  await page.goto(`${base}?account=${account}&view=dashboard`);await page.locator('[data-puzzle-entry]').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const row=await page.evaluate(()=>({primary:[...document.querySelectorAll('[aria-label="Mulai belajar"] button')].map(e=>e.getBoundingClientRect().toJSON()),welcome:document.querySelector('[data-login-welcome]')?.getBoundingClientRect().toJSON(),promo:document.querySelector('[data-pro-details]')?{open:document.querySelector('[data-pro-details]').open,height:document.querySelector('[data-pro-details]').getBoundingClientRect().height}:null,overflow:document.documentElement.scrollWidth>innerWidth+1}));
  assert(!row.overflow);if(account==='free'){assert(row.welcome.height<150);assert(!row.promo.open);assert(row.promo.height<90)}
  await page.screenshot({path:`artifacts/android/dashboard-${account}-density.png`});dashboard.push({account,...row});await context.close();
 }
 for(let i=0;i<3;i++){assert.equal(dashboard[0].primary[i].height,dashboard[1].primary[i].height);assert.equal(dashboard[0].primary[i].y,dashboard[1].primary[i].y)}
 // Reduced motion retains the visible reward but removes transforms/sparks.
 const reduced=await browser.newContext({viewport:{width:393,height:760},reducedMotion:'reduce'});const page=await reduced.newPage();
 await page.goto(`${base}?account=free`);await page.locator('[data-puzzle-active=true]').waitFor();
 for(const word of words) await page.locator('[aria-label="Pilihan kata"] button').getByText(word,{exact:true}).click();
 await page.locator('[data-puzzle-celebration]').waitFor();
 assert.equal(await page.locator('.puzzle-reward-enter').evaluate(e=>getComputedStyle(e).animationName),'none');
 await reduced.close();
 const capped=await browser.newContext({viewport:{width:393,height:760}});const cappedPage=await capped.newPage();
 await cappedPage.goto(`${base}?account=free&cap=1`);await cappedPage.locator('[data-puzzle-active=true]').waitFor();
 for(const word of words)await cappedPage.locator('[aria-label="Pilihan kata"] button').getByText(word,{exact:true}).click();
 await cappedPage.locator('[data-puzzle-celebration]').waitFor();const cappedText=await cappedPage.locator('[data-puzzle-celebration]').innerText();
 assert(cappedText.includes('Latihan tercatat'));assert(!cappedText.includes('+5 XP santri')&&!cappedText.includes('+0 XP'));
 await capped.close();
 writeFileSync('artifacts/android/puzzle-access-dashboard-audit.json' ,JSON.stringify({results,dashboard,reducedMotion:true,dailyCapRewardAccurate:true},null,2));console.log('PASS: stale/foreign Pro caches, guest/Free/Pro gates, canonical ayah order, automatic card shuffle UI, reward animation/expiry, reduced motion, equal dashboard action cards and compact Free welcome/promo.');
} finally {await browser.close();}
