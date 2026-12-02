# [1.8.2] Thiếu Lâm: tự cộng kỹ năng theo phái + tự chọn chiêu chính + tự tổ đội (bảng như bản Soi kimhung1/3/4/7, 02/12/2026).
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
    def page(setup=''):
        pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("window.__CREDS = %s;" % json.dumps({'user': 'kimhung7', 'pass': 'x', 'cfg': {}, 'autoLogin': False, 'android': {}}))
        pg.add_init_script("""window.__out = []; window.VLLAndroid = { send: j => window.__out.push(JSON.parse(j)), creds: () => JSON.stringify(window.__CREDS), sync: () => 'null' };""")
        pg.add_init_script(BUNDLE); pg.goto((T / 'fake-game-v4.html').as_uri()); pg.wait_for_timeout(400)
        if setup: pg.evaluate(setup + '; hud(); 0')
        cmd = lambda c, a: pg.evaluate("([c,a]) => new Promise(res => { const rid='k'+Math.random(); const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]===rid); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',[rid,c,a]); })", [c, a])
        return pg, errs, cmd
    HOA = [{'ten': 'Ly Hỏa Liệt Diệm', 'max': 20}, {'ten': 'Thiên Hỏa Phần Tâm', 'max': 20}]   # danh sách Chung của acc Hỏa — không khớp Thiếu Lâm
    # 1) kimhung7: cấp 19, chưa học chiêu, 3 điểm → phải vào Hàng Long Bất Vũ (chiêu đánh), không vào Côn / Đao pháp
    pg, errs, cmd = page("CH.lvl=19; CH.sk={}; CH.skPts=3; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': HOA, 'chinh': True}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('14') == 3 and not sk.get('4') and not sk.get('6') and not sk.get('8'), 'cấp 19, danh sách Hỏa → 3 điểm vào Hàng Long Bất Vũ: ' + ' | '.join(r['lines']))
    chk(pg.evaluate("document.getElementById('bMain').title") == 'Chiêu chính: Hàng Long Bất Vũ', 'chiêu chính thành Hàng Long Bất Vũ (không còn Đánh thường)')
    chk(not errs, 'không lỗi trang ' + str(errs[:2]))
    # 2) kimhung4: cấp 31, Quyền Pháp 20 + Hàng Long 11, 12 điểm → Hàng Long tới 20, thừa → La Hán Trận (cột 30), Bất Động Minh Vương (cột 20); không cộng Quyền / Côn / Đao
    pg, errs, cmd = page("CH.lvl=31; CH.sk={8:20,14:11}; CH.skPts=12; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'chinh': True}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('14') == 20 and sk.get('16', 0) + sk.get('15', 0) == 3 and sk.get('16', 0) >= 1 and sk.get('8') == 20 and not sk.get('4') and not sk.get('6'), 'cấp 31 → Hàng Long +9 tới 20, 3 điểm thừa vào chiêu hỗ trợ cột 30/20: ' + ' | '.join(r['lines']))
    # 3) cấp 52: chiêu đánh cột 50 mở → dồn vào chiêu 50, chiêu chính giữ Hàng Long tới khi chiêu mới đạt cấp 10, rồi tự đổi
    pg, errs, cmd = page("CH.lvl=52; CH.sk={8:20,14:20,16:5}; CH.skPts=4; CH.main=14")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'chinh': True}}); sk = pg.evaluate('CH.sk'); new50 = [k for k in ('11', '19', '271') if sk.get(k)]
    chk(len(new50) == 1 and sk[new50[0]] == 4 and pg.evaluate('CH.main') == 14, 'cấp 52 → 4 điểm vào 1 chiêu đánh cột 50, chiêu chính vẫn Hàng Long: ' + ' | '.join(r['lines']))
    pg.evaluate("CH.skPts=6; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'chinh': True}})
    chk(pg.evaluate('CH.sk')[new50[0]] == 10 and str(pg.evaluate('CH.main')) == new50[0], 'chiêu cột 50 đạt cấp 10 → tự đặt làm chiêu chính (nút ▾ tay phải): ' + ' | '.join(r['lines']))
    pg.evaluate("CH.skPts=2; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'chinh': False}})
    chk(pg.evaluate('CH.sk')[new50[0]] == 12, 'tắt "Tự chọn chiêu chính" vẫn cộng điểm: ' + ' | '.join(r['lines']))
    # 4) danh sách có chiêu Thiếu Lâm → vẫn theo danh sách (như cũ)
    pg, errs, cmd = page("CH.lvl=25; CH.sk={14:5}; CH.skPts=3; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Thiếu Lâm Quyền Pháp', 'max': 2}, {'ten': 'Hàng Long Bất Vũ', 'max': 20}]}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('8') == 2 and sk.get('14') == 6, 'danh sách có chiêu Thiếu Lâm → theo danh sách: ' + ' | '.join(r['lines']))
    # 4b) [1.8.2] bảng chọn chiêu: chiêu 1 "Luôn max", chiêu 2 "Tới cấp 2" → cộng đúng thứ tự, đúng mức; quét trả cấp cột + đánh/hỗ trợ
    pg, errs, cmd = page("CH.lvl=31; CH.sk={14:15}; CH.skPts=9; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Hàng Long Bất Vũ', 'max': 0}, {'ten': 'La Hán Trận', 'max': 2}, {'ten': 'Bất Động Minh Vương', 'max': 1}]}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('14') == 20 and sk.get('16') == 2 and sk.get('15') == 1 and pg.evaluate('CH.skPts') == 1, 'Luôn max → Hàng Long 20, Tới cấp 2 → La Hán Trận 2, Tới cấp 1 → Bất Động 1, giữ 1 điểm: ' + ' | '.join(r['lines']))
    q = cmd('quetKn', {}); hl = [x for x in q.get('list', []) if x['ten'] == 'Hàng Long Bất Vũ']
    chk(q.get('ok') and hl and hl[0]['lv'] == 1 and hl[0]['danh'] is True and q.get('fac') == 'shaolin', 'Quét kỹ năng trả cấp cột (Nhập môn = 1) + chiêu đánh / hỗ trợ + phái: ' + str(hl[:1]))
    # 4c) [1.8.4] 3 đường Thiếu Lâm ở 3 thẻ: đặt đường "Côn" → cộng chiêu thẻ Côn Pháp (không cộng nhầm đường Quyền); nút + mở hộp số điểm
    pg, errs, cmd = page("CH.lvl=19; CH.sk={}; CH.skPts=6; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'duong': {'shaolin': 'Côn'}}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('2001') == 6 and not sk.get('14') and not sk.get('2002') and pg.evaluate('CH.cong') == 1, 'đường "Côn" → 6 điểm vào chiêu đánh thẻ Côn Pháp, 1 lần bấm Cộng (hộp số điểm): ' + ' | '.join(r['lines']))
    pg, errs, cmd = page("CH.lvl=19; CH.sk={}; CH.skPts=6; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [], 'duong': {'shaolin': 'Đao Pháp'}}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('2002') == 6 and not sk.get('14') and not sk.get('2001'), 'đường "Đao Pháp" → thẻ Đao: ' + ' | '.join(r['lines']))
    pg, errs, cmd = page("CH.lvl=19; CH.sk={2001:3}; CH.skPts=2; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': []}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('2001') == 5 and not sk.get('14'), 'chưa đặt đường → theo thẻ đã có chiêu đánh (Côn), không chuyển sang Quyền: ' + ' | '.join(r['lines']))
    pg, errs, cmd = page("CH.lvl=19; CH.sk={}; CH.skPts=5; CH.main=0")
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Đao Nhập Môn', 'max': 3}, {'ten': 'Thiếu Lâm Đao Pháp', 'max': 0}]}}); sk = pg.evaluate('CH.sk')
    chk(sk.get('2002') == 3 and sk.get('6') == 2 and not sk.get('14'), 'danh sách chiêu ở thẻ Đao → tự mở thẻ Đao, "Tới cấp 3" rồi chiêu 2: ' + ' | '.join(r['lines']))
    q = cmd('quetKn', {}); ds = {x['ten']: x.get('duong') for x in q.get('list', [])}
    chk(len(ds) == len([1 for _ in range(14)]) and ds.get('Côn Nhập Môn') == 'Côn Pháp' and ds.get('Kim Cang Phục Ma') == 'Thông dụng khác', f'Quét kỹ năng đọc đủ 4 thẻ ({len(ds)} chiêu), ghi đường của từng chiêu')
    # 5) tổ đội: ô thành viên — bỏ tick "Tự động từ chối", không từ chối khi chưa biết tên trưởng tổ, đồng ý khi đúng trưởng tổ
    pg, errs, cmd = page("CH.name='kimhung2'; CH.autoNo=true")
    pg.evaluate("moiToi('kimhung1')"); r = cmd('toDoi', {'team': ['kimhung2'], 'leader': ''})
    chk(pg.evaluate('CH.ans') is None and pg.evaluate('!!document.getElementById("ptInv")'), 'chưa biết tên cả nhóm → để lời mời chờ, không bấm Từ chối: ' + str(r.get('msg') or r.get('skip')))
    chk(pg.evaluate('CH.autoNo') is False, 'bỏ tick "Tự động từ chối tổ đội" ở ô thành viên')
    r = cmd('toDoi', {'team': ['kimhung1', 'kimhung2'], 'leader': 'kimhung1', 'full': True})
    chk(pg.evaluate('CH.ans') == 'y' and r.get('inParty'), 'lời mời của trưởng tổ kimhung1 → Đồng ý: ' + str(r.get('msg')))
    pg.evaluate("CH.pt={pid:0,mem:[],leader:false}; moiToi('nguoila'); 0"); r = cmd('toDoi', {'team': ['kimhung1', 'kimhung2'], 'leader': 'kimhung1', 'full': True})
    chk(pg.evaluate('CH.ans') == 'n', 'người ngoài nhóm mời (đã biết đủ tên) → Từ chối')
    # 6) trưởng tổ mời hết người còn thiếu trong 1 lượt
    pg, errs, cmd = page("CH.name='kimhung1'")
    team = ['kimhung%d' % k for k in range(1, 9)]
    r = cmd('toDoi', {'team': team, 'leader': 'kimhung1', 'full': True})
    chk(pg.evaluate('CH.invites') == team[1:], 'trưởng tổ mời đủ 7 người trong 1 lượt: ' + str(r.get('msg')))
    b.close()
print(f'\n{ok} đạt, {bad} lỗi'); raise SystemExit(1 if bad else 0)
