"""Touch drag-and-drop playtest in the isolated Android audit WebView.
Backs up/restores guest storage; never changes the learner distribution app.
"""
from pathlib import Path
from androidAuditHarness import restore_native_viewport
restore_native_viewport()
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
assert ev("JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}').isRegistered!==true"),'Guest audit APK only'
backup=ev('Object.fromEntries(Object.entries(localStorage))')
try:
 ev("for(const k of Object.keys(localStorage))if(k.startsWith('cahaya_puzzle_')&&k.endsWith('guest-child'))localStorage.removeItem(k);localStorage.removeItem('cahaya_tahfiz_ledger_guest-child');location.hash='#/beranda';true")
 ready("!!document.querySelector('[data-puzzle-entry]')")
 tap("document.querySelector('[data-puzzle-entry]')");ready("!!document.querySelector('[data-puzzle-active=true]')")
 tap("document.querySelector('[aria-label=\"Pilihan permainan\"]')")
 ev("(()=>{const s=document.querySelector('[aria-label=\"Surah permainan\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'114');s.dispatchEvent(new Event('change',{bubbles:true}));})();true")
 tap("document.querySelector('[aria-label=\"Tutup pilihan\"]')")
 ready("!!document.querySelector('[data-puzzle-choice]')&&document.fonts.status==='loaded'")
 words=ev("fetch('/data/quran.json').then(r=>r.json()).then(q=>q['114'][0].words.map(w=>w.arabic))")
 def card(word):return "[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()==="+json.dumps(word)+")"
 def point(expression):return ev('(()=>{const r=('+expression+').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()')
 def begin(word):
  ready("!!("+card(word)+")")
  p=point(card(word));call('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{**p,'id':0}]});return p
 def move(start,end):
  for step in range(1,13):
   p={k:start[k]+(end[k]-start[k])*step/12 for k in ['x','y']}
   call('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{**p,'id':0}]});time.sleep(.025)
  time.sleep(.1)
 def end():call('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});time.sleep(.22)
 heart="Number(document.querySelector('[aria-label^=\"Kesempatan:\"]').ariaLabel.match(/\\d+/)[0])"
 def filled():return ev("document.querySelectorAll('[data-puzzle-active=true] [data-filled=true]').length")
 target="document.querySelector('[data-puzzle-drop-target=true]')"
 start=begin(words[0]);move(start,point(target));assert ev("!!document.querySelector('[data-drag-over=true]')")
 shot=call('Page.captureScreenshot',{'format':'png'});Path('artifacts/android/puzzle-native-drag-lift.png').write_bytes(base64.b64decode(shot['data']))
 end();assert filled()==1 and ev(heart)==5
 start=begin(words[1]);move(start,{'x':24,'y':24});end();assert filled()==1 and ev(heart)==5
 assert ev("!!document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"]')")
 wrong=ev("[...document.querySelectorAll('[aria-label=\"Pilihan kata\"] button')].find(b=>b.textContent.trim()!=="+json.dumps(words[1])+").textContent.trim()")
 start=begin(wrong);move(start,point(target));end();assert filled()==1 and ev(heart)==4
 start=begin(words[1]);move(start,{'x':start['x'],'y':start['y']-30});call('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]});time.sleep(.25)
 assert not ev("!!document.querySelector('.puzzle-drag-ghost')") and ev(heart)==4
 xp="JSON.parse(localStorage.getItem('cahaya_tahfiz_children_profiles')).find(c=>c.id==='guest-child').totalXp"
 before=ev(xp)
 for word in words[1:]:
  ready("!!("+card(word)+")");tap(card(word))
 ready("!!document.querySelector('[data-puzzle-success]')")
 assert ev(xp)-before==5
 result={'viewport':ev('({width:innerWidth,height:innerHeight,scale:visualViewport.scale})'),'correctDrop':True,'outsideNoPenalty':True,'wrongDropHearts':4,'touchCancel':True,'tapCompletion':True,'xpDelta':5,'ghostsAfter':ev("document.querySelectorAll('.puzzle-drag-ghost').length")}
 time.sleep(.35);shot=call('Page.captureScreenshot',{'format':'png'});Path('artifacts/android/puzzle-native-drag-success.png').write_bytes(base64.b64decode(shot['data']))
 tap("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Ayat berikutnya'))")
 next_word=ev("fetch('/data/quran.json').then(r=>r.json()).then(q=>q['114'][1].words[0].arabic)")
 start=begin(next_word);move(start,point(target));assert ev("!!document.querySelector('.puzzle-drag-ghost')")
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_BACK'],check=True)
 ready("!document.querySelector('[aria-label=\"Susun Ayat Al-Qur’an\"]')")
 call('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
 assert not ev("!!document.querySelector('.puzzle-drag-ghost')")
 result['nativeBackDuringDrag']=True
 Path('artifacts/android/puzzle-native-drag.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
finally:
 ev("(()=>{const b="+json.dumps(backup)+";for(const k of Object.keys(localStorage))if(!(k in b))localStorage.removeItem(k);for(const[k,v]of Object.entries(b))localStorage.setItem(k,v)})();true")
 ws.close();restore_native_viewport()
