// [V12] Cổng proxy nội bộ cho từng tab: ô game (Chromium) → 127.0.0.1:<cổng> (SOCKS5 không mật khẩu) → proxy thật.
// Chromium không tự xác thực SOCKS5 có user:pass, nên client tự làm phần xác thực ở đây (chỉ dùng thư viện `net` của Node).
// Proxy thật: socks5://user:pass@ip:port hoặc http://user:pass@ip:port (HTTP CONNECT). Không bao giờ đi thẳng ra mạng thật:
// proxy thật lỗi → trả lỗi cho Chromium (ô game mất mạng), không có đường dự phòng.
// Không ghi user:pass ra log: mọi thông báo chỉ có ip:port.
'use strict';
const net = require('net');

const TIMEOUT = 15000;

// Phân tích chuỗi proxy người dùng dán. Trả về { type:'socks5'|'http', host, port, user, pass } hoặc ném lỗi tiếng Việt.
function parseProxy(s) {
  s = String(s || '').trim();
  if (!s) throw new Error('chưa dán proxy');
  if (!/^[a-z0-9]+:\/\//i.test(s)) s = 'socks5://' + s;
  let u; try { u = new URL(s); } catch { throw new Error('proxy sai dạng — cần socks5://user:pass@ip:port hoặc http://…'); }
  const proto = u.protocol.replace(':', '').toLowerCase();
  const type = /^socks5h?$|^socks$/.test(proto) ? 'socks5' : proto === 'http' ? 'http' : '';
  if (!type) throw new Error('chỉ nhận socks5:// hoặc http://');
  const host = u.hostname.replace(/^\[|\]$/g, ''), port = +u.port || (type === 'http' ? 8080 : 1080);
  if (!host || !(port > 0 && port < 65536)) throw new Error('thiếu ip hoặc cổng');
  const user = decodeURIComponent(u.username || ''), pass = decodeURIComponent(u.password || '');
  if (user.length > 255 || pass.length > 255) throw new Error('user/pass quá dài');
  return { type, host, port, user, pass };
}
const label = p => p ? `${p.type} · ${p.host}:${p.port}` : '';

// Đọc dữ liệu từ socket theo từng bước (gom dần). take(buf) trả về số byte cần lấy, hoặc -1 nếu chưa đủ.
function reader(sock) {
  let buf = Buffer.alloc(0), w = null, dead = null;
  const pump = () => { if (!w) return; if (dead) { const x = w; w = null; x.b(dead); return; } const n = w.take(buf); if (n < 0) { if (buf.length > 65536) { const x = w; w = null; x.b(new Error('trả lời proxy quá dài')); } return; } const out = buf.subarray(0, n); buf = buf.subarray(n); const x = w; w = null; x.a(out); };
  const onData = d => { buf = Buffer.concat([buf, d]); pump(); };
  const onEnd = e => { dead = e instanceof Error ? e : new Error('proxy đóng kết nối'); pump(); };
  sock.on('data', onData); sock.on('error', onEnd); sock.on('end', onEnd); sock.on('close', onEnd);
  const wait = take => new Promise((a, b) => { w = { take, a, b }; pump(); });
  return {
    read: n => wait(B => B.length >= n ? n : -1),
    until: mark => wait(B => { const i = B.indexOf(mark); return i >= 0 ? i + mark.length : -1; }),
    rest() { sock.off('data', onData); sock.off('error', onEnd); sock.off('end', onEnd); sock.off('close', onEnd); const r = buf; buf = Buffer.alloc(0); return r; }
  };
}

// Mở đường hầm tới dst (host, port) qua proxy thật. Trả về Promise<socket đã nối xong, dữ liệu còn dư>.
function tunnel(px, dhost, dport) {
  return new Promise((resolve, reject) => {
    const s = net.connect({ host: px.host, port: px.port });
    let done = false;
    const fail = e => { if (done) return; done = true; try { s.destroy(); } catch {} reject(e instanceof Error ? e : new Error(String(e))); };
    const t = setTimeout(() => fail(new Error('proxy không phản hồi (quá 15 giây)')), TIMEOUT);
    s.setNoDelay(true);
    s.once('error', e => fail(new Error('không nối được proxy ' + px.host + ':' + px.port + ' (' + (e.code || e.message) + ')')));
    s.once('connect', async () => {
      const r = reader(s);
      try {
        if (px.type === 'socks5') {
          s.write(Buffer.from(px.user ? [5, 2, 0, 2] : [5, 1, 0]));
          const m = await r.read(2);
          if (m[0] !== 5) throw new Error('proxy không phải SOCKS5');
          if (m[1] === 2) {
            if (!px.user) throw new Error('proxy đòi user:pass');
            const u = Buffer.from(px.user), p = Buffer.from(px.pass);
            s.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
            const a = await r.read(2); if (a[1] !== 0) throw new Error('proxy từ chối user:pass (sai tên / mật khẩu)');
          } else if (m[1] === 0xFF) throw new Error(px.user ? 'proxy không nhận user:pass (không có cách xác thực chung)' : 'proxy đòi user:pass — thêm :user:pass vào dòng proxy');
          else if (m[1] !== 0) throw new Error('proxy không nhận cách xác thực nào');
          let addr;
          if (net.isIPv4(dhost)) addr = Buffer.from([1, ...dhost.split('.').map(Number)]);
          else if (net.isIPv6(dhost)) { const b = Buffer.alloc(17); b[0] = 4; const full = dhost.split('::'); const L = full[0] ? full[0].split(':') : [], R = full[1] ? full[1].split(':') : []; const parts = full.length > 1 ? [...L, ...Array(8 - L.length - R.length).fill('0'), ...R] : L; parts.forEach((x, i) => b.writeUInt16BE(parseInt(x || '0', 16), 1 + i * 2)); addr = b; }
          else { const h = Buffer.from(dhost); addr = Buffer.concat([Buffer.from([3, h.length]), h]); }
          const pb = Buffer.alloc(2); pb.writeUInt16BE(dport);
          s.write(Buffer.concat([Buffer.from([5, 1, 0]), addr, pb]));
          const h = await r.read(4);
          if (h[1] !== 0) throw new Error('proxy không mở được đường tới ' + dhost + ':' + dport + ' (mã ' + h[1] + ')');
          const n = h[3] === 1 ? 4 : h[3] === 4 ? 16 : (await r.read(1))[0];
          await r.read(n + 2);
        } else {
          const auth = px.user ? `Proxy-Authorization: Basic ${Buffer.from(px.user + ':' + px.pass).toString('base64')}\r\n` : '';
          const hp = (net.isIPv6(dhost) ? `[${dhost}]` : dhost) + ':' + dport;
          s.write(`CONNECT ${hp} HTTP/1.1\r\nHost: ${hp}\r\n${auth}Proxy-Connection: keep-alive\r\n\r\n`);
          const head = (await r.until(Buffer.from('\r\n\r\n'))).toString('latin1');
          const code = +(head.match(/^HTTP\/\d\.\d\s+(\d{3})/) || [])[1];
          if (code === 407) throw new Error('proxy từ chối user:pass');
          if (code !== 200) throw new Error('proxy trả lời ' + (code || '?'));
        }
        clearTimeout(t); done = true;
        resolve({ sock: s, extra: r.rest() });
      } catch (e) { clearTimeout(t); fail(e); }
    });
  });
}

// Tạo cổng nội bộ. ev: { ok(), fail(msg) } để tab đếm lỗi. Trả về Promise<{ port, close(), set(px), test(host,port) }>.
function createRelay(px, ev = {}) {
  let cur = px;
  const conns = new Set();
  const srv = net.createServer(c => {
    conns.add(c); c.on('close', () => conns.delete(c)); c.setNoDelay(true);
    c.on('error', () => {});
    const r = reader(c);
    (async () => {
      const g = await r.read(2); if (g[0] !== 5) throw new Error('bad');
      await r.read(g[1]);
      c.write(Buffer.from([5, 0]));
      const h = await r.read(4); if (h[1] !== 1) { c.end(Buffer.from([5, 7, 0, 1, 0, 0, 0, 0, 0, 0])); return; }   // chỉ CONNECT
      let host;
      if (h[3] === 1) host = [...(await r.read(4))].join('.');
      else if (h[3] === 3) host = (await r.read((await r.read(1))[0])).toString();
      else if (h[3] === 4) { const b = await r.read(16); host = Array.from({ length: 8 }, (_, i) => b.readUInt16BE(i * 2).toString(16)).join(':'); }
      else { c.destroy(); return; }
      const port = (await r.read(2)).readUInt16BE(0);
      const early = r.rest();
      let up;
      try { up = await tunnel(cur, host, port); }
      catch (e) { try { ev.fail && ev.fail(e.message); } catch {} try { c.end(Buffer.from([5, 1, 0, 1, 0, 0, 0, 0, 0, 0])); } catch {} return; }
      try { ev.ok && ev.ok(); } catch {}
      if (c.destroyed) { up.sock.destroy(); return; }
      conns.add(up.sock); up.sock.on('close', () => conns.delete(up.sock));
      c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
      if (up.extra.length) c.write(up.extra);
      if (early.length) up.sock.write(early);
      up.sock.on('error', () => c.destroy()); c.on('error', () => up.sock.destroy());
      up.sock.pipe(c); c.pipe(up.sock);
    })().catch(() => { try { c.destroy(); } catch {} });
  });
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      resolve({
        port,
        set(p) { cur = p; for (const s of conns) try { s.destroy(); } catch {} },   // đổi proxy thật → cắt mọi kết nối cũ
        close() { for (const s of conns) try { s.destroy(); } catch {} try { srv.close(); } catch {} },
        // Kiểm đường tới host:port qua proxy thật (không gửi dữ liệu gì) → số ms
        async test(host, p) { const t0 = Date.now(); const u = await tunnel(cur, host, p); u.sock.destroy(); return Date.now() - t0; }
      });
    });
  });
}
// Kiểm đường TCP thẳng (tab không proxy)
function directTest(host, port) {
  return new Promise((res, rej) => { const t0 = Date.now(); const s = net.connect({ host, port }); const t = setTimeout(() => { s.destroy(); rej(new Error('quá 15 giây')); }, TIMEOUT);
    s.once('connect', () => { clearTimeout(t); s.destroy(); res(Date.now() - t0); }); s.once('error', e => { clearTimeout(t); rej(new Error(e.code || e.message)); }); });
}

// [1.8.2] Tự nhận kiểu proxy (dòng không ghi http:// / socks5://): gửi lời chào SOCKS5, trả lời bắt đầu bằng byte 5 → 'socks5', còn lại → 'http'; không nối được → null
function detect(host, port) {
  return new Promise(res => {
    const s = net.connect({ host, port }); let done = false, conn = false, t2 = null;
    const end = v => { if (done) return; done = true; clearTimeout(t); clearTimeout(t2); try { s.destroy(); } catch {} res(v); };
    const t = setTimeout(() => end(conn ? 'http' : null), 10000);
    s.once('connect', () => { conn = true; s.write(Buffer.from([5, 2, 0, 2])); t2 = setTimeout(() => end('http'), 6000); });   // im lặng với lời chào SOCKS5 → HTTP
    s.once('data', d => end(d[0] === 5 ? 'socks5' : 'http'));
    s.once('error', () => end(conn ? 'http' : null)); s.once('close', () => end(conn ? 'http' : null));
  });
}

module.exports = { parseProxy, label, createRelay, tunnel, directTest, detect };
