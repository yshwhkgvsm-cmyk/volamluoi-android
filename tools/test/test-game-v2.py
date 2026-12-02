# Phát triển nhân vật + Thẻ Giao Dịch trên GIAO DIỆN MỚI của game (11/2026, dựng theo bản Soi + ảnh chụp kimhung25).
import json, pathlib
from playwright.sync_api import sync_playwright
T = pathlib.Path(__file__).parent; ROOT = T.parent.parent
BUNDLE = (ROOT / 'app/src/main/assets/game/vll-game.js').read_text(encoding='utf8')
ok = 0; bad = 0
def chk(c, m):
    global ok, bad
    print(('  ✓ ' if c else '  ✗ ') + m); ok += bool(c); bad += (not c)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def page():
        pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("window.__CREDS = %s;" % json.dumps({'user': 'kimhung25', 'pass': 'x', 'cfg': {}, 'autoLogin': False, 'android': {}}))
        pg.add_init_script("""window.__out = []; window.VLLAndroid = { send: j => window.__out.push(JSON.parse(j)), creds: () => JSON.stringify(window.__CREDS), sync: () => 'null' };""")
        pg.add_init_script(BUNDLE); pg.goto((T / 'fake-game-v2.html').as_uri()); pg.wait_for_timeout(500)
        cmd = lambda c, a: pg.evaluate("([c,a]) => new Promise(res => { const rid='k'+Math.random(); const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]===rid); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',[rid,c,a]); })", [c, a])
        return pg, errs, cmd
    pg, errs, cmd = page()
    PT = {'phai': {'on': True, 'ten': 'Thiên Vương', 'ds': ['Thiếu Lâm', 'Thiên Vương', 'Đường Môn', 'Thúy Yên', 'Thiên Nhẫn', 'Võ Đang']},
          'tn': {'on': True, 'rows': [{'tu': 1, 'den': 200, 'suc': 1, 'than': 0, 'sinh': 0, 'noi': 0}]},
          'kn': {'on': True, 'list': [{'ten': 'Hàng Long Bất Vũ', 'max': 20}]}}
    r = cmd('phatTrien', PT); L = ' | '.join(r['lines'])
    chk(pg.evaluate("document.querySelector('#modal').classList.contains('hidden')"), 'bấm Nhận hộp "Ủy thác hoàn tất" trước khi làm')
    chk(pg.evaluate('CH.fac') == 'f_Thiên Vương' and 'đã vào Thiên Vương' in L, 'S.fac = vo0 → mở Võ công → Gia nhập môn phái → vào Thiên Vương (hệ Kim): ' + L[:140])
    chk(pg.evaluate('CH.attr.str') == 40 and pg.evaluate('CH.tn') == 0, f"mở Nhân vật (nút nv) → 5 tiềm năng vào Sức mạnh: {pg.evaluate('CH.attr')}")
    chk(pg.evaluate("CH.sk.find(s=>s.id==='k2').lv") == 10 and pg.evaluate('CH.kn') == 0, 'mở Võ công (nút kn) → 3 điểm vào Hàng Long Bất Vũ (tên lấy từ title ô chiêu): ' + L[-120:])
    # Thiếu Lâm chỉ nhận nam → nhân vật nữ hệ Kim tự thử Thiên Vương
    pg.evaluate("CH.fac='vo0'; CH.sex=1; 0"); r = cmd('phatTrien', {'phai': {'on': True, 'ten': 'Thiếu Lâm', 'ds': PT['phai']['ds']}})
    chk(pg.evaluate('CH.fac') == 'f_Thiên Vương', 'nữ hệ Kim: Thiếu Lâm (chỉ nhận nam) từ chối → tự vào Thiên Vương: ' + ' | '.join(r['lines'])[:120])
    r = cmd('phatTrien', {'phai': {'on': True, 'ten': 'Thiếu Lâm', 'ds': []}}); chk('đã có phái' in ' '.join(r['lines']), 'đã có phái (S.fac khác vo0) → không bấm gì: ' + ' | '.join(r['lines'])[:80])
    # ô chiêu không có tên → cộng vào chiêu chính (ô viền sáng) + lưu Soi để chỉnh
    pg.evaluate("CH.titles=false; CH.kn=2; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Hàng Long Bất Vũ', 'max': 20}]}})
    chk(pg.evaluate("CH.sk.find(s=>s.id==='k2').lv") == 12 and r.get('soiOnce') and r['soiOnce']['html'].get('~ky-nang'), 'ô chiêu không có tên → cộng vào chiêu chính + lưu Soi bảng Võ công: ' + ' | '.join(r['lines'])[:100])
    # Thẻ Giao Dịch: bật ô Tự mua trong Trợ Thủ
    r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0})
    chk(pg.evaluate('CH.tgd') and not r.get('skip') and 'Tự mua' in ((r.get('the') or {}).get('why') or ''), '[1.8.5] Thẻ GD: Hệ thống → Trợ Thủ Kiếm Hiệp → bật "Tự mua Thẻ Giao Dịch", rồi vẫn đi đổi KNB: ' + str((r.get('the') or {}).get('why'))[:90])
    chk(pg.evaluate("document.querySelector('#win').classList.contains('hidden')"), 'đóng Trợ Thủ sau khi bật')
    r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0}); chk(pg.evaluate('CH.tgd'), 'lần sau: ô đã bật sẵn → giữ nguyên (không bấm tắt)')
    # Soi tay khi đang mở bảng
    pg.click('.vn-n21[data-n="nv"]'); r = cmd('soi', {})
    chk(r['ok'] and r['soi']['html'].get('~tiem-nang') and 'Sức mạnh' in r['soi']['html']['~tiem-nang'], 'nút 📷 Soi: chụp được khung bảng Nhân vật (Tiềm năng + nút +) và trạng thái')
    # ---- 4 tính năng mới ----
    pg, errs, cmd = page(); pg.evaluate("CH.fac='f_Thiếu Lâm'; document.querySelector('#offOk').click(); 0")
    r = cmd('nhanThu', {'mac': True}); inv = pg.evaluate('CH.inv.map(i=>i.n)'); eq = pg.evaluate('CH.eq.weapon.n')
    chk(r['ok'] and pg.evaluate('CH.mails.length') == 0 and eq == 'Thiên Hoàng Long Long Đài' and 'Kiếm gỗ' in inv and pg.evaluate('CH.knb') == 520, 'nhận hết thư (Nhận tất cả) → bấm Mặc đồ tốt → mặc vũ khí tốt hơn: ' + r.get('msg', r.get('why', ''))[:120])
    r = cmd('guiChinh', {'to': 'AccChinh', 'knb': True, 'giu': 100, 'pho': True, 'hkmp': True, 'bk': True, 'them': ['tinh hong']}); ob = pg.evaluate('CH.outbox')
    sentN = sorted(n for m in ob for n in m['items'])
    chk(r['ok'] and ob and ob[0]['to'] == 'AccChinh' and sentN == sorted(['Hồng ảnh Kiếm Bài', 'Phục Ma Tử Kim Côn', 'Động Sát Bạch Kim Điêu Long Giới', 'Bạch Kim Hộ Uyển', 'Tinh Hồng Bảo Thạch']), 'gửi về acc chính: đồ phổ + HKMP (tự mở khóa 🔒) + Bạch Kim + từ khóa "tinh hong" (không dấu): ' + str(sentN))
    chk(sum(m['knb'] for m in ob) == 420 and pg.evaluate('CH.knb') == 100, f"gửi KNB thường, giữ lại 100: gửi {sum(m['knb'] for m in ob)}")
    chk('Kiếm gỗ' in pg.evaluate('CH.inv.map(i=>i.n)') and 'Hồng ảnh Mục Túc' in pg.evaluate('CH.inv.map(i=>i.n)') and 'khóa vĩnh viễn' in r['msg'], 'không gửi đồ thường / món khóa vĩnh viễn (ghi lý do): ' + r['msg'][-90:])
    pg.evaluate("CH.name='AccChinh'; 0"); r = cmd('guiChinh', {'to': 'accchinh', 'knb': True, 'pho': True}); chk(r.get('skip') == 'đây là acc chính', 'chính acc chính → không tự gửi cho mình'); pg.evaluate("CH.name='kimhung25'; 0")
    pg.evaluate("CH.lvl=50; CH.gold=6e6; 0"); r = cmd('giangSinh', {'xanh': True, 'keep': 1000000, 'hop': True}); g = pg.evaluate('CH.gs')
    chk(r['ok'] and g['dn'] == 40 and g.get('mocGot') == 2 and g.get('hopGot'), 'Giáng Sinh: mua Khăn Choàng Xanh bằng lượng → ghép Người Tuyết → ghép + tặng 40 Khăn Xanh → nhận 2 mốc + Hộp Quà: ' + r.get('msg', r.get('why', ''))[:150])
    chk(pg.evaluate('CH.gold') >= 1000000, f"giữ lại 100 vạn lượng: còn {pg.evaluate('CH.gold')}")
    pg.evaluate("CH.lvl=20; 0"); r = cmd('giangSinh', {}); chk('cấp 20 < 30' in r.get('skip', ''), 'dưới cấp 30 → bỏ Giáng Sinh'); pg.evaluate("CH.lvl=50; 0")
    r = cmd('toDoi', {'team': ['kimhung25', 'kimhung26', 'kimhung27'], 'leader': 'kimhung25'})
    chk(r['ok'] and pg.evaluate('CH.invited') == ['kimhung26', 'kimhung27'] and r.get('ten') == 'kimhung25', '[1.8.2] tổ đội: trưởng tổ mở bảng Tổ đội (nút doi) → mời hết người cùng nhóm trong 1 lượt: ' + r.get('msg', ''))
    pg.evaluate("CH.PT.mem.push({name:'kimhung26'}); 0"); r = cmd('toDoi', {'team': ['kimhung25', 'kimhung26', 'kimhung27'], 'leader': 'kimhung25'}); chk(pg.evaluate('CH.invited') == ['kimhung26', 'kimhung27', 'kimhung27'], 'lượt sau chỉ mời người còn thiếu (kimhung27): ' + r.get('msg', ''))
    pg.evaluate("CH.PT={pid:0,mem:[],me:null}; document.body.insertAdjacentHTML('beforeend','<div id=\"ptInv\">kimhung26 mời bạn vào tổ<button id=\"ptY\" onclick=\"CH.acc=1\">Đồng ý</button><button id=\"ptN\" onclick=\"CH.acc=0\">Từ chối</button></div>'); 0")
    r = cmd('toDoi', {'team': ['kimhung25', 'kimhung26'], 'leader': 'kimhung26'}); chk(pg.evaluate('CH.acc') == 1, 'thành viên: lời mời của người cùng nhóm → Đồng ý')
    pg.evaluate("document.querySelector('#ptInv').remove(); document.body.insertAdjacentHTML('beforeend','<div id=\"ptInv\">nguoila mời bạn<button id=\"ptY\" onclick=\"CH.acc=1\">Đồng ý</button><button id=\"ptN\" onclick=\"CH.acc=0\">Từ chối</button></div>'); 0")
    r = cmd('toDoi', {'team': ['kimhung25', 'kimhung26'], 'leader': 'kimhung26', 'full': True}); chk(pg.evaluate('CH.acc') == 0, 'lời mời người lạ (đã biết đủ tên nhóm) → Từ chối')
    chk(not errs, 'không lỗi JS ' + '; '.join(errs)[:300])
    b.close()
print(f'{ok}/{ok+bad} đạt')
