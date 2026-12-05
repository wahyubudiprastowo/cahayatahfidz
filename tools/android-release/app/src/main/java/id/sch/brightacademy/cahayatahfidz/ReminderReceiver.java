package id.sch.brightacademy.cahayatahfidz;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import org.json.*;
import java.util.*;

/** OS alarms survive closing the WebView. Settings are private to this APK. */
public final class ReminderReceiver extends android.content.BroadcastReceiver {
    static final String PREFS = "cahaya_reminders", ORIGIN = "https://cahayatahfidz.brightacademy.sch.id";
    static final String ALARM = "id.sch.brightacademy.cahayatahfidz.REMINDER";
    static boolean permitted(Context c) {
        return (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            && (Build.VERSION.SDK_INT < 24 || c.getSystemService(NotificationManager.class).areNotificationsEnabled());
    }
    static boolean exact(Context c) { return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms(); }
    static String target(String value) {
        // Notifications may only open known in-app destinations, never arbitrary URLs/intents.
        if (value != null && value.matches("/#/(beranda|tahfiz(/murojaah)?|ibadah|calendar)")) return value;
        return "/#/beranda";
    }
    static boolean show(Context c, String title, String body, String url, String tag, boolean sound) {
        if (!permitted(c)) return false;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        String channel = sound ? "cahaya_sound_v1" : "cahaya_vibrate_v1";
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(channel, sound ? "Pengingat bersuara" : "Pengingat getaran", NotificationManager.IMPORTANCE_DEFAULT);
            ch.enableVibration(true); ch.setVibrationPattern(new long[]{0,200,100,200});
            if (!sound) ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        int id = (tag == null ? title : tag).hashCode();
        Intent open = new Intent(c, MainActivity.class).putExtra("route", target(url)).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent click = PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, channel) : new Notification.Builder(c);
        builder.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(click);
        if (Build.VERSION.SDK_INT < 26) { builder.setVibrate(new long[]{0,200,100,200}); if(sound) builder.setDefaults(Notification.DEFAULT_SOUND); }
        nm.notify(id,builder.build()); return true;
    }
    static synchronized void configure(Context c, String json) throws JSONException {
        JSONObject config = new JSONObject(json);
        if (json.length()>50000 || config.optJSONArray("reminders")==null || config.getJSONArray("reminders").length()>32) throw new JSONException("Invalid reminders");
        cancel(c);
        c.getSharedPreferences(PREFS,0).edit().putString("config",config.toString()).apply();
        schedule(c);
    }
    static void cancel(Context c) {
        AlarmManager am=c.getSystemService(AlarmManager.class);
        // Fixed bounded slots keep edited/deleted/disabled reminders from leaving stale alarms.
        for (int i=0;i<38;i++) {
            PendingIntent pi=PendingIntent.getBroadcast(c,i,new Intent(c,ReminderReceiver.class).setAction(ALARM),PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
            if(pi!=null){am.cancel(pi);pi.cancel();}
        }
    }
    static synchronized void schedule(Context c) {
        if (!permitted(c)) { cancel(c); return; }
        try {
            JSONObject config=new JSONObject(c.getSharedPreferences(PREFS,0).getString("config","{}"));
            JSONArray list=config.optJSONArray("reminders"); if(list==null)return;
            long now=System.currentTimeMillis();
            for(int i=0;i<list.length();i++) {
                JSONObject r=list.getJSONObject(i);if(!r.optBoolean("enabled"))continue;
                String time=r.optString("time");if(!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))continue;
                Calendar at=Calendar.getInstance();at.set(Calendar.HOUR_OF_DAY,Integer.parseInt(time.substring(0,2)));at.set(Calendar.MINUTE,Integer.parseInt(time.substring(3)));at.set(Calendar.SECOND,0);at.set(Calendar.MILLISECOND,0);
                if(at.getTimeInMillis()<=now)at.add(Calendar.DAY_OF_YEAR,1);
                arm(c,i,at.getTimeInMillis(),r.optString("title"),r.optString("body"),"/#/tahfiz/murojaah",r.optString("tag","reminder-"+i),r.optBoolean("sound"));
            }
            JSONObject prayer=config.optJSONObject("prayer"),loc=config.optJSONObject("location");
            if(prayer==null||loc==null||!prayer.optBoolean("enabled"))return;
            double lat=loc.optDouble("latitude",Double.NaN),lon=loc.optDouble("longitude",Double.NaN);
            if(Double.isNaN(lat)||Double.isInfinite(lat)||Double.isNaN(lon)||Double.isInfinite(lon)||Math.abs(lat)>66||Math.abs(lon)>180)return;
            String[] keys={"fajr","dhuhr","asr","maghrib","isha"},names={"Subuh","Dzuhur","Ashar","Maghrib","Isya"};
            JSONObject selected=prayer.optJSONObject("prayers");if(selected==null)return;
            int before=Math.max(0,Math.min(60,prayer.optInt("minutesBefore",10)));
            for(int i=0;i<5;i++)if(selected.optBoolean(keys[i])) {
                Calendar date=Calendar.getInstance();
                for(int day=0;day<3;day++) {
                    double minutes=prayerMinutes(date,lat,lon)[i];
                    Calendar at=(Calendar)date.clone();at.set(Calendar.HOUR_OF_DAY,0);at.set(Calendar.MINUTE,0);at.set(Calendar.SECOND,0);at.set(Calendar.MILLISECOND,0);at.add(Calendar.MINUTE,(int)Math.round(minutes)-before);
                    if(at.getTimeInMillis()>now) {
                        arm(c,32+i,at.getTimeInMillis(),"Persiapan Sholat "+names[i],before+" menit menuju waktu sholat. Bersiaplah dengan tenang.","/#/ibadah","prayer-"+keys[i],"adzan".equals(prayer.optString("mode")));break;
                    }
                    date.add(Calendar.DAY_OF_YEAR,1);
                }
            }
        }catch(Exception ignored) { /* Missing/invalid settings must never crash boot receiver. */ }
    }
    static void arm(Context c,int slot,long at,String title,String body,String url,String tag,boolean sound) {
        Intent event=new Intent(c,ReminderReceiver.class).setAction(ALARM).putExtra("title",title).putExtra("body",body).putExtra("url",url).putExtra("tag",tag).putExtra("sound",sound).putExtra("at",at);
        PendingIntent pi=PendingIntent.getBroadcast(c,slot,event,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        AlarmManager am=c.getSystemService(AlarmManager.class);
        try { if(exact(c))am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi); }
        catch(SecurityException denied) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi); }
    }
    static double angle(double lat,double decl,double zenith){double l=Math.toRadians(lat);return Math.toDegrees(Math.acos(Math.max(-1,Math.min(1,(Math.cos(Math.toRadians(zenith))-Math.sin(l)*Math.sin(decl))/(Math.cos(l)*Math.cos(decl))))));}
    static double[] prayerMinutes(Calendar date,double lat,double lon) {
        double g=2*Math.PI/365*(date.get(Calendar.DAY_OF_YEAR)-1);
        double eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
        double d=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
        double noon=720-4*lon-eq+date.getTimeZone().getOffset(date.getTimeInMillis())/60000.0;
        double rise=angle(lat,d,90.833),twilight=angle(lat,d,108),asr=angle(lat,d,90-Math.toDegrees(Math.atan(1/(1+Math.tan(Math.abs(Math.toRadians(lat)-d))))));
        return new double[]{noon-4*twilight,noon,noon+4*asr,noon+4*rise,noon+4*twilight};
    }
    @Override public void onReceive(Context context,Intent intent) {
        if(ALARM.equals(intent.getAction())) {
            long at=intent.getLongExtra("at",0),now=System.currentTimeMillis();
            String tag=intent.getStringExtra("tag");
            // Collapse re-delivery without suppressing tomorrow's event. Stale alarms (>1h) are skipped.
            android.content.SharedPreferences p=context.getSharedPreferences(PREFS,0);
            if(at>0&&now-at<3600000&&now>=at-1000&&p.getLong("sent-"+tag,0)!=at&&show(context,intent.getStringExtra("title"),intent.getStringExtra("body"),intent.getStringExtra("url"),tag,intent.getBooleanExtra("sound",false)))p.edit().putLong("sent-"+tag,at).apply();
        }
        schedule(context);
    }
}
