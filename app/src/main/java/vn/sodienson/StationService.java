package vn.sodienson;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Giữ cho tiến trình app sống trong lúc Trạm check đang bật.
 *
 * Lý do: đo ngày 16/12/2026 cho thấy Android dẹp app sau vài phút chạy nền,
 * nên vòng hỏi việc của trạm ngưng hẳn — đặt nhịp 2 giây hay 15 giây đều vô
 * nghĩa khi tiến trình đã chết. Dịch vụ chạy trước + wake lock giữ tiến trình
 * lại; thông báo cố định cho anh Sơn biết trạm còn chạy.
 *
 * Bật/tắt theo đúng nút Bật trạm / Tắt trạm (qua Native.keepOn).
 */
public class StationService extends Service {
  static final String CH = "tram";
  static final int ID = 7;
  private PowerManager.WakeLock wl;

  static void set(Context c, boolean on) {
    Intent i = new Intent(c, StationService.class);
    try {
      if (on) { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); }
      else c.stopService(i);
    } catch (Exception e) { /* trạm vẫn chạy được không có dịch vụ, chỉ dễ bị dẹp hơn */ }
  }

  @Override public void onCreate() {
    super.onCreate();
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel ch = new NotificationChannel(CH, "Trạm check", NotificationManager.IMPORTANCE_LOW);
      ch.setShowBadge(false);
      nm.createNotificationChannel(ch);
    }
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    PendingIntent pi = PendingIntent.getActivity(this, 0,
        new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
        ? new Notification.Builder(this, CH) : new Notification.Builder(this);
    Notification n = b.setContentTitle("Trạm check đang bật")
        .setContentText("Chạm để mở Sổ Điện Sơn")
        .setSmallIcon(android.R.drawable.stat_notify_sync)
        .setContentIntent(pi)
        .setOngoing(true)
        .build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
    else startForeground(ID, n);

    if (wl == null) {
      PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
      wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sds:tram");
      wl.setReferenceCounted(false);
      wl.acquire();
    }
    return START_STICKY;   // Android dẹp thì tự dựng lại
  }

  @Override public void onDestroy() {
    if (wl != null && wl.isHeld()) wl.release();
    wl = null;
    stopForeground(true);
    super.onDestroy();
  }

  @Override public IBinder onBind(Intent i) { return null; }
}
