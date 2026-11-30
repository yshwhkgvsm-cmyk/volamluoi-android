package vn.hungle.vll;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Xoay IP bằng VPN Gate (vpngate.net) trên Android, giống bản Windows / module Mộ Binh:
 * tải danh sách máy chủ → chọn theo nước ưu tiên, xen kẽ cụm máy (/24), bỏ máy lỗi / máy vừa dùng / máy ra IP đã dùng 24 giờ →
 * thêm cấu hình tạm vào app "OpenVPN for Android" (tài khoản vpn/vpn) → nối → IP công khai phải MỚI (chưa dùng 24 giờ) mới tính là đổi được.
 */
final class GateMan {
    static final String API = "http://www.vpngate.net/api/iphone/";
    static final long H24 = 24L * 3600 * 1000;

    static final class Sv { String host, ip, cc, ovpn; int score; }

    private final MainActivity act;
    private final OpenVpnMan vpn;
    private final SharedPreferences sp;
    private JSONObject used, bad, egress;
    private List<Sv> cache; private long cacheAt;
    private String curUuid = "";   // cấu hình VPN Gate đang nối (xóa khi đổi sang máy khác)
    private boolean busy;

    GateMan(MainActivity a, OpenVpnMan v) {
        act = a; vpn = v;
        sp = a.getSharedPreferences("vll_gate", Context.MODE_PRIVATE);
        used = obj(sp.getString("used", "{}")); bad = obj(sp.getString("bad", "{}")); egress = obj(sp.getString("egress", "{}"));
        curUuid = sp.getString("cur", "");
    }
    private static JSONObject obj(String s) { try { return new JSONObject(s); } catch (Exception e) { return new JSONObject(); } }
    private void save() { sp.edit().putString("used", used.toString()).putString("bad", bad.toString()).putString("egress", egress.toString()).putString("cur", curUuid).apply(); }
    private static long now() { return System.currentTimeMillis(); }
    private boolean recently(String ip) { return ip != null && !ip.isEmpty() && used.optLong(ip, 0) > 0 && now() - used.optLong(ip, 0) < H24; }
    private void prune() {
        long t = now();
        for (Iterator<String> it = used.keys(); it.hasNext(); ) { String k = it.next(); if (t - used.optLong(k, 0) > H24) it.remove(); }
        for (Iterator<String> it = bad.keys(); it.hasNext(); ) { String k = it.next(); if (bad.optLong(k, 0) < t) it.remove(); }
    }

