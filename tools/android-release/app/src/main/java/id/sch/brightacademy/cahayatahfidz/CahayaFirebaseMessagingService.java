package id.sch.brightacademy.cahayatahfidz;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class CahayaFirebaseMessagingService extends FirebaseMessagingService {
    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        getSharedPreferences("cahaya_fcm", MODE_PRIVATE)
            .edit()
            .putString("fcm_token", token)
            .apply();
    }

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        Map<String, String> data = remoteMessage.getData();
        RemoteMessage.Notification notif = remoteMessage.getNotification();
        String title = notif != null && notif.getTitle() != null ? notif.getTitle() : data.get("title");
        String body = notif != null && notif.getBody() != null ? notif.getBody() : data.get("body");
        String url = data.get("url") != null ? data.get("url") : "/#/";
        String tag = data.get("tag") != null ? data.get("tag") : "cahaya-fcm";
        if (title != null && body != null) {
            ReminderReceiver.show(this, title, body, url, tag, false);
        }
    }
}
