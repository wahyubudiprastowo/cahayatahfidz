"""Physical-frame, desktop navigation, route-failure and puzzle/pet regression audit.
Run only against the isolated guest APK; temporary local fixtures are restored.
"""
from pathlib import Path
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
rows=[]
match="k.startsWith('cahaya_puzzle_')||k.startsWith('cahaya_tahfiz_companion_')||k==='cahaya_tahfiz_children_profiles'||k.startsWith('cahaya_tahfiz_ledger_')||k==='cahaya_tahfiz_user_account'"
backup=ev("Object.fromEntries(Object.entries(localStorage).filter(([k])=>"+match+"))")
Path('artifacts/android/clipping-pet-qa-backup.json').write_text(json.dumps(backup))
def load(route):
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True,capture_output=True);subprocess.run(['adb','shell','wm','dismiss-keyguard'],check=True,capture_output=True)
 ev("location.hash='#/"+route+"';true");time.sleep(.45)
 ready("!!document.querySelector('main') && document.querySelector('main').innerText.length>80 && !document.querySelector('main').innerText.includes('Menyiapkan halaman')")
 assert not ev("!!document.querySelector('[data-route-load-error]')"),route

def frame():
 return ev("(()=>{const app=document.querySelector('#root>div>div'),r=app.getBoundingClientRect();return{width:innerWidth,height:innerHeight,scale:visualViewport.scale,screen:screen.width,rect:r.toJSON(),rootOverflow:document.documentElement.scrollWidth>innerWidth+1}})()")
