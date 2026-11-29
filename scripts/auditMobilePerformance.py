"""Measure seven standalone games through a forwarded Android WebView CDP port.

Run in the isolated GPU audit app: python scripts/auditMobilePerformance.py 9223
Requires websocket-client. Samples actual renders via read-only game telemetry;
RAF callback counts are a fallback for baseline builds without telemetry. Device
must remain foregrounded/awake. This does not simulate production native APIs.
"""
import argparse
import json
from pathlib import Path
import time
import subprocess
import urllib.request
import websocket

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('port', type=int, nargs='?', default=9223)
parser.add_argument('--output', default='artifacts/android/mobile-speed.json')
parser.add_argument('--seconds', type=float, default=3)
args = parser.parse_args()
pages = json.load(urllib.request.urlopen(f'http://127.0.0.1:{args.port}/json'))
ws = None
for page in pages:
    if page['type'] != 'page':
        continue
    candidate = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=20)
    candidate.send(json.dumps({'id': 0, 'method': 'Runtime.evaluate', 'params': {'expression': 'document.visibilityState', 'returnByValue': True}}))
    while True:
        reply = json.loads(candidate.recv())
        if reply.get('id') == 0:
            break
    if reply.get('result', {}).get('result', {}).get('value') == 'visible':
        ws = candidate
        break
    candidate.close()
assert ws, 'No visible WebView found'
sequence = 0


def call(method, params=None):
    global sequence
    sequence += 1
    ws.send(json.dumps({'id': sequence, 'method': method, 'params': params or {}}))
    while True:
        reply = json.loads(ws.recv())
        if reply.get('id') == sequence:
            if 'error' in reply:
                raise RuntimeError(reply['error'])
            return reply.get('result', {})


def evaluate(expression):
    reply = call('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
    if reply.get('exceptionDetails'):
        raise RuntimeError(reply['exceptionDetails'])
    return reply.get('result', {}).get('value')


probe = """(()=>{const raf=requestAnimationFrame.bind(window);window.__perfProbe={frames:0,tasks:[],errors:[]};window.requestAnimationFrame=cb=>raf(t=>{if(cb.name==='frame')window.__perfProbe.frames++;cb(t)});try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__perfProbe.tasks.push(e.duration)}).observe({type:'longtask',buffered:true})}catch{}window.addEventListener('error',e=>window.__perfProbe.errors.push(e.message))})()"""
frame_counter = '(window.__cahayaGamePerformance?.().frames ?? window.__perfProbe.frames)'
games = ['pulau-fathah', 'pulau-kasrah', 'pulau-dhammah', 'pulau-sukun', 'pulau-syaddah', 'lintasan-mad', 'kota-al']
rows = []
try:
    call('Page.enable')
    for game in games:
        subprocess.run(['adb', 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], capture_output=True, check=True)
        subprocess.run(['adb', 'shell', 'wm', 'dismiss-keyguard'], capture_output=True, check=True)
        started = time.monotonic()
        call('Page.navigate', {'url': f'https://cahayatahfidz.brightacademy.sch.id/games/brightoria/{game}-3d.html?perf=audit&profile=performance-audit'})
        time.sleep(.3)
        for _ in range(120):
            if evaluate(f"location.pathname.includes('{game}-3d') && typeof window.__gameState==='function'"):
                break
            time.sleep(.25)
        else:
            raise AssertionError(f'{game} failed to become ready')
        load_seconds = time.monotonic() - started
        evaluate(probe)
        time.sleep(.8)
        point = evaluate("(()=>{const b=document.querySelector('[data-game-action]');if(b){const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}}return{x:innerWidth/2,y:innerHeight/2}})()")
        call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
        call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        time.sleep(.3)
        assert evaluate("window.__gameState().phase==='playing'"), game
        first_frame = evaluate(frame_counter)
        started = time.monotonic()
        time.sleep(args.seconds)
        result = evaluate("({frames:" + frame_counter + ",phase:window.__gameState().phase,graphics:window.__cahayaGamePerformance?.(),errors:window.__perfProbe.errors,longTasks:window.__perfProbe.tasks,buffer:[document.querySelector('canvas').width,document.querySelector('canvas').height],viewport:[innerWidth,innerHeight],heap:performance.memory?.usedJSHeapSize})")
        result.update(game=game, readySeconds=round(load_seconds, 2), actualFps=round((result['frames'] - first_frame) / (time.monotonic() - started), 1))
        call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'p', 'code': 'KeyP'})
        call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'p', 'code': 'KeyP'})
        time.sleep(.15)
        assert evaluate('window.__gameState().paused'), game
        paused_frame = evaluate(frame_counter)
        time.sleep(.4)
        result['pausedRenderDelta'] = evaluate(frame_counter) - paused_frame
        assert result['pausedRenderDelta'] == 0, result
        assert not result['errors'], result
        assert not result.get('graphics', {}).get('contextLost'), result
        rows.append(result)
        print(json.dumps(result), flush=True)
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(rows, indent=2))
finally:
    ws.close()
