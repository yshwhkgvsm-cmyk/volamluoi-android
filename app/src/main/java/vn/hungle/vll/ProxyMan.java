package vn.hungle.vll;

import android.util.Base64;

import androidx.webkit.ProxyConfig;
import androidx.webkit.ProxyController;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executor;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Đổi IP cho mọi ô game bằng proxy (ProxyController của WebView: áp cho cả app).
 * Đổi xong kiểm IP qua chính proxy đó rồi mới báo về bảng điều khiển.
 */
final class ProxyMan {
    static final class P {
        String scheme = "http", host = "", user = "", pass = "";
        int port, relay;   // relay > 0: SOCKS5 → đi qua cổng nội bộ 127.0.0.1:relay (SocksRelay)
        String kieu = "";  // kiểu thật sau khi tự nhận (scheme "auto")
        // [1.8.2] MỌI proxy SOCKS (có hay không user:pass) đều đi qua cổng nội bộ: ô game và bước kiểm IP đi CÙNG một đường
        // (trước đây SOCKS không mật khẩu: ô game dùng SOCKS5 của Chromium, còn kiểm IP dùng SOCKS của Java — Java tự lùi về SOCKS4
        // nên proxy chỉ có SOCKS4 vẫn "kiểm OK" mà ô game mất mạng).
        boolean socks() { return scheme.startsWith("socks"); }
        String rule() { return relay > 0 ? "socks5://127.0.0.1:" + relay : scheme + "://" + host + ":" + port; }
    }

