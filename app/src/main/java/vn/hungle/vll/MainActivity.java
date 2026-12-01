package vn.hungle.vll;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Võ Lâm Lười Android: 1 màn hình. Lớp dưới = các ô game (WebView, mỗi acc 1 hồ sơ riêng), lớp trên = bảng điều khiển (assets/ui).
 * Ô game luôn được bày trên màn hình (bị bảng điều khiển che) để game không bị tạm dừng vẽ.
 */
public class MainActivity extends Activity {
    static final String GAME_URL = BuildConfig.GAME_URL;   // theo bản: Võ Lâm Lười / VLL Luan Pham
    static final String GAME_ORIGIN = GAME_URL.replaceAll("/+$", "");
    static final int MAX_SLOTS = 8;

    final Handler main = new Handler(Looper.getMainLooper());
    final GameSlot[] slots = new GameSlot[MAX_SLOTS];
    FrameLayout root, gameBox;
    WebView ui;
    LinearLayout nav;   // thanh nút nổi khi đang xem game: về bảng điều khiển / lưới / ô kế
    String gameJs = "";
    String mode = "ui";

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        gameJs = readAsset("game/vll-game.js");
        root = new FrameLayout(this);
        gameBox = new FrameLayout(this);
        gameBox.setBackgroundColor(0xFF000000);
        root.addView(gameBox, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        ui = new WebView(this);
        root.addView(ui, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        nav.addView(navBtn("◀ Bảng điều khiển", v -> show("ui")));
        nav.addView(navBtn("▦ Tất cả ô", v -> show("grid")));
        nav.addView(navBtn("Ô kế ▶", v -> nextSlot()));
        nav.addView(navBtn("📷 Soi", v -> soiNow()));
        FrameLayout.LayoutParams nlp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.END);
        nlp.bottomMargin = dp(14); nlp.rightMargin = dp(10);
        root.addView(nav, nlp);
        nav.setVisibility(View.GONE);
        setContentView(root);
        for (int i = 0; i < MAX_SLOTS; i++) slots[i] = new GameSlot(this, i);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        WebSettings s = ui.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        ui.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        ui.setWebChromeClient(new WebChromeClient());   // bật hộp thoại JS (thiếu dòng này confirm() luôn trả "Hủy")
        ui.addJavascriptInterface(new HostBridge(), "VLLHost");
        ui.loadUrl("https://appassets.androidplatform.net/assets/ui/index.html");

        selfTest(getIntent());
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    }

