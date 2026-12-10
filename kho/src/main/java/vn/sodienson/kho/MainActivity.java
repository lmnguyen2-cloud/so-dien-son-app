package vn.sodienson.kho;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// App "Kho Đơn" cho khách lấy đơn: trang trong assets, gọi máy chủ Kho đơn (Apps Script) qua Native.http
public class MainActivity extends Activity {
  private WebView web;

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

  @Override protected void onResume() { super.onResume(); if (web != null) web.evaluateJavascript("window.__resume&&window.__resume()", null); }

  private void js(String fn, String... args) {
    StringBuilder b = new StringBuilder("window.").append(fn).append("&&window.").append(fn).append("(");
    for (int i = 0; i < args.length; i++) { if (i > 0) b.append(','); b.append(JSONObject.quote(args[i])); }
    b.append(")");
    runOnUiThread(() -> web.evaluateJavascript(b.toString(), null));
  }

  class Bridge {
    @JavascriptInterface public void copy(String t) {
      ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
      cm.setPrimaryClip(ClipData.newPlainText("Kho Don", t));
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
        } catch (Exception e) { out = "{\"ok\":false,\"err\":" + JSONObject.quote("Không kết nối được — kiểm tra mạng rồi thử lại") + "}"; }
        js("__httpDone", id, String.valueOf(code), out);
      }).start();
    }
  }
}