    /** [1.8.2] Tự nhận kiểu proxy: gửi lời chào SOCKS5, trả lời bắt đầu bằng byte 5 → socks5, còn lại → http. null = không nối được. */
    static String detect(String host, int port) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(host, port), 10000);
            s.setSoTimeout(6000);
            OutputStream o = s.getOutputStream(); o.write(new byte[]{5, 2, 0, 2}); o.flush();
            int b = s.getInputStream().read();
            return b == 5 ? "socks5" : "http";
        } catch (java.net.SocketTimeoutException e) {
            return s.isConnected() ? "http" : null;   // nối được nhưng im lặng với lời chào SOCKS5 → proxy HTTP
        } catch (Exception e) {
            return null;
        } finally { try { s.close(); } catch (Exception ignored) { } }
    }
    /** Chuẩn bị (chạy luồng phụ): tự nhận kiểu nếu "auto", mở cổng nội bộ nếu SOCKS. Trả lỗi (tiếng Việt) hoặc null. */
    static String prepare(P p, boolean onlyCheck) {
        if ("auto".equals(p.scheme)) {
            String k = detect(p.host, p.port);
            if (k == null) return "không nối được proxy " + p.host + ":" + p.port;
            p.scheme = k; p.kieu = k;
        }
        if (p.socks() && p.relay <= 0) {
            try { p.relay = onlyCheck ? SocksRelay.check(p.host, p.port, p.user, p.pass) : SocksRelay.use(p.host, p.port, p.user, p.pass); }
            catch (Exception e) { return "không mở được cổng SOCKS5 nội bộ: " + e.getMessage(); }
        }
        return null;
    }

    /** Proxy đang dùng (để trả lời khi proxy hỏi tài khoản). */
    static volatile P cur;

    static P parse(String json) {
        try {
            if (json == null || "null".equals(json)) return null;
            JSONObject o = new JSONObject(json);
            P p = new P();
            p.scheme = o.optString("scheme", "http");
            p.host = o.optString("host", "");
            p.port = o.optInt("port", 0);
            p.user = o.optString("user", "");
            p.pass = o.optString("pass", "");
            return p.host.isEmpty() || p.port <= 0 ? null : p;
        } catch (Exception e) {
            return null;
        }
    }

    interface Done { void done(String resultJson); }

    /** Đặt proxy cho mọi WebView (p = null → bỏ proxy) rồi kiểm IP. */
    static void apply(final MainActivity act, final P p, final Done cb) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) { cb.done(err("WebView của máy không hỗ trợ đổi proxy — cập nhật Android System WebView")); return; }
        final Executor ex = act.main::post;
        try {
            if (p == null) { cur = null; ProxyController.getInstance().clearProxyOverride(ex, () -> check(null, cb)); return; }
            cur = p;
            new Thread(() -> {   // tự nhận kiểu + mở cổng nội bộ chạy ở luồng phụ (có kết nối mạng)
                String e = prepare(p, false);
                if (e != null) { act.main.post(() -> cb.done(err(e))); return; }
                act.main.post(() -> {
                    try { ProxyController.getInstance().setProxyOverride(new ProxyConfig.Builder().addProxyRule(p.rule()).build(), ex, () -> check(p, cb)); }
                    catch (Exception x) { cb.done(err("không đặt được proxy: " + x.getMessage())); }
                });
            }).start();
        } catch (Exception e) {
            cb.done(err("không đặt được proxy: " + e.getMessage()));
        }
    }

    /** Hỏi IP công khai qua proxy p (null = đường thật). Chạy luồng riêng. */
    static void check(final P p, final Done cb) { check(p, cb, false); }
    /** onlyCheck = true: nút Kiểm tra proxy → dùng cổng nội bộ riêng, không đụng proxy đang chạy. */
    static void check(final P p, final Done cb, final boolean onlyCheck) {
        new Thread(() -> {
            String last = "không rõ";
            if (p != null) { String e = prepare(p, onlyCheck); if (e != null) { cb.done(err(e)); return; } SocksRelay.clearErr(onlyCheck); }
            for (String u : new String[]{"http://api.ipify.org", "http://ipv4.icanhazip.com", "http://ifconfig.me/ip"}) {
                HttpURLConnection c = null;
                try {
                    Proxy px = Proxy.NO_PROXY;
                    if (p != null) px = p.socks() ? new Proxy(Proxy.Type.SOCKS, new InetSocketAddress("127.0.0.1", p.relay)) : new Proxy(Proxy.Type.HTTP, new InetSocketAddress(p.host, p.port));
                    c = (HttpURLConnection) new URL(u).openConnection(px);
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(12000);
                    c.setRequestProperty("User-Agent", "curl/8");
                    if (p != null && !p.socks() && !p.user.isEmpty())
                        c.setRequestProperty("Proxy-Authorization", "Basic " + Base64.encodeToString((p.user + ":" + p.pass).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
                    int code = c.getResponseCode();
                    if (code == 407) { last = "proxy báo sai tên đăng nhập / mật khẩu (407)"; break; }
                    if (code != 200) { last = "mã " + code; continue; }
                    String body = read(c.getInputStream());
                    Matcher m = Pattern.compile("\\b(\\d{1,3}(?:\\.\\d{1,3}){3})\\b").matcher(body);
                    if (m.find()) {
                        JSONObject o = new JSONObject();
                        o.put("ok", true);
                        o.put("ip", m.group(1));
                        if (p != null) o.put("kieu", p.socks() ? "socks5" : "http");
                        cb.done(o.toString());
                        return;
                    }
                    last = "trả về lạ";
                } catch (Exception e) {
                    String re = p != null && p.socks() ? SocksRelay.lastErr(onlyCheck) : null;   // lỗi thật ở proxy (sai user:pass, proxy không mở đường…)
                    last = re != null ? re : e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage());
                    if (re != null && re.contains("user:pass")) break;
                } finally {
                    if (c != null) c.disconnect();
                }
            }
            cb.done(err((p == null ? "mạng thật: " : "") + last));
        }).start();
    }

    static String read(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[2048];
        int n;
        while ((n = in.read(b)) > 0 && o.size() < 8192) o.write(b, 0, n);
        return new String(o.toByteArray(), StandardCharsets.UTF_8);
    }

    static String err(String why) {
        try { JSONObject o = new JSONObject(); o.put("ok", false); o.put("why", why); return o.toString(); } catch (Exception e) { return "{\"ok\":false}"; }
    }

    private ProxyMan() { }
}
