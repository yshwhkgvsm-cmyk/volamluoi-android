package vn.hungle.vll;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.IBinder;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import de.blinkt.openvpn.api.APIVpnProfile;
import de.blinkt.openvpn.api.IOpenVPNAPIService;
import de.blinkt.openvpn.api.IOpenVPNStatusCallback;

/**
 * Điều khiển app "OpenVPN for Android" (de.blinkt.openvpn) qua giao diện AIDL của nó:
 * đọc danh sách cấu hình, thêm tệp .ovpn, nối 1 cấu hình rồi chờ CONNECTED và kiểm IP, ngắt.
 * Lần đầu app OpenVPN hỏi "cho phép Võ Lâm Lười điều khiển" → người dùng bấm OK một lần.
 */
final class OpenVpnMan {
    static final String PKG = "de.blinkt.openvpn";
    static final int REQ_API = 7101, REQ_VPN = 7102, REQ_FILE = 7103;
    static final long CONNECT_MS = 75000, DISCONNECT_MS = 8000;
    long connectMs = CONNECT_MS;   // VPN Gate rút ngắn (máy tình nguyện lỗi thì bỏ nhanh)

    interface Done extends ProxyMan.Done { }
    private interface Job { void run(IOpenVPNAPIService s) throws Exception; }

    private final MainActivity act;
    private IOpenVPNAPIService svc;
    private boolean binding;
    private final List<Job> waiting = new ArrayList<>();
    private final List<Done> waitingFail = new ArrayList<>();
    private Runnable afterApprove;
    private Done approveFail;

    // trạng thái hiện tại do app OpenVPN báo
    private volatile String state = "NOPROCESS", stateUuid = "", stateMsg = "";
    private Runnable onState;

    // chọn tệp .ovpn
    private Done fileDone;
    private String fileUser = "", filePass = "";

    OpenVpnMan(MainActivity a) { act = a; }

