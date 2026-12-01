# [1.7.2] Phát triển nhân vật trên cấu trúc bảng THẬT của game (Thiếu Lâm: tên chiêu không có trên bảng, tiềm năng nhập số).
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
        pg.add_init_script("window.__CREDS = %s;" % json.dumps({'user': 'kimhung33', 'pass': 'x', 'cfg': {}, 'autoLogin': False, 'android': {}}))
        pg.add_init_script("""window.__out = []; window.VLLAndroid = { send: j => window.__out.push(JSON.parse(j)), creds: () => JSON.stringify(window.__CREDS), sync: () => 'null' };""")
        pg.add_init_script(BUNDLE); pg.goto((T / 'fake-game-v3.html').as_uri()); pg.wait_for_timeout(500)
        cmd = lambda c, a: pg.evaluate("([c,a]) => new Promise(res => { const rid='k'+Math.random(); const iv=setInterval(()=>{const x=window.__out.find(m=>m[0]==='vll:reply'&&m[1]===rid); if(x){clearInterval(iv);res(x[2]);}},100); window.__vllIpc('vll:cmd',[rid,c,a]); })", [c, a])
        return pg, errs, cmd
    pg, errs, cmd = page()
    r = cmd('phatTrien', {'tn': {'on': True, 'rows': [{'tu': 1, 'den': 200, 'suc': 1, 'than': 0, 'sinh': 1, 'noi': 0}]}})
    a = pg.evaluate('CH.attr'); chk(pg.evaluate('CH.attrPts') == 0 and a['str'] == 39 and a['vit'] == 28, 'tiềm năng: bấm + → nhập số vào ô #apN → OK (Sức +4, Sinh +3): ' + ' | '.join(r['lines']))
    chk(pg.evaluate("document.querySelector('#panel').classList.contains('hidden')"), 'đóng bảng sau khi cộng')
    pg.evaluate("CH.attrPts=3; CH.apInput=false; 0"); r = cmd('phatTrien', {'tn': {'on': True, 'rows': [{'tu': 1, 'den': 200, 'suc': 1}]}})
    chk(pg.evaluate('CH.attrPts') == 0 and pg.evaluate('CH.attr.str') == 42, 'tiềm năng: bản không có ô nhập → bấm + từng điểm: ' + ' | '.join(r['lines']))
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Thiếu Lâm Côn Pháp', 'max': 2}, {'ten': 'Kim Chung Tráo', 'max': 20}]}})
    sk = pg.evaluate('CH.sk'); chk(sk['s2'] == 2 and sk['s4'] == 2 and pg.evaluate('CH.skPts') == 0, 'kỹ năng: đọc tên chiêu từ dữ liệu game (bảng không có chữ) → Côn Pháp tới cấp 2, còn lại vào Kim Chung Tráo: ' + ' | '.join(r['lines']))
    pg.evaluate("CH.skPts=3; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Thiên Vương Chùy Pháp', 'max': 20}]}})
    chk(pg.evaluate('CH.sk.s3') == 12 and pg.evaluate('CH.skPts') == 0, 'danh sách không có chiêu của phái này → cộng vào chiêu chính (Hàng Long Bất Vũ): ' + ' | '.join(r['lines']))
    pg.evaluate("CH.skPts=2; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': []}})
    chk(pg.evaluate('CH.sk.s3') == 14, 'danh sách trống → cộng chiêu chính: ' + ' | '.join(r['lines']))
    pg.evaluate("CH.skPts=2; CH.sk.s4=2; 0"); r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Hàng Long Bất Vũ', 'max': 99}], 'phai': {'shaolin': [{'ten': 'Kim Chung Tráo', 'max': 3}, {'ten': 'Thiếu Lâm Quyền Pháp', 'max': 2}], 'emei': [{'ten': 'Nga My Kiếm Pháp', 'max': 5}]}}})
    sk = pg.evaluate('CH.sk'); chk(sk['s4'] == 3 and sk['s1'] == 2 and sk['s3'] == 14, 'kỹ năng theo phái + đường: acc Thiếu Lâm dùng đường riêng (Kim Chung Tráo ≤3 → Quyền Pháp ≤2), bỏ danh sách chung: ' + ' | '.join(r['lines']))
    r = cmd('quetKn', {}); chk(r['ok'] and r.get('fac') == 'shaolin' and [x['ten'] for x in r['list']] == ['Thiếu Lâm Quyền Pháp', 'Thiếu Lâm Côn Pháp', 'Hàng Long Bất Vũ', 'Kim Chung Tráo'], 'quét kỹ năng: ra đúng 4 tên chiêu Thiếu Lâm: ' + str([x['ten'] for x in r.get('list', [])]))
    r = cmd('phatTrien', {'kn': {'on': True, 'list': [{'ten': 'Kim Chung Tráo', 'max': 20}]}}); chk('không còn điểm' in ' '.join(r['lines']), 'hết điểm → bỏ qua, không bấm')
    # vào phái
    pg.evaluate("CH.fac='vo0'; CH.sex=0; CH.joins=[]; drawTodo(); 0")
    r = cmd('phatTrien', {'phai': {'on': True, 'ten': 'Nga My', 'ds': ['Nga My', 'Thiếu Lâm', 'Thiên Vương']}})
    chk(pg.evaluate('CH.fac') == 'shaolin' and pg.evaluate('CH.joins') == ['shaolin'], 'vào phái: Gia nhập môn phái → Nga My khóa (nam) → bấm Thiếu Lâm [data-j] → Đồng ý: ' + ' | '.join(r['lines']))
    r = cmd('phatTrien', {'phai': {'on': True, 'ten': 'Thiếu Lâm', 'ds': []}}); chk('đã có phái' in ' '.join(r['lines']), 'đã có phái → bỏ qua')
    chk(not errs, 'không lỗi JS: ' + str(errs[:2]))
    b.close()
print(f'{ok}/{ok + bad}'); raise SystemExit(1 if bad else 0)
