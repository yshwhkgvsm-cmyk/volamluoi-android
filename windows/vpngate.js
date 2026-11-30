// Võ Lâm Lười Windows — xoay IP bằng VPN Gate (vpngate.net, máy chủ tình nguyện của ĐH Tsukuba), theo cách của module Mộ Binh 1.4.2:
//  - tải danh sách máy chủ (API iphone, có kèm cấu hình OpenVPN), chọn theo nước ưu tiên + điểm, bỏ IP đã dùng 24 giờ / máy lỗi gần đây;
//  - nối bằng OpenVPN trước (chạy trực tiếp openvpn.exe khi có quyền admin, không thì qua OpenVPN GUI), lỗi thì L2TP/IPsec có sẵn của Windows
//    (kết nối "VLL-VPNGate", tài khoản vpn/vpn, khóa vpn, qua rasdial);
//  - nối xong phải ra Internet và IP công khai phải KHÁC trước khi nối mới tính là đổi được.
// Thêm so với Mộ Binh: dòng route giữ đường cho máy đang Remote Desktop vào (không văng khỏi VPS).
'use strict';
const cp = require('child_process'), http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), os = require('os');
const NAME = 'VLL-VPNGate';
const API = 'http://www.vpngate.net/api/iphone/';
const IP_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const H24 = 24 * 3600e3;
const RAS_ERR = { 623: 'Windows chưa nhận kết nối VPN (khởi động lại Windows)', 691: 'máy chủ từ chối tài khoản vpn/vpn', 718: 'máy chủ không trả lời kịp', 720: 'không thỏa thuận được giao thức',
  734: 'máy chủ ngắt giữa chừng', 789: 'lỗi L2TP/IPsec', 800: 'không nối được máy chủ', 807: 'mất kết nối máy chủ', 809: 'bị NAT / tường lửa chặn L2TP', 812: 'máy chủ từ chối theo chính sách',
  868: 'không phân giải được địa chỉ máy chủ', 1062: 'dịch vụ VPN của Windows chưa chạy' };

// ---------- phần thuần ----------
function parseList(txt) {
  const out = [];
  for (const ln of String(txt || '').split(/\r?\n/)) {
    if (!ln || ln[0] === '*' || ln[0] === '#') continue;
    const f = ln.split(',');
    if (f.length < 9 || !IP_RE.test(f[1])) continue;
    const last = f[f.length - 1] || '';
    out.push({ host: f[0], ip: f[1], score: +f[2] || 0, ping: +f[3] || 0, speed: +f[4] || 0, country: f[5], cc: String(f[6] || '').toUpperCase(), sess: +f[7] || 0,
      ovpn: f.length >= 15 && /^[A-Za-z0-9+/=]{100,}$/.test(last) ? last : '' });
  }
  return out;
}
const net24 = ip => String(ip).split('.').slice(0, 3).join('.');
// Thứ tự thử: nước ưu tiên trước (theo thứ tự nhập); trong cùng nước xen kẽ các cụm máy (/24) để 2 lần liền không rơi cùng cụm, mỗi cụm điểm cao trước.
// Bỏ: máy lỗi gần đây, máy vừa dùng trong 24 giờ, máy mà IP ra Internet lần trước của nó đã dùng trong 24 giờ (thử thật: cụm 219.100.37.x của Nhật
// dùng chung 1 dải IP ra Internet → khác máy chủ nhưng có thể ra trùng IP).
function pickOrder(list, o) {
  o = o || {};
  const pref = (o.cc || []).map(x => String(x).toUpperCase()), bad = o.bad || {}, used = o.used || {}, eg = o.egress || {}, now = o.now || Date.now();
  const rank = s => { const i = pref.indexOf(s.cc); return i < 0 ? (o.onlyPref && pref.length ? -1 : pref.length) : i; };
  const fresh = ip => !(ip && used[ip] && now - used[ip] < H24);
  const ok = list.filter(s => rank(s) >= 0 && !(bad[s.ip] > now) && fresh(s.ip) && fresh(eg[s.ip]));
  const out = [], byRank = {};
  for (const s of ok) (byRank[rank(s)] = byRank[rank(s)] || []).push(s);
  for (const r of Object.keys(byRank).map(Number).sort((a, b) => a - b)) {
    const groups = {}; for (const s of byRank[r]) (groups[net24(s.ip)] = groups[net24(s.ip)] || []).push(s);
    const gs = Object.values(groups).map(g => g.sort((a, b) => b.score - a.score)).sort((a, b) => b[0].score - a[0].score);
    for (let k = 0; gs.some(g => g.length > k); k++) for (const g of gs) if (g[k]) out.push(g[k]);
  }
  return out;
}
function verNum(v) { const m = /(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] + +m[2] / 1000 : 0; }
// Cấu hình VPN Gate (SoftEther) dùng AES-128-CBC + SHA1: OpenVPN 2.5+ phải thêm data-ciphers, 2.6+ tắt DCO mới nối được.
function ovpnCfg(b64, ver, o) {
  o = o || {};
  let t = Buffer.from(String(b64 || ''), 'base64').toString('utf8');
  if (!/\bremote\s+\S+/.test(t)) return '';
  t = t.replace(/^\s*(auth-user-pass|data-ciphers|data-ciphers-fallback|tls-cipher|connect-retry-max|connect-timeout|resolv-retry|disable-dco|verb|management)\b.*$/gim, '#$&');
  const v = verNum(ver), add = ['', '# --- Võ Lâm Lười ---', 'connect-retry-max 1', 'connect-timeout 15', 'resolv-retry 0', 'verb 3'];
  if (v >= 2.005 || !v) add.push('data-ciphers AES-256-GCM:AES-128-GCM:CHACHA20-POLY1305:AES-128-CBC:AES-256-CBC', 'data-ciphers-fallback AES-128-CBC', 'tls-cipher DEFAULT:@SECLEVEL=0');
  if (v >= 2.006 || !v) add.push('disable-dco');
  if (o.auth) add.push('auth-user-pass ' + o.auth);
  for (const ip of o.routes || []) add.push(`route ${ip} 255.255.255.255 net_gateway`);
  if (o.mgmt) add.push(`management 127.0.0.1 ${o.mgmt}`);
  return t.replace(/\r?\n/g, '\r\n') + add.join('\r\n') + '\r\n';
}

