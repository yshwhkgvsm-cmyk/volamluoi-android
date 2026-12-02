# Chạy vll-game.js (bản gói cho Android) trên trang game giả: đăng ký nhanh, đăng nhập, tạo nhân vật Hỏa/Nữ, vào game, soi.
import sys, json, pathlib
from playwright.sync_api import sync_playwright
T = pathlib.Path(__file__).parent; ROOT = T.parent.parent
BUNDLE = (ROOT / 'app/src/main/assets/game/vll-game.js').read_text(encoding='utf8')
ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    print(('  ✓ ' if c else '  ✗ ') + m); ok += bool(c); bad += (not c)
def page(b, creds, pre=''):
    pg = b.new_page(); errs = []
    if pre: pg.add_init_script(pre)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("window.__CREDS = %s;" % json.dumps(creds))
    # giống addDocumentStartJavaScript: chạy trước script của trang, sau khi trang gắn cầu nối → gắn cầu nối giả ở đây
    pg.add_init_script("""window.__out = []; window.VLLAndroid = { send: j => window.__out.push(JSON.parse(j)), creds: () => JSON.stringify(window.__CREDS), sync: () => 'null' };""")
    pg.add_init_script(BUNDLE)
    pg.goto((T / 'fake-game.html').as_uri())
    return pg, errs
