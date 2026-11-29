from pathlib import Path
import subprocess,time,json
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
before = subprocess.check_output(['adb', 'shell', 'dumpsys', 'notification', '--noredact'], text=True)
assert not any('pkg=com.cahayatahfidz.audit.gpu' in block.split('\n', 1)[0] and 'Uji pengingat latar belakang' in block for block in before.split('NotificationRecord(')), 'Dismiss the previous self-test notification first; stale notifications cannot count as delivery.'
status=ev('({permission:AndroidCahayaTahfidz.getNotificationPermission(),exact:AndroidCahayaTahfidz.canScheduleExactAlarms(),scheduled:AndroidCahayaTahfidz.scheduleTestNotification()})')
assert status['permission']=='granted' and status['exact'] and status['scheduled'],status
ws.close()
subprocess.run(['adb','shell','input','keyevent','KEYCODE_HOME'],check=True)
subprocess.run(['adb','shell','am','kill','com.cahayatahfidz.audit.gpu'],check=True)
time.sleep(1)
status['pidAfterHomeAndKill']=subprocess.run(['adb','shell','pidof','com.cahayatahfidz.audit.gpu'],capture_output=True,text=True).stdout.strip()
start=time.monotonic()
while time.monotonic()-start<50:
 dump=subprocess.run(['adb','shell','dumpsys','notification','--noredact'],capture_output=True,text=True,check=True).stdout
 blocks=dump.split('NotificationRecord(')
 # Limit output to our package, never other apps' notifications.
 owned=[b for b in blocks if 'pkg=com.cahayatahfidz.audit.gpu' in b.split('\n',1)[0] and 'Uji pengingat latar belakang' in b]
 if owned:
  status.update(delivered=True,secondsAfterHome=round(time.monotonic()-start,1),ownNotificationExcerpt='\n'.join(line for line in owned[0].splitlines() if any(k in line for k in ['pkg=','android.title=','android.text=','mChannel=','vibration='])))
  break
 time.sleep(2)
else:raise AssertionError('No own background notification after 50 seconds')
Path('artifacts/android/native-background-notification.json').write_text(json.dumps(status,indent=2));print(json.dumps(status,indent=2))
subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True)
subprocess.run(['adb','shell','cmd','statusbar','expand-notifications'],check=True)
with Path('artifacts/android/native-background-notification.png').open('wb') as image: subprocess.run(['adb','exec-out','screencap','-p'],stdout=image,check=True)
