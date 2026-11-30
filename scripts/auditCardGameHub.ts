/** Local UI integration: real gallery buttons, profile URL and iframe disposal. */
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {IMPORTED_CARD_GAMES, IMPORTED_CARD_GAME_REVISION, cardGamePath} from '../src/data/importedCardGames';
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page = await browser.newPage({viewport:{width:392,height:726},isMobile:true,hasTouch:true});
 const errors:string[]=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?view=gamehub&account=free');
 await page.getByText('Dunia Kartu Hijaiyah 3D · 9 permainan',{exact:false}).waitFor();
 const groups=page.locator('details').filter({has:page.locator('summary').filter({hasText:/Dunia Kartu Hijaiyah|Tantangan Kartu Hijaiyah/})});
 await groups.nth(1).waitFor({state:'attached'});
 assert.equal(await groups.count(),2);
 for(const g of await groups.all()) assert.equal(await g.getAttribute('open'),null);
 assert.equal(await page.locator('iframe').count(),0);
 await groups.first().locator('summary').click();
 const next=page.getByRole('button',{name:'Lanjut belajar: Karpet Kartu Lumi',exact:false});await next.click();
 const firstFrame=page.locator('iframe');await firstFrame.waitFor();
 const firstSource=new URL((await firstFrame.getAttribute('src'))!,'http://127.0.0.1:5175');
 assert(firstSource.pathname.endsWith('/bri-kartu-terbang.html'));
 const testChild=firstSource.searchParams.get('profile')!;
 await page.evaluate(child=>localStorage.setItem(`cahaya:cards:cards-3d:bk3d:terbang:profile:${encodeURIComponent(child)}`,JSON.stringify({stars:[3,3,3],best:[30,30,30]})),testChild);
 await page.getByRole('button',{name:'Kembali ke arena',exact:true}).click();
 await groups.first().locator('summary').click();
 await page.getByRole('button',{name:'Lanjut belajar: Kartu Fantasi Lumi',exact:false}).waitFor();
 assert((await page.getByRole('region',{name:'Jenjang belajar kartu'}).innerText()).includes('Misi hari ini selesai'));
 await groups.first().locator('summary').click();
 console.log('PASS curriculum launch, real child storage mapping, daily completion and next lesson');

 for(const game of IMPORTED_CARD_GAMES){
  const group=page.locator('details').filter({has:page.getByRole('button',{name:`Buka ${game.title}`,exact:true,includeHidden:true})});
  await group.locator('summary').click();
  await page.getByRole('button',{name:`Buka ${game.title}`,exact:true}).click();
  const iframe=page.locator('iframe'); await iframe.waitFor();
  const source=new URL((await iframe.getAttribute('src'))!,'http://127.0.0.1:5175');
  assert.equal(source.pathname,cardGamePath(game));assert.equal(source.searchParams.get('v'),IMPORTED_CARD_GAME_REVISION);assert(source.searchParams.get('profile'));
  const frame=await iframe.elementHandle();await (await frame!.contentFrame())!.waitForFunction(()=>(window as Window & {__gameReady?:boolean}).__gameReady===true,{},{timeout:25000});
  for(const width of [320,392]){await page.setViewportSize({width,height:726});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);const bounds=await iframe.boundingBox();assert(bounds && bounds.x>=0 && bounds.width<=width+1);}
  await page.getByRole('button',{name:'Kembali ke arena',exact:true}).click();
  assert.equal(await page.locator('iframe').count(),0);
  console.log('PASS gallery launch/return',game.id);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
