// Võ Lâm Lười Windows — đổi IP bằng OpenVPN trên VPS Windows.
// Hai cách chạy (tự chọn):
//  1. "trực tiếp": app đang chạy quyền Administrator và có openvpn.exe → app tự chạy openvpn.exe, đọc log, ngắt qua cổng quản lý.
//  2. "OpenVPN GUI": không có quyền admin → nhờ OpenVPN GUI (dịch vụ tương tác của OpenVPN) bằng lệnh --command connect/disconnect_all,
//     theo dõi tệp log %USERPROFILE%\OpenVPN\log\<tên>.log.
// An toàn RDP: trước mỗi lần nối, viết lại cấu hình kèm dòng `route <IP máy đang RDP vào> 255.255.255.255 net_gateway`
// để VPN (redirect-gateway) không cướp đường của phiên Remote Desktop → không bị văng khỏi VPS.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net');
const { execFile, spawn } = require('child_process');

const HOME = os.homedir();
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\Program Files', 'C:\\Program Files (x86)'].filter(Boolean);

// ---------- phần thuần (kiểm thử được trên mọi máy) ----------

/** Tên cấu hình an toàn cho OpenVPN GUI (tên tệp không đuôi). */
function safeName(n) {
  return 'vll-' + String(n || 'vpn').replace(/\.(ovpn|conf)$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
}

/** IP các máy đang RDP vào VPS (cổng cục bộ 3389, ESTABLISHED) từ kết quả `netstat -n -p TCP`. */
function rdpPeers(netstatText, port = 3389) {
  const out = new Set();
  for (const line of String(netstatText || '').split(/\r?\n/)) {
    const m = line.trim().match(/^TCP\s+(\S+)\s+(\S+)\s+(\S+)/i);
    if (!m || !/ESTABLISHED/i.test(m[3])) continue;
    const loc = m[1], rem = m[2];
    if (!new RegExp(':' + port + '$').test(loc)) continue;
    const ip = rem.replace(/^\[|\]?:\d+$/g, '');
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) out.add(ip);
  }
  return [...out];
}