    String info() {
        try {
            JSONObject o = new JSONObject();
            boolean ins = vpn.installed();
            o.put("ok", ins);
            if (ins) o.put("msg", "VPN Gate qua app OpenVPN for Android · " + used.length() + " IP đã dùng trong 24 giờ");
            else o.put("why", "Cần cài app \"OpenVPN for Android\" (de.blinkt.openvpn) từ CH Play / F-Droid");
            return o.toString();
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    // ---------- phần thuần (giống windows/vpngate.js) ----------
    static List<Sv> parse(String txt) {
        List<Sv> out = new ArrayList<>();
        if (txt == null) return out;
        for (String ln : txt.split("\r?\n")) {
            if (ln.isEmpty() || ln.charAt(0) == '*' || ln.charAt(0) == '#') continue;
            String[] f = ln.split(",", -1);
            if (f.length < 15 || !f[1].matches("\\d{1,3}(\\.\\d{1,3}){3}")) continue;
            String last = f[f.length - 1];
            if (last.length() < 100 || !last.matches("[A-Za-z0-9+/=]+")) continue;
            Sv s = new Sv(); s.host = f[0]; s.ip = f[1]; s.cc = f[6].toUpperCase(); s.ovpn = last;
            try { s.score = Integer.parseInt(f[2]); } catch (Exception e) { s.score = 0; }
            out.add(s);
        }
        return out;
    }

    List<Sv> order(List<Sv> all, List<String> cc) {
        long t = now();
        Map<Integer, Map<String, List<Sv>>> byRank = new java.util.TreeMap<>();
        for (Sv s : all) {
            int r = cc.indexOf(s.cc); if (r < 0) r = cc.size();
            if (bad.optLong(s.ip, 0) > t || recently(s.ip) || recently(egress.optString(s.ip, ""))) continue;
            String net = s.ip.substring(0, s.ip.lastIndexOf('.'));
            byRank.computeIfAbsent(r, k -> new LinkedHashMap<>()).computeIfAbsent(net, k -> new ArrayList<>()).add(s);
        }
        List<Sv> out = new ArrayList<>();
        for (Map<String, List<Sv>> groups : byRank.values()) {
            List<List<Sv>> gs = new ArrayList<>(groups.values());
            for (List<Sv> g : gs) Collections.sort(g, (a, b) -> b.score - a.score);
            Collections.sort(gs, (a, b) -> b.get(0).score - a.get(0).score);
            for (int k = 0; ; k++) { boolean any = false; for (List<Sv> g : gs) if (g.size() > k) { out.add(g.get(k)); any = true; } if (!any) break; }
        }
        return out;
    }

    /** Cấu hình VPN Gate cho OpenVPN for Android: tài khoản vpn/vpn nội tuyến, mở mã hóa cũ AES-128-CBC của SoftEther, nối nhanh rồi bỏ. */
    static String config(String b64) {
        String t;
        try { t = new String(Base64.decode(b64, Base64.DEFAULT), StandardCharsets.UTF_8); } catch (Exception e) { return ""; }
        if (!t.matches("(?s).*\\bremote\\s+\\S+.*")) return "";
        t = t.replaceAll("(?im)^\\s*(auth-user-pass|data-ciphers|data-ciphers-fallback|connect-retry-max|connect-timeout|resolv-retry|verb)\\b.*$", "#$0");
        return t.replace("\r\n", "\n") + "\n# --- Võ Lâm Lười ---\nconnect-retry-max 1\nconnect-timeout 15\nverb 3\n"
                + "data-ciphers AES-256-GCM:AES-128-GCM:CHACHA20-POLY1305:AES-128-CBC:AES-256-CBC\ndata-ciphers-fallback AES-128-CBC\n"
                + "<auth-user-pass>\nvpn\nvpn\n</auth-user-pass>\n";
    }

    private void fetchList(final ProxyMan.Done cb) {
        if (cache != null && !cache.isEmpty() && now() - cacheAt < 3600_000L) { cb.done("ok"); return; }
        new Thread(() -> {
            String body = null;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(API).openConnection();
                c.setConnectTimeout(20000); c.setReadTimeout(40000); c.setRequestProperty("User-Agent", "Mozilla/5.0");
                InputStream in = c.getInputStream(); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
                while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 8 * 1024 * 1024) break; }
                body = new String(o.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception ignored) {
            } finally { if (c != null) c.disconnect(); }
            final List<Sv> l = parse(body);
            act.main.post(() -> { if (!l.isEmpty()) { cache = l; cacheAt = now(); } cb.done(cache != null && !cache.isEmpty() ? "ok" : "fail"); });
        }).start();
    }

    // ---------- đổi sang máy chủ mới ----------
    /** cc: nước ưu tiên. Xong gọi d với {ok, ip, before, cc, server, via, tries} hoặc {ok:false, why, tries}. */
    void next(final List<String> cc, final int max, final ProxyMan.Done d) {
        if (busy) { d.done(ProxyMan.err("đang đổi VPN Gate")); return; }
        if (!vpn.installed()) { d.done(ProxyMan.err("Cần cài app \"OpenVPN for Android\" (de.blinkt.openvpn)")); return; }
        busy = true;
        final ProxyMan.Done fin = j -> { busy = false; d.done(j); };
        prune();
        ProxyMan.check(null, curJ -> {
            final String cur = ipOf(curJ);
            final String oldUuid = curUuid;
            vpn.set(null, null, offJ -> {            // ngắt máy cũ trước (IP gốc)
                final String base = ipOf(offJ).isEmpty() ? cur : ipOf(offJ);
                if (!cur.isEmpty()) try { if (!used.has(cur)) used.put(cur, now()); } catch (Exception ignored) { }
                fetchList(st -> {
                    if (!"ok".equals(st)) { fin.done(ProxyMan.err("không tải được danh sách máy chủ VPN Gate (vpngate.net)")); return; }
                    List<Sv> ord = order(cache, cc);
                    if (ord.isEmpty()) { fin.done(ProxyMan.err("hết máy chủ VPN Gate chưa dùng trong 24 giờ")); return; }
                    if (ord.size() > max) ord = ord.subList(0, max);
                    tryAt(ord, 0, cur.isEmpty() ? base : cur, base, oldUuid, new JSONArray(), fin);
                });
            });
        });
    }