try:
 assert ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}').isRegistered!==true"),'Only isolated guest'
 native=frame();assert abs(native['width']-native['screen'])<2 and abs(native['scale']-1)<.01,native
 Path('artifacts/android/physical-frame-before.json').write_text(json.dumps(native,indent=2))
 for width,height in [(320,640),(393,760),(740,360),(1366,900),(1920,1080)]:
  call('Emulation.setDeviceMetricsOverride',{'width':width,'height':height,'deviceScaleFactor':2.75,'mobile':width<1000})
  for route in ['tahfiz/hafalan','tahfiz/ziadah_config','alquran/tafsir']:
   load(route);r=frame();assert not r['rootOverflow'];assert r['rect']['left']>=-1 and r['rect']['right']<=width+1 and abs(r['rect']['height']-height)<2,r
   if width>=1280:
    nav=ev("(()=>{const n=document.querySelector('[data-desktop-navigation]'),r=n.getBoundingClientRect();return [...n.querySelectorAll('button')].map(b=>{const a=b.getBoundingClientRect();return {label:b.textContent,inside:a.left>=r.left-1&&a.right<=r.right+1&&a.height>=44,hit:b.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2))}})})()")
    assert len(nav)==5 and all(b['inside'] and b['hit'] for b in nav),nav
   if width==1366 and route=='alquran/tafsir':
    shot=call('Page.captureScreenshot',{'format':'png'});Path('artifacts/android/layout-webview-emulation-diagnostic.png').write_bytes(base64.b64decode(shot['data']))
   rows.append({'route':route,'viewport':[width,height],'frame':r})
 call('Emulation.clearDeviceMetricsOverride');call('Emulation.resetPageScaleFactor')
 # Fresh JS context is required before blocking a module already imported above.
 ev("window.__qaPendingReload=true;location.hash='#/beranda';true");call('Page.reload');ready("window.__qaPendingReload!==true&&!!document.querySelector('[data-puzzle-entry]')")
 call('Network.enable');call('Network.setCacheDisabled',{'cacheDisabled':True});call('Network.setBypassServiceWorker',{'bypass':True});call('Network.setBlockedURLs',{'urls':['*HafalanModule-*.js*']})
 ev("location.hash='#/tahfiz/hafalan';true");ready("!!document.querySelector('[data-route-load-error]')")
 assert ev("!!document.querySelector('nav[aria-label=\"Navigasi Utama\"]')")
 load('alquran/tafsir');rows.append({'routeFailure':'Hafalan module blocked: local error, navigation retained, Tafsir still usable'})
 call('Network.setBlockedURLs',{'urls':[]});call('Network.setCacheDisabled',{'cacheDisabled':False});call('Network.setBypassServiceWorker',{'bypass':False})
 ev("window.__qaPendingReload=true;location.hash='#/beranda';true");call('Page.reload');ready("window.__qaPendingReload!==true&&!!document.querySelector('[data-puzzle-entry]')")
 # Local PRO selector fixture only; never changes Clerk/backend entitlement.
 ev("(()=>{const a=JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}');localStorage.setItem('cahaya_tahfiz_user_account',JSON.stringify({...a,serverTier:'pro'}));localStorage.removeItem('cahaya_tahfiz_ledger_guest-child');const ckey='cahaya_tahfiz_companion_guest-child';const pet=JSON.parse(localStorage.getItem(ckey)||'null');if(pet){delete pet.puzzleCare;localStorage.setItem(ckey,JSON.stringify(pet));}for(const k of Object.keys(localStorage))if(k.startsWith('cahaya_puzzle_')&&k.endsWith('guest-child'))localStorage.removeItem(k)})();true")
 tap("document.querySelector('[data-puzzle-entry]')");ready("!!document.querySelector('[data-puzzle-active=true]')")
 tap("document.querySelector('[aria-label=\"Pilihan permainan\"]')")
 assert ev("document.querySelector('[aria-label=\"Surah permainan\"]').options.length")==4
 assert not ev("[...document.querySelector('[aria-label=\"Surah permainan\"]').options].some(o=>o.value==='78')")
 tap("document.querySelector('[aria-label=\"Tutup pilihan\"]')")
 rows.append({'staleProCache':'Guest remains limited to 4 surahs despite a legacy Pro cache; authenticated tiers tested in the local React auth fixture'})
 # Use guest-accessible An-Nas for one real completion and its pet/report linkage.
 tap("document.querySelector('[aria-label=\"Pilihan permainan\"]')")
 ev("(()=>{const s=document.querySelector('[aria-label=\"Surah permainan\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'114');s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
 tap("document.querySelector('[aria-label=\"Tutup pilihan\"]')");ready("document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"] h2')?.textContent.includes('An-Nas')&&!!document.querySelector('[data-puzzle-active=true]')")
 words=ev("fetch('/data/quran.json').then(r=>r.json()).then(q=>q['114'][0].words.map(w=>w.arabic))")
 for word in words:
  ready("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].some(b=>b.textContent.trim()==="+json.dumps(word)+")")
  tap("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word)+")")
 ready("!!document.querySelector('[data-puzzle-success]')")
 assert ev("document.querySelector('[data-puzzle-success]').innerText.includes('XP Lumi')")
 care=ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_companion_guest-child')).puzzleCare");assert care['verses']==['114:1'],care
 success=ev("document.querySelector('[data-puzzle-success]').innerText")
 primary=ev("(()=>{const f=document.querySelector('footer'),b=[...f.querySelectorAll('button')].find(b=>b.textContent.includes('Ayat berikutnya'));const r=b.getBoundingClientRect(),a=f.getBoundingClientRect();return {inside:r.top>=a.top&&r.bottom<=a.bottom,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()")
 assert primary['inside'] and primary['hit'],primary
 shot=call('Page.captureScreenshot',{'format':'png'});Path('artifacts/android/puzzle-pet-success.png').write_bytes(base64.b64decode(shot['data']))
 tap("document.querySelector('[aria-label=\"Tutup Susun Ayat\"]')");ready("!!document.querySelector('[data-puzzle-entry]')")
 tap("[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Rapor Mingguan'))")
 ready("!!document.querySelector('[data-puzzle-weekly]')")
 report=ev("document.querySelector('[data-puzzle-weekly]').innerText");assert '1 ayat' in report,report
 rows.append({'puzzleSuccess':success,'petCare':care,'weeklyReport':report})
 tap("document.querySelector('[aria-label=\"Tutup rapor mingguan\"]')")
 tap("document.querySelector('[data-puzzle-entry]')");ready("document.querySelector('[data-puzzle-active=true]')?.dataset.ayahNumber==='2'")
 canonical=json.loads(subprocess.check_output(['node_modules/.bin/tsx','-e',"import {readFileSync} from 'node:fs';import {sanitizeWords} from './src/data/quranData';const q=JSON.parse(readFileSync('public/data/quran.json','utf8'));console.log(JSON.stringify(q['114'].map(a=>({...a,words:sanitizeWords(a.words,a.arabicText||a.teksArab)}))))"],text=True))
 for number in range(2,7):
  ready("document.querySelector('[data-puzzle-active=true]')?.dataset.ayahNumber==='"+str(number)+"'")
  for word in canonical[number-1]['words']:
   ready("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].some(b=>b.textContent.trim()==="+json.dumps(word['arabic'])+")")
   tap("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word['arabic'])+")")
  ready("!!document.querySelector('[data-puzzle-success]')")
  if number<6:tap("[...document.querySelectorAll('footer button')].find(b=>b.textContent.includes('Ayat berikutnya'))")
 assert ev("!!JSON.parse(localStorage.getItem('cahaya_puzzle_journey_guest-child')).unlocked.surah")
 assert len(ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_companion_guest-child')).puzzleCare.verses"))==3
 tap("[...document.querySelectorAll('footer button')].find(b=>b.textContent.includes('Tantangan L2'))")
 ready("document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"] h2')?.textContent.includes('L2')&&!!document.querySelector('[data-puzzle-active=true]')")
 for word in canonical[0]['words']:
  ready("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].some(b=>b.textContent.trim()==="+json.dumps(word['arabic'])+")")
  tap("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word['arabic'])+")")
 ready("!!document.querySelector('[data-puzzle-success]')")
 assert not ev("document.querySelector('[data-puzzle-success]').textContent.includes('XP Lumi')"),'Repeated verse at another level cannot farm pet bonus'
 tap("document.querySelector('[aria-label=\"Tutup Susun Ayat\"]')")
 ready("!!document.querySelector('[data-puzzle-entry]')")
 assert ev("document.querySelector('[data-puzzle-daily-mission]').innerText.includes('3/3')")
 tap("[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Rapor Mingguan'))")
 ready("!!document.querySelector('[data-puzzle-weekly]')")
 assert ev("document.querySelector('[data-puzzle-weekly]').innerText.includes('6 ayat')")
 rows.append({'fullSurahThenLevel2':True,'petUniqueBonusCap':3,'dailyMission':'3/3','reportAfterSecondLevel':'6 distinct ayahs/day, not 7'})

 Path('artifacts/android/clipping-puzzle-integration.json').write_text(json.dumps(rows,indent=2));print('PASS:',len(rows),'frame/routes plus failure recovery, PRO fixture, pet and weekly report')
except Exception:
 print('PUZZLE_DEBUG',ev("({heading:document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"] h2')?.textContent,footer:document.querySelector('footer')?.innerText,choices:[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].map(b=>b.textContent),board:document.querySelector('[data-puzzle-active=true]')?.dataset.ayahNumber,loading:[...document.querySelectorAll('[role=status]')].map(b=>b.innerText)})"),flush=True)
 raise
finally:
    try:
        call('Network.setBlockedURLs',{'urls':[]});call('Network.setBypassServiceWorker',{'bypass':False});call('Network.setCacheDisabled',{'cacheDisabled':False});call('Emulation.clearDeviceMetricsOverride')
        ev("(()=>{const backup="+json.dumps(backup)+";for(const k of Object.keys(localStorage))if("+match+"){if(k in backup)localStorage.setItem(k,backup[k]);else localStorage.removeItem(k)}})();true")
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
