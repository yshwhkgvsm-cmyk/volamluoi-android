// Kiểm thử bản Windows không cần Electron: phần OpenVPN thuần + main.js chạy với Electron giả.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), Module = require('module');
let pass = 0, fail = 0;
const chk = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const V = require('../vpn-win');

console.log('— OpenVPN (phần thuần)');
const ns = `
  Proto  Local Address          Foreign Address        State
  TCP    10.0.0.5:3389          113.161.22.9:51234     ESTABLISHED
  TCP    10.0.0.5:3389          14.226.1.2:50000       TIME_WAIT
  TCP    10.0.0.5:49702         20.1.1.1:443           ESTABLISHED
  TCP    10.0.0.5:3389          192.168.1.9:5000       ESTABLISHED
  TCP    10.0.0.5:3389          27.72.100.3:6000       ESTABLISHED`;
chk(JSON.stringify(V.rdpPeers(ns)) === '["113.161.22.9","27.72.100.3"]', 'tìm IP đang Remote Desktop vào VPS (bỏ TIME_WAIT, IP nội bộ, cổng khác)');
const src = 'client\ndev tun\nremote vn1.vpn.com 1194 udp\nauth-user-pass\nredirect-gateway def1\n<ca>\nX\n</ca>\n';
const c1 = V.buildConfig(src, { authFile: 'vll-VN1.auth', routes: ['113.161.22.9'], mgmtPort: 17777 });
chk(/^auth-user-pass vll-VN1\.auth$/m.test(c1) && (c1.match(/auth-user-pass/g) || []).length === 1, 'gắn tệp tài khoản VPN (bỏ dòng auth-user-pass cũ)');
chk(/^route 113\.161\.22\.9 255\.255\.255\.255 net_gateway$/m.test(c1), 'thêm đường riêng cho RDP → không văng khỏi VPS khi VPN bật');
chk(/^management 127\.0\.0\.1 17777$/m.test(c1) && /<ca>\nX\n<\/ca>/.test(c1), 'thêm cổng quản lý, giữ nguyên chứng chỉ');
const c2 = V.buildConfig(c1, { authFile: 'vll-VN1.auth', routes: ['27.72.100.3'], mgmtPort: 0 });
chk(!/113\.161/.test(c2) && /route 27\.72\.100\.3/.test(c2) && !/management/.test(c2), 'viết lại lần sau: thay đường RDP cũ, bỏ cổng quản lý');
const c3 = V.buildConfig('client\nremote a 1\n<auth-user-pass>\nu\np\n</auth-user-pass>\n', { authFile: 'x.auth' });
chk(!/<auth-user-pass>/.test(c3) && /auth-user-pass x\.auth/.test(c3), 'thay khối tài khoản nội tuyến bằng tệp tài khoản mới');
chk(V.logState('...\nWed Initialization Sequence Completed\n') === 'up' && V.logState('AUTH: Received control message: AUTH_FAILED') === 'auth', 'đọc log: nối xong / sai mật khẩu');
chk(V.logState('Options error: Unrecognized option xyz').startsWith('fail:Options error') && V.logState('Initialization Sequence Completed With Errors').startsWith('fail:') && V.logState('TLS: Initial packet') === '', 'đọc log: lỗi cấu hình / lỗi đường mạng / đang nối');
chk(V.safeName('Việt Nam #1.ovpn') === 'vll-Viet_Nam_1' && V.isOvpn(src) && !V.isOvpn('hello'), 'tên cấu hình an toàn, nhận diện tệp .ovpn');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vllw-'));
fs.writeFileSync(path.join(tmp, 'VN 1.ovpn'), src); fs.writeFileSync(path.join(tmp, 'rac.txt'), 'abc');
const vp = V.createVpn({ dataDir: path.join(tmp, 'data'), checkIp: async () => ({ ok: true, ip: '1.1.1.1' }) });
const r = vp.importFiles([path.join(tmp, 'VN 1.ovpn'), path.join(tmp, 'rac.txt')], 'vpnu', 'vpnp');
chk(r.ok && r.added === 1 && /rac\.txt/.test(r.note), 'thêm .ovpn: nhận 1 tệp, báo tệp rác');
chk(JSON.stringify(vp.list()) === '[{"id":"vll-VN_1","name":"VN_1"}]' && fs.readFileSync(path.join(tmp, 'data/vpn/vll-VN_1.auth'), 'utf8') === 'vpnu\nvpnp\n', 'danh sách VPN + lưu tài khoản VPN');

