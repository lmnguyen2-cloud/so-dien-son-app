package vn.sodienson.thu;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.Looper;
import java.util.HashMap;
import java.util.ArrayList;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Set;
import java.util.UUID;

public class MainActivity extends Activity {
  private WebView web;
  private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
  private static final int BT = 5;
  private Runnable afterPerm = null;

  @Override protected void onCreate(Bundle s) {
    super.onCreate(s);
    web = new WebView(this);
    WebSettings ws = web.getSettings();
    ws.setJavaScriptEnabled(true); ws.setDomStorageEnabled(true); ws.setAllowFileAccess(true);
    web.setWebViewClient(new WebViewClient());
    web.addJavascriptInterface(new Bridge(), "Native");
    setContentView(web);
    web.loadUrl("file:///android_asset/index.html");
    pendingCode = getIntent() == null ? null : getIntent().getStringExtra("code");
  }
  private String pendingCode = null;
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String c = i.getStringExtra("code"); if (c != null) js("__openCode", c); }

  @Override public void onBackPressed() {
    web.evaluateJavascript("window.__back&&window.__back()", v -> { if (!"true".equals(v)) super.onBackPressed(); });
  }

  private void js(String fn, String... args) {
    StringBuilder b = new StringBuilder("window.").append(fn).append("&&window.").append(fn).append("(");
    for (int i = 0; i < args.length; i++) { if (i > 0) b.append(','); b.append(JSONObject.quote(args[i])); }
    b.append(")");
    runOnUiThread(() -> web.evaluateJavascript(b.toString(), null));
  }

  private boolean btGranted() {
    return Build.VERSION.SDK_INT < 31 || checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
  }
  private void withBt(Runnable r) {
    withPerms(new String[]{ Build.VERSION.SDK_INT >= 31 ? Manifest.permission.BLUETOOTH_CONNECT : null }, r,
      () -> js("__printDone", "0", "Chưa cho phép Bluetooth — vào Cài đặt điện thoại › Ứng dụng › Thu Điện › Quyền để bật Thiết bị lân cận."));
  }
  private final HashMap<Integer, Runnable[]> permCb = new HashMap<>();
  private int permSeq = 10;
  /** xin quyền; ok chạy khi quyền ĐẦU TIÊN được cấp (các quyền sau là phụ) */
  private void withPerms(String[] want, Runnable ok, Runnable fail) {
    ArrayList<String> need = new ArrayList<>();
    for (String w : want) if (w != null && checkSelfPermission(w) != PackageManager.PERMISSION_GRANTED) need.add(w);
    String first = null; for (String w : want) if (w != null) { first = w; break; }
    if (need.isEmpty() || first == null) { new Thread(ok).start(); return; }
    int code = ++permSeq; permCb.put(code, new Runnable[]{ ok, fail });
    final String f0 = first;
    permFirst.put(code, f0);
    runOnUiThread(() -> requestPermissions(need.toArray(new String[0]), code));
  }
  private final HashMap<Integer, String> permFirst = new HashMap<>();
  @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
    Runnable[] cb = permCb.remove(req); String first = permFirst.remove(req);
    if (cb == null) return;
    boolean ok = first != null && checkSelfPermission(first) == PackageManager.PERMISSION_GRANTED;
    new Thread(ok ? cb[0] : cb[1]).start();
  }
  private static final String LOC = Manifest.permission.ACCESS_FINE_LOCATION;
  private String[] locPerms(boolean notif) {
    return new String[]{ LOC, Manifest.permission.ACCESS_COARSE_LOCATION, notif && Build.VERSION.SDK_INT >= 33 ? Manifest.permission.POST_NOTIFICATIONS : null };
  }
  private SharedPreferences prefs() { return getSharedPreferences(TrackService.PREF, MODE_PRIVATE); }
  private void oneFix() {
    LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
    try {
      String prov = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
      if (prov == null) { js("__loc", "", "", "", "Định vị (GPS) đang tắt — bật Vị trí trên điện thoại rồi thử lại."); return; }
      final boolean[] done = { false };
      final Location[] best = { null };
      Runnable send = () -> { if (done[0]) return; done[0] = true; Location l = best[0];
        if (l == null) l = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
        if (l == null) l = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
        if (l == null) js("__loc", "", "", "", "Chưa bắt được vị trí — ra chỗ thoáng và thử lại.");
        else js("__loc", String.valueOf(l.getLatitude()), String.valueOf(l.getLongitude()), String.valueOf(Math.round(l.getAccuracy())), ""); };
      android.location.LocationListener li = new android.location.LocationListener() {
        public void onLocationChanged(Location l) { if (best[0] == null || l.getAccuracy() < best[0].getAccuracy()) best[0] = l; if (l.getAccuracy() <= 25) { lm.removeUpdates(this); send.run(); } }
        public void onStatusChanged(String s, int i, Bundle b) { } public void onProviderEnabled(String s) { } public void onProviderDisabled(String s) { } };
      runOnUiThread(() -> { try {
        lm.requestLocationUpdates(prov, 1000, 0, li, Looper.getMainLooper());
        if (!prov.equals(LocationManager.NETWORK_PROVIDER) && lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 1000, 0, li, Looper.getMainLooper());
        new android.os.Handler(Looper.getMainLooper()).postDelayed(() -> { try { lm.removeUpdates(li); } catch (Exception ignored) { } send.run(); }, 20000);
      } catch (SecurityException e) { js("__loc", "", "", "", "Chưa cho phép vị trí"); } });
    } catch (SecurityException e) { js("__loc", "", "", "", "Chưa cho phép vị trí"); }
  }
  private BluetoothAdapter adapter() {
    BluetoothManager m = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
    return m == null ? null : m.getAdapter();
  }

  // Ảnh trắng đen → lệnh ESC/POS raster (GS v 0), in từng khúc để máy in rẻ không tràn bộ đệm
  private static byte[] raster(Bitmap src, int width) {
    Bitmap bm = src.getWidth() == width ? src : Bitmap.createScaledBitmap(src, width, Math.round(src.getHeight() * (float) width / src.getWidth()), true);
    int w = bm.getWidth(), h = bm.getHeight(), bw = (w + 7) / 8;
    int[] px = new int[w * h]; bm.getPixels(px, 0, w, 0, 0, w, h);
    ByteArrayOutputStream o = new ByteArrayOutputStream();
    o.write(0x1B); o.write(0x40);
    final int CH = 96;
    for (int y0 = 0; y0 < h; y0 += CH) {
      int hh = Math.min(CH, h - y0);
      o.write(0x1D); o.write(0x76); o.write(0x30); o.write(0x00);
      o.write(bw & 0xFF); o.write((bw >> 8) & 0xFF); o.write(hh & 0xFF); o.write((hh >> 8) & 0xFF);
      for (int y = y0; y < y0 + hh; y++) for (int xb = 0; xb < bw; xb++) {
        int v = 0;
        for (int bit = 0; bit < 8; bit++) {
          int x = xb * 8 + bit; if (x >= w) continue;
          int c = px[y * w + x], a = Color.alpha(c);
          int lum = a < 128 ? 255 : (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000;
          if (lum < 140) v |= 0x80 >> bit;
        }
        o.write(v);
      }
    }
    o.write(0x1B); o.write(0x64); o.write(4);
    return o.toByteArray();
  }

  class Bridge {
    @JavascriptInterface public boolean isApp() { return true; }
    @JavascriptInterface public String takeCode() { String c = pendingCode; pendingCode = null; return c == null ? "" : c; }
    /** vị trí hiện tại 1 lần → window.__loc(lat,lng,acc,err) */
    @JavascriptInterface public void locate() { withPerms(locPerms(false), MainActivity.this::oneFix, () -> js("__loc", "", "", "", "Chưa cho phép vị trí — vào Cài đặt › Ứng dụng › Thu Điện › Quyền › Vị trí.")); }
    /** bắt đầu ca: ghi vị trí nền (dịch vụ chạy trước, có thông báo cố định) */
    @JavascriptInterface public void trackStart(String url, String pin) {
      prefs().edit().putString("url", url).putString("pin", pin).putBoolean("trackOn", true).apply();
      withPerms(locPerms(true), () -> {
        Intent i = new Intent(MainActivity.this, TrackService.class);
        runOnUiThread(() -> { try { if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); js("__track", "1", ""); } catch (Exception e) { js("__track", "0", "Không bật được: " + e.getMessage()); } });
      }, () -> { prefs().edit().putBoolean("trackOn", false).apply(); js("__track", "0", "Chưa cho phép vị trí — không bắt đầu ca được."); });
    }
    @JavascriptInterface public void trackStop() { prefs().edit().putBoolean("trackOn", false).apply(); stopService(new Intent(MainActivity.this, TrackService.class)); js("__track", "0", ""); }
    @JavascriptInterface public String trackInfo() {
      SharedPreferences p = prefs(); int buf = 0; try { buf = new JSONArray(p.getString("buf", "[]")).length(); } catch (Exception ignored) { }
      return "{\"on\":" + p.getBoolean("trackOn", false) + ",\"buf\":" + buf + ",\"last\":" + JSONObject.quote(p.getString("lastLoc", "")) + ",\"sent\":" + p.getLong("lastSent", 0) + "}";
    }
    /** nhắc hẹn */
    @JavascriptInterface public void schedule(String id, double when, String title, String text) {
      withPerms(new String[]{ Build.VERSION.SDK_INT >= 33 ? Manifest.permission.POST_NOTIFICATIONS : null }, () -> AlarmReceiver.schedule(MainActivity.this, id, (long) when, title, text), () -> AlarmReceiver.schedule(MainActivity.this, id, (long) when, title, text));
    }
    @JavascriptInterface public void unschedule(String id) { AlarmReceiver.cancel(MainActivity.this, id); }
    @JavascriptInterface public String alarms() { return prefs().getString("alarms", "{}"); }
    /** lưu file vào Download/ThuDien; share=true thì mở bảng chia sẻ (Zalo, Drive…) */
    @JavascriptInterface public void saveFile(String name, String b64, String mime, boolean share) {
      Runnable job = () -> {
        try {
          byte[] data = Base64.decode(b64, Base64.DEFAULT);
          Uri uri = null;
          if (Build.VERSION.SDK_INT >= 29) {
            android.content.ContentValues cv = new android.content.ContentValues();
            cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, name); cv.put(android.provider.MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/ThuDien");
            uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(data); }
          } else {
            java.io.File dir = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS), "ThuDien"); dir.mkdirs();
            try (java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(dir, name))) { o.write(data); }
          }
          final Uri u = uri;
          runOnUiThread(() -> {
            if (share && u != null) {
              Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              startActivity(Intent.createChooser(i, "Gửi file Excel"));
            } else Toast.makeText(MainActivity.this, "Đã lưu " + name + " vào Download/ThuDien", Toast.LENGTH_LONG).show();
          });
        } catch (Exception e) { toast("Không lưu được: " + e.getMessage()); }
      };
      if (Build.VERSION.SDK_INT >= 29) new Thread(job).start();
      else withPerms(new String[]{ Manifest.permission.WRITE_EXTERNAL_STORAGE }, job, () -> toast("Chưa cho phép lưu file"));
    }
    @JavascriptInterface public void open(String url) { runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { toast("Không mở được bản đồ"); } }); }
    @JavascriptInterface public void toast(String t) { runOnUiThread(() -> Toast.makeText(MainActivity.this, t, Toast.LENGTH_SHORT).show()); }
    /** mở app khác theo package (vd ViettelPay Pro com.bplus.bankplusbccs); trả "0" nếu máy chưa cài */
    @JavascriptInterface public String openApp(String pkg) {
      Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
      if (i == null) return "0";
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      runOnUiThread(() -> { try { startActivity(i); } catch (Exception e) { toast("Không mở được ứng dụng"); } });
      return "1";
    }
    @JavascriptInterface public void copy(String t) {
      ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
      cm.setPrimaryClip(ClipData.newPlainText("Thu Dien", t));
    }
    @JavascriptInterface public void http(String id, String url) {
      new Thread(() -> {
        int code = 0; String out = "";
        try {
          HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
          c.setInstanceFollowRedirects(true); c.setConnectTimeout(20000); c.setReadTimeout(60000);
          code = c.getResponseCode();
          InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
          if (in != null) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) b.write(buf, 0, n); out = b.toString("UTF-8"); }
        } catch (Exception e) { out = "{\"ok\":false,\"err\":" + JSONObject.quote("Không kết nối được: " + e.getMessage()) + "}"; }
        js("__httpDone", id, String.valueOf(code), out);
      }).start();
    }
    @JavascriptInterface public void printers() {
      withBt(() -> {
        JSONArray a = new JSONArray();
        try {
          BluetoothAdapter ad = adapter();
          if (ad == null) { js("__printers", "[]", "Máy này không có Bluetooth"); return; }
          if (!ad.isEnabled()) { js("__printers", "[]", "Bluetooth đang tắt — bật Bluetooth rồi bấm Tìm lại"); return; }
          Set<BluetoothDevice> ds = ad.getBondedDevices();
          for (BluetoothDevice d : ds) { JSONObject o = new JSONObject(); o.put("name", d.getName() == null ? "(không tên)" : d.getName()); o.put("addr", d.getAddress()); a.put(o); }
          js("__printers", a.toString(), a.length() == 0 ? "Chưa ghép đôi máy in nào — vào Cài đặt Bluetooth của điện thoại, ghép đôi máy in (mã thường là 0000 hoặc 1234) rồi bấm Tìm lại" : "");
        } catch (SecurityException e) { js("__printers", "[]", "Chưa cho phép Bluetooth"); }
        catch (Exception e) { js("__printers", "[]", "Lỗi: " + e.getMessage()); }
      });
    }
    @JavascriptInterface public void print(String addr, String pngB64, int copies) {
      withBt(() -> new Thread(() -> {
        BluetoothSocket sk = null;
        try {
          byte[] png = Base64.decode(pngB64.replaceFirst("^data:image/\\w+;base64,", ""), Base64.DEFAULT);
          Bitmap bm = BitmapFactory.decodeByteArray(png, 0, png.length);
          byte[] data = raster(bm, 384);
          BluetoothAdapter ad = adapter();
          if (ad == null || !ad.isEnabled()) throw new Exception("Bluetooth đang tắt");
          BluetoothDevice d = ad.getRemoteDevice(addr);
          try { ad.cancelDiscovery(); } catch (SecurityException ignored) { }
          try { sk = d.createRfcommSocketToServiceRecord(SPP); sk.connect(); }
          catch (Exception e1) { try { if (sk != null) sk.close(); } catch (Exception ignored) { }
            sk = (BluetoothSocket) d.getClass().getMethod("createRfcommSocket", int.class).invoke(d, 1); sk.connect(); }
          OutputStream os = sk.getOutputStream();
          for (int k = 0; k < Math.max(1, copies); k++) {
            for (int i = 0; i < data.length; i += 1024) { os.write(data, i, Math.min(1024, data.length - i)); os.flush(); Thread.sleep(25); }
          }
          Thread.sleep(400);
          js("__printDone", "1", "");
        } catch (SecurityException e) { js("__printDone", "0", "Chưa cho phép Bluetooth"); }
        catch (Exception e) { js("__printDone", "0", "Không in được: " + (e.getMessage() == null ? e.toString() : e.getMessage()) + ". Kiểm tra máy in đã bật, còn giấy, và ở gần điện thoại."); }
        finally { try { if (sk != null) sk.close(); } catch (Exception ignored) { } }
      }).start());
    }
  }
}
