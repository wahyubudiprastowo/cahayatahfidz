import{chromium}from'playwright-core';import assert from'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 for(const width of [320,393,740])for(const signed of [false,true]){
  const p=await browser.newPage({viewport:{width,height:width===740?360:760}});let calls=0;
  await p.route('**/api/admin/me',async r=>{calls++;await r.fulfill({status:401,contentType:'application/json',body:'{"error":"Autentikasi Clerk diperlukan"}'})});
  await p.addInitScript(()=>{window.__signIns=0;window.__signOuts=0;window.addEventListener('qa-admin-sign-in',()=>window.__signIns++);window.addEventListener('qa-admin-sign-out',()=>window.__signOuts++)});
  await p.goto(`http://127.0.0.1:5175/tools/ui-audit/index.html?view=admin-gate&auth=${signed?'signed':'guest'}`);
  await p.getByText('Memverifikasi akses admin…',{exact:true}).waitFor();assert.equal(calls,0);
  assert(!(await p.locator('body').innerText()).includes('Akses admin ditolak'));
  await p.evaluate(()=>window.dispatchEvent(new Event('qa-admin-loaded')));
  if(signed){
   await p.getByText('Sesi login tidak diterima server.',{exact:false}).waitFor();assert.equal(calls,1);
   await p.getByRole('button',{name:'Ganti Akun',exact:true}).click();
   assert.equal(await p.evaluate(()=>window.__signOuts),1);
   assert.equal(await p.evaluate(()=>window.__signIns),1);
  }else{
   await p.getByRole('button',{name:'Masuk Admin',exact:true}).click();
   assert.equal(await p.evaluate(()=>window.__signIns),1);assert.equal(calls,0);
  }
  assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));await p.close();
 }
 // Verify unlocked AdminDashboard renders cleanly when /api/admin/me grants access.
 const adminPage=await browser.newPage({viewport:{width:393,height:760}});
 const errors=[];adminPage.on('pageerror',e=>errors.push(e.message));
 await adminPage.route('**/api/admin/**',async route=>{
  const url=route.request().url();
  if(url.includes('/api/admin/me'))return route.fulfill({status:200,contentType:'application/json',body:'{"admin":{"id":"admin-1","role":"super_admin"}}'});
  if(url.includes('/api/admin/users'))return route.fulfill({status:200,contentType:'application/json',body:'{"users":[],"page":{"nextOffset":null,"hasMore":false}}'});
  if(url.includes('/api/admin/payments'))return route.fulfill({status:200,contentType:'application/json',body:'{"payments":[],"page":{"nextOffset":null,"hasMore":false}}'});
  if(url.includes('/api/admin/subscriptions'))return route.fulfill({status:200,contentType:'application/json',body:'{"subscriptions":[],"page":{"nextOffset":null,"hasMore":false}}'});
  if(url.includes('/api/admin/reports'))return route.fulfill({status:200,contentType:'application/json',body:'{"report":{"totalUsers":0,"proUsers":0,"freeUsers":0}}'});
  if(url.includes('/api/admin/audit'))return route.fulfill({status:200,contentType:'application/json',body:'{"logs":[],"page":{"nextOffset":null,"hasMore":false}}'});
  if(url.includes('/api/admin/affiliate/payouts'))return route.fulfill({status:200,contentType:'application/json',body:'{"payouts":[],"irisConfigured":false}'});
  if(url.includes('/api/admin/affiliate/stats'))return route.fulfill({status:200,contentType:'application/json',body:'{"partners":[],"summary":{},"page":{"nextOffset":null,"hasMore":false}}'});
  if(url.includes('/api/admin/promo-codes'))return route.fulfill({status:200,contentType:'application/json',body:'{"codes":[]}'});
  if(url.includes('/api/admin/discount-codes'))return route.fulfill({status:200,contentType:'application/json',body:'{"discounts":[]}'});
  if(url.includes('/api/admin/alerts'))return route.fulfill({status:200,contentType:'application/json',body:'{"alerts":[]}'});
  if(url.includes('/api/admin/children'))return route.fulfill({status:200,contentType:'application/json',body:'{"children":[],"page":{"nextOffset":null,"hasMore":false}}'});
  return route.fulfill({status:200,contentType:'application/json',body:'{}'});
 });
 await adminPage.route('**/api/pricing/plans',async route=>route.fulfill({status:200,contentType:'application/json',body:'{"plans":[]}'}));
 await adminPage.goto('http://127.0.0.1:5175/tools/ui-audit/index.html?view=admin-ready');
 await adminPage.getByText('Pusat Kendali Admin & Sistem Pengelola',{exact:false}).waitFor();
 assert.deepEqual(errors,[]);
 await adminPage.close();
 console.log('PASS admin gate waits for auth readiness, supports account switching, and unlocked portal renders without errors');
}finally{await browser.close()}
