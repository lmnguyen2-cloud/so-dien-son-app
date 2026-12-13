package vn.sodienson.kho;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// App "Kho Đơn" cho khách/CTV lấy đơn: trang Kho (assets) + trang otpsms riêng ("Trạm check") để khách tự đăng nhập và tự check cước.
public class MainActivity extends Activity {
  private WebView kho, otp;
  private Button bKho, bOtp;
  private String coreJs = "";
  private String[] pending = null;
  private boolean otpLoaded = false;
  private static final String OTP_URL = "https://otpsms.pro/Electric";
  private static final String ZALO = "com.zing.zalo";

  @Override protected void onCreate(Bundle s) {
    super.onCreate(s);
    coreJs = readAsset("core.js");
    getWindow().setStatusBarColor(Color.parseColor("#0F7A55"));
    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
    FrameLayout frame = new FrameLayout(this);
    kho = makeWeb(); otp = makeWeb();
    frame.addView(kho, new FrameLayout.LayoutParams(-1, -1)); frame.addView(otp, new FrameLayout.LayoutParams(-1, -1));
    root.addView(frame, new LinearLayout.LayoutParams(-1, 0, 1f));
    LinearLayout bar = new LinearLayout(this); bar.setOrientation(LinearLayout.HORIZONTAL); bar.setBackgroundColor(Color.parseColor("#0F7A55"));
    bKho = tabBtn("Kho đơn"); bOtp = tabBtn("Trạm check (otpsms)");
    bar.addView(bKho, new LinearLayout.LayoutParams(0, -2, 1f)); bar.addView(bOtp, new LinearLayout.LayoutParams(0, -2, 1f));
    root.addView(bar, new LinearLayout.LayoutParams(-1, -2));
    setContentView(root);
    final View decor = getWindow().getDecorView();
    root.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
      android.graphics.Rect r = new android.graphics.Rect(); decor.getWindowVisibleDisplayFrame(r);
      int h = decor.getRootView().getHeight(); boolean kb = h > 0 && (h - r.bottom) > h * 0.15;
      int v = kb ? View.GONE : View.VISIBLE; if (bar.getVisibility() != v) bar.setVisibility(v);
    });
    CookieManager cm = CookieManager.getInstance(); cm.setAcceptCookie(true); cm.setAcceptThirdPartyCookies(otp, true);
    kho.setWebViewClient(new WebViewClient());
    otp.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return false; }
      @Override public void onPageFinished(WebView v, String url) {
        CookieManager.getInstance().flush();
        if (url != null && url.toLowerCase().contains("otpsms.pro/electric")) {
          otp.evaluateJavascript(coreJs, null);
          if (pending != null) { String[] p = pending; pending = null; runCheck(p[0]); }
        } else if (pending != null && url != null && url.toLowerCase().contains("login")) {
          pending = null;
          toKho("__sdsDone", "{\"rows\":[],\"stop\":\"Chưa đăng nhập otpsms — bấm 'Trạm check (otpsms)' ở dưới, tự đăng nhập tài khoản của anh/chị, rồi quay lại bấm Check cước.\"}");
        }
      }
    });
    kho.loadUrl("file:///android_asset/index.html");
    bKho.setOnClickListener(v -> show(true));
    bOtp.setOnClickListener(v -> { loadOtp(); show(false); });
    show(true);
  }

  private void loadOtp() { if (!otpLoaded) { otpLoaded = true; otp.loadUrl(OTP_URL); } }
  private boolean onElectric() { String u = otp.getUrl(); return u != null && u.toLowerCase().contains("otpsms.pro/electric"); }
  private void toKho(String fn, String json) { kho.post(() -> kho.evaluateJavascript("window." + fn + "&&window." + fn + "(" + json + ")", null)); }
  private void runCheck(String codesJson) {
    String js = coreJs + ";(async function(){try{var R=await SDSCore.run(" + codesJson + ",{server:'',fallback:true,onProgress:function(t){Native.progress(t)}});Native.done(JSON.stringify(R))}catch(e){Native.done(JSON.stringify({rows:[],stop:'Lỗi: '+e.message}))}})();";
    otp.evaluateJavascript(js, null);
  }
  private String readAsset(String n) {
    try (InputStream in = getAssets().open(n)) { ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int k; while ((k = in.read(buf)) > 0) bo.write(buf, 0, k); return bo.toString("UTF-8"); } catch (Exception e) { return ""; }
  }
  private WebView makeWeb() {
    WebView w = new WebView(this); WebSettings st = w.getSettings();
    st.setJavaScriptEnabled(true); st.setDomStorageEnabled(true); st.setAllowFileAccess(true); st.setLoadWithOverviewMode(true); st.setUseWideViewPort(true);
    st.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    w.addJavascriptInterface(new Bridge(), "Native"); return w;
  }
  private Button tabBtn(String t) { Button b = new Button(this); b.setText(t); b.setAllCaps(false); b.setTextColor(Color.WHITE); b.setBackgroundColor(Color.TRANSPARENT); b.setGravity(Gravity.CENTER); return b; }
  private void show(boolean isKho) {
    kho.setVisibility(isKho ? View.VISIBLE : View.GONE); otp.setVisibility(isKho ? View.GONE : View.VISIBLE);
    bKho.setAlpha(isKho ? 1f : .6f); bOtp.setAlpha(isKho ? .6f : 1f);
    if (isKho) kho.evaluateJavascript("window.__resume&&window.__resume()", null);
  }
  @Override public void onBackPressed() {
    if (otp.getVisibility() == View.VISIBLE) { if (otp.canGoBack()) otp.goBack(); else show(true); return; }
    super.onBackPressed();
  }
  @Override protected void onResume() { super.onResume(); if (kho != null && kho.getVisibility() == View.VISIBLE) kho.evaluateJavascript("window.__resume&&window.__resume()", null); }

  class Bridge {
    @JavascriptInterface public void copy(String t) {
      runOnUiThread(() -> { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); cm.setPrimaryClip(ClipData.newPlainText("Kho Don", t)); Toast.makeText(MainActivity.this, "Đã copy", Toast.LENGTH_SHORT).show(); });
    }
    @JavascriptInterface public void shareZalo(String text) {
      runOnUiThread(() -> {
        Intent i = new Intent(Intent.ACTION_SEND); i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT, text);
        Intent z = new Intent(i); z.setPackage(ZALO);
        if (z.resolveActivity(getPackageManager()) != null) { try { startActivity(z); return; } catch (Exception e) { } }
        startActivity(Intent.createChooser(i, "Gửi qua"));
      });
    }
    @JavascriptInterface public void check(String codesJson) {
      runOnUiThread(() -> {
        loadOtp();
        if (!onElectric()) { pending = new String[]{ codesJson }; toKho("__sdsProgress", JSONObject.quote("Đang mở trang otpsms…")); otp.loadUrl(OTP_URL); return; }
        runCheck(codesJson);
      });
    }
    @JavascriptInterface public void schedule(String id, double when, String title, String text) {
      runOnUiThread(() -> {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, 7);
        AlarmReceiver.schedule(MainActivity.this, id, (long) when, title, text);
      });
    }
    @JavascriptInterface public void unschedule(String id) { AlarmReceiver.cancel(MainActivity.this, id); }
    @JavascriptInterface public void openTram() { runOnUiThread(() -> { loadOtp(); show(false); }); }
    @JavascriptInterface public void progress(String t) { toKho("__sdsProgress", JSONObject.quote(t)); }
    @JavascriptInterface public void done(String json) { toKho("__sdsDone", json); }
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
        final String o = out; final int cd = code;
        kho.post(() -> kho.evaluateJavascript("window.__httpDone&&window.__httpDone(" + JSONObject.quote(id) + "," + JSONObject.quote(String.valueOf(cd)) + "," + JSONObject.quote(o) + ")", null));
      }).start();
    }
  }
}
