"""Verify native sound/vibration channel selection in the isolated audit APK.
Does not record other apps' notifications or change device channel preferences.
"""
from pathlib import Path
import re
from androidAuditHarness import restore_native_viewport
restore_native_viewport()
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
try:
 assert ev("typeof AndroidCahayaTahfidz.showNotificationWithMode==='function'"), 'Install the updated audit APK first'
 rows=[]
 for sound in [False,True]:
  title='Audit mode suara' if sound else 'Audit mode getaran'
  assert ev('AndroidCahayaTahfidz.showNotificationWithMode('+','.join(json.dumps(x) for x in [title,'Pengujian kanal pengingat','/#/ibadah','cahaya-audit-mode-'+str(sound),sound])+')')
  time.sleep(.4)
  dump=subprocess.check_output(['adb','shell','dumpsys','notification','--noredact'],text=True)
  blocks=[b for b in dump.split('NotificationRecord(') if 'pkg=com.cahayatahfidz.audit.gpu' in b.split('\n',1)[0] and ('android.title=String ('+title+')') in b]
  assert blocks, title
  header=blocks[0].split('\n',1)[0]
  channel='cahaya_sound_v1' if sound else 'cahaya_vibrate_v1'
  assert 'channel='+channel in header,(title,header[:200])
  rows.append({'mode':'sound' if sound else 'vibrate','channel':channel,'posted':True,'route':'/#/ibadah'})
 Path('artifacts/android/native-notification-modes.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows,indent=2))
finally:
 ws.close();restore_native_viewport()
