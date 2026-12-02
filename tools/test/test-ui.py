# Kiểm bảng điều khiển (assets/ui) trên khung điện thoại, với VLLHost giả mô phỏng ô game.
import sys, pathlib, http.server, threading, functools
from playwright.sync_api import sync_playwright
T = pathlib.Path(__file__).parent; UI = T.parent.parent / 'app/src/main/assets/ui'
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(UI)))
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
FAKE = r"""
window.__calls = []; window.__live = {}; window.__vpns = [{ id: 'u1', name: 'VN-1' }, { id: 'u2', name: 'VN-2' }];
const rep = (i, m) => setTimeout(() => window.vllOnGame && vllOnGame(i, JSON.stringify(m)), 30);
const boot = (i, c) => { __live[i] = c; if (c.android.dangKy) return rep(i, ['vll:event', { type: 'reg', ok: true }]); rep(i, ['bot:phase', 'ingame']); rep(i, ['bot:status', { name: 'NV ' + c.user, lv: '12' }]); };
window.VLLHost = {
  open: (i, c) => { __calls.push(['open', i, JSON.parse(c)]); boot(i, JSON.parse(c)); }, reload: (i, c) => { __calls.push(['reload', i]); boot(i, JSON.parse(c)); },
  close: i => { __calls.push(['close', i]); delete __live[i]; },
  toGame: (i, ch, a) => { const args = JSON.parse(a); __calls.push(['toGame', i, ch]);
    if (ch === 'lab:sched:cmd') rep(i, ['lab:sched:reply', args[0], { ok: true, got: ['điểm danh'], knbDone: true }]);
    if (ch === 'vll:cmd' && args[1] === 'phatTrien') rep(i, ['vll:reply', args[0], { ok: true, lines: ['phái: đã vào Thiên Nhẫn'], lvl: 11 }]);
    if (ch === 'vll:cmd' && args[1] === 'doiKnb') rep(i, ['vll:reply', args[0], { ok: true, bought: 1000, total: 1000, knbLoai: 'KNB thường' }]);
    if (ch === 'vll:cmd' && args[1] === 'tenNv') rep(i, ['vll:reply', args[0], { ok: true, ten: 'nv' + i }]);
    if (ch === 'vll:cmd' && args[1] === 'toDoi') rep(i, ['vll:reply', args[0], { ok: true, inParty: true, n: 8, ten: 'nv' + i }]);
    if (ch === 'ui:cmd' && args[0] === 'delegate') rep(i, ['game:delegated']); },
  setProxy: (id, j) => { const p = JSON.parse(j); __calls.push(['setProxy', p && p.host]); setTimeout(() => vllOnProxy(id, JSON.stringify(p ? { ok: true, ip: '103.9.9.' + p.host.split('.')[3] } : { ok: true, ip: '45.1.1.1' })), 50); },
  checkProxy: (id, j) => { const p = JSON.parse(j); setTimeout(() => vllOnProxy(id, JSON.stringify(p.host === '9.9.9.9' ? { ok: false, why: 'hết thời gian' } : { ok: true, ip: '103.9.9.' + p.host.split('.')[3] })), 50); },
  vpnInfo: () => JSON.stringify({ ok: true, msg: 'OpenVPN for Android đã cài' }),
  gateInfo: () => JSON.stringify({ ok: true, msg: 'VPN Gate qua app OpenVPN for Android' }),
  vpnList: (id) => setTimeout(() => vllOnProxy(id, JSON.stringify({ ok: true, list: window.__vpns })), 30),
  vpnImport: (id, j) => { __calls.push(['vpnImport', JSON.parse(j)]); window.__vpns.push({ id: 'u3', name: 'SG-1' }, { id: 'u4', name: 'JP-1' }); setTimeout(() => vllOnProxy(id, JSON.stringify({ ok: true, added: 2 })), 30); },
  vpnSet: (id, j) => { const v = JSON.parse(j); __calls.push(['vpnSet', v && v.name]); setTimeout(() => vllOnProxy(id, JSON.stringify(v ? { ok: true, ip: '10.8.0.' + v.id.slice(1) } : { ok: true, ip: '45.1.1.1' })), 50); },
  show: m => __calls.push(['show', m]), enc: s => 'E:' + s, dec: s => s.slice(2), multiProfile: () => 'true',
  toast: m => __calls.push(['toast', m]), keepAlive: b => __calls.push(['keepAlive', b]), keepScreen: b => __calls.push(['keepScreen', b]), share: (t, n) => __calls.push(['share', n]), dropProfile: u => __calls.push(['drop', u])
};"""
ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    print(('  ✓ ' if c else '  ✗ ') + m); ok += bool(c); bad += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 400, 'height': 860}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(FAKE); pg.goto(URL); pg.wait_for_timeout(300)
    pg.screenshot(path=str(T / 'shot-run-empty.png'))
    pg.click('nav [data-t=acc]')
    pg.fill('#pf', 'con'); pg.fill('#a1', '1'); pg.fill('#a2', '6'); pg.fill('#pw', 'abc'); pg.click('#add')
    chk('≥ 6' in pg.inner_text('#addMsg'), 'mật khẩu ngắn → nhắc')
    pg.fill('#pw', 'abc123'); pg.click('#add'); pg.wait_for_timeout(200)
    chk('đã thêm 6' in pg.inner_text('#addMsg') and pg.locator('.acc').count() == 6, 'thêm nhanh con1…con6')
    chk(pg.locator('.tag.warn').count() == 6, '6 acc gắn nhãn "chưa ĐK" (sẽ đăng ký nhanh)')
    chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.accs'))[0].pass") == 'E:abc123', 'mật khẩu lưu dạng đã mã hóa (qua Keystore)')
    pg.screenshot(path=str(T / 'shot-acc.png'), full_page=True)
    pg.click('#del'); chk(any(c[0] == 'toast' and 'Chưa chọn' in c[1] for c in pg.evaluate('__calls')), 'Xóa khi chưa chọn → nhắc tick ô')
    pg.locator('[data-sel]').nth(1).check(); pg.locator('[data-sel]').nth(4).check()
    chk(pg.inner_text('#del') == 'Xóa 2 acc đã chọn', 'nút hiện số acc đã chọn')
    pg.click('#del'); pg.wait_for_timeout(100); chk(pg.locator('.ask').count() == 1 and 'con2' in pg.inner_text('.ask') and 'con5' in pg.inner_text('.ask'), 'hộp hỏi (tự vẽ, không dùng confirm) liệt kê acc sẽ xóa')
    pg.click('.ask [data-v="0"]'); pg.wait_for_timeout(100); chk(pg.locator('.acc').count() == 6, 'bấm Hủy → không xóa')
    pg.click('#del'); pg.click('.ask [data-v="1"]'); pg.wait_for_timeout(150)
    users = [x.strip() for x in pg.locator('.acc .u').all_inner_texts()]
    chk(users == ['con1', 'con3', 'con4', 'con6'] and ['drop', 'con2'] in pg.evaluate('__calls'), f'bấm Xóa → xóa con2, con5 + dọn hồ sơ trình duyệt: còn {users}')
    pg.check('#selAll'); chk(pg.inner_text('#del') == 'Xóa 4 acc đã chọn', 'Chọn tất cả → chọn 4 acc'); pg.uncheck('#selAll')
    pg.fill('#pf', 'con'); pg.fill('#a1', '1'); pg.fill('#a2', '6'); pg.fill('#pw', 'abc123'); pg.click('#add'); pg.wait_for_timeout(150)
    pg.click('nav [data-t=cfg]')
    chk(pg.locator('#cNhom button').count() == 6 and pg.locator('#cNhom button.on').inner_text() == '4', 'chọn nhóm 3–8 acc (đang 4)')
    pg.click('#cIp'); chk(not pg.is_checked('#cIp') and any(c[0] == 'toast' and 'proxy' in c[1] for c in pg.evaluate('__calls')), 'bật đổi IP khi chưa có proxy → nhắc')
    pg.fill('#cProxy', '1.1.1.11:8080\n9.9.9.9:80\nuser:pw@2.2.2.22:3128\nrác'); pg.press('#cProxy', 'Tab'); pg.wait_for_timeout(150)
    chk('3 proxy hợp lệ' in pg.inner_text('#cProxyInfo') and 'dòng lỗi' in pg.inner_text('#cProxyInfo'), 'đếm proxy hợp lệ + báo dòng lỗi')
    chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).proxyEnc").startswith('E:'), 'danh sách proxy lưu dạng mã hóa')
    pg.click('#cProxyTest'); pg.wait_for_timeout(800); t = pg.inner_text('#cProxyRes')
    chk('IP 103.9.9.11' in t and 'hết thời gian' in t and 'IP 103.9.9.22' in t, 'Kiểm tra proxy: hiện IP từng proxy, báo proxy chết')
    pg.click('#cIp'); pg.wait_for_timeout(150); pg.click('.ask [data-v="1"]'); pg.wait_for_timeout(150)
    chk(pg.is_checked('#cIp') and pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).nhom") == 3, 'bật đổi IP → hỏi và đặt nhóm 3 acc / 1 IP')
    pg.click('#cIp'); pg.wait_for_timeout(100)
    pg.click('#cNhom button[data-v="6"]'); pg.wait_for_timeout(100); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).nhom") == 6, 'đổi sang nhóm 6')
    pg.screenshot(path=str(T / 'shot-proxy.png'), full_page=True)
    pg.click('#cPhutQ button[data-v="1"]'); pg.wait_for_timeout(100); chk(pg.input_value('#cPhut') == '1', 'chọn nhanh 1 phút/nhóm')
    pg.fill('#cPhut', '180'); pg.press('#cPhut', 'Tab'); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).phut") == 180, 'gõ 180 phút')
    pg.fill('#cPhut', '1'); pg.press('#cPhut', 'Tab')
    chk(pg.input_value('#cHe') == 'hoa' and pg.input_value('#cSex') == 'nu', 'mặc định tạo nhân vật hệ Hỏa, Nữ')
    chk(pg.is_checked('#cThe') and not pg.locator('#cTheK').count() and 'mọi acc' in pg.inner_text('#theBox'), '[1.8.5] mặc định: mỗi lần vào game bật Tự mua Thẻ GD; đổi KNB mỗi ngày mọi acc (bỏ lựa chọn "giữ vạn")')
    chk(pg.locator('#tPhai input[type=radio]').count() == 10 and pg.is_checked('#tPhai input[name=ph_hoa][value="Thiên Nhẫn"]'), 'bảng phái: 5 hệ × 2 phái, Hỏa mặc định Thiên Nhẫn')
    pg.check('#tPhai input[name=ph_hoa][value="Cái Bang"]'); pg.wait_for_timeout(100); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).phai.hoa") == 'Cái Bang', 'chọn Cái Bang cho hệ Hỏa')
    pg.check('#tPhai input[name=ph_kim][value="Thiếu Lâm"]'); pg.wait_for_timeout(100); pg.select_option('#cHe', 'kim'); pg.wait_for_timeout(150)
    chk('chỉ nhận Nam' in pg.inner_text('#phaiNote'), 'hệ Kim + Thiếu Lâm + Nữ → cảnh báo Thiếu Lâm chỉ nhận Nam'); pg.select_option('#cHe', 'hoa'); pg.wait_for_timeout(100)
    pg.click('#tnPre button[data-p="3,2,0,0"]'); pg.wait_for_timeout(100); r0 = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).tnRows[0]")
    chk(r0['suc'] == 3 and r0['than'] == 2 and pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).tnOn"), 'mẫu "Ngoại công" → bảng tiềm năng 3·2·0·0 và bật tự cộng')
    pg.click('#tnAdd'); pg.wait_for_timeout(100); pg.locator('#tTn tr[data-k="1"] [data-f="noi"]').fill('5'); pg.locator('#tTn tr[data-k="1"] [data-f="noi"]').press('Tab'); pg.wait_for_timeout(100)
    rows = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).tnRows"); chk(len(rows) == 2 and rows[1]['tu'] == 201 and rows[1]['den'] == 250 and rows[1]['noi'] == 5, f'thêm khoảng cấp + sửa ô: {rows[1]}')
    pg.click('#knAdd'); pg.wait_for_timeout(100); pg.locator('#tKn input.t').last.fill('Vân Long Kích'); pg.locator('#tKn input.t').last.press('Tab'); pg.click('#knAdd'); pg.wait_for_timeout(100); pg.locator('#tKn input.t').last.fill('Liệt Hỏa Tình Thiên'); pg.locator('#tKn input.t').last.press('Tab'); pg.wait_for_timeout(100)
    pg.click('#tKn [data-up="1"]'); pg.wait_for_timeout(100); kl = [x['ten'] for x in pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList")]
    chk(kl == ['Liệt Hỏa Tình Thiên', 'Vân Long Kích'], f'thêm 2 kỹ năng + đổi thứ tự bằng ↑: {kl}')
    # [1.8.2] chọn chiêu theo thứ tự như Doanh Trại / Mộ Binh: danh sách quét → ＋ Chọn chiêu, Luôn max / Tới cấp N, ↓, Xóa hết
    pg.evaluate("""(() => { const c = JSON.parse(localStorage.getItem('vll.cfg')); c.knList = []; c.knDs = { shaolin: [{ten:'Hàng Long Bất Vũ', lv:10, danh:true}, {ten:'Thiếu Lâm Quyền Pháp', lv:10, danh:false}, {ten:'La Hán Trận', lv:30, danh:false}] }; localStorage.setItem('vll.cfg', JSON.stringify(c)); })()""")
    pg.reload(); pg.wait_for_timeout(500); pg.click('nav [data-t=cfg]') if pg.locator('nav [data-t=cfg]').count() else None; pg.wait_for_timeout(200)
    opts = pg.evaluate("[...document.querySelectorAll('#knPick option')].map(o => o.textContent)")
    chk(len(opts) == 5 and 'Lv10 · Hàng Long Bất Vũ (đánh)' in opts, 'ô ＋ Chọn chiêu liệt kê chiêu đã quét (cấp + đánh/hỗ trợ): ' + ' | '.join(opts))
    pg.select_option('#knPick', 'La Hán Trận'); pg.wait_for_timeout(150); pg.select_option('#knPick', 'Hàng Long Bất Vũ'); pg.wait_for_timeout(150)
    kl = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList")
    chk(kl == [{'ten': 'La Hán Trận', 'max': 0}, {'ten': 'Hàng Long Bất Vũ', 'max': 0}], f'chọn chiêu 1 rồi 2 → mặc định Luôn max: {kl}')
    pg.click('#tKn [data-dn="0"]'); pg.wait_for_timeout(150); pg.select_option('#tKn tr[data-k="1"] [data-f="mode"]', 'cap'); pg.wait_for_timeout(200); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList[1].max") == 20, 'đổi sang "Tới cấp" → mặc định cấp 20')
    pg.locator('#tKn tr[data-k="1"] [data-f="max"]').fill('5'); pg.locator('#tKn tr[data-k="1"] [data-f="max"]').press('Tab'); pg.wait_for_timeout(150)
    kl = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList")
    chk(kl == [{'ten': 'Hàng Long Bất Vũ', 'max': 0}, {'ten': 'La Hán Trận', 'max': 5}], f'↓ đổi thứ tự + chiêu 2 "Tới cấp 5": {kl}')
    pg.select_option('#knPick', 'Thiếu Lâm Quyền Pháp'); pg.wait_for_timeout(150); chk(len(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList")) == 3 and pg.evaluate("document.querySelectorAll('#knPick option').length") == 1, 'chọn nốt chiêu cuối → ô chọn hết chiêu')
    pg.click('#knXoa'); pg.wait_for_timeout(200); pg.click('.ask [data-v="1"]'); pg.wait_for_timeout(200)
    chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList") == [], 'Xóa hết → danh sách trống để cài lại')
    pg.select_option('#knPick', '*'); pg.wait_for_timeout(150); chk([x['ten'] for x in pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList")] == ['Hàng Long Bất Vũ', 'Thiếu Lâm Quyền Pháp', 'La Hán Trận'], 'Thêm tất cả chiêu đã quét 1 lần')
    # cài nhanh: tạo acc 3 acc / 1 IP (VPN Gate)
    cf0 = pg.evaluate("localStorage.getItem('vll.cfg')")
    pg.click('#preTao3'); pg.wait_for_timeout(200); pg.click('.ask [data-v="1"]'); pg.wait_for_timeout(200)
    cf = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg'))")
    chk(cf['cheDo'] == 'dang-ky' and cf['nhom'] == 3 and cf['ip'] and cf['ipMode'] == 'gate' and cf['vpnN'] == 3 and cf['vpnStart'] and pg.is_visible('#gateBox') and 'OpenVPN for Android' in pg.inner_text('#vpnInfo'), 'nút Cài nhanh: chỉ đăng ký, nhóm 3, VPN Gate đổi ngay + mỗi 3 acc')
    pg.evaluate("c => localStorage.setItem('vll.cfg', c)", cf0); pg.reload(); pg.wait_for_timeout(500); pg.click('text=Cài đặt'); pg.wait_for_timeout(200)
    # chế độ chạy
    chk(pg.is_checked('input[name=cheDo][value="day-du"]') and pg.is_disabled('#cDkUt'), 'mặc định chế độ Đầy đủ (ô "ủy thác ngay" khóa)')
    pg.check('input[name=cheDo][value="dang-ky"]'); pg.wait_for_timeout(100); pg.check('#cDkUt'); pg.wait_for_timeout(100)
    cf = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg'))"); chk(cf['cheDo'] == 'dang-ky' and cf['dkUyThac'] and pg.is_disabled('#cLoc'), 'chọn Chỉ đăng ký nhanh + ủy thác ngay (lọc acc khóa vì chỉ chạy acc chưa ĐK)')
    pg.check('input[name=cheDo][value="day-du"]'); pg.wait_for_timeout(100); pg.select_option('#cLoc', 'da'); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).locAcc") == 'da', 'Chạy acc: chỉ acc đã đăng ký'); pg.select_option('#cLoc', 'tatca')
    # OpenVPN
    pg.select_option('#cIpMode', 'vpn'); pg.wait_for_timeout(300)
    chk(pg.is_visible('#vpnBox') and not pg.is_visible('#proxyBox') and 'đã cài' in pg.inner_text('#vpnInfo'), 'kiểu OpenVPN: hiện phần VPN, ẩn proxy, báo app OpenVPN')
    chk(pg.locator('#tVpn [data-vid]').count() == 2, 'tự đọc 2 cấu hình VPN có sẵn')
    pg.fill('#vpnUser', 'vpnuser'); pg.fill('#vpnPass', 'vpnpass'); pg.click('#vpnAdd'); pg.wait_for_timeout(300)
    imp = [c for c in pg.evaluate('__calls') if c[0] == 'vpnImport'][-1][1]
    chk(imp == {'user': 'vpnuser', 'pass': 'vpnpass'} and pg.locator('#tVpn [data-vid]').count() == 4 and 'đã thêm 2' in pg.inner_text('#vpnMsg'), 'Thêm tệp .ovpn (kèm tài khoản VPN) → danh sách 4 VPN')
    pg.uncheck('#tVpn [data-vid="u2"]'); pg.wait_for_timeout(100); vl = pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).vpnList"); chk([v['on'] for v in vl] == [True, False, True, True], 'bỏ tick VN-2 khỏi vòng xoay')
    pg.click('#tVpn [data-vtry="u3"]'); pg.wait_for_timeout(300); chk('SG-1' in pg.inner_text('#vpnMsg') and '10.8.0.3' in pg.inner_text('#vpnMsg'), 'Nối thử SG-1 → hiện IP')
    pg.fill('#cVpnN', '3'); pg.press('#cVpnN', 'Tab'); chk(pg.evaluate("JSON.parse(localStorage.getItem('vll.cfg'))")['vpnN'] == 3 and pg.is_checked('#cVpnStart') and pg.is_checked('#cIpLoi'), 'mỗi 3 acc đổi VPN, đổi ngay khi bắt đầu, gặp lỗi đổi + chạy lại (mặc định bật)')
    pg.screenshot(path=str(T / 'shot-vpn.png'), full_page=True)
    pg.select_option('#cIpMode', 'proxy'); pg.wait_for_timeout(100)
    pg.screenshot(path=str(T / 'shot-cfg.png'), full_page=True)
    pg.click('nav [data-t=run]'); pg.click('#go'); pg.wait_for_timeout(800)
    calls = pg.evaluate('__calls')
    chk(['keepAlive', True] in calls, 'bấm Chạy → bật dịch vụ nền')
    opens = [c for c in calls if c[0] == 'open']
    sts = pg.evaluate("__vllEngine.state().slots.filter(Boolean).map(x => x.st)")
    chk(len(opens) == 1 and opens[0][2]['android']['dangKy'] and len(sts) == 6 and sts.count('chờ lượt đăng ký') == 5, f'[1.8.3] nhóm 6 ô: đăng ký nhanh LẦN LƯỢT (1 ô gửi đăng ký, 5 ô chờ lượt): {sts}')
    pg.wait_for_timeout(2500)
    chk(pg.locator('.slot[data-i]').count() == 6 and 'đang chơi' in pg.inner_text('#slots'), 'các ô hiện "đang chơi" sau khi vào game + nhận quà')
    pg.screenshot(path=str(T / 'shot-run.png'), full_page=True)
    pg.click('.slot[data-i="2"]'); chk(['show', 'slot:2'] in pg.evaluate('__calls'), 'chạm ô 3 → xem game của ô đó')
    pg.wait_for_timeout(62000)
    calls = pg.evaluate('__calls')
    chk(len([c for c in calls if c[0] == 'toGame' and c[2] == 'ui:cmd']) >= 6, 'hết 1 phút → ủy thác cả 6 acc')
    pg.wait_for_timeout(2500)
    chk(['keepAlive', False] in pg.evaluate('__calls') and 'Chạy' in pg.inner_text('#go'), 'xong hết → tắt dịch vụ nền, nút về "▶ Chạy"')
    pg.click('nav [data-t=acc]'); n = pg.locator('.acc .ok').count(); chk(n == 6, f'danh sách: 6 acc "xong hôm nay" ({n}) ' + pg.inner_text('#accs')[:200].replace(chr(10), ' | '))
    pg.click('nav [data-t=log]'); chk('đã ủy thác' in pg.inner_text('#logs'), 'nhật ký ghi ủy thác')
    pg.screenshot(path=str(T / 'shot-log.png'), full_page=True)
    # ---- [LuoiSpeed] bản LuoiSpeed: mặc định riêng, chế độ IP máy ↔ proxy, kỹ năng theo phái + đường ----
    sp = ctx.new_page(); sp.on('pageerror', lambda e: errs.append('speed: ' + str(e)))
    sp.add_init_script(FAKE + "\nVLLHost.kind = () => 'speed'; VLLHost.brand = () => 'LuoiSpeed LuanPham';")
    sp.goto(URL); sp.evaluate('localStorage.clear()'); sp.reload(); sp.wait_for_timeout(300)
    c = sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg'))")
    chk(c['nhom'] == 8 and c['phut'] == 3 and c['ipMode'] == 'xen' and c['uyKhiXong'] and c['toDoi'] and c['thu'] and c['gs']['on'] and c['knOn'] and c['tnOn'] and c['phaiOn'], 'LuoiSpeed lần đầu: 8 acc/nhóm, 3 phút, IP máy ↔ proxy, chỉ ủy thác khi xong, tổ đội, thư, Giáng Sinh, phái/tiềm năng/kỹ năng bật sẵn')
    chk('LuoiSpeed LuanPham' in sp.inner_text('header') and 'IP máy ↔ proxy' in sp.inner_text('header'), 'tiêu đề: ' + sp.inner_text('header')[:80])
    sp.click('nav [data-t=cfg]') if sp.locator('nav [data-t=cfg]').count() else None
    sp.evaluate("document.querySelector('#cPhut').value='7'; document.querySelector('#cPhut').dispatchEvent(new Event('change'))"); sp.wait_for_timeout(200)
    chk(sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).phut") == 7, 'nhập số phút tùy chỉnh (7 phút)')
    chk(sp.evaluate("getComputedStyle(document.querySelector('#xenTip')).display") != 'none', 'chọn IP máy ↔ proxy: hiện giải thích xen kẽ')
    sp.evaluate("const f=document.querySelector('#knFac'); f.value='shaolin'; f.dispatchEvent(new Event('change'))"); sp.wait_for_timeout(200)
    sp.fill('#knDuongTen', 'Côn'); sp.evaluate("document.querySelector('#knDuongAdd').click()"); sp.wait_for_timeout(200)
    sp.evaluate("document.querySelector('#knAdd').click()"); sp.wait_for_timeout(200)
    sp.evaluate("const i=document.querySelector('#tKn input.t'); i.value='Thiếu Lâm Côn Pháp'; i.dispatchEvent(new Event('change',{bubbles:true}))"); sp.wait_for_timeout(200)
    sp.fill('#knDuongTen', 'Quyền'); sp.evaluate("document.querySelector('#knDuongAdd').click()"); sp.wait_for_timeout(200)
    kp = sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knPhai")
    chk(kp['shaolin']['duong'] == 'Quyền' and kp['shaolin']['routes']['Côn'][0]['ten'] == 'Thiếu Lâm Côn Pháp' and kp['shaolin']['routes']['Quyền'] == [], 'Thiếu Lâm: thêm đường Côn (có chiêu) + đường Quyền, đang chọn Quyền: ' + str(kp)[:120])
    chk(sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knList.length") == 0, 'danh sách Chung không bị đụng')
    sp.evaluate("const d=document.querySelector('#knDuong'); d.value='Côn'; d.dispatchEvent(new Event('change'))"); sp.wait_for_timeout(200)
    chk(sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).knPhai.shaolin.duong") == 'Côn' and sp.evaluate("document.querySelector('#tKn input.t').value") == 'Thiếu Lâm Côn Pháp', 'đổi về đường Côn → bảng hiện chiêu của đường Côn')
    chk(sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).pxKieu") == 'socks5' and sp.evaluate("document.querySelector('[data-k=pxKieu]').value") == 'socks5', 'LuoiSpeed: proxy không ghi kiểu mặc định là SOCKS5')
    sp.fill('#cProxy', '103.1.2.3:1080:u1:p@ss'); sp.evaluate("document.querySelector('#cProxy').dispatchEvent(new Event('input'))"); sp.wait_for_timeout(200)
    chk('1 proxy hợp lệ' in sp.inner_text('#cProxyInfo'), 'dán ip:port:user:pass → nhận 1 proxy hợp lệ: ' + sp.inner_text('#cProxyInfo')[:60])
    sp.evaluate("document.querySelector('#cNhomPx').click()"); sp.wait_for_timeout(200)
    chk(sp.evaluate("JSON.parse(localStorage.getItem('vll.cfg')).nhomPx") == 4, 'tick "nhóm qua proxy chỉ chạy 4 acc"')
    sp.screenshot(path=str(T / 'shot-speed.png'), full_page=True); sp.close()
    chk(not errs, 'không lỗi JS ' + '; '.join(errs)[:200])
    b.close()
srv.shutdown()
print(f'\n{ok}/{ok + bad} đạt'); sys.exit(1 if bad else 0)