    boolean installed() {
        try { act.getPackageManager().getPackageInfo(PKG, 0); return true; } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    String info() {
        try {
            JSONObject o = new JSONObject();
            boolean ins = installed();
            o.put("ok", ins);
            if (ins) o.put("msg", "OpenVPN for Android đã cài" + (svc != null ? " · đã kết nối điều khiển" : "") + " · trạng thái " + state);
            else o.put("why", "Chưa cài app \"OpenVPN for Android\" (de.blinkt.openvpn) — cài từ CH Play / F-Droid rồi bấm Đọc lại danh sách");
            return o.toString();
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    private final IOpenVPNStatusCallback.Stub cb = new IOpenVPNStatusCallback.Stub() {
        @Override public void newStatus(String uuid, String st, String msg, String level) {
            state = st == null ? "" : st; stateUuid = uuid == null ? "" : uuid; stateMsg = msg == null ? "" : msg;
            act.main.post(() -> { Runnable r = onState; if (r != null) r.run(); });
        }
    };

    private final ServiceConnection conn = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName n, IBinder b) {
            svc = IOpenVPNAPIService.Stub.asInterface(b);
            binding = false;
            approve(() -> {
                try { svc.registerStatusCallback(cb); } catch (Exception ignored) { }
                flush(null);
            }, j -> flush(j));
        }
        @Override public void onServiceDisconnected(ComponentName n) { svc = null; binding = false; }
    };

    /** Xin quyền điều khiển (prepare) rồi quyền VPN cho app OpenVPN (prepareVPNService). */
    private void approve(Runnable ok, Done fail) {
        try {
            Intent i = svc.prepare(act.getPackageName());
            if (i != null) { afterApprove = () -> approve(ok, fail); approveFail = fail; act.startActivityForResult(i, REQ_API); return; }
            Intent v = svc.prepareVPNService();
            if (v != null) { afterApprove = ok; approveFail = fail; act.startActivityForResult(v, REQ_VPN); return; }
            ok.run();
        } catch (Exception e) { fail.done(ProxyMan.err("OpenVPN từ chối: " + e.getMessage())); }
    }

    private void flush(String failJson) {
        List<Job> js = new ArrayList<>(waiting); List<Done> fs = new ArrayList<>(waitingFail);
        waiting.clear(); waitingFail.clear();
        for (int k = 0; k < js.size(); k++) {
            if (failJson != null || svc == null) { fs.get(k).done(failJson != null ? failJson : ProxyMan.err("mất kết nối tới app OpenVPN")); continue; }
            try { js.get(k).run(svc); } catch (Exception e) { fs.get(k).done(ProxyMan.err("OpenVPN lỗi: " + e.getMessage())); }
        }
    }

    /** Chạy job khi đã nối được app OpenVPN (tự bind + xin quyền). Gọi trên luồng chính. */
    private void with(Job j, Done fail) {
        if (!installed()) { fail.done(ProxyMan.err("Chưa cài app \"OpenVPN for Android\" (de.blinkt.openvpn)")); return; }
        if (svc != null) { try { j.run(svc); } catch (Exception e) { fail.done(ProxyMan.err("OpenVPN lỗi: " + e.getMessage())); } return; }
        waiting.add(j); waitingFail.add(fail);
        if (binding) return;
        binding = true;
        Intent i = new Intent(IOpenVPNAPIService.class.getName());
        i.setPackage(PKG);
        boolean ok;
        try { ok = act.bindService(i, conn, Context.BIND_AUTO_CREATE); } catch (Exception e) { ok = false; }
        if (!ok) { binding = false; flush(ProxyMan.err("không kết nối được app OpenVPN — mở app OpenVPN một lần rồi thử lại")); }
        else act.main.postDelayed(() -> { if (svc == null && !waiting.isEmpty()) { binding = false; flush(ProxyMan.err("app OpenVPN không trả lời")); } }, 30000);
    }

    /** Kết quả các màn hỏi quyền / chọn tệp. */
    boolean onResult(int req, int res, Intent data) {
        if (req == REQ_API || req == REQ_VPN) {
            Runnable ok = afterApprove; Done f = approveFail; afterApprove = null; approveFail = null;
            if (res == Activity.RESULT_OK) { if (ok != null) ok.run(); }
            else if (f != null) f.done(ProxyMan.err(req == REQ_API ? "chưa cho phép Võ Lâm Lười điều khiển OpenVPN" : "chưa cho phép OpenVPN tạo VPN"));
            return true;
        }
        if (req == REQ_FILE) {
            Done d = fileDone; fileDone = null;
            if (d == null) return true;
            if (res != Activity.RESULT_OK || data == null) { d.done(ProxyMan.err("chưa chọn tệp")); return true; }
            final List<Uri> uris = new ArrayList<>();
            if (data.getClipData() != null) for (int k = 0; k < data.getClipData().getItemCount(); k++) uris.add(data.getClipData().getItemAt(k).getUri());
            else if (data.getData() != null) uris.add(data.getData());
            importUris(uris, d);
            return true;
        }
        return false;
    }

    // ---------- danh sách ----------
    void list(Done d) {
        with(s -> {
            JSONArray a = new JSONArray();
            List<APIVpnProfile> ps = s.getProfiles();
            if (ps != null) for (APIVpnProfile p : ps) { JSONObject o = new JSONObject(); o.put("id", p.mUUID); o.put("name", p.mName); a.put(o); }
            JSONObject r = new JSONObject(); r.put("ok", true); r.put("list", a); d.done(r.toString());
        }, d);
    }

    // ---------- thêm tệp .ovpn ----------
    void pickFiles(String user, String pass, Done d) {
        if (!installed()) { d.done(ProxyMan.err("Chưa cài app \"OpenVPN for Android\" (de.blinkt.openvpn)")); return; }
        fileUser = user == null ? "" : user; filePass = pass == null ? "" : pass; fileDone = d;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { act.startActivityForResult(i, REQ_FILE); } catch (Exception e) { fileDone = null; d.done(ProxyMan.err("không mở được trình chọn tệp")); }
    }

    private void importUris(final List<Uri> uris, final Done d) {
        with(s -> {
            int added = 0; StringBuilder bad = new StringBuilder();
            for (Uri u : uris) {
                String name = fileName(u);
                try {
                    String cfg = readUri(u);
                    if (!cfg.contains("remote ") && !cfg.contains("<connection>")) { bad.append(name).append(": không phải .ovpn; "); continue; }
                    cfg = withAuth(cfg, fileUser, filePass);
                    String nm = name.replaceAll("(?i)\\.(ovpn|conf)$", "");
                    APIVpnProfile p = s.addNewVPNProfile(nm, false, cfg);
                    if (p != null) added++; else bad.append(nm).append(": OpenVPN không nhận; ");
                } catch (Exception e) { bad.append(name).append(": ").append(e.getMessage()).append("; "); }
            }
            filePass = "";
            JSONObject r = new JSONObject();
            r.put("ok", added > 0); r.put("added", added);
            if (added == 0) r.put("why", bad.length() > 0 ? bad.toString() : "không thêm được tệp nào");
            else if (bad.length() > 0) r.put("note", bad.toString());
            d.done(r.toString());
        }, d);
    }

    /** Gắn tài khoản VPN vào cấu hình (khối &lt;auth-user-pass&gt; nội tuyến) nếu tệp cần mà chưa có. */
    static String withAuth(String cfg, String user, String pass) {
        if (user == null || user.isEmpty() || cfg.contains("<auth-user-pass>")) return cfg;
        String inline = "<auth-user-pass>\n" + user + "\n" + (pass == null ? "" : pass) + "\n</auth-user-pass>\n";
        if (cfg.matches("(?s).*(^|\\n)\\s*auth-user-pass\\b.*")) cfg = cfg.replaceAll("(?m)^\\s*auth-user-pass\\b.*$", "auth-user-pass");
        else cfg = cfg + "\nauth-user-pass\n";
        return cfg + "\n" + inline;
    }

    private String fileName(Uri u) {
        try (Cursor c = act.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) { String n = c.getString(0); if (n != null) return n; }
        } catch (Exception ignored) { }
        String p = u.getLastPathSegment(); return p == null ? "vpn" : p.replaceAll(".*/", "");
    }