/** Cấu hình gửi cho OpenVPN: bỏ auth cũ, gắn tệp tài khoản, thêm đường riêng cho RDP, thêm cổng quản lý nếu cần. */
function buildConfig(src, { authFile, routes = [], mgmtPort = 0 } = {}) {
  let s = String(src || '').replace(/\r\n/g, '\n');
  if (authFile) {
    s = s.replace(/<auth-user-pass>[\s\S]*?<\/auth-user-pass>\n?/g, '').replace(/^[ \t]*auth-user-pass\b.*$/gm, '');
    s += `\nauth-user-pass ${/\s/.test(authFile) ? '"' + authFile + '"' : authFile}\n`;
  }
  s = s.replace(/^[ \t]*management\b.*$/gm, '').replace(/^# vll-rdp.*\n(route .* net_gateway\n)*/gm, '');
  if (routes.length) s += '\n# vll-rdp: giữ đường Remote Desktop ngoài VPN\n' + routes.map(ip => `route ${ip} 255.255.255.255 net_gateway`).join('\n') + '\n';
  if (mgmtPort) s += `\nmanagement 127.0.0.1 ${mgmtPort}\n`;
  return s.replace(/\n{3,}/g, '\n\n');
}

/** Đọc trạng thái từ log OpenVPN: 'up' | 'auth' | 'fail:<lý do>' | '' (chưa rõ). Chỉ xét phần log mới (sau vị trí from). */
function logState(text) {
  const t = String(text || '');
  if (/Initialization Sequence Completed With Errors/i.test(t)) return 'fail:nối được nhưng lỗi đặt đường mạng (chạy app bằng quyền Administrator?)';
  if (/Initialization Sequence Completed/i.test(t)) return 'up';
  if (/AUTH_FAILED|auth-failure/i.test(t)) return 'auth';
  const m = t.match(/(Exiting due to fatal error|Options error:[^\n]*|Cannot load (?:inline )?certificate[^\n]*|All TAP-Windows adapters on this system are currently in use|There are no TAP-Windows[^\n]*|No such host is known|TLS key negotiation failed[^\n]*)/i);
  return m ? 'fail:' + m[1].trim() : '';
}

function isOvpn(text) { return /^\s*remote\s+\S+/m.test(text) || /<connection>/i.test(text); }

// ---------- phần chạy trên Windows ----------

const sh = (file, args, opt = {}) => new Promise(res => execFile(file, args, { windowsHide: true, timeout: 20000, ...opt }, (err, stdout, stderr) => res({ err, out: String(stdout || ''), errOut: String(stderr || '') })));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const exists = p => { try { return fs.existsSync(p); } catch { return false; } };

function createVpn({ dataDir, checkIp, log = () => {} }) {
  const SRC = path.join(dataDir, 'vpn');              // bản gốc .ovpn + tài khoản (máy này)
  fs.mkdirSync(SRC, { recursive: true });
  const GUI_CFG = path.join(HOME, 'OpenVPN', 'config', 'vll'), GUI_LOG = path.join(HOME, 'OpenVPN', 'log');
  let cur = null;        // { name, proc?, mgmt?, logFile? }
  let admin = null;

  const bin = n => { for (const b of PF) { const p = path.join(b, 'OpenVPN', 'bin', n); if (exists(p)) return p; } return ''; };
  async function isAdmin() { if (admin !== null) return admin; if (process.platform !== 'win32') return (admin = false); const r = await sh('net', ['session']); return (admin = !r.err); }

  function list() {
    return fs.readdirSync(SRC).filter(f => /\.ovpn$/i.test(f)).sort().map(f => { const id = f.replace(/\.ovpn$/i, ''); return { id, name: id.replace(/^vll-/, '') }; });
  }

  function info() {
    if (process.platform !== 'win32') return { ok: false, why: 'chỉ chạy trên Windows' };
    const exe = bin('openvpn.exe'), gui = bin('openvpn-gui.exe');
    if (!exe && !gui) return { ok: false, why: 'Chưa cài OpenVPN cho Windows (openvpn.net/community-downloads) — cài bản có OpenVPN GUI rồi mở lại app' };
    return { ok: true, msg: `OpenVPN đã cài · ${admin ? 'chạy trực tiếp (Administrator)' : gui ? 'qua OpenVPN GUI' : 'cần mở app bằng Run as administrator'} · ${list().length} cấu hình` + (cur ? ` · đang nối ${cur.name}` : '') };
  }

  /** Thêm các tệp .ovpn (đường dẫn) kèm tài khoản VPN (nếu có). */
  function importFiles(files, user, pass) {
    let added = 0; const bad = [];
    for (const f of files || []) {
      try {
        const txt = fs.readFileSync(f, 'utf8');
        if (!isOvpn(txt)) { bad.push(path.basename(f) + ': không phải .ovpn'); continue; }
        const id = safeName(path.basename(f));
        fs.writeFileSync(path.join(SRC, id + '.ovpn'), txt);
        const auth = path.join(SRC, id + '.auth');
        if (user) fs.writeFileSync(auth, `${user}\n${pass || ''}\n`);
        added++;
      } catch (e) { bad.push(path.basename(f) + ': ' + e.message); }
    }
    return added ? { ok: true, added, note: bad.join('; ') } : { ok: false, why: bad.join('; ') || 'không có tệp nào' };
  }

  async function routesNow() { if (process.platform !== 'win32') return []; const r = await sh('netstat', ['-n', '-p', 'TCP']); return rdpPeers(r.out); }

  async function writeCfg(id, dir, mgmtPort) {
    const src = fs.readFileSync(path.join(SRC, id + '.ovpn'), 'utf8');
    const authSrc = path.join(SRC, id + '.auth');
    fs.mkdirSync(dir, { recursive: true });
    let authFile = '';
    if (exists(authSrc)) { authFile = id + '.auth'; fs.copyFileSync(authSrc, path.join(dir, authFile)); }
    const routes = await routesNow();
    if (routes.length) log(`[VPN] giữ đường RDP cho ${routes.join(', ')}`);
    const file = path.join(dir, id + '.ovpn');
    fs.writeFileSync(file, buildConfig(src, { authFile, routes, mgmtPort }));
    return file;
  }

  const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', () => res(17505)); });
  function mgmt(port, cmd) {
    return new Promise(res => { const c = net.connect(port, '127.0.0.1'); let done = false; const end = v => { if (!done) { done = true; try { c.destroy(); } catch { } res(v); } };
      c.on('connect', () => c.write(cmd + '\n')); c.on('data', () => setTimeout(() => end(true), 300)); c.on('error', () => end(false)); setTimeout(() => end(false), 3000); });
  }

  async function disconnect() {
    const c = cur; cur = null;
    if (c && c.proc) {
      if (c.mgmt) await mgmt(c.mgmt, 'signal SIGTERM');
      for (let k = 0; k < 20 && c.proc.exitCode === null; k++) await sleep(250);
      if (c.proc.exitCode === null) await sh('taskkill', ['/PID', String(c.proc.pid), '/T', '/F']);
    } else {
      const gui = bin('openvpn-gui.exe');
      if (gui) { await sh(gui, ['--command', 'disconnect_all']); await sleep(2500); }
    }
  }

  async function waitLog(read, ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const st = logState(read()); if (st) return st; await sleep(700); }
    return 'fail:quá ' + Math.round(ms / 1000) + ' giây chưa nối được';
  }

  async function connect(id, name) {
    if (!exists(path.join(SRC, id + '.ovpn'))) return { ok: false, why: `${name || id}: không thấy cấu hình (bấm Đọc lại danh sách)` };
    await disconnect();
    const exe = bin('openvpn.exe'), gui = bin('openvpn-gui.exe');
    let st;
    if (exe && await isAdmin()) {
      const port = await freePort(), dir = path.join(dataDir, 'vpn-run');
      const file = await writeCfg(id, dir, port);
      let buf = '';
      const proc = spawn(exe, ['--config', file, '--cd', dir], { windowsHide: true });
      proc.stdout.on('data', d => { buf += d; if (buf.length > 200000) buf = buf.slice(-100000); });
      proc.stderr.on('data', d => { buf += d; });
      cur = { name: name || id, proc, mgmt: port };
      st = await waitLog(() => buf + (proc.exitCode !== null ? '\nExiting due to fatal error (openvpn dừng)' : ''), 75000);
    } else if (gui) {
      await writeCfg(id, GUI_CFG, 0);
      const logFile = path.join(GUI_LOG, id + '.log');
      const size0 = exists(logFile) ? fs.statSync(logFile).size : 0;
      const running = (await sh('tasklist', ['/FI', 'IMAGENAME eq openvpn-gui.exe', '/NH'])).out.toLowerCase().includes('openvpn-gui.exe');
      if (running) { await sh(gui, ['--command', 'rescan']); await sleep(800); await sh(gui, ['--command', 'connect', id]); }
      else spawn(gui, ['--connect', id + '.ovpn', '--silent_connection', '1'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      cur = { name: name || id, logFile };
      st = await waitLog(() => { try { const b = fs.readFileSync(logFile, 'utf8'); return b.length >= size0 ? b.slice(size0) : b; } catch { return ''; } }, 75000);
    } else return { ok: false, why: exe ? 'Cần mở Võ Lâm Lười bằng "Run as administrator" (hoặc cài thêm OpenVPN GUI)' : 'Chưa cài OpenVPN' };
    if (st !== 'up') { await disconnect(); return { ok: false, why: `${name || id}: ` + (st === 'auth' ? 'sai tài khoản / mật khẩu VPN' : st.slice(5)) }; }
    await sleep(1500);
    const r = await checkIp();
    if (r.ok) r.vpn = name || id;
    return r;
  }

  async function set(v) {
    try {
      if (!v || !v.id) { await disconnect(); return await checkIp(); }
      return await connect(v.id, v.name);
    } catch (e) { return { ok: false, why: 'OpenVPN lỗi: ' + e.message }; }
  }

  return { info, list, importFiles, set, disconnect, init: isAdmin };
}

module.exports = { createVpn, safeName, rdpPeers, buildConfig, logState, isOvpn };
