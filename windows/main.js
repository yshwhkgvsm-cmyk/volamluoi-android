// Võ Lâm Lười Windows (cho VPS) — cùng bảng điều khiển và phần chạy trong game với bản Android.
// 1 cửa sổ: lớp bảng điều khiển (ui/index.html) + các ô game (WebContentsView, mỗi acc 1 partition "persist:acc_<user>").
// Bảng điều khiển nói chuyện qua window.VLLHost (preload-ui.js) y như bản Android (Java), nên ui/ và game/ dùng chung.
'use strict';
const { app, BaseWindow, WebContentsView, ipcMain, session, net, safeStorage, powerSaveBlocker, dialog, shell, Menu } = require('electron');
const fs = require('fs'), path = require('path');
const { createVpn, rdpPeers } = require('./vpn-win');
const { createGate } = require('./vpngate');
const RELAY = require('./proxy-relay');   // [1.8.1] SOCKS5 có user:pass (như Volamluoi Proxy): Chromium không tự xác thực SOCKS5 → cổng nội bộ 127.0.0.1

// bản: không có game.json = Võ Lâm Lười (volamidle.pages.dev, như cũ); game.json { name, url } = bản khác (VLL Luan Pham)
const GAME = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'game.json'), 'utf8')); } catch { return {}; } })();
const BRAND = GAME.name || 'Võ Lâm Lười';
const GAME_URL = GAME.url || 'https://volamidle.pages.dev/', GAME_ORIGIN = GAME_URL.replace(/\/+$/, '');
if (GAME.name) app.setName(GAME.name);   // dữ liệu (acc, cài đặt) để riêng, không lẫn với Võ Lâm Lười
const MAX_SLOTS = 8, NAV_H = 34;
const IP_URLS = ['http://api.ipify.org', 'http://ipv4.icanhazip.com', 'http://ifconfig.me/ip'];

if (!app.requestSingleInstanceLock()) app.quit();
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

let win, uiView, navView, mode = 'ui', curProxy = null, vpn, gate, gateOn = false;
const slots = Array.from({ length: MAX_SLOTS }, (_, i) => ({ i, view: null, creds: 'null', part: '' }));
const usedParts = new Set();
const blockers = {};

