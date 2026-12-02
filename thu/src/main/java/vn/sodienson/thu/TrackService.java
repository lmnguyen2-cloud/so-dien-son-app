package vn.sodienson.thu;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/** Ghi vị trí người đi thu trong ca làm (kể cả khi tắt màn hình), có thông báo cố định để người dùng biết. */
public class TrackService extends Service implements LocationListener {
  static final String CH = "track", PREF = "thu";
  static final long EVERY_MS = 2 * 60 * 1000L;      // tối thiểu 2 phút / điểm
  static final float EVERY_M = 30f;                   // hoặc đi được 30 m
  static final long FLUSH_MS = 5 * 60 * 1000L;        // gửi lên máy chủ mỗi 5 phút
  private LocationManager lm;
  private final Handler h = new Handler(Looper.getMainLooper());
  private final Runnable flusher = new Runnable() { public void run() { flush(); h.postDelayed(this, FLUSH_MS); } };

  static boolean isOn(Context c) { return c.getSharedPreferences(PREF, MODE_PRIVATE).getBoolean("trackOn", false); }

  @Override public void onCreate() {
    super.onCreate();
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CH, "Ca đi thu (vị trí)", NotificationManager.IMPORTANCE_LOW));
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    Intent open = new Intent(this, MainActivity.class);
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
    Notification n = nb.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Đang trong ca đi thu")
      .setContentText("Thu Điện đang chia sẻ vị trí với chủ đại lý. Mở app › Kết thúc ca để tắt.").setOngoing(true).setContentIntent(pi).build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); else startForeground(7, n);
    lm = (LocationManager) getSystemService(LOCATION_SERVICE);
    try {
      if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, EVERY_MS, EVERY_M, this, Looper.getMainLooper());
      if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, EVERY_MS, EVERY_M, this, Looper.getMainLooper());
    } catch (SecurityException e) { stopSelf(); return START_NOT_STICKY; }
    h.removeCallbacks(flusher); h.postDelayed(flusher, FLUSH_MS);
    return START_STICKY;
  }

  private long lastT = 0;
  @Override public void onLocationChanged(Location l) {
    long now = System.currentTimeMillis();
    if (now - lastT < EVERY_MS / 2 && l.getProvider().equals(LocationManager.NETWORK_PROVIDER)) return; // ưu tiên GPS, bớt điểm trùng
    lastT = now;
    SharedPreferences p = getSharedPreferences(PREF, MODE_PRIVATE);
    try {
      JSONArray a = new JSONArray(p.getString("buf", "[]"));
      a.put(new JSONArray().put(now).put(l.getLatitude()).put(l.getLongitude()).put(Math.round(l.getAccuracy())));
      while (a.length() > 2000) a.remove(0);
      p.edit().putString("buf", a.toString()).putString("lastLoc", l.getLatitude() + "," + l.getLongitude() + "," + Math.round(l.getAccuracy()) + "," + now).apply();
      if (a.length() >= 10) flush();
    } catch (Exception ignored) { }
  }
  @Override public void onStatusChanged(String s, int i, Bundle b) { }
  @Override public void onProviderEnabled(String s) { }
  @Override public void onProviderDisabled(String s) { }

  private volatile boolean busy = false;
  void flush() {
    if (busy) return; busy = true;
    new Thread(() -> {
      try {
        SharedPreferences p = getSharedPreferences(PREF, MODE_PRIVATE);
        String url = p.getString("url", ""), pin = p.getString("pin", "");
        JSONArray a = new JSONArray(p.getString("buf", "[]"));
        if (url.isEmpty() || pin.isEmpty() || a.length() == 0) return;
        int n = Math.min(a.length(), 25);
        JSONArray part = new JSONArray(); for (int i = 0; i < n; i++) part.put(a.get(i));
        JSONObject q = new JSONObject().put("a", "track").put("pin", pin).put("pts", part);
        HttpURLConnection c = (HttpURLConnection) new URL(url + "?q=" + URLEncoder.encode(q.toString(), "UTF-8")).openConnection();
        c.setConnectTimeout(20000); c.setReadTimeout(40000); c.setInstanceFollowRedirects(true);
        if (c.getResponseCode() == 200) {
          InputStream in = c.getInputStream(); byte[] buf = new byte[4096]; StringBuilder sb = new StringBuilder(); int r; while ((r = in.read(buf)) > 0) sb.append(new String(buf, 0, r, "UTF-8"));
          if (sb.indexOf("\"ok\":true") >= 0) {
            JSONArray cur = new JSONArray(p.getString("buf", "[]")), rest = new JSONArray();
            for (int i = n; i < cur.length(); i++) rest.put(cur.get(i));
            p.edit().putString("buf", rest.toString()).putLong("lastSent", System.currentTimeMillis()).apply();
          }
        }
      } catch (Exception ignored) { } finally { busy = false; }
    }).start();
  }

  @Override public void onDestroy() {
    h.removeCallbacks(flusher);
    try { if (lm != null) lm.removeUpdates(this); } catch (Exception ignored) { }
    flush();
    super.onDestroy();
  }
  @Override public IBinder onBind(Intent i) { return null; }
}