// ---------- phần chạy ----------
function createGate(o) {
  o = o || {};
  const log = o.log || (() => {});
  const dataDir = o.dataDir || os.tmpdir();
  const dec = b => { if (!b || !b.length) return ''; const u = b.toString('utf8'); return u.includes('\uFFFD') ? b.toString('latin1') : u; };
  const run = o.run || ((cmd, args, ms) => new Promise(res => {
    try { cp.execFile(cmd, args, { windowsHide: true, timeout: ms || 60000, encoding: 'buffer' }, (err, so, se) => res({ code: err ? (Number.isInteger(err.code) ? err.code : -1) : 0, out: (dec(so) + '\n' + dec(se)).trim() })); }
    catch (e) { res({ code: -1, out: String(e) }); }
  }));
  const get = o.get || ((url, ms) => new Promise(res => {
    try {
      const m = url.startsWith('https') ? https : http;
      const r = m.get(url, { timeout: ms || 8000, headers: { 'User-Agent': 'Mozilla/5.0' } }, s => { const a = []; s.on('data', c => a.push(c)); s.on('end', () => res(Buffer.concat(a).toString('utf8'))); s.on('error', () => res(null)); });
      r.on('timeout', () => { r.destroy(); res(null); }); r.on('error', () => res(null));
    } catch { res(null); }
  }));
  const sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  const now = o.now || (() => Date.now());
  const exists = f => { try { return fs.existsSync(f); } catch { return false; } };
  const rdpRoutes = o.rdpRoutes || (async () => []);

  // trạng thái: IP đã dùng (24 giờ), máy lỗi (tạm bỏ)
  const SF = path.join(dataDir, 'vpngate-state.json');
  let st = { used: {}, bad: {}, egress: {} };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(SF, 'utf8')) }; } catch {}
  const saveSt = () => { try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(SF, JSON.stringify(st)); } catch {} };
  const prune = () => { const t = now(); for (const k in st.used) if (t - st.used[k] > H24) delete st.used[k]; for (const k in st.bad) if (st.bad[k] < t) delete st.bad[k]; };
  const usedRecently = ip => !!(ip && st.used[ip] && now() - st.used[ip] < H24);

  async function publicIp() {
    for (const u of ['https://api.ipify.org', 'https://ipv4.icanhazip.com', 'https://ifconfig.me/ip', 'http://api.ipify.org']) { const t = await get(u, 6000); const m = t && /\b(\d{1,3}(?:\.\d{1,3}){3})\b/.exec(t); if (m) return m[1]; }
    return null;
  }
  async function waitIp(ms) { const end = now() + ms; for (;;) { const ip = await publicIp(); if (ip || now() >= end) return ip; await sleep(3000); } }

  let cache = null, cacheAt = 0;
  async function list(force) {
    if (!force && cache && now() - cacheAt < 60 * 60e3) return cache;
    const l = parseList(await get(API, 30000));
    if (l.length) { cache = l; cacheAt = now(); }
    return l.length ? l : (cache || []);
  }

  // ===== OpenVPN =====
  const BIN = () => (o.ovpnDirs || [process.env.ProgramFiles, process.env.ProgramW6432, process.env['ProgramFiles(x86)'], 'C:\\Program Files'].filter(Boolean).map(d => path.join(d, 'OpenVPN', 'bin')))
    .find(d => exists(path.join(d, 'openvpn.exe'))) || '';
  let info = null, proc = null, guiOn = false, l2On = false;
  async function ovpnInfo(force) {
    if (info && !force) return info;
    const dir = BIN(); let ver = '';
    if (dir) { const r = await run(path.join(dir, 'openvpn.exe'), ['--version'], 15000); const m = /OpenVPN\s+(\d+\.\d+(?:\.\d+)?)/.exec(r.out); ver = m ? m[1] : ''; }
    const a = process.platform === 'win32' ? await run('net', ['session'], 10000) : { code: 1 };
    info = { have: !!dir, dir, ver, admin: a.code === 0, gui: !!dir && exists(path.join(dir, 'openvpn-gui.exe')) };
    return info;
  }
  const HOME = o.home || os.homedir();
  const GUI_CFG = () => path.join(HOME, 'OpenVPN', 'config'), GUI_LOG = () => path.join(HOME, 'OpenVPN', 'log', NAME + '.log');
  const ERR_RE = /AUTH_FAILED|TLS Error|fatal|ERROR:|failed to negotiate|Access is denied|There are no TAP|All TAP-Windows|route addition failed|Cannot load/i;

  function direct(file, ms) {
    return new Promise(res => {
      let p; try { p = cp.spawn(path.join(info.dir, 'openvpn.exe'), ['--config', file], { windowsHide: true }); } catch (e) { return res({ ok: false, why: 'không chạy được openvpn.exe: ' + e.message }); }
      proc = p; let buf = '', err = '', done = false;
      const fin = r => { if (done) return; done = true; clearTimeout(t); res(r); };
      const on = d => { buf += String(d); const ls = buf.split(/\r?\n/); buf = ls.pop();
        for (const l of ls) { if (o.verbose) log('  ovpn| ' + l); if (/Initialization Sequence Completed/.test(l)) fin(/With Errors/i.test(l) ? { ok: false, why: 'nối được nhưng lỗi đặt đường mạng' } : { ok: true }); else if (ERR_RE.test(l)) err = l.replace(/^\S+\s+\S+\s+/, '').slice(0, 160); } };
      p.stdout && p.stdout.on('data', on); p.stderr && p.stderr.on('data', on);
      p.on('exit', c => { if (proc === p) proc = null; fin({ ok: false, why: err || 'openvpn thoát (mã ' + c + ')' }); });
      p.on('error', e => fin({ ok: false, why: 'không chạy được openvpn.exe: ' + e.message }));
      const t = setTimeout(async () => { await killProc(); fin({ ok: false, why: err || 'quá ' + Math.round(ms / 1000) + ' giây chưa nối được' }); }, ms);
    });
  }
  async function killProc() {
    const p = proc; proc = null; if (!p) return;
    try { if (process.platform === 'win32') await run('taskkill', ['/PID', String(p.pid), '/T', '/F'], 15000); else p.kill('SIGTERM'); } catch {}
    try { p.kill(); } catch {}
    for (let k = 0; k < 10 && p.exitCode === null; k++) await sleep(300);
  }
  const gui = a => run(path.join(info.dir, 'openvpn-gui.exe'), a, 20000);
  async function guiRunning() { const r = await run('tasklist', ['/FI', 'IMAGENAME eq openvpn-gui.exe', '/NH'], 10000); return /openvpn-gui\.exe/i.test(r.out); }
  async function viaGui(text, ms) {
    try { fs.mkdirSync(GUI_CFG(), { recursive: true }); fs.writeFileSync(path.join(GUI_CFG(), NAME + '.ovpn'), text); } catch (e) { return { ok: false, why: 'không ghi được cấu hình vào ' + GUI_CFG() + ': ' + e.message }; }
    let off = 0; try { off = fs.statSync(GUI_LOG()).size; } catch {}
    if (await guiRunning()) { await gui(['--command', 'rescan']); await gui(['--command', 'silent_connection', '1']); await gui(['--command', 'connect', NAME]); }
    else { try { const p = cp.spawn(path.join(info.dir, 'openvpn-gui.exe'), ['--silent_connection', '1', '--connect', NAME + '.ovpn'], { detached: true, stdio: 'ignore', windowsHide: true }); p.unref(); } catch (e) { return { ok: false, why: 'không mở được OpenVPN GUI: ' + e.message }; } }
    guiOn = true;
    const end = now() + ms; let err = '';
    while (now() < end) {
      await sleep(1500);
      let t = ''; try { const b = fs.readFileSync(GUI_LOG()); t = b.slice(b.length < off ? 0 : off).toString('utf8'); } catch {}
      for (const l of t.split(/\r?\n/)) if (ERR_RE.test(l)) err = l.replace(/^\S+\s+\S+\s+/, '').slice(0, 160);
      if (/Initialization Sequence Completed/.test(t)) return /Completed With Errors/i.test(t) ? { ok: false, why: 'nối được nhưng lỗi đặt đường mạng' } : { ok: true };
      if (/Exiting due to|SIGTERM\[soft,connection-retry/i.test(t)) break;
    }
    await gui(['--command', 'disconnect', NAME]);
    return { ok: false, why: err || 'quá ' + Math.round(ms / 1000) + ' giây chưa nối được (OpenVPN GUI)' };
  }
  async function ovpnOff() { await killProc(); if (guiOn && info && info.dir) { await gui(['--command', 'disconnect', NAME]); guiOn = false; await sleep(2000); } }
  async function ovpnTry(s, before) {
    await ovpnInfo(); if (!info.have) return { ok: false, why: 'chưa cài OpenVPN', skip: true };
    if (!s.ovpn) return { ok: false, why: 'máy chủ không có cấu hình OpenVPN', skip: true };
    const routes = await rdpRoutes();
    const text = ovpnCfg(s.ovpn, info.ver, { routes }); if (!text) return { ok: false, why: 'cấu hình OpenVPN hỏng', skip: true };
    await ovpnOff();
    let r;
    if (info.admin || o.forceDirect) { const f = path.join(dataDir, NAME + '.ovpn'); try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(f, text); } catch (e) { return { ok: false, why: 'không ghi được tệp cấu hình: ' + e.message }; } r = await direct(f, 45000); }
    else if (info.gui) r = await viaGui(text, 50000);
    else return { ok: false, why: 'cần mở app bằng Run as administrator (không thấy OpenVPN GUI)', skip: true };
    if (!r.ok) { await ovpnOff(); return r; }
    return checkNew(before, 'OpenVPN' + (info.admin || o.forceDirect ? '' : ' GUI'), ovpnOff);
  }
  async function checkNew(before, via, offFn) {
    await sleep(1500);
    const ip = await waitIp(25000);
    if (!ip) { await offFn(); return { ok: false, why: via + ' nối được nhưng không ra Internet' }; }
    if (before && ip === before) { await offFn(); return { ok: false, why: 'IP công khai không đổi sau khi nối ' + via }; }
    return { ok: true, ip, via };
  }

  // ===== L2TP/IPsec có sẵn của Windows (dự phòng) =====
  const ps = cmd => run('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', cmd], 30000);
  async function l2Connected() { if (process.platform !== 'win32') return false; const r = await run('rasdial', [], 15000); return String(r.out).split(/\r?\n/).some(x => x.trim() === NAME); }
  async function l2Off() { if (process.platform === 'win32') await run('rasdial', [NAME, '/disconnect'], 30000); l2On = false; }
  async function l2Try(s, before) {
    if (process.platform !== 'win32') return { ok: false, why: 'L2TP chỉ có trên Windows', skip: true };
    if (await l2Connected()) await l2Off();
    const has = await ps(`if (Get-VpnConnection -Name '${NAME}' -ErrorAction SilentlyContinue) { 'CO' } else { 'KHONG' }`);
    const cmd = /CO/.test(has.out)
      ? `Set-VpnConnection -Name '${NAME}' -ServerAddress '${s.ip}' -Force -ErrorAction Stop; 'OK'`
      : `Add-VpnConnection -Name '${NAME}' -ServerAddress '${s.ip}' -TunnelType L2tp -L2tpPsk 'vpn' -AuthenticationMethod MSChapv2 -EncryptionLevel Optional -RememberCredential -Force -ErrorAction Stop; 'OK'`;
    const w = await ps(cmd);
    if (!(w.code === 0 && /OK/.test(w.out))) return { ok: false, why: 'không tạo được kết nối VPN trong Windows: ' + String(w.out).slice(0, 160), skip: true };
    const r = await run('rasdial', [NAME, 'vpn', 'vpn'], 90000);
    if (r.code !== 0) { await l2Off(); return { ok: false, why: `${RAS_ERR[r.code] || 'lỗi rasdial'} (mã ${r.code})` }; }
    l2On = true;
    return checkNew(before, 'L2TP', l2Off);
  }

  // ===== đổi sang máy chủ kế =====
  let l2Bad = 0;
  async function off() { await ovpnOff(); if (l2On || await l2Connected()) await l2Off(); }
  async function tryServer(s, before, opt) {
    const a = await ovpnTry(s, before);
    if (a.ok || (opt && opt.l2tp === false)) return a;
    if (l2Bad >= 3) return { ok: false, why: 'OpenVPN: ' + a.why + ' · L2TP: tạm bỏ (máy báo lỗi L2TP liên tục)' };
    const b = await l2Try(s, before);
    if (b.ok) { l2Bad = 0; return b; }
    if (/mã (623|720|789|809|1062)\)/.test(b.why) || b.skip) l2Bad++;
    return { ok: false, why: (a.skip ? '' : 'OpenVPN: ' + a.why + ' · ') + 'L2TP: ' + b.why };
  }
  /** Đổi sang 1 máy chủ VPN Gate mới (khác IP hiện tại, chưa dùng trong 24 giờ). opt: { cc:['VN','JP'], max:10, l2tp:true } */
  async function next(opt) {
    opt = opt || {};
    prune();
    const cur = await publicIp();
    await off();
    const base = await publicIp() || cur;
    const all = await list();
    if (!all.length) return { ok: false, why: 'không tải được danh sách máy chủ VPN Gate (vpngate.net)' };
    if (cur) st.used[cur] = st.used[cur] || now();   // IP đang dùng (vừa chạy xong nhóm) không được ra lại
    const order = pickOrder(all, { cc: opt.cc || ['VN', 'JP', 'KR', 'TH'], bad: st.bad, used: st.used, egress: st.egress, now: now() }).slice(0, opt.max || 12);
    if (!order.length) return { ok: false, why: 'hết máy chủ VPN Gate chưa dùng trong 24 giờ' };
    const tries = [];
    for (const s of order) {
      log(`[VPN Gate] thử ${s.cc} ${s.ip} (${s.host})`);
      let r = await tryServer(s, cur || base, opt);
      if (r.ok) st.egress[s.ip] = r.ip;
      if (r.ok && (usedRecently(r.ip) || r.ip === base)) { await off(); st.used[s.ip] = now(); r = { ok: false, why: `ra IP ${r.ip} đã dùng trong 24 giờ` }; }
      if (r.ok) { st.used[s.ip] = now(); st.used[r.ip] = now(); saveSt(); log(`[VPN Gate] ✓ ${s.cc} ${s.ip} qua ${r.via} → IP ${r.ip}`); return { ...r, server: s.ip, cc: s.cc, host: s.host, before: cur || base, tries }; }
      if (!st.used[s.ip] || now() - st.used[s.ip] > 60e3) st.bad[s.ip] = now() + 2 * 3600e3; tries.push(`${s.cc} ${s.ip}: ${r.why}`); log(`[VPN Gate] ✗ ${s.ip}: ${r.why}`);
      if (r.skip && /admin|chưa cài/.test(r.why) && opt.l2tp === false) break;
    }
    saveSt();
    return { ok: false, why: `thử ${tries.length} máy chủ VPN Gate đều lỗi`, tries };
  }
  async function info2() {
    const i = await ovpnInfo();
    return i.have ? { ok: true, msg: `VPN Gate · OpenVPN ${i.ver || ''} · ${i.admin ? 'nối trực tiếp (Administrator)' : i.gui ? 'qua OpenVPN GUI' : 'cần Run as administrator'} · L2TP dự phòng` }
      : { ok: process.platform === 'win32', msg: 'VPN Gate qua L2TP của Windows (cài OpenVPN để nối ổn định hơn)', why: process.platform === 'win32' ? '' : 'chỉ chạy trên Windows' };
  }
  return { NAME, list, next, off, publicIp, ovpnInfo, info: info2, tryServer, state: () => st };
}

module.exports = { createGate, parseList, pickOrder, ovpnCfg, verNum, NAME };