    private String readUri(Uri u) throws Exception {
        try (InputStream in = act.getContentResolver().openInputStream(u)) {
            if (in == null) throw new Exception("không đọc được");
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
            while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 512 * 1024) throw new Exception("tệp quá lớn"); }
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    // ---------- nối / ngắt ----------
    /** uuid = null → ngắt VPN. Chờ trạng thái rồi kiểm IP công khai. */
    void set(final String uuid, final String name, final Done d) {
        with(s -> {
            final boolean[] fin = {false};
            final Done end = j -> { if (fin[0]) return; fin[0] = true; onState = null; d.done(j); };
            if (uuid == null || uuid.isEmpty()) {
                s.disconnect();
                onState = () -> { if ("NOPROCESS".equals(state) || "EXITING".equals(state)) ProxyMan.check(null, end::done); };
                act.main.postDelayed(() -> ProxyMan.check(null, end::done), DISCONNECT_MS);
                return;
            }
            final long t0 = System.currentTimeMillis();
            final boolean[] started = {false};
            onState = () -> {
                if (!started[0]) return;
                if ("CONNECTED".equals(state) && (stateUuid.isEmpty() || uuid.equals(stateUuid))) {
                    act.main.postDelayed(() -> ProxyMan.check(null, j -> {
                        try { JSONObject o = new JSONObject(j); if (o.optBoolean("ok")) o.put("vpn", name); end.done(o.toString()); } catch (Exception e) { end.done(j); }
                    }), 1500);
                } else if ("AUTH_FAILED".equals(state)) end.done(ProxyMan.err((name == null ? "" : name + ": ") + "sai tài khoản / mật khẩu VPN"));
                else if ("NOPROCESS".equals(state) && System.currentTimeMillis() - t0 > 4000) end.done(ProxyMan.err((name == null ? "" : name + ": ") + "OpenVPN dừng" + (stateMsg.isEmpty() ? "" : " (" + stateMsg + ")")));
            };
            // đang nối cấu hình khác → ngắt trước cho sạch
            if (!"NOPROCESS".equals(state)) { s.disconnect(); }
            act.main.postDelayed(() -> {
                try { started[0] = true; s.startProfile(uuid); }
                catch (Exception e) { end.done(ProxyMan.err("không nối được: " + e.getMessage())); }
            }, "NOPROCESS".equals(state) ? 0 : 1500);
            final long ms = connectMs;
            act.main.postDelayed(() -> end.done(ProxyMan.err((name == null ? "VPN" : name) + ": quá " + (ms / 1000) + " giây chưa nối được (" + state + ")")), ms);
        }, d);
    }

    /** Thêm cấu hình tạm (VPN Gate) vào app OpenVPN → trả uuid qua d: {ok, id} */
    void addTemp(final String name, final String cfg, final Done d) {
        with(s -> {
            APIVpnProfile p = s.addNewVPNProfile(name, false, cfg);
            JSONObject r = new JSONObject();
            if (p == null || p.mUUID == null) { r.put("ok", false); r.put("why", "OpenVPN không nhận cấu hình"); }
            else { r.put("ok", true); r.put("id", p.mUUID); }
            d.done(r.toString());
        }, d);
    }
    void remove(final String uuid) {
        if (uuid == null || uuid.isEmpty()) return;
        with(s -> s.removeProfile(uuid), j -> { });
    }
    String state() { return state; }

    void release() {
        try { if (svc != null) { svc.unregisterStatusCallback(cb); act.unbindService(conn); } } catch (Exception ignored) { }
        svc = null;
    }
}