    String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    /** Bày các ô: lưới 2 cột cho mọi ô đang mở; "slot:i" = ô i phủ toàn màn hình; "ui" = bảng điều khiển che lên trên. */
    void layoutSlots() {
        int w = gameBox.getWidth(), h = gameBox.getHeight();
        if (w <= 0 || h <= 0) { gameBox.post(this::layoutSlots); return; }
        int n = 0;
        for (GameSlot g : slots) if (g.web != null) n++;
        int cols = n <= 1 ? 1 : 2, rows = Math.max(1, (n + cols - 1) / cols);
        int cw = w / cols, ch = h / rows, k = 0;
        int focus = mode.startsWith("slot:") ? parseInt(mode.substring(5), -1) : -1;
        for (GameSlot g : slots) {
            if (g.web == null) continue;
            FrameLayout.LayoutParams lp;
            if (g.idx == focus) lp = new FrameLayout.LayoutParams(w, h);
            else { lp = new FrameLayout.LayoutParams(cw - 2, ch - 2); lp.leftMargin = (k % cols) * cw + 1; lp.topMargin = (k / cols) * ch + 1; }
            g.web.setLayoutParams(lp);
            k++;
        }
        if (focus >= 0 && slots[focus].web != null) slots[focus].web.bringToFront();
        boolean onUi = "ui".equals(mode);
        ui.setVisibility(onUi ? View.VISIBLE : View.INVISIBLE);
        if (onUi) ui.bringToFront();
        nav.setVisibility(onUi ? View.GONE : View.VISIBLE);
        if (!onUi) nav.bringToFront();   // thanh nút luôn nằm trên ô game
        root.requestLayout();
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    Button navBtn(String t, View.OnClickListener f) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(14);
        b.setTextColor(0xFFFFFFFF);
        b.setBackgroundColor(0xCCA8321E);
        b.setPadding(dp(14), dp(8), dp(14), dp(8));
        b.setOnClickListener(f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(6);
        b.setLayoutParams(lp);
        return b;
    }

    /** Nút 📷 Soi: chụp giao diện ô đang xem (lưới: mọi ô đang mở) để gửi chỉnh app. */
    void soiNow() {
        int cur = mode.startsWith("slot:") ? parseInt(mode.substring(5), -1) : -1;
        for (int i = 0; i < MAX_SLOTS; i++) if ((cur < 0 || i == cur) && slots[i].web != null) { final int k = i; ui.evaluateJavascript("window.vllSoi&&vllSoi(" + k + ")", null); }
    }

    /** Xem ô game kế tiếp đang mở (vòng lại ô đầu). */
    void nextSlot() {
        int cur = mode.startsWith("slot:") ? parseInt(mode.substring(5), -1) : -1;
        for (int k = 1; k <= MAX_SLOTS; k++) { int i = (cur + k + MAX_SLOTS) % MAX_SLOTS; if (slots[i].web != null) { show("slot:" + i); return; } }
        show("ui");
    }

    static int parseInt(String s, int d) { try { return Integer.parseInt(s); } catch (Exception e) { return d; } }

    void show(String m) { mode = m == null ? "ui" : m; layoutSlots(); }

    /** Tin từ ô game → bảng điều khiển. */
    void deliver(final int i, final String json) {
        main.post(() -> ui.evaluateJavascript("window.vllOnGame&&vllOnGame(" + i + "," + JSONObject.quote(json) + ")", null));
    }

    void proxyDone(final String id, final String json) {
        main.post(() -> ui.evaluateJavascript("window.vllOnProxy&&vllOnProxy(" + JSONObject.quote(id) + "," + JSONObject.quote(json) + ")", null));
    }

    void slotEvent(final int i, final String ev) {
        main.post(() -> ui.evaluateJavascript("window.vllOnSlot&&vllOnSlot(" + i + "," + JSONObject.quote(ev) + ")", null));
    }

    @Override
    protected void onNewIntent(Intent it) { super.onNewIntent(it); selfTest(it); }

    /** Chỉ bản debug (máy ảo kiểm thử): am start ... --ei vllGateTest 6 → đổi VPN Gate 6 lần, ghi logcat "VLLTEST". */
    void selfTest(Intent it) {
        if (it == null || (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
        final int n = it.getIntExtra("vllGateTest", 0);
        if (n <= 0) return;
        String ccs = it.getStringExtra("vllGateCc");
        final java.util.List<String> cc = new java.util.ArrayList<>();
        for (String c : (ccs == null ? "JP,KR,VN,TH" : ccs).split(",")) if (c.trim().length() == 2) cc.add(c.trim().toUpperCase());
        final int[] k = {0, 0};
        final java.util.Set<String> ips = new java.util.HashSet<>();
        final String[] goc = {""};
        android.util.Log.i("VLLTEST", "bắt đầu: " + n + " lần đổi VPN Gate, nước " + cc);
        ProxyMan.check(null, g -> {
            try { goc[0] = new JSONObject(g).optString("ip", ""); } catch (Exception ignored) { }
            android.util.Log.i("VLLTEST", "IP gốc: " + goc[0]);
            main.post(new Runnable() { public void run() {
                final Runnable self = this;
                if (k[0] >= n) {
                    gate().off(r -> {
                        String back = ""; try { back = new JSONObject(r).optString("ip", ""); } catch (Exception ignored) { }
                        android.util.Log.i("VLLTEST", "ngắt VPN → IP " + back + (back.equals(goc[0]) ? " (về IP gốc)" : " (KHÁC IP gốc)"));
                        android.util.Log.i("VLLTEST", "KẾT QUẢ: " + k[1] + "/" + n + " lần đổi ra IP mới · " + (back.equals(goc[0]) ? "VE_GOC" : "KHONG_VE_GOC") + " · XONG");
                    });
                    return;
                }
                k[0]++;
                final long t0 = System.currentTimeMillis();
                gate().next(cc, 12, r -> {
                    long sec = (System.currentTimeMillis() - t0) / 1000;
                    try {
                        JSONObject o = new JSONObject(r);
                        if (o.optBoolean("ok")) {
                            String ip = o.optString("ip"); boolean fresh = !ips.contains(ip) && !ip.equals(goc[0]); ips.add(ip); if (fresh) k[1]++;
                            android.util.Log.i("VLLTEST", "lần " + k[0] + ": OK " + o.optString("before") + " -> " + ip + " (" + o.optString("cc") + " " + o.optString("server") + ", " + sec + "s, thử " + (o.optJSONArray("tries") == null ? 1 : o.optJSONArray("tries").length() + 1) + " máy)" + (fresh ? "" : " TRUNG_IP"));
                        } else android.util.Log.i("VLLTEST", "lần " + k[0] + ": LOI " + o.optString("why") + " (" + sec + "s) " + o.optString("tries", ""));
                        org.json.JSONArray tr = o.optJSONArray("tries");
                        if (tr != null) for (int q = 0; q < tr.length(); q++) android.util.Log.i("VLLTEST", "   x " + tr.optString(q));
                    } catch (Exception e) { android.util.Log.i("VLLTEST", "lần " + k[0] + ": lỗi đọc kết quả " + r); }
                    main.postDelayed(self, 3000);
                });
            }});
        });
    }

    OpenVpnMan vpn;
    OpenVpnMan vpn() { if (vpn == null) vpn = new OpenVpnMan(this); return vpn; }
    GateMan gate;
    GateMan gate() { if (gate == null) gate = new GateMan(this, vpn()); return gate; }
    static java.util.List<String> ccList(JSONObject o) {
        java.util.List<String> l = new java.util.ArrayList<>();
        org.json.JSONArray a = o == null ? null : o.optJSONArray("cc");
        if (a != null) for (int k = 0; k < a.length(); k++) { String c = a.optString(k, "").toUpperCase(); if (c.matches("[A-Z]{2}")) l.add(c); }
        if (l.isEmpty()) { l.add("VN"); l.add("JP"); l.add("KR"); l.add("TH"); }
        return l;
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (vpn != null && vpn.onResult(req, res, data)) return;
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        if (!"ui".equals(mode)) { show("ui"); return; }
        moveTaskToBack(true);   // không đóng app: các ô game vẫn chạy nền
    }

    @Override
    protected void onDestroy() {
        for (GameSlot g : slots) g.close();
        if (ProxyMan.cur != null) ProxyMan.apply(this, null, r -> { });   // tắt app → bỏ proxy
        if (vpn != null) vpn.release();
        try { ui.destroy(); } catch (Exception ignored) { }
        stopService(new Intent(this, KeepAliveService.class));
        super.onDestroy();
    }

    /** Cầu nối cho bảng điều khiển (assets/ui/app.js). Các hàm chạy trên luồng phụ → việc với View chuyển về luồng chính. */
    class HostBridge {
        @JavascriptInterface public void open(final int i, final String creds) { if (ok(i)) main.post(() -> { slots[i].open(creds); layoutSlots(); }); }
        @JavascriptInterface public void reload(final int i, final String creds) { if (ok(i)) main.post(() -> slots[i].reload(creds)); }
        @JavascriptInterface public void close(final int i) { if (ok(i)) main.post(() -> { slots[i].close(); layoutSlots(); }); }
        @JavascriptInterface public void toGame(final int i, final String ch, final String args) { if (ok(i)) main.post(() -> slots[i].toGame(ch, args)); }
        @JavascriptInterface public void show(final String m) { main.post(() -> MainActivity.this.show(m)); }
        @JavascriptInterface public String enc(String s) { return Crypto.enc(s); }
        @JavascriptInterface public String dec(String s) { return Crypto.dec(s); }
        @JavascriptInterface public String multiProfile() { return String.valueOf(WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)); }
        @JavascriptInterface public void dropProfile(final String user) { main.post(() -> GameSlot.dropProfile(user)); }
        @JavascriptInterface public void toast(final String m) { main.post(() -> Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show()); }
        @JavascriptInterface public void keepScreen(final boolean on) {
            main.post(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }
        @JavascriptInterface public void keepAlive(final boolean on) {
            main.post(() -> {
                Intent it = new Intent(MainActivity.this, KeepAliveService.class);
                if (!on) { stopService(it); return; }
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(it); else startService(it);
            });
        }
        @JavascriptInterface public void share(final String text, final String name) {
            main.post(() -> {
                try {
                    File f = new File(getCacheDir(), name == null || name.isEmpty() ? "vll.txt" : name.replaceAll("[^\\w.-]", "_"));
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
                    Intent it = new Intent(Intent.ACTION_SEND);
                    it.setType("text/plain");
                    it.putExtra(Intent.EXTRA_TEXT, text.length() > 90000 ? text.substring(0, 90000) : text);
                    it.putExtra(Intent.EXTRA_SUBJECT, f.getName());
                    startActivity(Intent.createChooser(it, "Gửi bản Soi"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Không gửi được: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
        /** Đổi proxy cho mọi ô (json "null" = về IP thật), kiểm IP xong gọi lại vllOnProxy(id, kết quả). */
        @JavascriptInterface public void setProxy(final String id, final String json) {
            main.post(() -> ProxyMan.apply(MainActivity.this, ProxyMan.parse(json), r -> proxyDone(id, r)));
        }
        /** Chỉ kiểm proxy (không áp cho ô game). */
        @JavascriptInterface public void checkProxy(final String id, final String json) {
            ProxyMan.P p = ProxyMan.parse(json);
            if (p == null) { proxyDone(id, ProxyMan.err("proxy sai dạng")); return; }
            ProxyMan.check(p, r -> proxyDone(id, r), true);
        }
        // ---- OpenVPN (app "OpenVPN for Android") ----
        @JavascriptInterface public String vpnInfo() { return vpn().info(); }
        @JavascriptInterface public String gateInfo() { return gate().info(); }
        @JavascriptInterface public String platform() { return "android"; }
        @JavascriptInterface public String kind() { return BuildConfig.APP_KIND; }
        @JavascriptInterface public String brand() { return getString(R.string.app_name); }
        @JavascriptInterface public String gameUrl() { return GAME_URL; }
        @JavascriptInterface public void vpnList(final String id, final String ignored) { main.post(() -> vpn().list(r -> proxyDone(id, r))); }
        /** json {user,pass}: mở trình chọn tệp .ovpn (chọn nhiều), thêm vào app OpenVPN. */
        @JavascriptInterface public void vpnImport(final String id, final String json) {
            main.post(() -> {
                String u = "", p = "";
                try { JSONObject o = new JSONObject(json); u = o.optString("user", ""); p = o.optString("pass", ""); } catch (Exception ignored) { }
                vpn().pickFiles(u, p, r -> proxyDone(id, r));
            });
        }
        /** json {id,name} → nối cấu hình đó; "null" → ngắt. Xong gọi vllOnProxy(id, {ok, ip | why}). */
        @JavascriptInterface public void vpnSet(final String id, final String json) {
            main.post(() -> {
                String uid = null, nm = null; JSONObject o = null;
                try { if (json != null && !"null".equals(json)) { o = new JSONObject(json); uid = o.optString("id", null); nm = o.optString("name", null); } } catch (Exception ignored) { }
                if (ProxyMan.cur != null) ProxyMan.apply(MainActivity.this, null, r -> { });
                if (o != null && o.optBoolean("gate")) { gate().next(ccList(o), 12, r -> proxyDone(id, r)); return; }   // VPN Gate: tự lấy máy chủ mới
                if (uid == null && gate != null && gate.on()) { gate.off(r -> proxyDone(id, r)); return; }
                vpn().set(uid, nm, r -> proxyDone(id, r));
            });
        }
        boolean ok(int i) { return i >= 0 && i < MAX_SLOTS; }
    }
}
