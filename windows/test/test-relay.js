// [1.8.2] Kiểm cổng SOCKS5 nội bộ (proxy-relay.js) với proxy SOCKS5 giả có / không user:pass + tự nhận kiểu proxy.
'use strict';
const net = require('net'), http = require('http'), RELAY = require('../proxy-relay');
let ok = 0, bad = 0; const chk = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); c ? ok++ : bad++; };
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
function fakeSocks(needAuth) {
  return net.createServer(c => {
    let st = 0, buf = Buffer.alloc(0);
    c.on('error', () => {});
    c.on('data', d => {
      buf = Buffer.concat([buf, d]);
      if (st === 0 && buf.length >= 2 && buf.length >= 2 + buf[1]) { const ms = [...buf.subarray(2, 2 + buf[1])]; buf = buf.subarray(2 + buf[1]);
        if (needAuth && !ms.includes(2)) { c.end(Buffer.from([5, 0xFF])); return; } c.write(Buffer.from([5, needAuth ? 2 : 0])); st = needAuth ? 1 : 2; }
      if (st === 1 && buf.length >= 2) { const ul = buf[1]; if (buf.length < 3 + ul) return; const pl = buf[2 + ul]; if (buf.length < 3 + ul + pl) return;
        const u = buf.subarray(2, 2 + ul).toString(), p = buf.subarray(3 + ul, 3 + ul + pl).toString(); buf = buf.subarray(3 + ul + pl);
        if (u !== 'u' || p !== 'p') { c.end(Buffer.from([1, 1])); return; } c.write(Buffer.from([1, 0])); st = 2; }
      if (st === 2 && buf.length >= 5) { let host, k; if (buf[3] === 1) { host = [...buf.subarray(4, 8)].join('.'); k = 8; } else { const l = buf[4]; host = buf.subarray(5, 5 + l).toString(); k = 5 + l; }
        if (buf.length < k + 2) return; const port = buf.readUInt16BE(k); const rest = buf.subarray(k + 2); st = 3;
        const up = net.connect({ host, port }, () => { c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])); if (rest.length) up.write(rest); c.removeAllListeners('data'); c.pipe(up); up.pipe(c); });
        up.on('error', () => c.destroy()); }
    });
  });
}
// làm "trình duyệt": nối cổng nội bộ (SOCKS5 không mật khẩu) → GET trang thử
function viaRelay(rport, hport) {
  return new Promise(res => {
    const s = net.connect({ host: '127.0.0.1', port: rport }); let st = 0, b = Buffer.alloc(0); const t = setTimeout(() => { s.destroy(); res('ERR timeout'); }, 5000);
    s.on('error', e => { clearTimeout(t); res('ERR ' + e.code); });
    s.on('connect', () => s.write(Buffer.from([5, 1, 0])));
    s.on('data', d => { b = Buffer.concat([b, d]);
      if (st === 0 && b.length >= 2) { b = b.subarray(2); st = 1; const pb = Buffer.alloc(2); pb.writeUInt16BE(hport); s.write(Buffer.concat([Buffer.from([5, 1, 0, 1, 127, 0, 0, 1]), pb])); }
      if (st === 1 && b.length >= 10) { if (b[1] !== 0) { clearTimeout(t); s.destroy(); return res('ERR socks ' + b[1]); } b = b.subarray(10); st = 2; s.write('GET / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'); }
    });
    s.on('end', () => { clearTimeout(t); const m = /\r\n\r\n([\s\S]*)$/.exec(b.toString()); res(m ? m[1] : 'ERR ' + b.toString().slice(0, 40)); });
  });
}
(async () => {
  const hp = await listen(http.createServer((q, r) => r.end('9.9.9.9')));
  const sa = await listen(fakeSocks(true)), sn = await listen(fakeSocks(false));
  let err = ''; const ev = { ok: () => { err = ''; }, fail: m => { err = m; } };
  const R = await RELAY.createRelay({ type: 'socks5', host: '127.0.0.1', port: sa, user: 'u', pass: 'p' }, ev);
  chk(await viaRelay(R.port, hp) === '9.9.9.9', 'SOCKS5 có user:pass → qua cổng nội bộ lấy được trang');
  R.set({ type: 'socks5', host: '127.0.0.1', port: sa, user: 'u', pass: 'sai' }); let g = await viaRelay(R.port, hp);
  chk(g.startsWith('ERR') && /user:pass/.test(err), 'sai mật khẩu → lỗi rõ: ' + err);
  R.set({ type: 'socks5', host: '127.0.0.1', port: sa, user: '', pass: '' }); g = await viaRelay(R.port, hp);
  chk(g.startsWith('ERR') && /đòi user:pass/.test(err), 'proxy đòi mật khẩu mà dòng không có → báo: ' + err);
  R.set({ type: 'socks5', host: '127.0.0.1', port: sn, user: '', pass: '' });
  chk(await viaRelay(R.port, hp) === '9.9.9.9', 'SOCKS5 không mật khẩu đi qua cổng nội bộ');
  chk(await RELAY.detect('127.0.0.1', sa) === 'socks5' && await RELAY.detect('127.0.0.1', sn) === 'socks5', 'tự nhận: SOCKS5 (có / không mật khẩu) → socks5');
  chk(await RELAY.detect('127.0.0.1', hp) === 'http', 'tự nhận: máy HTTP → http');
  const ds = net.createServer(); const dport = await listen(ds); await new Promise(r => ds.close(r));
  chk(await RELAY.detect('127.0.0.1', dport) === null, 'tự nhận: cổng chết → không nối được');
  R.close(); console.log(`${ok}/${ok + bad} đạt`); process.exit(bad ? 1 : 0);
})();
