"""Restore the physical Android view after CDP device emulation.

clearDeviceMetricsOverride alone can leave a WebView compositor at the emulated
surface size. Recreate only the isolated audit Activity and reconnect its socket.
Never use this helper against a learner's distribution package.
"""
import json
import subprocess
import time
import urllib.request
import websocket

PACKAGE = 'com.cahayatahfidz.audit.gpu'
def restore_native_viewport(port=9223):
    subprocess.run(['adb','shell','am','force-stop',PACKAGE], check=True, capture_output=True)
    subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'], check=True, capture_output=True)
    subprocess.run(['adb','shell','wm','dismiss-keyguard'], check=True, capture_output=True)
    subprocess.run(['adb','shell','am','start','-W','-n',PACKAGE+'/.MainActivity'], check=True, capture_output=True)
    for _ in range(100):
        pid = subprocess.run(['adb','shell','pidof',PACKAGE], capture_output=True, text=True).stdout.strip()
        if pid:
            subprocess.run(['adb','forward',f'tcp:{port}','localabstract:webview_devtools_remote_'+pid], check=True, capture_output=True)
            try:
                page = next((p for p in json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json',timeout=2)) if p['type']=='page' and p.get('url','').startswith('https://cahayatahfidz.brightacademy.sch.id/')), None)
                if page:
                    connection=websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True, timeout=3)
                    try:
                        connection.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':"!!document.querySelector('[data-puzzle-entry]') && Math.abs(innerWidth-screen.width)<2 && Math.abs(visualViewport.scale-1)<.01",'returnByValue':True}}))
                        while True:
                            response=json.loads(connection.recv())
                            if response.get('id')==1:
                                if response.get('result',{}).get('result',{}).get('value') is True: return
                                break
                    finally: connection.close()
            except Exception: pass
        time.sleep(.1)
    raise RuntimeError('Physical Android WebView was not restored')
