package com.cahayatahfidz.audit.gpu;
public final class PrayerSolarProbe {
    public static void main(String[] args) {
        java.util.Calendar date=java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone(args[0]));
        String[] parts=args[3].split("-");
        date.set(Integer.parseInt(parts[0]),Integer.parseInt(parts[1])-1,Integer.parseInt(parts[2]),12,0,0);
        System.out.println(java.util.Arrays.toString(ReminderReceiver.prayerMinutes(date,Double.parseDouble(args[1]),Double.parseDouble(args[2]))));
    }
}
