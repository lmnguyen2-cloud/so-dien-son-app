package vn.sodienson.kho;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONObject;

import java.util.Iterator;

/** Nhắc sắp hết giờ giữ đơn: hiện thông báo đúng giờ; khởi động lại máy thì đặt lại các nhắc. */
public class AlarmReceiver extends BroadcastReceiver {
  static final String CH = "hold";
  static final String PREF = "kho_alarms";

  static void schedule(Context c, String id, long when, String title, String text) {
    try {
      SharedPreferences p = c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
      JSONObject all = new JSONObject(p.getString("alarms", "{}"));
      all.put(id, new JSONObject().put("w", when).put("t", title).put("x", text));
      p.edit().putString("alarms", all.toString()).apply();
    } catch (Exception ignored) { }
    set(c, id, when, title, text);
  }
  private static PendingIntent pi(Context c, String id, String title, String text) {
    Intent i = new Intent(c, AlarmReceiver.class).setAction("vn.sodienson.kho.HOLD." + id).putExtra("id", id).putExtra("t", title).putExtra("x", text);
    return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }
  private static void set(Context c, String id, long when, String title, String text) {
    if (when < System.currentTimeMillis() - 60000) return;
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi(c, id, title, text));
  }
  static void cancel(Context c, String id) {
    try {
      SharedPreferences p = c.getSharedPreferences(PREF, Context.MODE_PRIVATE);
      JSONObject all = new JSONObject(p.getString("alarms", "{}")); all.remove(id); p.edit().putString("alarms", all.toString()).apply();
    } catch (Exception ignored) { }
    ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(pi(c, id, "", ""));
  }

  @Override public void onReceive(Context c, Intent i) {
    if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) {
      try {
        JSONObject all = new JSONObject(c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString("alarms", "{}"));
        for (Iterator<String> it = all.keys(); it.hasNext(); ) { String k = it.next(); JSONObject o = all.getJSONObject(k); set(c, k, o.getLong("w"), o.getString("t"), o.getString("x")); }
      } catch (Exception ignored) { }
      return;
    }
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CH, "Nhắc giờ giữ đơn", NotificationManager.IMPORTANCE_HIGH));
    String id = i.getStringExtra("id");
    Intent open = new Intent(c, MainActivity.class).putExtra("alarm", id).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent tap = PendingIntent.getActivity(c, id == null ? 0 : id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
    nm.notify(id == null ? 1 : id.hashCode(), b.setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle(i.getStringExtra("t"))
      .setContentText(i.getStringExtra("x")).setStyle(new Notification.BigTextStyle().bigText(i.getStringExtra("x"))).setAutoCancel(true).setContentIntent(tap).build());
  }
}