    private static String ipOf(String j) { try { JSONObject o = new JSONObject(j); return o.optBoolean("ok") ? o.optString("ip", "") : ""; } catch (Exception e) { return ""; } }

    private void tryAt(final List<Sv> ord, final int k, final String before, final String base, final String oldUuid, final JSONArray tries, final ProxyMan.Done d) {
        if (k >= ord.size()) {
            save();
            try { JSONObject o = new JSONObject(); o.put("ok", false); o.put("why", "thử " + tries.length() + " máy chủ VPN Gate đều lỗi"); o.put("tries", tries); d.done(o.toString()); } catch (Exception e) { d.done(ProxyMan.err("VPN Gate lỗi")); }
            return;
        }
        final Sv s = ord.get(k);
        final String cfg = config(s.ovpn);
        final ProxyMan.Done failNext = why -> {
            try { if (!recently(s.ip)) bad.put(s.ip, now() + 2 * 3600_000L); tries.put(s.cc + " " + s.ip + ": " + why); } catch (Exception ignored) { }
            tryAt(ord, k + 1, before, base, oldUuid, tries, d);
        };
        if (cfg.isEmpty()) { failNext.done("cấu hình hỏng"); return; }
        vpn.addTemp("VLL-Gate " + s.cc + " " + s.ip, cfg, addJ -> {
            final String uuid;
            try { JSONObject a = new JSONObject(addJ); if (!a.optBoolean("ok")) { failNext.done(a.optString("why", "OpenVPN không nhận cấu hình")); return; } uuid = a.getString("id"); }
            catch (Exception e) { failNext.done("OpenVPN không nhận cấu hình"); return; }
            vpn.connectMs = 45000;
            vpn.set(uuid, s.cc + " " + s.ip, r -> {
                vpn.connectMs = OpenVpnMan.CONNECT_MS;
                String ip = ipOf(r), why = "";
                if (ip.isEmpty()) { try { why = new JSONObject(r).optString("why", "lỗi"); } catch (Exception e) { why = "lỗi"; } }
                else {
                    try { egress.put(s.ip, ip); } catch (Exception ignored) { }
                    if (ip.equals(before) || ip.equals(base)) why = "IP công khai không đổi";
                    else if (recently(ip)) { why = "ra IP " + ip + " đã dùng trong 24 giờ"; try { used.put(s.ip, now()); } catch (Exception ignored) { } }
                }
                if (!why.isEmpty()) {
                    final String w = why;
                    vpn.set(null, null, x -> { vpn.remove(uuid); failNext.done(w); });
                    return;
                }
                try {
                    used.put(s.ip, now()); used.put(ip, now());
                    if (!oldUuid.isEmpty() && !oldUuid.equals(uuid)) vpn.remove(oldUuid);
                    curUuid = uuid; save();
                    JSONObject o = new JSONObject();
                    o.put("ok", true); o.put("ip", ip); o.put("before", before); o.put("cc", s.cc); o.put("server", s.ip); o.put("host", s.host); o.put("via", "OpenVPN for Android"); o.put("tries", tries);
                    d.done(o.toString());
                } catch (Exception e) { d.done(ProxyMan.err("VPN Gate lỗi: " + e.getMessage())); }
            });
        });
    }

    /** Ngắt VPN Gate và xóa cấu hình tạm. */
    void off(final ProxyMan.Done d) {
        final String u = curUuid; curUuid = ""; save();
        vpn.set(null, null, j -> { vpn.remove(u); d.done(j); });
    }
    boolean on() { return !curUuid.isEmpty(); }
}
