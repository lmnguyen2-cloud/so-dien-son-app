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
  }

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
    if (btGranted()) { r.run(); return; }
    afterPerm = r;
    runOnUiThread(() -> requestPermissions(new String[]{ Manifest.permission.BLUETOOTH_CONNECT }, BT));
  }
  @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
    if (req == BT) {
      Runnable r = afterPerm; afterPerm = null;
      if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED && r != null) new Thread(r).start();
      else js("__printDone", "0", "Chưa cho phép Bluetooth — vào Cài đặt điện thoại › Ứng dụng › Thu Điện › Quyền để bật Thiết bị lân cận.");
    }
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
    @JavascriptInterface public void toast(String t) { runOnUiThread(() -> Toast.makeText(MainActivity.this, t, Toast.LENGTH_SHORT).show()); }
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
