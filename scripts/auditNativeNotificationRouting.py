from pathlib import Path
import re,xml.etree.ElementTree as ET
exec(Path('scripts/auditLearningMenus.py').read_text().split('\nroutes=')[0])
def alarms():
 dump=subprocess.check_output(['adb','shell','dumpsys','alarm'],text=True)
 return re.findall(r'^\s+RTC_WAKEUP #\d+: Alarm\{[^\n]* com\.cahayatahfidz\.audit\.gpu\}',dump,re.M)
config=ev("JSON.stringify({reminders:JSON.parse(localStorage.getItem('cahaya_tahfiz_reminder_settings')||'[]'),prayer:JSON.parse(localStorage.getItem('cahaya_tahfiz_prayer_reminder_settings')||'{\"enabled\":false}'),location:JSON.parse(localStorage.getItem('cahaya_tahfiz_prayer_location')||'{\"latitude\":-6.2088,\"longitude\":106.8456}')})")
try:
 assert ev("AndroidCahayaTahfidz.scheduleNotifications('{\"reminders\":[],\"prayer\":{\"enabled\":false}}')")
 time.sleep(.2);assert len(alarms())==0,alarms()
 assert ev('AndroidCahayaTahfidz.scheduleNotifications('+json.dumps(config)+')');time.sleep(.2)
 restored=len(alarms());assert restored==3,restored
 assert ev("AndroidCahayaTahfidz.showNotification('Uji tujuan pengingat','Ketuk untuk membuka Ibadah','/#/ibadah','cahaya-routing-test')")
 subprocess.run(['adb','shell','input','keyevent','KEYCODE_WAKEUP'],check=True);subprocess.run(['adb','shell','wm','dismiss-keyguard'],check=True)
 subprocess.run(['adb','shell','cmd','statusbar','expand-notifications'],check=True);time.sleep(.8)
 subprocess.run(['adb','shell','uiautomator','dump','/sdcard/cahaya-routing.xml'],capture_output=True,check=True)
 tree=ET.fromstring(subprocess.check_output(['adb','shell','cat','/sdcard/cahaya-routing.xml']))
 node=next(n for n in tree.iter('node') if n.get('text')=='Uji tujuan pengingat')
 nums=list(map(int,re.findall(r'\d+',node.get('bounds'))));subprocess.run(['adb','shell','input','tap',str((nums[0]+nums[2])//2),str((nums[1]+nums[3])//2)],check=True)
 time.sleep(.5);ready("location.hash==='#/ibadah'")
 rows={'disabledRemindersCancelAllAlarms':True,'restoredAlarms':restored,'notificationClickRoute':ev('location.hash'),'exact':ev('AndroidCahayaTahfidz.canScheduleExactAlarms()')}
 Path('artifacts/android/native-notification-routing.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows,indent=2))
finally:
 ev('AndroidCahayaTahfidz.scheduleNotifications('+json.dumps(config)+');true');ev("location.hash='#/beranda';true");ws.close()