const profileOf = u => 'acc_' + String(u || '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
const isGameUrl = u => typeof u === 'string' && (u === GAME_ORIGIN || u.startsWith(GAME_ORIGIN + '/'));
const js = (wc, code) => { try { if (wc && !wc.isDestroyed()) wc.executeJavaScript(code, false).catch(() => { }); } catch { } };
const toUi = code => js(uiView && uiView.webContents, code);
const proxyDone = (id, r) => toUi(`window.vllOnProxy&&vllOnProxy(${JSON.stringify(String(id))},${JSON.stringify(JSON.stringify(r))})`);
const slotOf = wc => slots.findIndex(s => s.view && s.view.webContents === wc);

// ---------- bày các ô ----------
function layout() {
  if (!win || win.isDestroyed()) return;
  const b = win.getContentBounds(), W = b.width, H = b.height;
  const onUi = mode === 'ui', top = onUi ? 0 : NAV_H, h = Math.max(50, H - top);
  const open = slots.filter(s => s.view);
  const n = open.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.max(1, Math.ceil(n / cols));
  const cw = Math.floor(W / cols), ch = Math.floor(h / rows);
  const focus = mode.startsWith('slot:') ? +mode.slice(5) : -1;
  open.forEach((s, k) => {
    const full = s.i === focus;
    const r = full ? { x: 0, y: top, width: W, height: h } : { x: (k % cols) * cw + 1, y: top + Math.floor(k / cols) * ch + 1, width: cw - 2, height: ch - 2 };
    s.view.setBounds(r);
    s.view.setVisible(true);   // luôn bày (ô đang xem đè lên trên) để game không bị tạm dừng vẽ
    try { s.view.webContents.setZoomFactor(full ? 1 : Math.max(0.35, Math.min(1, r.width / 1280))); } catch { }
  });
  if (focus >= 0 && slots[focus].view) win.contentView.addChildView(slots[focus].view);   // đưa lên trên
  navView.setBounds({ x: 0, y: 0, width: W, height: NAV_H }); navView.setVisible(!onUi);
  uiView.setBounds({ x: 0, y: 0, width: W, height: H }); uiView.setVisible(onUi);
  if (onUi) win.contentView.addChildView(uiView); else win.contentView.addChildView(navView);
}
function show(m) { mode = m || 'ui'; if (mode.startsWith('slot:') && !slots[+mode.slice(5)]?.view) mode = 'grid'; layout(); }
function nextSlot() {
  const cur = mode.startsWith('slot:') ? +mode.slice(5) : -1;
  for (let k = 1; k <= MAX_SLOTS; k++) { const i = (cur + k + MAX_SLOTS) % MAX_SLOTS; if (slots[i].view) return show('slot:' + i); }
  show('ui');
}

// ---------- ô game ----------
const relays = {};   // main = ô game · chk = nút Kiểm tra proxy (không cắt kết nối ô game)
// [1.8.2] MỌI proxy SOCKS (có hay không user:pass) đi qua cổng nội bộ → ô game và bước kiểm IP cùng một đường, lỗi proxy thật ghi lại để báo rõ
async function viaRelay(p, which = 'main') {
  if (!p || !/^socks/.test(p.scheme || '')) return p;
  const px = { type: 'socks5', host: p.host, port: p.port, user: p.user || '', pass: p.pass || '' }, key = JSON.stringify(px), R0 = relays[which];
  if (!R0) { const R = { key, err: '' }; R.r = await RELAY.createRelay(px, { ok: () => { R.err = ''; }, fail: m => { R.err = m; } }); relays[which] = R; }
  else if (key !== R0.key) { R0.r.set(px); R0.key = key; R0.err = ''; }
  return { scheme: 'socks5', host: '127.0.0.1', port: relays[which].r.port };
}
async function resolveKieu(p) {
  if (!p || p.scheme !== 'auto') return { p };
  const k = await RELAY.detect(p.host, p.port); if (!k) return { err: `không nối được proxy ${p.host}:${p.port}` };   // tự nhận SOCKS5 / HTTP
  return { p: { ...p, scheme: k } };
}
async function applyProxy(ses, p, which) {
  const q = await viaRelay(p, which);
  await ses.setProxy(q ? { proxyRules: `${q.scheme || 'http'}://${q.host}:${q.port}`, proxyBypassRules: '<local>' } : { mode: 'direct' });
  try { await ses.closeAllConnections(); } catch { }
}
async function openSlot(i, creds) {
  closeSlot(i);
  const s = slots[i]; s.creds = creds || 'null';
  let user = ''; try { user = JSON.parse(s.creds).user || ''; } catch { }
  s.part = 'persist:' + profileOf(user); usedParts.add(s.part);
  const ses = session.fromPartition(s.part);
  await applyProxy(ses, curProxy);
  const view = new WebContentsView({ webPreferences: { partition: s.part, preload: path.join(__dirname, 'preload-game.js'), contextIsolation: false, nodeIntegration: false, sandbox: false, backgroundThrottling: false, spellcheck: false } });
  s.view = view;
  const wc = view.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && !isGameUrl(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('render-process-gone', () => { toUi(`window.vllOnSlot&&vllOnSlot(${i},"crash")`); setTimeout(() => { closeSlot(i); layout(); }, 50); });
  wc.on('before-input-event', (e, inp) => { if (inp.type === 'keyDown' && inp.key === 'Escape') { show('ui'); e.preventDefault(); } });
  win.contentView.addChildView(view);
  layout();
  wc.loadURL(GAME_URL).catch(() => { });
}
function closeSlot(i) {
  const s = slots[i]; if (!s.view) return;
  const v = s.view; s.view = null; s.creds = 'null';
  try { win.contentView.removeChildView(v); } catch { }
  try { v.webContents.close(); } catch { }
}
function toGame(i, ch, args) {
  const s = slots[i]; if (!s || !s.view) return;
  let a; try { a = JSON.parse(args || '[]'); } catch { return; } if (!Array.isArray(a)) return;
  js(s.view.webContents, `window.__vllIpc&&__vllIpc(${JSON.stringify(String(ch))},${JSON.stringify(a)})`);
}
function tap(i, x, y) {
  const wc = slots[i] && slots[i].view && slots[i].view.webContents; if (!wc) return;
  const z = wc.getZoomFactor(), px = Math.round(x * z), py = Math.round(y * z);
  wc.sendInputEvent({ type: 'mouseDown', x: px, y: py, button: 'left', clickCount: 1 });
  setTimeout(() => { try { wc.sendInputEvent({ type: 'mouseUp', x: px, y: py, button: 'left', clickCount: 1 }); } catch { } }, 40);
}

ipcMain.on('vll:game', (e, json) => {
  const i = slotOf(e.sender); if (i < 0 || !isGameUrl(e.sender.getURL()) || typeof json !== 'string' || json.length > 200000) return;
  if (json.startsWith('["lab:kite:click"')) { try { const a = JSON.parse(json); tap(i, +a[1], +a[2]); } catch { } return; }
  toUi(`window.vllOnGame&&vllOnGame(${i},${JSON.stringify(json)})`);
});
ipcMain.on('vll:creds', e => { const i = slotOf(e.sender); e.returnValue = i >= 0 && isGameUrl(e.sender.getURL()) ? slots[i].creds : 'null'; });

// ---------- kiểm IP / proxy ----------
function parseProxy(json) {
  try { if (!json || json === 'null') return null; const o = JSON.parse(json); if (!o || !o.host || !(+o.port > 0)) return null;
    return { scheme: o.scheme || 'http', host: String(o.host), port: +o.port, user: o.user || '', pass: o.pass || '' }; } catch { return null; }
}
function get(url, ses, p) {
  return new Promise((res, rej) => {
    const rq = net.request({ url, session: ses, useSessionCookies: false, redirect: 'follow' });
    const t = setTimeout(() => { try { rq.abort(); } catch { } rej(new Error('quá 12 giây')); }, 12000);
    rq.setHeader('User-Agent', 'curl/8');
    rq.on('login', (ai, cb) => { if (ai.isProxy && p && p.user) cb(p.user, p.pass); else cb(); });
    rq.on('response', r => { let b = ''; r.on('data', d => { if (b.length < 8192) b += d; }); r.on('end', () => { clearTimeout(t); res({ code: r.statusCode, body: b }); }); r.on('error', e => { clearTimeout(t); rej(e); }); });
    rq.on('error', e => { clearTimeout(t); rej(e); });
    rq.end();
  });
}
async function checkIp(p, which) {
  const z = await resolveKieu(p); if (z.err) return { ok: false, why: z.err }; p = z.p;
  const ses = session.fromPartition('vll-check');
  await applyProxy(ses, p, which);
  const R = p && /^socks/.test(p.scheme || '') ? relays[which || 'main'] : null; if (R) R.err = '';
  let last = 'không rõ';
  for (const u of IP_URLS) {
    try {
      const r = await get(u, ses, p);
      if (r.code === 407) { last = 'proxy báo sai tên đăng nhập / mật khẩu (407)'; break; }
      if (r.code !== 200) { last = 'mã ' + r.code; continue; }
      const m = r.body.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/); if (m) return { ok: true, ip: m[1], kieu: p ? (/^socks/.test(p.scheme) ? 'socks5' : 'http') : undefined };
      last = 'trả về lạ';
    } catch (e) { last = (R && R.err) || e.message || String(e); if (R && /user:pass/.test(R.err)) break; }
  }
  return { ok: false, why: (p ? '' : 'mạng thật: ') + last };
}
async function setProxyAll(p) {
  const z = await resolveKieu(p); if (z.err) return { ok: false, why: z.err }; p = z.p;
  curProxy = p;
  for (const part of usedParts) { try { await applyProxy(session.fromPartition(part), p); } catch { } }
  return checkIp(p);
}
app.on('login', (e, wc, details, ai, cb) => { if (ai.isProxy && curProxy && curProxy.user) { e.preventDefault(); cb(curProxy.user, curProxy.pass); } });

// ---------- mã hóa mật khẩu acc (DPAPI của Windows qua safeStorage) ----------
function enc(s) {
  s = String(s == null ? '' : s);
  try { if (safeStorage.isEncryptionAvailable()) return 'w1:' + safeStorage.encryptString(s).toString('base64'); } catch { }
  return 'p1:' + Buffer.from(s, 'utf8').toString('base64');
}
function dec(s) {
  s = String(s || '');
  try {
    if (s.startsWith('w1:')) return safeStorage.decryptString(Buffer.from(s.slice(3), 'base64'));
    if (s.startsWith('p1:')) return Buffer.from(s.slice(3), 'base64').toString('utf8');
  } catch { return ''; }
  return '';
}

// ---------- VLLHost (gọi đồng bộ từ bảng điều khiển; việc lâu trả qua vllOnProxy) ----------
const H = {
  open: (i, c) => { if (i >= 0 && i < MAX_SLOTS) openSlot(+i, c); },
  reload: (i, c) => { const s = slots[+i]; if (!s) return; if (!s.view) return openSlot(+i, c); s.creds = c || 'null'; s.view.webContents.loadURL(GAME_URL).catch(() => { }); },
  close: i => { if (slots[+i]) { closeSlot(+i); layout(); } },
  toGame: (i, ch, a) => toGame(+i, ch, a),
  show: m => show(m), next: () => nextSlot(),
  soi: () => { const cur = mode.startsWith('slot:') ? +mode.slice(5) : -1; slots.forEach(s => { if (s.view && (cur < 0 || s.i === cur)) toUi(`window.vllSoi&&vllSoi(${s.i})`); }); },
  enc, dec,
  multiProfile: () => 'true',
  brand: () => BRAND, gameUrl: () => GAME_URL, kind: () => String(GAME.kind || ''),
  platform: () => 'windows',
  dropProfile: u => { const ses = session.fromPartition('persist:' + profileOf(u)); ses.clearStorageData().catch(() => { }); ses.clearCache().catch(() => { }); },
  toast: m => toUi(`(()=>{const d=document.createElement('div');d.textContent=${JSON.stringify(String(m))};d.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#222;color:#fff;padding:8px 14px;border-radius:8px;z-index:99999;font:14px sans-serif;opacity:.95';document.body.appendChild(d);setTimeout(()=>d.remove(),2600)})()`),
  keepScreen: on => block('screen', on, 'prevent-display-sleep'),
  keepAlive: on => block('alive', on, 'prevent-app-suspension'),
  share: async (text, name) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('desktop'), String(name || 'vll.txt').replace(/[^\w.-]/g, '_')) });
    if (!r.canceled && r.filePath) { fs.writeFileSync(r.filePath, String(text || '')); H.toast('Đã lưu ' + r.filePath); }
  },
  setProxy: (id, j) => { setProxyAll(parseProxy(j)).then(r => proxyDone(id, r), e => proxyDone(id, { ok: false, why: e.message })); },
  checkProxy: (id, j) => { const p = parseProxy(j); if (!p) return proxyDone(id, { ok: false, why: 'proxy sai dạng' }); checkIp(p, 'chk').then(r => proxyDone(id, r)); },
  vpnInfo: () => JSON.stringify(vpn.info()),
  gateInfo: () => JSON.stringify(gateInfoCache || { ok: false, why: 'đang kiểm OpenVPN…' }),
  vpnList: id => proxyDone(id, { ok: true, list: vpn.list() }),
  vpnImport: async (id, j) => {
    let o = {}; try { o = JSON.parse(j) || {}; } catch { }
    const r = await dialog.showOpenDialog(win, { title: 'Chọn tệp .ovpn', properties: ['openFile', 'multiSelections'], filters: [{ name: 'OpenVPN', extensions: ['ovpn', 'conf'] }, { name: 'Mọi tệp', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths.length) return proxyDone(id, { ok: false, why: 'chưa chọn tệp' });
    proxyDone(id, vpn.importFiles(r.filePaths, o.user, o.pass));
  },
  vpnSet: async (id, j) => {
    let v = null; try { v = JSON.parse(j); } catch { }
    if (curProxy) await setProxyAll(null);
    if (v && v.gate) {   // VPN Gate: tự lấy máy chủ mới, IP chưa dùng trong 24 giờ
      try { await vpn.disconnect(); } catch { }
      const r = await gate.next({ cc: Array.isArray(v.cc) && v.cc.length ? v.cc : ['VN', 'JP', 'KR', 'TH'] }).catch(e => ({ ok: false, why: 'VPN Gate lỗi: ' + e.message }));
      gateOn = !!r.ok; return proxyDone(id, r);
    }
    if (gateOn || !v) { try { await gate.off(); } catch { } gateOn = false; }
    proxyDone(id, await vpn.set(v));
  }
};
function block(k, on, type) {
  if (on && blockers[k] == null) blockers[k] = powerSaveBlocker.start(type);
  if (!on && blockers[k] != null) { powerSaveBlocker.stop(blockers[k]); blockers[k] = null; }
}
ipcMain.on('vll:host', (e, fn, args) => {
  const ok = uiView && (e.sender === uiView.webContents || e.sender === navView.webContents);
  if (!ok || !Object.prototype.hasOwnProperty.call(H, fn)) { e.returnValue = null; return; }
  try { const r = H[fn](...(Array.isArray(args) ? args : [])); e.returnValue = r instanceof Promise || r === undefined ? null : r; if (r instanceof Promise) r.catch(err => console.error(fn, err)); }
  catch (err) { console.error(fn, err); e.returnValue = null; }
});

// ---------- khởi động ----------
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  vpn = createVpn({ dataDir: app.getPath('userData'), checkIp: () => checkIp(null), log: m => toUi(`console.log(${JSON.stringify(m)})`) });
  try { await vpn.init(); } catch { }
  const netstat = () => new Promise(res => require('child_process').execFile('netstat', ['-n', '-p', 'TCP'], { windowsHide: true, timeout: 15000 }, (e, so) => res(rdpPeers(String(so || '')))));
  gate = createGate({ dataDir: app.getPath('userData'), log: m => toUi(`console.log(${JSON.stringify(m)})`), rdpRoutes: () => process.platform === 'win32' ? netstat() : Promise.resolve([]) });
  gate.info().then(i => { gateInfoCache = i; }).catch(() => { });
  win = new BaseWindow({ width: 1366, height: 820, title: `${BRAND} Windows ${app.getVersion()}`, backgroundColor: '#000000', icon: path.join(__dirname, 'icon.png') });
  const prefUi = { preload: path.join(__dirname, 'preload-ui.js'), contextIsolation: false, nodeIntegration: false, sandbox: false, backgroundThrottling: false };
  uiView = new WebContentsView({ webPreferences: { ...prefUi, partition: 'persist:vll-ui' } });
  navView = new WebContentsView({ webPreferences: { ...prefUi, partition: 'persist:vll-ui' } });
  win.contentView.addChildView(navView); win.contentView.addChildView(uiView);
  for (const v of [uiView, navView]) {
    v.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    v.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
  }
  uiView.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'));
  navView.webContents.loadFile(path.join(__dirname, 'nav.html'));
  uiView.webContents.on('before-input-event', (e, inp) => { if (inp.type === 'keyDown' && inp.key === 'F12') uiView.webContents.openDevTools({ mode: 'detach' }); });
  win.on('resize', layout);
  win.on('closed', () => { win = null; });
  layout();
});

let quitting = false, gateInfoCache = null;
app.on('before-quit', e => {
  if (quitting || !vpn) return;
  e.preventDefault(); quitting = true;
  Promise.race([Promise.all([vpn.disconnect(), gate ? gate.off() : null]), new Promise(r => setTimeout(r, 8000))]).finally(() => app.quit());   // tắt app → ngắt VPN
});
app.on('window-all-closed', () => app.quit());
