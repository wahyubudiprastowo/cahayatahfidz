"""Scan all public learning routes in the connected Android WebView.

Requires websocket-client; use the isolated guest audit APK, not a learner's
signed-in session. No shares are sent and no learning/XP data is modified.
"""
import argparse
import base64
import json
from pathlib import Path
import subprocess
import time
import urllib.request
import websocket

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('port', type=int, nargs='?', default=9223)
args = parser.parse_args()
page = next(p for p in json.load(urllib.request.urlopen(f'http://127.0.0.1:{args.port}/json')) if p['type'] == 'page')
ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=20)
seq = 0

def call(method, params=None):
    global seq
    seq += 1
    ws.send(json.dumps({'id': seq, 'method': method, 'params': params or {}}))
    while True:
        reply = json.loads(ws.recv())
        if reply.get('id') == seq:
            if 'error' in reply:
                raise RuntimeError(reply['error'])
            return reply.get('result', {})

def ev(expression):
    reply = call('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
    if reply.get('exceptionDetails'):
        raise RuntimeError(reply['exceptionDetails'])
    return reply.get('result', {}).get('value')

def ready(expression):
    for _ in range(100):
        if ev(expression):
            return
        time.sleep(.15)
    raise AssertionError(expression)

def tap(expression):
    subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True,capture_output=True)
    subprocess.run(['adb','shell','wm','dismiss-keyguard'],check=True,capture_output=True)
    ev('(' + expression + ').scrollIntoView({block:"center",inline:"center"});true')
    time.sleep(.15)
    point = ev('(()=>{const b=' + expression + ';const r=b.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{x:r.x+r.width/2,y:r.y+r.height/2,hit:b.contains(hit)}})()')
    assert point.pop('hit'), expression
    call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
    time.sleep(.08)
    call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(.2)

def load_dashboard():
    ev("window.__deferredReloadPending=true;location.hash='#/beranda';true")
    call('Page.reload')
    ready("window.__deferredReloadPending!==true && !!document.querySelector('[data-deferred-learning-chart]')")

def report_button():
    return "[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Rapor Mingguan'))"


routes=['tahfiz','tahfiz/dengar','tahfiz/latihan_menu','tahfiz/ziadah_config','tahfiz/murojaah','tahfiz/hafalan','alquran/iqra','alquran/tajwid','alquran/tilawah','alquran/bahasa','alquran/tafsir','alquran/asbab']
rows=[];issues=[]
try:
 for width,height in [(320,640),(740,360)]:
  call('Emulation.setDeviceMetricsOverride',{'width':width,'height':height,'deviceScaleFactor':2.75,'mobile':True})
  for route in routes:
   subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True);subprocess.run(['adb','shell','wm','dismiss-keyguard'],check=True)
   ev(f"location.hash='#/{route}';true");time.sleep(.5)
   ready("!!document.querySelector('main')&&!document.querySelector('main').innerText.includes('Menyiapkan halaman')")
   # Step through the actual scroller rather than skipping large sections.
   size=ev("({height:document.querySelector('main').clientHeight,max:document.querySelector('main').scrollHeight-document.querySelector('main').clientHeight})")
   steps=min(35,max(1,int(size['max']/max(1,size['height']*.75))+1))
   for index in range(steps+1):
    ev(f"document.querySelector('main').scrollTop={size['max']}*{index}/{steps};true");time.sleep(.08)
    r=ev("""(()=>{const m=document.querySelector('main'),mr=m.getBoundingClientRect();return {overflow:m.scrollWidth>m.clientWidth+1,rootOverflow:document.documentElement.scrollWidth>innerWidth+1,controls:[...m.querySelectorAll('button,input:not([type=hidden]),select,[role=button]')].flatMap(b=>{const target=b.matches('input[type=checkbox],input[type=radio]')?(b.closest('label')||b):b;const r=target.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;if(!r.width||!r.height||cx<mr.left+1||cx>mr.right-1||cy<mr.top+1||cy>mr.bottom-1)return[];for(let p=b.parentElement;p&&p!==m;p=p.parentElement){const s=getComputedStyle(p),a=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(s.overflowX)&& (cx<a.left||cx>a.right))return[];if(/auto|scroll|hidden|clip/.test(s.overflowY)&& (cy<a.top||cy>a.bottom))return[];}const hit=document.elementFromPoint(cx,cy);return [{label:(b.ariaLabel||b.title||b.innerText||b.placeholder||'').trim().slice(0,100),tag:b.tagName,disabled:!!b.disabled,width:r.width,height:r.height,font:getComputedStyle(b).fontSize,blocked:!!hit&&!target.contains(hit)&&!hit.contains(target),classes:typeof b.className==='string'?b.className:''}]})}})()""")
    rows.append({'route':route,'viewport':[width,height],'step':index,**r})
    for b in r['controls']:
     if min(b['width'],b['height'])<44 or b['blocked'] or (b['tag']=='BUTTON' and not b['label']):issues.append({'route':route,'viewport':[width,height],**b})
   ev("document.querySelector('main').scrollTop=0;true")
   if width==320:
    shot=call('Page.captureScreenshot',{'format':'png'});Path('artifacts/android/learning-'+route.replace('/','-')+'.png').write_bytes(base64.b64decode(shot['data']))
   print(width,route,'overflow',r['overflow'],flush=True)
 Path('artifacts/android/learning-scan.json').write_text(json.dumps(rows,indent=2))
 unique={json.dumps({k:b[k] for k in ['route','viewport','label','tag','width','height','blocked','classes']},sort_keys=True):b for b in issues}
 Path('artifacts/android/learning-issues.json').write_text(json.dumps(list(unique.values()),indent=2))
 print('ISSUES',len(unique),flush=True)
finally:
    try:
        call('Emulation.clearDeviceMetricsOverride');ev("location.hash='#/beranda';true")
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
