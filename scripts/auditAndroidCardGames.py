"""Physical Android WebView card audit over forwarded CDP, without device emulation.
Use an isolated audit app; starts games with touch input, never injects answers.
"""
import argparse,json,time,urllib.request,subprocess
from pathlib import Path
import websocket
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--port',type=int,default=9223);p.add_argument('--only',default='');p.add_argument('--out',default='/tmp/cahaya-android-cards');a=p.parse_args()
out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
pages=json.load(urllib.request.urlopen(f'http://127.0.0.1:{a.port}/json'))
page=next(x for x in pages if x['type']=='page' and x.get('url','').startswith('https://cahayatahfidz.brightacademy.sch.id/'))
ws=websocket.create_connection(page['webSocketDebuggerUrl'],suppress_origin=True,timeout=40);seq=0

def call(method,params=None):
 global seq
 seq+=1;ws.send(json.dumps(dict(id=seq,method=method,params=params or {})))
 while True:
  r=json.loads(ws.recv())
  if r.get('id')==seq:
   if 'error' in r:raise RuntimeError(r['error'])
   return r.get('result',{})
def ev(js):
 r=call('Runtime.evaluate',dict(expression=js,returnByValue=True,awaitPromise=True))
 if r.get('exceptionDetails'):raise RuntimeError(r['exceptionDetails'])
 return r.get('result',{}).get('value')
def wait(js,seconds=35):
 t=time.monotonic()
 while time.monotonic()-t<seconds:
  if ev(js):return
  time.sleep(.2)
 raise AssertionError('Timed out: '+js)
def require_foreground():
 focus=subprocess.check_output(['adb','shell','dumpsys','window'],text=True)
 focused=[line for line in focus.splitlines() if 'mCurrentFocus=' in line and '=null' not in line]
 assert len(focused)==1 and 'com.cahayatahfidz.audit.gpu/' in focused[0], 'Keep the isolated audit app in the foreground during measurement'
 assert ev('document.visibilityState')=='visible', 'Audit page is hidden'
def tap(selector):
 require_foreground()
 point=ev("(()=>{const b=document.querySelector("+json.dumps(selector)+");if(!b)return null;const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()")
 assert point,selector
 call('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[point]));call('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]));time.sleep(.25)
def screenshot(name):
 require_foreground()
 # Android WebView CDP screenshots can omit or distort GPU surfaces. Capture SurfaceFlinger.
 capture=subprocess.check_output(['adb','exec-out','screencap','-p']);require_foreground()
 (out/(name+'.png')).write_bytes(capture)
revision=json.loads(Path('src/data/importedCardRelease.json').read_text())['revision']
rows=[]
try:
 call('Page.enable')
 call('Page.addScriptToEvaluateOnNewDocument',{'source':"window.__androidAudit={errors:[],csp:[]};const auditConsoleError=console.error;console.error=function(...args){__androidAudit.errors.push(args.map(String).join(' '));auditConsoleError.apply(console,args)};addEventListener('error',e=>__androidAudit.errors.push(e.message));addEventListener('unhandledrejection',e=>__androidAudit.errors.push(String(e.reason)));document.addEventListener('securitypolicyviolation',e=>__androidAudit.csp.push(e.violatedDirective+':'+e.blockedURI));"})
 for game in json.loads(Path('docs/BRIGHTORIA_CARD_IMPORTS.json').read_text()):
  if a.only and a.only not in game['family']+'/'+game['file']:continue
  start=time.monotonic();call('Page.navigate',dict(url=f"https://cahayatahfidz.brightacademy.sch.id/games/brightoria/{game['family']}/{game['file']}?v={revision}&profile=physical-android-audit"))
  wait("window.__gameReady===true");ready=round(time.monotonic()-start,2);time.sleep(.8)
  row=dict(game=game['family']+'/'+game['file'],readySeconds=ready,layout=ev("({viewport:[innerWidth,innerHeight],scale:visualViewport.scale,overflow:document.documentElement.scrollWidth>innerWidth+1,canvas:[document.querySelector('canvas').width,document.querySelector('canvas').height]})"))
  screenshot(game['family']+'-'+game['file']+'-menu')
  if game['family']=='cards-3d':
   row['menuButtons']=ev("[...document.querySelectorAll('.panel button')].map(b=>{const r=b.getBoundingClientRect();return{text:b.textContent,width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})")
   tap('.menu-panel .btn');wait("__api.phase()==='jenjang'");screenshot(game['file']+'-levels');tap('.lvl-card:not(:disabled)');wait("__api.phase()==='playing'");time.sleep(.6)
   require_foreground();before=ev('__cahayaCardPerformance()');t=time.monotonic();time.sleep(5);require_foreground();after=ev('__cahayaCardPerformance()');row.update(graphics=after,actualFps=round((after['frames']-before['frames'])/(time.monotonic()-t),1),state=ev('__api.state()'))
   screenshot(game['file']+'-play')
   tap('.hud-right button');assert ev('__api.state().muted') is True
   subprocess.run(['adb','shell','input','keyevent','KEYCODE_HOME'],check=True);time.sleep(1)
   hidden=ev('({hidden:document.hidden,frames:__cahayaCardPerformance().frames})');time.sleep(1)
   row['backgroundRenderDelta']=ev('__cahayaCardPerformance().frames')-hidden['frames'];assert hidden['hidden'] and row['backgroundRenderDelta']==0
   subprocess.run(['adb','shell','am','start','-n','com.cahayatahfidz.audit.gpu/.MainActivity'],check=True,capture_output=True)
   wait('!document.hidden && __cahayaCardPerformance().frames>'+str(hidden['frames']));assert ev('__api.state().muted') is True
   row['resumePassed']=True;row['mutePreserved']=True
  else:
   if ev("document.querySelector('#rot-hint')?.classList.contains('armed')===true"):
    tap('#rh-skip');wait("!document.querySelector('#rot-hint').classList.contains('armed')");row['orientationHintDismissed']=True
   row['state']=ev("({memory:window.__memState?.(),rain:window.__rainState?.(),duel:window.__duelState?.(),runner:window.__bk3dState?.()})")
  row['errors']=ev('__androidAudit');rows.append(row);(out/'results.json').write_text(json.dumps(rows,indent=2));print(json.dumps(row),flush=True)
  assert not row['layout']['overflow'],row
  assert not row['errors']['errors'],row
  assert all(e.startswith('script-src-elem:https://static.cloudflareinsights.com/beacon.min.js') for e in row['errors']['csp']),row
  if game['family']=='cards-3d':assert not row['graphics']['contextLost'],row
finally:ws.close()