evs = lambda pg, t: [m[1] for m in pg.evaluate('window.__out') if m[0] == 'vll:event' and m[1]['type'] == t]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # 1) acc mới: đăng ký nhanh
    pg, errs = page(b, {'user': 'con1', 'pass': 'abc123', 'cfg': {}, 'autoLogin': False, 'android': {'dangKy': True, 'taoNv': True, 'he': 'hoa', 'sex': 'nu', 'ten': 'con1'}})
    pg.wait_for_function("window.__out.some(m => m[0]==='vll:event' && m[1].type==='reg')", timeout=30000)
    r = evs(pg, 'reg')[0]; chk(r['ok'] and not r.get('exists') and pg.evaluate("!!SV.users.con1 && SV.users.con1.pass==='abc123'"), 'đăng ký nhanh con1: ' + str(r.get('msg')))
    chk(pg.evaluate("$('#ngU') == null || $('#modal').classList.contains('hidden')"), 'đăng ký xong không tự đăng nhập (chờ app tải lại ô)')
    chk(pg.evaluate("$('#chatIn').value") == '', 'không gõ nhầm vào ô chat')
    # 2) tải lại (giữ máy chủ giả trong cùng trang: gọi lại luồng bằng cách giả lập — trang mới sẽ mất SV, nên kiểm đăng nhập + tạo nv trên trang này)
    pg.evaluate("window.__CREDS = {user:'con1', pass:'abc123', cfg:{}, autoLogin:true, android:{dangKy:false, taoNv:true, he:'hoa', sex:'nu', ten:'con1'}}")
    r = pg.evaluate("new Promise(res => { const rid='t1'; const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]===rid); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',[rid,'dangKy',{user:'con1',pass:'abc123'}]); })")
    chk(r['ok'] and r.get('exists'), 'đăng ký lại tài khoản đã có → nhận "đã có", coi như xong')
    chk(not errs, 'không lỗi JS ' + '; '.join(errs)[:300])
    pg.close()
    # 3) acc đã đăng ký, chưa có nhân vật → đăng nhập (phần LuoiSpeed) → tạo nhân vật Hỏa/Nữ (addon) → chọn nhân vật (LuoiSpeed) → vào game
    pg, errs = page(b, {'user': 'moi', 'pass': 'abc123', 'cfg': {}, 'autoLogin': True, 'android': {'dangKy': False, 'taoNv': True, 'he': 'hoa', 'sex': 'nu', 'ten': 'con1'}})
    pg.evaluate("SV.users.moi = {pass:'abc123', chars:[]}")
    try: pg.wait_for_function("window.__out.some(m => m[0]==='vll:event' && m[1].type==='char')", timeout=60000)
    except Exception as e: print('    (chờ tạo nhân vật quá lâu)', [m for m in pg.evaluate('window.__out') if m[0] in ('bot:log','lab:auto:log','bot:phase')][-12:])
    c = (evs(pg, 'char') or [{}])[0]
    ch = pg.evaluate("SV.users.moi.chars[0] || null")
    chk(c.get('ok') and ch and ch['he'] == 3 and ch['sex'] == 1, f"acc mới vào màn CHỌN nhân vật trống → bấm Tạo → tạo hệ Hỏa (3), Nữ (1): {ch}")
    chk(any(m[0] == 'vll:event' and m[1].get('type') == 'soi' for m in pg.evaluate('window.__out')), 'tự lưu bản Soi lần đầu gặp màn chọn / tạo nhân vật')
    chk(ch and ch['name'] != 'con1' and ch['name'].startswith('con1'), f"tên 'con1' đã có → tự thêm chữ: {ch and ch['name']}")
    try: pg.wait_for_function("document.querySelector('#heroName').textContent !== 'Võ Lâm Idle'", timeout=30000)
    except Exception: pass
    chk(pg.evaluate("$('#heroName').textContent") == (ch and ch['name']), 'phần LuoiSpeed tự chọn nhân vật → vào game')
    logs = [m for m in pg.evaluate('window.__out') if m[0] in ('bot:log',)]
    chk(any('đăng nhập OK' in ' '.join(map(str, m[1:])) for m in logs), 'đăng nhập tự động của LuoiSpeed chạy qua cầu nối Android')
    chk(any(m[0] == 'bot:phase' for m in pg.evaluate('window.__out')), 'ô game gửi trạng thái (bot:phase) về app')
    r = pg.evaluate("new Promise(res => { const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]==='s1'); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',['s1','soi',{}]); })")
    chk(r['ok'] and r['soi']['screen'] == 'trong-game' and len(r['soi']['items']) > 0, 'Soi: ghi màn hiện tại + các nút')
    # Thẻ Giao Dịch → đổi KNB
    cmd = lambda c, a: pg.evaluate("([c,a]) => new Promise(res => { const rid='k'+Math.random(); const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]===rid); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',[rid,c,a]); })", [c, a])
    r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0})
    st = pg.evaluate("({ w: H5.st.wallet, buf: CH.buf, mua: KTC.theMua, knb: KTC.knb })")
    chk(r['ok'] and r.get('theBought') and st['mua'] == 1 and st['buf'].get('gd'), 'chưa có thẻ → mua Thẻ Giao Dịch (200 KNB khóa) + bấm Dùng trong túi: ' + str((r.get('the') or {}).get('how')))
    chk(st['knb'] == 1000 and st['w']['knb'] == 1000 and st['w']['knbk'] == 300, f"có thẻ → đổi 1.000 vạn ra KNB THƯỜNG (KNB {st['w']['knb']}, khóa {st['w']['knbk']})")
    pg.evaluate("KTC.knb = 0; H5.st.wallet.van = 2000; 0"); r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0})
    chk(r['ok'] and not r.get('theBought') and pg.evaluate('KTC.theMua') == 1, 'thẻ còn hạn → không mua lại, đổi luôn: ' + str((r.get('the') or {}).get('how')))
    pg.evaluate("CH.buf = {}; H5.st.wallet.knbk = 50; KTC.knb = 0; 0"); r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0})
    chk(r.get('skip') and r.get('giu') and pg.evaluate('KTC.knb') == 0 and 'giữ vạn' in r['why'], 'không đủ KNB khóa mua thẻ + "giữ vạn" → không đổi KNB: ' + r['why'][:70])
    r = cmd('doiKnb', {'the': True, 'theKhong': 'doi', 'theAt': 0})
    chk(r['ok'] and pg.evaluate('KTC.knb') == 1000 and r.get('knbLoai') == 'KNB khóa', 'không có thẻ + "vẫn đổi" → đổi ra KNB khóa')
    pg.evaluate("CH.lvl = 90; KTC.knb = 0; 0"); r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0})
    chk(r.get('skip') and r.get('giu') and r.get('ok') and 'cấp 90' in r['why'], '[1.8.4] nhân vật dưới cấp 100 → không mở Trợ Thủ / Kỳ Trân Các, giữ vạn = xong (vẫn ủy thác)')
    # Phát triển nhân vật: vào phái / tiềm năng / kỹ năng
    PT = {'phai': {'on': True, 'ten': 'Thiên Nhẫn', 'ds': ['Thiên Vương', 'Đường Môn', 'Thúy Yên', 'Thiên Nhẫn', 'Võ Đang']},
          'tn': {'on': True, 'rows': [{'tu': 1, 'den': 50, 'suc': 3, 'than': 2, 'sinh': 0, 'noi': 0}, {'tu': 51, 'den': 200, 'suc': 0, 'than': 0, 'sinh': 2, 'noi': 3}]},
          'kn': {'on': True, 'list': [{'ten': 'Vân Long Kích', 'max': 2}, {'ten': 'Liệt Hỏa Tình Thiên', 'max': 5}, {'ten': 'Không Có Thật', 'max': 3}]}}
    pg.evaluate("CH.lvl = 9; CH.fac = 'vo'; document.querySelector('#faction').textContent = 'Vô Phái'; CH.tn = 0; CH.kn = 0; 0")
    r = cmd('phatTrien', PT); chk('cấp 9 < 10' in ' '.join(r['lines']) and pg.evaluate('CH.fac') == 'vo', 'cấp 9 → chưa vào phái: ' + ' | '.join(r['lines'])[:110])
    pg.evaluate("CH.lvl = 60; CH.tn = 10; CH.kn = 3; 0")
    r = cmd('phatTrien', PT); L = ' | '.join(r['lines']); a = pg.evaluate('CH.attr'); k = pg.evaluate('CH.sk')
    chk(pg.evaluate('CH.fac') == 'Thiên Nhẫn' and 'đã vào Thiên Nhẫn' in L, 'cấp 60, Vô Phái → vào Thiên Nhẫn (hệ Hỏa)')
    chk(a['sinh'] == 14 and a['noi'] == 16 and a['suc'] == 10 and pg.evaluate('CH.tn') == 0, f"10 tiềm năng, cấp 60 dùng dòng 51–200 (0·0·2·3) → Sinh +4, Nội +6: {a}")
    chk(k['Vân Long Kích'] == 2 and k['Liệt Hỏa Tình Thiên'] == 1 and pg.evaluate('CH.kn') == 0, f"3 điểm kỹ năng: Vân Long Kích tới cấp 2 rồi Liệt Hỏa +1: {k}")
    chk('không thấy Không Có Thật' in L, 'kỹ năng không có trong bảng → báo tên')
    r = cmd('phatTrien', PT); L = ' | '.join(r['lines']); chk('đã có phái' in L and 'không còn điểm tiềm năng' in L, 'lần sau: đã có phái, hết điểm → không bấm gì: ' + L[:120])
    pg.evaluate("CH.lvl = 20; CH.tn = 5; 0"); r = cmd('phatTrien', {'tn': PT['tn']}); a = pg.evaluate('CH.attr'); chk(a['suc'] == 13 and a['than'] == 12, f"cấp 20 dùng dòng 1–50 (3·2·0·0) → Sức +3, Thân +2: {a}")
    r = cmd('quetKn', {}); chk(r['ok'] and [x['ten'] for x in r['list']] == ['Tàn Dương Như Huyết', 'Liệt Hỏa Tình Thiên', 'Vân Long Kích'], 'Quét kỹ năng: đọc đủ 3 tên ' + str([x['ten'] for x in r.get('list', [])]))
    pg.evaluate("CH.fac='vo'; document.querySelector('#faction').textContent='Vô Phái'; CH.he='kim'; 0"); r = cmd('phatTrien', {'phai': {'on': True, 'ten': 'Thiên Nhẫn', 'ds': PT['phai']['ds']}})
    chk(pg.evaluate('CH.fac') == 'Thiên Vương', 'nhân vật hệ Kim: Thiên Nhẫn bị từ chối → tự thử Thiên Vương (phái đã đặt cho hệ Kim): ' + ' | '.join(r['lines'])[:120])
    chk(not errs, 'không lỗi JS ' + '; '.join(errs)[:300])
    pg.close()
    # 4) không thấy nút → gửi soi
    pg, errs = page(b, {'user': 'x', 'pass': 'abc123', 'cfg': {}, 'autoLogin': False, 'android': {'dangKy': True}}, "document.addEventListener('readystatechange', () => { const e = document.querySelector('#bReg'); if (e) e.remove(); });")
    pg.wait_for_function("window.__out.some(m => m[0]==='vll:event' && m[1].type==='reg')", timeout=30000)
    r = evs(pg, 'reg')[0]; chk(not r['ok'] and r.get('soi') and r['soi']['html'], 'không thấy nút Đăng Ký → báo lỗi kèm bản Soi giao diện ' + str(r)[:300])
    b.close()
print(f'\n{ok}/{ok + bad} đạt'); sys.exit(1 if bad else 0)
