/** Read-only layout inventory across the real app's public menus and scrollers. */
import {chromium} from 'playwright-core';import{mkdirSync,writeFileSync}from'node:fs';
const out=process.env.AUDIT_OUTPUT||'/tmp/cahaya-mobile-layout-audit';mkdirSync(out,{recursive:true});
const routes=['beranda','tahfiz','tahfiz/dengar','tahfiz/latihan_menu','tahfiz/ziadah_config','tahfiz/murojaah','tahfiz/hafalan','alquran','alquran/iqra','alquran/tajwid','alquran/tilawah','alquran/bahasa','alquran/tafsir','alquran/asbab','ibadah','game','akun'].filter(r=>!process.env.AUDIT_ROUTE||r===process.env.AUDIT_ROUTE);
const submenus=[['game','Arena Game'],['game','Peringkat'],['game','Kamar'],['game','Koleksi'],['game','Kartu 3D'],['game','Kartu 2D'],['ibadah','Adab'],['ibadah','Pengingat'],['ibadah','Doa'],['ibadah','Tasbih']];
const cases=(process.env.AUDIT_SUBMENUS?submenus:routes.map(r=>[r,null])).filter(([,tab])=>!process.env.AUDIT_TAB||tab===process.env.AUDIT_TAB);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});const rows=[],issues=[],errors=[];
try{const page=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true});page.on('pageerror',e=>errors.push(e.message));
 await page.goto((process.env.AUDIT_BASE_URL||'http://127.0.0.1:5175')+'/#/beranda');await page.locator('[data-puzzle-entry]').waitFor();
 for(const [width,height]of(process.env.AUDIT_QUICK?[[320,640]]:[[320,640],[393,760],[740,360]])){
  await page.setViewportSize({width,height});
  for(const [route,tab]of cases){
   const key=tab?`${route}-${tab.replaceAll(" ","-")}`:route;
   await page.evaluate(r=>location.hash='#/'+r,route);await page.waitForTimeout(400);await page.waitForFunction(()=>{const m=document.querySelector('main');return m&&m.innerText.length>15&&!m.innerText.includes('Menyiapkan halaman')},{},{timeout:20000});
   if(tab?.startsWith('Kartu ')){await page.getByRole('button',{name:'Arena Game',exact:true}).click();await page.locator('main details summary').filter({hasText:tab==='Kartu 3D'?'Dunia Kartu':'Tantangan Kartu'}).click();await page.waitForTimeout(500);}
   else if(tab){const button=route==='game'?page.getByRole('button',{name:tab,exact:true}):page.locator('main button').filter({hasText:tab}).first();await button.click();await page.waitForTimeout(550);}
   const size=await page.locator('main').evaluate(m=>({height:m.clientHeight,max:m.scrollHeight-m.clientHeight}));const steps=Math.min(60,Math.max(1,Math.ceil(size.max/(size.height*.7))));const seen=new Set();
   for(let step=0;step<=steps;step++){
    await page.locator('main').evaluate((m,y)=>m.scrollTop=y,size.max*step/steps);await page.waitForTimeout(35);
    const data=await page.evaluate(()=>{const m=document.querySelector('main'),mr=m.getBoundingClientRect(),nav=document.querySelector('nav[aria-label="Navigasi Utama"]'),nr=nav?.getBoundingClientRect(),bottom=Math.min(mr.bottom,nr?.top||innerHeight);
     const visible=r=>r.width>0&&r.height>0&&r.x+r.width/2>=mr.left&&r.x+r.width/2<=mr.right&&r.y+r.height/2>mr.top+2&&r.y+r.height/2<bottom-2;
     return{overflow:document.documentElement.scrollWidth>innerWidth+1||m.scrollWidth>m.clientWidth+1,error:!!document.querySelector('[data-route-load-error]'),controls:[...m.querySelectorAll('button,select,input[type=text],input[type=number]')].flatMap(e=>{const r=e.getBoundingClientRect();if(!e.checkVisibility()||!visible(r))return[];for(let p=e.parentElement;p&&p!==m;p=p.parentElement){const s=getComputedStyle(p),a=p.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(s.overflowX)&&(r.x+r.width/2<a.left||r.x+r.width/2>a.right))return[];if(/hidden|clip|auto|scroll/.test(s.overflowY)&&(r.y+r.height/2<a.top||r.y+r.height/2>a.bottom))return[];}const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return[{label:(e.ariaLabel||e.title||e.innerText||e.placeholder||'').trim().slice(0,90),width:r.width,height:r.height,blocked:!e.disabled&&!!hit&&!e.contains(hit)&&!hit.contains(e),classes:typeof e.className==='string'?e.className:''}]}),narrow:[...m.querySelectorAll('h1,h2,h3,h4,p')].flatMap(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),line=parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.4,text=e.innerText.trim();return e.checkVisibility()&&visible(r)&&r.width<115&&text.length>32&&r.height>line*3?[{text:text.slice(0,110),width:r.width,height:r.height}]:[]})};});
    rows.push({route:key,width,height,step,overflow:data.overflow,error:data.error});
    const add=(kind,value)=>{const id=kind+JSON.stringify(value);if(!seen.has(id)){seen.add(id);issues.push({route:key,viewport:[width,height],step,kind,...value})}};
    if(data.overflow||data.error)add('page',{overflow:data.overflow,error:data.error});
    for(const c of data.controls)if(c.width<43.5||c.height<43.5||c.blocked||!c.label)add('control',c);
    for(const n of data.narrow)add('narrow',n);
   }
   await page.locator('main').evaluate(m=>m.scrollTop=0);await page.screenshot({path:`${out}/${key.replaceAll('/','-')}-${width}.png`});console.log('SCAN',key,width,'issues',issues.filter(x=>x.route===key&&x.viewport[0]===width).length);
  }
 }
 writeFileSync(out+'/menu-layout.json',JSON.stringify({rows,issues,errors},null,2));console.log('TOTAL ISSUES',issues.length,'ERRORS',errors.length);if(issues.length||errors.length)process.exitCode=1;
}finally{await browser.close()}
