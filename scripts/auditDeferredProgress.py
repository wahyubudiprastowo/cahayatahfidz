"""Exercise deferred dashboard charts through a forwarded Android WebView CDP port.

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

rows = []
saved_share = ev("localStorage.getItem('cahaya_tahfiz_hide_share_quick_action')")
try:
    subprocess.run(['adb', 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], check=True)
    subprocess.run(['adb', 'shell', 'wm', 'dismiss-keyguard'], check=True)
    assert ev("!JSON.parse(localStorage.getItem('cahaya_tahfiz_user_account')||'{}').isRegistered"), 'Use the diagnostic guest only'
    ev("localStorage.setItem('cahaya_tahfiz_hide_share_quick_action','1');true")
    load_dashboard()
    time.sleep(.5)
    initial = ev("performance.getEntriesByType('resource').filter(r=>/progress-charts|charts-vendor|WeeklyProgressModal|DailyDurationBarChart/.test(r.name)).map(r=>r.name)")
    assert initial == [], initial
    rows.append({'startupChartRequests': initial})
    print('PASS: no startup chart requests', flush=True)
    ev("location.hash='#/akun';true")
    ready("document.querySelector('main')?.innerText.includes('PROFIL SANTRI')")
    time.sleep(.4)
    assert ev("performance.getEntriesByType('resource').filter(r=>/progress-charts|charts-vendor/.test(r.name)).length") == 0
    rows.append({'closedAccountReports': 'No chart request'})
    ev("location.hash='#/beranda';true")
    ready("!!document.querySelector('[data-deferred-learning-chart]')")
    ev("document.querySelector('[data-deferred-learning-chart]').scrollIntoView({block:'center'});true")
    ready("!!document.querySelector('[data-deferred-learning-chart] .recharts-wrapper')")
    rows.append({'chartOnScroll': True})
    print('PASS: chart appears when scrolled into view', flush=True)
    for width, height in [(320, 640), (392, 670), (740, 360)]:
        call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 2.75, 'mobile': True})
        tap(report_button())
        ready("!!document.querySelector('[aria-label=\"Rapor progres mingguan\"]')")
        time.sleep(.25)
        result = ev("(()=>{const d=document.querySelector('[aria-label=\"Rapor progres mingguan\"]');return{viewport:[innerWidth,innerHeight],portal:d.parentElement.tagName,card:d.firstElementChild.getBoundingClientRect().toJSON(),buttons:[...d.querySelectorAll('button')].map(b=>({label:b.ariaLabel||b.innerText,rect:b.getBoundingClientRect().toJSON()})),shareVisible:[...d.querySelectorAll('button')].some(b=>b.textContent.includes('Bagikan'))}})()")
        assert result['portal'] == 'BODY' and not result['shareVisible'], result
        if ev("document.querySelector('[aria-label=\"Rapor progres mingguan\"]').textContent.includes('Mulai dari satu latihan')"):
            score = ev("(()=>{const d=document.querySelector('[aria-label=\"Rapor progres mingguan\"]');return [...d.querySelectorAll('span')].find(s=>s.textContent==='Skor latihan').parentElement.textContent})()")
            assert 'Belum ada penilaian' in score and 'Mumtaz' not in score and '—' in score, score
        for button in result['buttons']:
            r = button['rect']
            assert r['height'] >= 44 and r['width'] >= 44, button
        card = result['card']
        assert card['top'] >= 0 and card['bottom'] <= height+1 and card['left'] >= 0 and card['right'] <= width+1, result
        assert ev("(()=>{const d=document.querySelector('[aria-label=\"Rapor progres mingguan\"]');return d.firstElementChild.scrollWidth<=d.firstElementChild.clientWidth+1})()"), result
        for chart in ['Ayat', 'Skor', 'Waktu', 'Porsi']:
            selector = "[...document.querySelectorAll('[aria-label=\"Rapor progres mingguan\"] button[aria-pressed]')].find(b=>b.innerText.trim()==="+json.dumps(chart)+")"
            # Desktop uses longer labels for the same four controls.
            if width >= 640:
                desktop = {'Ayat': 'Aktivitas', 'Skor': 'Kelancaran', 'Waktu': 'Durasi', 'Porsi': 'Status'}[chart]
                selector = "[...document.querySelectorAll('[aria-label=\"Rapor progres mingguan\"] button[aria-pressed]')].find(b=>b.innerText.trim()==="+json.dumps(desktop)+")"
            tap(selector)
            assert ev('('+selector+').ariaPressed') == 'true'
        tap("document.querySelector('[aria-label=\"Pekan sebelumnya\"]')")
        assert ev("!document.querySelector('[aria-label=\"Pekan berikutnya\"]').disabled")
        tap("document.querySelector('[aria-label=\"Pekan berikutnya\"]')")
        assert ev("document.querySelector('[aria-label=\"Pekan berikutnya\"]').disabled")
        if width == 320:
            shot = call('Page.captureScreenshot', {'format': 'png'})
            Path('artifacts/android/deferred-report-320.png').write_bytes(base64.b64decode(shot['data']))
        subprocess.run(['adb', 'shell', 'input', 'keyevent', '4'], check=True)
        ready("!document.querySelector('[aria-label=\"Rapor progres mingguan\"]')")
        rows.append(result)
        print(f'PASS: report controls, four chart tabs and native Back at {width}x{height}', flush=True)
    call('Emulation.clearDeviceMetricsOverride')
    # Deliberately fail only the heavy chart chunk, with HTTP/SW caches bypassed.
    call('Network.enable')
    call('Network.setCacheDisabled', {'cacheDisabled': True})
    call('Network.setBypassServiceWorker', {'bypass': True})
    call('Network.setBlockedURLs', {'urls': ['*progress-charts*', '*charts-vendor*']})
    load_dashboard()
    ev("document.querySelector('[data-deferred-learning-chart]').scrollIntoView({block:'center'});true")
    ready("document.querySelector('[data-deferred-learning-chart]').textContent.includes('Grafik belum dapat dimuat')")
    assert ev("!!document.querySelector('nav[aria-label=\"Navigasi Utama\"]')")
    tap("[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Tahfiz'))")
    ready("location.hash==='#/tahfiz'")
    rows.append({'chartLoadFailure': 'Localized error; navigation to Tahfiz still works'})
    Path('artifacts/android/deferred-progress-audit.json').write_text(json.dumps(rows, indent=2))
    print(json.dumps(rows, indent=2), flush=True)
finally:
    try:
        call('Emulation.clearDeviceMetricsOverride')
        call('Network.setBlockedURLs', {'urls': []})
        call('Network.setCacheDisabled', {'cacheDisabled': False})
        call('Network.setBypassServiceWorker', {'bypass': False})
        ev("document.querySelector('[aria-label=\"Tutup rapor mingguan\"]')?.click();true")
        ev("localStorage." + ('removeItem' if saved_share is None else 'setItem') + "('cahaya_tahfiz_hide_share_quick_action'" + ('' if saved_share is None else ','+json.dumps(saved_share)) + ");true")
        load_dashboard()
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
