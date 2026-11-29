"""Real physical Android screenshots, with no device metrics emulation."""
from pathlib import Path
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
match="k.startsWith('cahaya_puzzle_')||k.startsWith('cahaya_tahfiz_companion_')||k==='cahaya_tahfiz_children_profiles'||k.startsWith('cahaya_tahfiz_ledger_')"
backup=ev("Object.fromEntries(Object.entries(localStorage).filter(([k])=>"+match+"))")
try:
 assert ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}').isRegistered!==true")
 native=ev("({width:innerWidth,screen:screen.width,height:innerHeight,scale:visualViewport.scale,frame:document.querySelector('#root>div>div').getBoundingClientRect().toJSON()})")
 assert abs(native['width']-native['screen'])<2 and abs(native['scale']-1)<.01,native
 ev("(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('cahaya_puzzle_')&&k.endsWith('guest-child'))localStorage.removeItem(k);localStorage.removeItem('cahaya_tahfiz_ledger_guest-child');const k='cahaya_tahfiz_companion_guest-child';const p=JSON.parse(localStorage.getItem(k)||'null');if(p){delete p.puzzleCare;localStorage.setItem(k,JSON.stringify(p));}})();location.hash='#/beranda';true")
 ready("!!document.querySelector('[data-puzzle-entry]')")
 tap("document.querySelector('[data-puzzle-entry]')");ready("!!document.querySelector('[data-puzzle-active=true]')")
 tap("document.querySelector('[aria-label=\"Pilihan permainan\"]')")
 assert ev("document.querySelector('[aria-label=\"Surah permainan\"]').options.length")==4, 'Guest stale Pro cache must not unlock all surahs'
 ev("(()=>{const s=document.querySelector('[aria-label=\"Surah permainan\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'114');s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
 tap("document.querySelector('[aria-label=\"Tutup pilihan\"]')")
 ready("document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"] h2')?.textContent.includes('An-Nas')&&!!document.querySelector('[data-puzzle-active=true]')")
 words=ev("fetch('/data/quran.json').then(r=>r.json()).then(q=>q['114'][0].words.map(w=>w.arabic))")
 for word in words:
  ready("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].some(b=>b.textContent.trim()==="+json.dumps(word)+")")
  tap("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word)+")")
 ready("!!document.querySelector('[data-puzzle-success]')")
 time.sleep(.4)
 with Path('artifacts/android/physical-puzzle-success.png').open('wb') as out:subprocess.run(['adb','exec-out','screencap','-p'],stdout=out,check=True)
 state=ev("({width:innerWidth,scale:visualViewport.scale,success:document.querySelector('[data-puzzle-success]').innerText})")
 assert state['width']==native['width'] and state['scale']==1
 Path('artifacts/android/physical-puzzle-audit.json').write_text(json.dumps({'native':native,'result':state},indent=2));print('PASS physical Android: viewport matches screen, no emulation, actual puzzle/pet result captured')
finally:
    try:
        ev("(()=>{const backup="+json.dumps(backup)+";for(const k of Object.keys(localStorage))if("+match+"){if(k in backup)localStorage.setItem(k,backup[k]);else localStorage.removeItem(k)}})();true")
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