console.log('— main.js với Electron giả');
const calls = [], views = [];
const mkWc = id => ({ id, url: '', zoom: 1, js: [], input: [], destroyed: false, handlers: {},
  loadURL(u) { this.url = u; return Promise.resolve(); }, loadFile(f) { this.url = 'file://' + f; return Promise.resolve(); }, getURL() { return this.url; },
  executeJavaScript(c) { this.js.push(c); return Promise.resolve(); }, isDestroyed() { return this.destroyed; }, setZoomFactor(z) { this.zoom = z; }, getZoomFactor() { return this.zoom; },
  setAudioMuted() { }, setWindowOpenHandler() { }, on(ev, f) { this.handlers[ev] = f; }, sendInputEvent(e) { this.input.push(e); }, close() { this.destroyed = true; }, openDevTools() { } });
let wid = 0;
class WebContentsView { constructor(o) { this.opts = o; this.webContents = mkWc(++wid); this.bounds = null; this.visible = true; views.push(this); } setBounds(b) { this.bounds = b; } setVisible(v) { this.visible = v; } }
const children = [];
class BaseWindow { constructor(o) { this.o = o; this.contentView = { addChildView: v => { const i = children.indexOf(v); if (i >= 0) children.splice(i, 1); children.push(v); }, removeChildView: v => { const i = children.indexOf(v); if (i >= 0) children.splice(i, 1); } }; } getContentBounds() { return { x: 0, y: 0, width: 1200, height: 800 }; } on() { } isDestroyed() { return false; } }
const ipcH = {}, sessions = {};
const fakeSes = n => sessions[n] || (sessions[n] = { n, proxy: null, setProxy(p) { this.proxy = p; calls.push(['setProxy', n, p]); return Promise.resolve(); }, closeAllConnections: () => Promise.resolve(), clearStorageData() { calls.push(['clear', n]); return Promise.resolve(); }, clearCache: () => Promise.resolve() });
let ready;
const electron = {
  app: { requestSingleInstanceLock: () => true, quit() { }, commandLine: { appendSwitch() { } }, on() { }, whenReady: () => ({ then: f => { ready = f(); } }), getPath: () => path.join(tmp, 'ud'), getVersion: () => '1.4.0' },
  BaseWindow, WebContentsView, Menu: { setApplicationMenu() { } },
  ipcMain: { on: (ch, f) => { ipcH[ch] = f; } },
  session: { fromPartition: fakeSes },
  net: { request: () => { throw new Error('không mạng'); } },
  safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('E' + s), decryptString: b => b.toString().slice(1) },
  powerSaveBlocker: { start: t => { calls.push(['psb', t]); return 7; }, stop: id => calls.push(['psbStop', id]) },
  dialog: {}, shell: { openExternal() { } }
};
const oload = Module._load; Module._load = function (req, ...a) { return req === 'electron' ? electron : oload.call(this, req, ...a); };
require('../main.js');
(async () => {
  await ready;
  const [uiV, navV] = [views.find(v => /ui[\\/]index\.html$/.test(v.webContents.url)), views.find(v => /nav\.html$/.test(v.webContents.url))];
  chk(uiV && navV && uiV.opts.webPreferences.preload.endsWith('preload-ui.js'), 'mở bảng điều khiển (ui/index.html chung với Android) + thanh nút');
  const host = (fn, ...a) => { const e = { sender: uiV.webContents }; ipcH['vll:host'](e, fn, a); return e.returnValue; };
  chk(host('multiProfile') === 'true' && host('dec', host('enc', 'mk123')) === 'mk123' && host('enc', 'a').startsWith('w1:'), 'VLLHost: hồ sơ riêng từng acc, mã hóa mật khẩu bằng DPAPI');
  const bad = { sender: { id: 999 } }; ipcH['vll:host'](bad, 'enc', ['x']); chk(bad.returnValue === null, 'trang lạ không gọi được VLLHost');
  host('open', 0, JSON.stringify({ user: 'Acc.One', pass: 'p' })); host('open', 1, JSON.stringify({ user: 'acc2', pass: 'q' }));
  await new Promise(r => setTimeout(r, 20));
  const g0 = views.find(v => v.opts.webPreferences.partition === 'persist:acc_acc_one'), g1 = views.find(v => v.opts.webPreferences.partition === 'persist:acc_acc2');
  chk(g0 && g1 && g0.webContents.url === 'https://volamidle.pages.dev/' && g0.opts.webPreferences.preload.endsWith('preload-game.js') && g0.opts.webPreferences.backgroundThrottling === false, 'mở 2 ô game, mỗi acc 1 partition persist:acc_<user>, không bị hãm khi nền');
  chk(g0.bounds.width === 598 && g1.bounds.x === 601 && !uiV.bounds.width === false && uiV.visible, 'lưới 2 cột, bảng điều khiển đè lên trên');
  const cr = { sender: g0.webContents }; ipcH['vll:creds'](cr); chk(JSON.parse(cr.returnValue).user === 'Acc.One', 'ô game lấy đúng tài khoản của ô');
  ipcH['vll:game']({ sender: g1.webContents }, '["bot:phase","ingame"]');
  chk(uiV.webContents.js.some(c => c.startsWith('window.vllOnGame&&vllOnGame(1,') && c.includes('ingame')), 'tin từ ô game → bảng điều khiển (vllOnGame)');
  g1.webContents.url = 'https://evil.example/'; const n0 = uiV.webContents.js.length; ipcH['vll:game']({ sender: g1.webContents }, '["x"]'); chk(uiV.webContents.js.length === n0, 'ô đã rời trang game → bỏ qua tin'); g1.webContents.url = 'https://volamidle.pages.dev/';
  host('toGame', 0, 'ui:cmd', '["delegate"]'); chk(g0.webContents.js.pop() === 'window.__vllIpc&&__vllIpc("ui:cmd",["delegate"])', 'lệnh bảng điều khiển → ô game (__vllIpc)');
  host('toGame', 0, 'ui:cmd', 'alert(1)'); chk(!g0.webContents.js.length, 'chặn tham số không phải mảng JSON');
  ipcH['vll:game']({ sender: g0.webContents }, '["lab:kite:click",100,50]'); await new Promise(r => setTimeout(r, 60));
  chk(g0.webContents.input.length === 2 && g0.webContents.input[0].x === Math.round(100 * g0.webContents.zoom), 'chạy né quái: bấm chuột thật vào ô (theo tỉ lệ thu phóng)');
  host('show', 'slot:1'); chk(!uiV.visible && navV.visible && g1.bounds.width === 1200 && g1.bounds.y === 34 && children[children.length - 1] === navV && children.indexOf(g1) > children.indexOf(g0), 'xem 1 ô: phủ cửa sổ dưới thanh nút');
  g1.webContents.handlers['before-input-event']({ preventDefault() { } }, { type: 'keyDown', key: 'Escape' }); chk(uiV.visible, 'Esc → về bảng điều khiển');
  host('keepAlive', true); host('keepAlive', true); host('keepAlive', false); chk(calls.filter(c => c[0] === 'psb').length === 1 && calls.some(c => c[0] === 'psbStop'), 'giữ máy không ngủ (bật 1 lần, tắt được)');
  host('dropProfile', 'Acc.One'); chk(calls.some(c => c[0] === 'clear' && c[1] === 'persist:acc_acc_one'), 'xóa acc → xóa dữ liệu partition của acc');
  chk(JSON.parse(host('vpnInfo')).ok === false, 'vpnInfo trả JSON (máy này không phải Windows → báo lý do)');
  host('vpnList', 'q1'); await new Promise(r => setTimeout(r, 10)); const lr = uiV.webContents.js.find(c => c.startsWith('window.vllOnProxy&&vllOnProxy("q1"'));
  chk(lr && lr.includes('vll-VN_1') === false && lr.includes('\\"ok\\":true'), 'vpnList trả kết quả qua vllOnProxy');
  host('close', 0); chk(g0.webContents.destroyed && !children.includes(g0), 'đóng ô');
  console.log(`${pass}/${pass + fail} đạt`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
