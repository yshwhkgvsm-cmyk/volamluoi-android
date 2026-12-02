package vn.hungle.vll;

import java.io.DataInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * [1.8.1] Cổng SOCKS5 nội bộ (127.0.0.1, không mật khẩu) → proxy SOCKS5 thật có user:pass (như proxy-relay.js của Volamluoi Proxy).
 * WebView không tự xác thực SOCKS5 nên ô game nối vào cổng này, cổng tự làm phần xác thực.
 * Proxy thật lỗi → trả lỗi cho WebView (ô mất mạng), không bao giờ đi thẳng ra mạng thật.
 */
final class SocksRelay {
    private static SocksRelay inst, chk;
    private final ServerSocket srv;
    private volatile String host, user, pass;
    private volatile int port;
    private final Set<Socket> conns = Collections.synchronizedSet(new HashSet<>());
    private volatile String err;   // [1.8.2] lỗi gần nhất ở proxy thật (để nút Kiểm tra / nhật ký báo đúng lý do)

    static String lastErr(boolean check) { SocksRelay r = check ? chk : inst; return r == null ? null : r.err; }
    static void clearErr(boolean check) { SocksRelay r = check ? chk : inst; if (r != null) r.err = null; }

    /** Trả về cổng nội bộ đã trỏ tới proxy thật (tạo lần đầu, đổi proxy thì cắt kết nối cũ). */
    static synchronized int use(String h, int p, String u, String pw) throws Exception {
        if (inst == null) inst = new SocksRelay();
        inst.set(h, p, u, pw);
        return inst.srv.getLocalPort();
    }

    /** Cổng riêng chỉ để kiểm proxy (không cắt kết nối của ô game). */
    static synchronized int check(String h, int p, String u, String pw) throws Exception {
        if (chk == null) chk = new SocksRelay();
        chk.set(h, p, u, pw);
        return chk.srv.getLocalPort();
    }

    private SocksRelay() throws Exception {
        srv = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(this::loop, "vll-socks-relay");
        t.setDaemon(true);
        t.start();
    }

    private void set(String h, int p, String u, String pw) {
        boolean same = h.equals(host) && p == port && u.equals(user) && pw.equals(pass);
        host = h; port = p; user = u; pass = pw;
        if (!same) synchronized (conns) { for (Socket s : conns) close(s); conns.clear(); }
    }

    private void loop() {
        while (true) {
            try {
                final Socket c = srv.accept();
                conns.add(c);
                new Thread(() -> serve(c), "vll-socks-c").start();
            } catch (Exception e) {
                if (srv.isClosed()) return;
            }
        }
    }

