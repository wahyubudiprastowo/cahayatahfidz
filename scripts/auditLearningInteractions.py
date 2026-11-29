from pathlib import Path
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
rows=[]
def route(value):
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True);subprocess.run(['adb','shell','wm','dismiss-keyguard'],check=True)
 ev("location.hash='#/"+value+"';true");time.sleep(.25);ready("!!document.querySelector('main')&&!document.querySelector('main').innerText.includes('Menyiapkan halaman')")
def btn(text):return "[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()==="+json.dumps(text)+")"
try:
 call('Emulation.setDeviceMetricsOverride',{'width':320,'height':640,'deviceScaleFactor':2.75,'mobile':True})
 route('tahfiz/dengar');ready("!!document.querySelector('[aria-label=\"Ayat Berikutnya\"]')")
 tap(btn('7x'));assert ev(btn('7x')+".className.includes('bg-[#08B9EF]')")
 rows.append({'route':'Dengar','repeat7':'actual touch and selected state pass'})
 route('alquran/iqra');ready("!!document.querySelector('[title=\"Halaman Berikutnya\"]')")
 tap("document.querySelector('[title=\"Halaman Berikutnya\"]')");assert ev("[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith('Halaman 2 /'))")
 tap("document.querySelector('[title=\"Halaman Sebelumnya\"]')")
 tap("[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('Halaman 1 /'))")
 ready("!!document.querySelector('[aria-label=\"Tutup pemilih halaman\"]')")
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_BACK'],check=True);ready("!document.querySelector('[aria-label=\"Tutup pemilih halaman\"]')")
 assert ev("location.hash")=='#/alquran/iqra'
 tap("document.querySelector('[title=\"Klik untuk membuka Lencana & Prestasi Iqra Santri\"]')")
 ready("!!document.querySelector('[aria-label=\"Tutup prestasi Iqra\"]')")
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_BACK'],check=True);ready("!document.querySelector('[aria-label=\"Tutup prestasi Iqra\"]')")
 assert ev("location.hash")=='#/alquran/iqra'
 rows.append({'route':'Iqra','pageNextPrev':True,'pagePickerNativeBack':True,'badgesNativeBack':True})
 route('alquran/asbab');ready("!!document.querySelector('[aria-label^=\"Baca kisah\"]')")
 tap("document.querySelector('[aria-label^=\"Baca kisah\"]')")
 ready("[...document.querySelectorAll('main button')].some(b=>b.textContent.includes('Kembali ke 18 Kisah'))")
 tap("[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Kembali ke 18 Kisah'))")
 ready("!!document.querySelector('[aria-label^=\"Baca kisah\"]')")
 rows.append({'route':'Asbab','storyOpenReturn':True})
 call('Emulation.setDeviceMetricsOverride',{'width':740,'height':360,'deviceScaleFactor':2.75,'mobile':True});time.sleep(.2)
 tap("document.querySelector('[aria-label^=\"Baca kisah\"]')")
 ready("[...document.querySelectorAll('main button')].some(b=>b.textContent.includes('Kembali ke 18 Kisah'))")
 rows.append({'route':'Asbab landscape','storyOpen':True})
 print(json.dumps(rows,indent=2));Path('artifacts/android/learning-interactions.json').write_text(json.dumps(rows,indent=2))
finally:
    try:
        call('Emulation.clearDeviceMetricsOverride');ev("location.hash='#/beranda';true")
    finally:
        try: ws.close()
        finally:
            from androidAuditHarness import restore_native_viewport
            restore_native_viewport()
