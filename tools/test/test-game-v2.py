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
    chk(pg.evaluate('CH.tgd') and r.get('skip') and 'Tự mua' in r['why'], 'Thẻ GD: Hệ thống → Trợ Thủ Kiếm Hiệp → bật "Tự mua Thẻ Giao Dịch"; thẻ chưa hiệu lực + giữ vạn → không đổi KNB: ' + r['why'][:90])
    chk(pg.evaluate("document.querySelector('#win').classList.contains('hidden')"), 'đóng Trợ Thủ sau khi bật')
    r = cmd('doiKnb', {'the': True, 'theKhong': 'giu', 'theAt': 0}); chk(pg.evaluate('CH.tgd'), 'lần sau: ô đã bật sẵn → giữ nguyên (không bấm tắt)')
    # Soi tay khi đang mở bảng
    pg.click('.vn-n21[data-n="nv"]'); r = cmd('soi', {})
    chk(r['ok'] and r['soi']['html'].get('~tiem-nang') and 'Sức mạnh' in r['soi']['html']['~tiem-nang'], 'nút 📷 Soi: chụp được khung bảng Nhân vật (Tiềm năng + nút +) và trạng thái')
    chk(not errs, 'không lỗi JS ' + '; '.join(errs)[:300])
    b.close()
print(f'{ok}/{ok+bad} đạt')
