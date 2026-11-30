"""Physical APK: real gallery launch, embedded memory game, launcher resume and rotation."""
import json,time,subprocess,urllib.request
from pathlib import Path
import websocket
out=Path('/tmp/cahaya-cards-v21-v8/android-gallery');out.mkdir(parents=True,exist_ok=True)
p=next(p for p in json.load(urllib.request.urlopen('http://127.0.0.1:9223/json')) if p['type']=='page')
ws=websocket.create_connection(p['webSocketDebuggerUrl'],suppress_origin=True,timeout=40);seq=0

def call(method,params=None):
 global seq
 seq+=1;ws.send(json.dumps(dict(id=seq,method=method,params=params or {})))
 while True:
  r=json.loads(ws.recv())
  if r.get('id')==seq:
   if r.get('error'):raise RuntimeError(r['error'])
   return r.get('result',{})
def ev(js):
 r=call('Runtime.evaluate',dict(expression=js,returnByValue=True))
 if r.get('exceptionDetails'):raise RuntimeError(r['exceptionDetails'])
 return r.get('result',{}).get('value')
def wait(js):
 until=time.monotonic()+40
 while time.monotonic()<until:
  if ev(js):return
  time.sleep(.2)
 raise AssertionError('Timed out: '+js)
def adb(*args):return subprocess.check_output(['adb','shell',*args],text=True).strip()
def foreground():
 rows=[s for s in adb('dumpsys','window').splitlines() if 'mCurrentFocus=' in s and '=null' not in s]
 assert len(rows)==1 and 'com.cahayatahfidz.audit.gpu/' in rows[0]
def tap(expr):
 foreground();ev('('+expr+').scrollIntoView({block:"center"})')
 pt=ev('(()=>{const e='+expr+';const r=e.getBoundingClientRect(),f=e.ownerDocument.defaultView.frameElement,fr=f?f.getBoundingClientRect():{x:0,y:0};return{x:r.x+fr.x+r.width/2,y:r.y+fr.y+r.height/2}})()')
 call('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[pt]));call('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]));time.sleep(.25)
def capture(name):
 foreground();data=subprocess.check_output(['adb','exec-out','screencap','-p']);foreground();(out/name).write_bytes(data)
f="document.querySelector('iframe')";w=f+'.contentWindow';d=f+'.contentDocument'
rotation={k:adb('settings','get','system',k) for k in ['accelerometer_rotation','user_rotation']}
result={}
try:
 adb('settings','put','system','accelerometer_rotation','0');adb('settings','put','system','user_rotation','0')
 wait('innerWidth<innerHeight')
 revision=json.loads(Path('src/data/importedCardRelease.json').read_text())['revision']
 # Use a full document navigation; a fragment-only move can retain an older SPA bundle.
 call('Page.navigate',dict(url='https://cahayatahfidz.brightacademy.sch.id/?nativeCardAudit='+str(time.time_ns())+'#/game'))
 wait("[...document.querySelectorAll('button')].some(e=>e.textContent.includes('Arena Game'))")
 tap("[...document.querySelectorAll('button')].find(e=>e.textContent.includes('Arena Game'))")
 wait("document.querySelectorAll('summary').length>=2")
 tap("[...document.querySelectorAll('summary')].find(e=>e.textContent.includes('9 permainan'))")
 tap("document.querySelector('button[aria-label=\"Buka Kartu Kembar Hijaiyah\"]')")
 wait(f+f'&&typeof {w}.__gameReady!=="undefined"&&{w}.__gameReady')
 revision=json.loads(Path('src/data/importedCardRelease.json').read_text())['revision']
 assert ev(f'new URL({f}.src).searchParams.get("v")')==revision
 tap(d+".querySelector('.menu-panel .btn')");wait(w+".__api.phase()==='jenjang'")
 tap(d+".querySelector('.lvl-card')");wait(w+".__api.phase()==='playing'");time.sleep(1)
 before=ev(w+'.__cahayaCardPerformance().frames');start=time.monotonic();time.sleep(5);after=ev(w+'.__cahayaCardPerformance().frames')
 result['embeddedFps']=round((after-before)/(time.monotonic()-start),1)
 assert ev('innerWidth<innerHeight')
 result['portraitViewport']=ev(f'[{w}.innerWidth,{w}.innerHeight]');capture('embedded-portrait.png')
 tap(d+".querySelector('.hud-right button')");assert ev(w+'.__api.state().muted');assert ev(d+".querySelector('.hud-right button').textContent")=='Diam'
 adb('input','keyevent','KEYCODE_HOME');time.sleep(1);hidden=ev(w+'.__cahayaCardPerformance().frames');time.sleep(1)
 assert ev(w+'.document.hidden');assert ev(w+'.__cahayaCardPerformance().frames')==hidden
 adb('am','start','-n','com.cahayatahfidz.audit.gpu/.MainActivity')
 wait(f+f'&&typeof {w}.__cahayaCardPerformance==="function"&&!{w}.document.hidden&&{w}.__cahayaCardPerformance().frames>'+str(hidden))
 foreground();assert ev(w+".__api.phase()==='playing'") and ev(w+'.__api.state().muted')
 result['launcherPreservesEmbeddedGame']=True;result['backgroundRenderDelta']=0
 adb('settings','put','system','accelerometer_rotation','0');adb('settings','put','system','user_rotation','1')
 wait('innerWidth>innerHeight');time.sleep(1.2)
 assert ev(w+'.document.documentElement.scrollWidth<='+w+'.innerWidth+1')
 assert ev(w+".__api.phase()==='playing'");result['landscapeViewport']=ev(f'[{w}.innerWidth,{w}.innerHeight]')
 capture('embedded-landscape.png');result['rotationPreservesGame']=True
 adb('am','start','-n','com.cahayatahfidz.audit.gpu/.MainActivity','--es','route','/#/ibadah')
 wait("location.hash==='#/ibadah'");adb('am','start','-n','com.cahayatahfidz.audit.gpu/.MainActivity');time.sleep(1)
 assert ev("location.hash==='#/ibadah'");result['explicitRouteNavigates']=True;result['bareLauncherKeepsRoute']=True
 (out/'results.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
finally:
 for k,v in rotation.items():
  if v=='null':adb('settings','delete','system',k)
  else:adb('settings','put','system',k,v)
 ws.close()
