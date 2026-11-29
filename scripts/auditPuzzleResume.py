from pathlib import Path
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
match="k.startsWith('cahaya_tahfiz_companion_')||k.startsWith('cahaya_puzzle_')||k==='cahaya_tahfiz_children_profiles'||k.startsWith('cahaya_tahfiz_ledger_')"
backup=ev("Object.fromEntries(Object.entries(localStorage).filter(([k])=>"+match+"))")
Path('artifacts/android/puzzle-resume-qa-backup.json').write_text(json.dumps(backup))
words=ev("fetch('/data/quran.json').then(r=>r.json()).then(q=>q['114'][0].words.map(w=>w.arabic))")
heart="Number(document.querySelector('[aria-label^=\"Kesempatan:\"]').ariaLabel.match(/\\d+/)[0])"
def entry(route):
 ev("document.querySelector('[aria-label=\"Tutup Susun Ayat\"]')?.click();location.hash='#/"+route+"';true")
 time.sleep(.3);ready("!document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"]') && !!document.querySelector('[data-puzzle-entry]')")
 tap("document.querySelector('[data-puzzle-entry]')");ready("!!document.querySelector('[data-puzzle-active=true]')")
def choose(word,scope='Pilihan kata'):
 ready("[...document.querySelectorAll('[aria-label=\""+scope+"\"] button')].some(b=>b.textContent.trim()==="+json.dumps(word)+")")
 tap("[...document.querySelectorAll('[aria-label=\""+scope+"\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word)+")")
try:
 assert ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}').isRegistered!==true"),'Isolated guest only'
 ev("for(const k of Object.keys(localStorage))if(k.startsWith('cahaya_puzzle_')&&k.endsWith('guest-child'))localStorage.removeItem(k);localStorage.removeItem('cahaya_tahfiz_ledger_guest-child');true")
 entry('beranda')
 tap("document.querySelector('[aria-label=\"Pilihan permainan\"]')")
 ev("(()=>{const s=document.querySelector('[aria-label=\"Surah permainan\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'114');s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
 tap("document.querySelector('[aria-label=\"Tutup pilihan\"]')")
 ready("document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"] h2')?.textContent.includes('An-Nas')&&!!document.querySelector('[data-puzzle-active=true]')")
 choose(words[0]);assert ev("document.querySelectorAll('[data-filled=true]').length")==1
 wrong=ev("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()!=="+json.dumps(words[1])+").textContent.trim()")
 choose(wrong);assert ev(heart)==4
 entry('tahfiz');assert ev("document.querySelectorAll('[data-filled=true]').length")==1;assert ev(heart)==4
 ev("document.querySelector('[aria-label=\"Tutup Susun Ayat\"]').click();window.__qaReload=true;true");call('Page.reload');ready("window.__qaReload!==true&&!!document.querySelector('[data-puzzle-entry]')")
 entry('tahfiz');assert ev("document.querySelectorAll('[data-filled=true]').length")==1;assert ev(heart)==4
 layouts=[]
 for width,height in [(320,640),(392,670),(740,360)]:
  call('Emulation.setDeviceMetricsOverride',{'width':width,'height':height,'deviceScaleFactor':2.75,'mobile':True});time.sleep(.25)
  state=ev("(()=>{const d=document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"]');return {overflow:d.scrollWidth>innerWidth,controls:[...d.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {label:b.ariaLabel||b.textContent,rect:r.toJSON()}})}})()")
  assert not state['overflow']
  for b in state['controls']:
   r=b['rect'];assert r['width']>=44 and r['height']>=44 and r['left']>=0 and r['right']<=width+1 and r['top']>=0 and r['bottom']<=height+1,(width,b)
  layouts.append({'viewport':[width,height],**state})
 call('Emulation.clearDeviceMetricsOverride')
 # A full/disabled storage area must not crash a wrong-answer interaction.
 before_hearts=ev(heart)
 ev("window.__puzzleStorageSetter=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='cahaya_puzzle_hearts_guest-child')throw new DOMException('QA storage full','QuotaExceededError');return window.__puzzleStorageSetter.call(this,k,v)};true")
 blocked_word=ev("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>!b.disabled&&b.textContent.trim()!=="+json.dumps(words[1])+").textContent.trim()")
 choose(blocked_word)
 assert ev(heart)==before_hearts-1
 assert ev("document.querySelector('footer').textContent.includes('Penyimpanan hati gagal')")
 ev("Storage.prototype.setItem=window.__puzzleStorageSetter;delete window.__puzzleStorageSetter;true")
 xp0=ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_children_profiles')).find(c=>c.id==='guest-child').totalXp")
 for word in words[1:]:choose(word)
 ready("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Ayat berikutnya'))")
 assert ev("localStorage.getItem('cahaya_puzzle_bookmark_guest-child')")==None
 xp1=ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_children_profiles')).find(c=>c.id==='guest-child').totalXp")
 assert 0<=xp1-xp0<=5
 rows={'partialResumeAcrossDashboardTahfizAndReload':True,'heartsAfterWrongAndReopen':4,'completionClearsBookmark':True,'storageFailureHandled':True,'xpDelta':xp1-xp0,'layouts':layouts}
 Path('artifacts/android/puzzle-resume-audit.json').write_text(json.dumps(rows,indent=2));print(json.dumps({k:v for k,v in rows.items() if k!='layouts'},indent=2))
finally:
    try:
        ev("if(window.__puzzleStorageSetter){Storage.prototype.setItem=window.__puzzleStorageSetter;delete window.__puzzleStorageSetter;}true")
        call('Emulation.clearDeviceMetricsOverride');ev("document.querySelector('[aria-label=\"Tutup Susun Ayat\"]')?.click();true")
        ev("(()=>{const backup="+json.dumps(backup)+";for(const k of Object.keys(localStorage))if("+match+"){if(k in backup)localStorage.setItem(k,backup[k]);else localStorage.removeItem(k)}})();window.dispatchEvent(new Event('cahaya:points-updated'));window.dispatchEvent(new Event('cahaya:puzzle-progress'));location.hash='#/beranda';true")
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