    private void serve(Socket c) {
        Socket up = null;
        boolean est = false;
        try {
            c.setTcpNoDelay(true);
            c.setSoTimeout(20000);   // [1.8.2] ô game im lặng giữa chừng lời chào → không giữ luồng mãi
            DataInputStream in = new DataInputStream(c.getInputStream());
            OutputStream out = c.getOutputStream();
            // chào hỏi từ WebView: chỉ nhận "không mật khẩu"
            if (in.readUnsignedByte() != 5) throw new Exception("bad");
            int n = in.readUnsignedByte(); in.readFully(new byte[n]);
            out.write(new byte[]{5, 0}); out.flush();
            byte[] h = new byte[4]; in.readFully(h);
            if (h[1] != 1) { out.write(new byte[]{5, 7, 0, 1, 0, 0, 0, 0, 0, 0}); return; }   // chỉ CONNECT
            byte[] addr;
            if (h[3] == 1) { addr = new byte[4]; in.readFully(addr); }
            else if (h[3] == 3) { int l = in.readUnsignedByte(); addr = new byte[l]; in.readFully(addr); }
            else if (h[3] == 4) { addr = new byte[16]; in.readFully(addr); }
            else throw new Exception("bad atyp");
            byte[] pb = new byte[2]; in.readFully(pb);
            // nối proxy thật + xác thực user:pass (RFC 1929)
            up = new Socket();
            try { up.connect(new InetSocketAddress(host, port), 15000); }
            catch (Exception ce) { throw new Exception("proxy " + host + ":" + port + " không nối được (" + ce.getClass().getSimpleName() + ")"); }
            up.setSoTimeout(15000);
            up.setTcpNoDelay(true);
            conns.add(up);
            DataInputStream ui = new DataInputStream(up.getInputStream());
            OutputStream uo = up.getOutputStream();
            boolean auth = user != null && !user.isEmpty();
            uo.write(auth ? new byte[]{5, 2, 0, 2} : new byte[]{5, 1, 0}); uo.flush();
            if (ui.readUnsignedByte() != 5) throw new Exception("proxy không phải SOCKS5");
            int m = ui.readUnsignedByte();
            if (m == 2) {
                byte[] u = user.getBytes(StandardCharsets.UTF_8), p = pass.getBytes(StandardCharsets.UTF_8);
                byte[] a = new byte[3 + u.length + p.length];
                a[0] = 1; a[1] = (byte) u.length; System.arraycopy(u, 0, a, 2, u.length); a[2 + u.length] = (byte) p.length; System.arraycopy(p, 0, a, 3 + u.length, p.length);
                uo.write(a); uo.flush();
                ui.readUnsignedByte(); if (ui.readUnsignedByte() != 0) throw new Exception("proxy từ chối user:pass (sai tên / mật khẩu)");
            } else if (m == 0xFF) throw new Exception(auth ? "proxy không nhận user:pass (không có cách xác thực chung)" : "proxy đòi user:pass — thêm :user:pass vào dòng proxy");
            else if (m != 0) throw new Exception("proxy không nhận cách xác thực");
            byte[] req = new byte[4 + (h[3] == 3 ? 1 : 0) + addr.length + 2];
            int k = 0; req[k++] = 5; req[k++] = 1; req[k++] = 0; req[k++] = h[3];
            if (h[3] == 3) req[k++] = (byte) addr.length;
            System.arraycopy(addr, 0, req, k, addr.length); k += addr.length;
            req[k++] = pb[0]; req[k] = pb[1];
            uo.write(req); uo.flush();
            byte[] r = new byte[4]; ui.readFully(r);
            if (r[1] != 0) throw new Exception("proxy không mở được đường tới trang game (mã SOCKS " + r[1] + ")");
            int skip = r[3] == 1 ? 4 : r[3] == 4 ? 16 : ui.readUnsignedByte();
            ui.readFully(new byte[skip + 2]);
            up.setSoTimeout(0); c.setSoTimeout(0);
            out.write(new byte[]{5, 0, 0, 1, 0, 0, 0, 0, 0, 0}); out.flush();
            est = true; err = null;
            final Socket fu = up;
            Thread t = new Thread(() -> pipe(ui, c), "vll-socks-down");
            t.start();
            pipe(in, fu);
            t.join();
        } catch (Exception e) {
            if (!est) {   // chỉ trả mã lỗi SOCKS khi chưa nối xong (đã nối thì đang truyền dữ liệu, không chèn byte lạ vào)
                String why = e.getMessage();
                if (up != null || (why != null && why.startsWith("proxy"))) err = why != null && why.startsWith("proxy") ? why : "không nối được proxy " + host + ":" + port + " (" + e.getClass().getSimpleName() + ")";
                try { c.getOutputStream().write(new byte[]{5, 1, 0, 1, 0, 0, 0, 0, 0, 0}); } catch (Exception ignored) { }
            }
        } finally {
            close(c); if (up != null) close(up);
            conns.remove(c); if (up != null) conns.remove(up);
        }
    }

    private static void pipe(InputStream from, Socket to) {
        byte[] b = new byte[16384];
        try { OutputStream o = to.getOutputStream(); int n; while ((n = from.read(b)) > 0) { o.write(b, 0, n); o.flush(); } }
        catch (Exception ignored) { }
        finally { try { to.shutdownOutput(); } catch (Exception ignored) { } }
    }

    private static void close(Socket s) { try { s.close(); } catch (Exception ignored) { } }
}
