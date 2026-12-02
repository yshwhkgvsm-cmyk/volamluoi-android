// [Android] PHÁT TRIỂN NHÂN VẬT: vào phái khi đủ cấp 10, cộng điểm Tiềm năng theo bảng, cộng điểm Kỹ năng theo danh sách ưu tiên.
// Lệnh 'phatTrien' {
//   phai: { on, ten: 'Thiên Nhẫn' (phái ưu tiên theo hệ), ds: ['Thiên Nhẫn', 'Thiếu Lâm', …] (phái đã chọn cho cả 5 hệ) },
//   tn:   { on, rows: [{ tu, den, suc, than, sinh, noi }] }   — tỉ lệ chia điểm mỗi cấp theo khoảng cấp,
//   kn:   { on, list: [{ ten, max }] }                         — cộng lần lượt tới cấp max }
// Lệnh 'quetKn' → danh sách kỹ năng đang có trong bảng Kỹ năng (để điền bảng).
// Giao diện thật chưa đối chiếu: dò theo chữ trên nút. Lỗi → gửi bản Soi (kèm trạng thái S.fac / S.attr / S.sk) để chỉnh.
const { ipcRenderer } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => document.querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const vis = el => { if (!el || !el.isConnected) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { if (e.hidden || (e.classList && e.classList.contains('hidden'))) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || (e === el && cs.visibility === 'hidden')) return false; } return true; };
const txt = el => String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim();
const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const khongDau = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');   // [1.8.4] so tên thẻ / cột không dấu
const log = m => ipcRenderer.send('lab:auto:log', '[Phát triển] ' + m);
const modalOpen = () => { const m = $('#modal'); return !!m && !m.classList.contains('hidden'); };
const toastTxt = () => txt($('#toast'));
const FACS = ['Thiếu Lâm', 'Thiên Vương', 'Đường Môn', 'Ngũ Độc', 'Nga My', 'Thúy Yên', 'Thiên Nhẫn', 'Cái Bang', 'Côn Lôn', 'Võ Đang'];
const fkey = s => norm(s).replace(/thuý/g, 'thúy').replace(/nga mi/g, 'nga my');
const G = k => { try { return window.H5 && typeof window.H5.G === 'function' ? window.H5.G(k) : null; } catch { return null; } };
const snap = () => { const S = G('S') || {}; const pick = o => { try { return JSON.parse(JSON.stringify(o)); } catch { return null; } }; const SK = G('SK') || {}; return { fac: S.fac, sex: S.sex, lvl: S.lvl, attr: pick(S.attr), attrPts: S.attrPts, skPts: S.skPts, main: S.main, sk: pick(S.sk), skN: Object.fromEntries(Object.keys(S.sk || {}).map(id => [id, SK[id] && (SK[id].n || SK[id].name) || ''])), skT: (() => { try { const J = window.JX && window.JX.skills; if (!J) return null; const o = {}; for (const e of document.querySelectorAll('#t-skill .u2k[data-id]')) { const k = J[e.dataset.id]; if (k) o[e.dataset.id] = { n: k.n, enemy: k.enemy, keys: Object.keys(k).slice(0, 30).join(',') }; } return o; } catch { return null; } })(), bMain: String((document.getElementById('bMain') || {}).title || ''), keys: Object.keys(S).slice(0, 80), jx: window.JX ? Object.keys(window.JX).slice(0, 60) : null }; };
const soi = why => { const items = $$('button, [data-u], [data-t], input, [onclick], [role="button"]').filter(vis).slice(0, 160).map(e => { const d = { tag: e.tagName.toLowerCase(), t: txt(e).slice(0, 40) }; for (const a of e.attributes) if (/^(id|class|data-|type|value)/.test(a.name)) d[a.name] = String(a.value).slice(0, 40); return d; });
  const html = {}; for (const s of ['#modal', '#u20win', '.u20win', '#t-char', '#t-skill']) { const e = $(s); if (e && vis(e) && e !== document.body) html[s] = e.outerHTML.replace(/\s+/g, ' ').slice(0, 8000); }
  // giao diện mới (nút .vn-n21): chụp khung bảng quanh các nhãn Tiềm năng / Điểm kỹ năng / Gia nhập phái
  for (const [k, re] of [['tiem-nang', /^tiềm năng/], ['ky-nang', /điểm kỹ năng|kỹ năng còn/], ['phai', /gia nhập|vào phái|nhập phái|bái sư/]]) {
    let e = leaf(document, re, 40); for (let i = 0; e && i < 6 && txt(e).length < 300 && e.parentElement && e.parentElement !== document.body; i++) e = e.parentElement;
    if (e && e !== document.body) html['~' + k] = e.outerHTML.replace(/\s+/g, ' ').slice(0, 12000);
  }
  return { why, at: Date.now(), screen: 'phat-trien', toast: toastTxt(), state: snap(), items, html }; };
function leaf(root, re, maxLen = 30) {
  const c = $$('button, a, [role="button"], [data-a], [onclick], .btn, li, span, div, td, label, b, strong, h3, h4', root || document).filter(vis).filter(e => { const t = norm(txt(e)); return t && t.length <= maxLen && re.test(t); });
  return c.filter(e => !c.some(o => o !== e && e.contains(o)))[0] || null;
}
// hộp "Ủy thác hoàn tất" (nút Nhận #offOk) che màn hình sau khi đăng nhập → bấm Nhận trước
async function dongUyThac() { for (let i = 0; i < 3; i++) { const b = $('#offOk'); if (!b || !vis(b)) return; b.click(); await sleep(700); } }
async function closeAll() { await dongUyThac(); if ($('#askBox')) { $('#askBox [data-a="0"]')?.click(); await sleep(200); } if (modalOpen()) { $('#mClose')?.click(); await sleep(300); } if (document.body.classList.contains('u20win')) { $('#u20wx')?.click(); await sleep(300); } }
async function askYes() { const b = $('#askBox'); if (!b) return; b.querySelector('[data-a="1"]')?.click(); await sleep(1200); }
// mở bảng có nhãn khớp re (menu #u20menu / tab #tabs theo data-u / data-t hoặc chữ)
async function openPanel(labelRe, keys, menuRe) {
  await dongUyThac();
  if (leaf(document, labelRe, 40)) return true;
  // giao diện mới: hàng nút dưới cùng .vn-n21[data-n] (nv = Nhân vật, kn = Võ công, dc = Hành trang, ht = Hệ thống…)
  for (const k of keys) { const b = $(`.vn-n21[data-n="${k}"], [data-n="${k}"]`); if (b && vis(b)) { b.click(); await sleep(1100); if (leaf(document, labelRe, 40)) return true; } }
  const cands = [...$$('#u20menu .u20mi, #tabs [data-t], [data-u]')].filter(e => keys.includes(e.dataset.u || e.dataset.t) || menuRe.test(norm(txt(e)) + ' ' + norm(e.getAttribute('title') || '')));
  for (const e of cands) { e.click(); await sleep(1100); if (leaf(document, labelRe, 40)) return true; }
  return false;
}
// nút "+" trong cùng hàng với nhãn
function plusOf(labelEl) {
  for (let r = labelEl, i = 0; r && i < 5; r = r.parentElement, i++) {
    const b = $$('button, [data-add], [data-plus], .plus, .add, span, a', r).filter(vis).find(x => x !== labelEl && (/^(\+|＋|➕)$/.test(txt(x)) || /(^|[-_])(add|plus|up|inc)([-_]|$)/i.test(String(x.className) + ' ' + (x.id || '')) || x.hasAttribute('data-add') || x.hasAttribute('data-plus')));
    if (b) return b;
  }
  return null;
}
const readNum = (root, re) => { const m = re.exec(txt(root || document.body)); return m ? +String(m[m.length - 1]).replace(/\D/g, '') : null; };
const facText = () => [txt($('#faction')), txt($('#heroFaction')), txt($('#fac'))].join(' ');
function curLvl() { const S = G('S'); const l = S && +S.lvl; if (l > 0) return l; const m = /(\d+)/.exec(txt($('#lv'))); return m ? +m[1] : 0; }
function hasFac() {
  const S = G('S'); const f = S && S.fac != null ? String(S.fac) : '';
  if (f) return !/^(vo\d*|none|0)$/i.test(f);   // S.fac = 'vo0' → vô phái (chưa vào phái); mã khác → đã có phái
  const t = fkey(facText() + ' ' + (G('S') ? String(G('S').facName || '') : ''));
  if (FACS.some(f => t.includes(fkey(f)))) return true;
  if (/vô phái|chưa (vào|gia nhập|có) (môn )?phái|tân thủ|không phái/.test(t)) return false;
  return null;   // không rõ
}

// ---------- [1.7.2] đường đi đúng của game (đối chiếu Doanh Trại / game 1041): #t-char .plus[data-a] → #apN/#apOk; #t-skill .plus[data-id]; #mBody [data-j=mã phái] ----------
const FAC_CODE = { 'thiếu lâm': 'shaolin', 'thiên vương': 'tianwang', 'đường môn': 'tangmen', 'ngũ độc': 'wudu', 'nga my': 'emei', 'thúy yên': 'cuiyan', 'hoa sơn': 'huashan', 'cái bang': 'gaibang', 'thiên nhẫn': 'tianren', 'võ đang': 'wudang', 'côn lôn': 'kunlun' };
const facCode = ten => FAC_CODE[fkey(ten).replace(/\s*(phái|giáo|bang)$/, '').trim()] || null;
const waitFor = async (fn, ms) => { const end = Date.now() + ms; for (;;) { let v; try { v = fn(); } catch {} if (v) return v; if (Date.now() > end) return null; await sleep(150); } };
const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
async function openTab(sel, nKey, uKey) {
  if (vis($(sel))) return true; await dongUyThac();
  const b = $(`.vn-n21[data-n="${nKey}"]`) || $(`[data-n="${nKey}"]`); if (b && vis(b)) { b.click(); if (await waitFor(() => vis($(sel)), 3000)) return true; }
  const m = $(`#u20menu .u20mi[data-u="${uKey}"]`) || $(`[data-u="${uKey}"]`); if (m) { m.click(); if (await waitFor(() => vis($(sel)), 3000)) return true; }
  return false;
}
async function vaoPhaiGame(want) {
  const codes = [...new Set(want.map(facCode).filter(Boolean))]; if (!codes.length) return null;
  let bs = () => codes.map(c => $(`#mBody [data-j="${c}"]`)).filter(Boolean);
  if (!bs().length) {
    await closeAll();
    const chip = $$('#todoBox .todochip').find(x => /gia nhập/i.test(txt(x) || x.textContent));
    if (chip) chip.click(); else if ($('#bJoin') && !$('#bJoin').disabled) $('#bJoin').click();
    await waitFor(() => bs().length, 2500);
  }
  if (!bs().length) return null;
  const notes = [];
  for (const c of codes) {
    const b = $(`#mBody [data-j="${c}"]`); if (!b) continue;
    const ten = want.find(w => facCode(w) === c) || c;
    if (b.disabled) { notes.push(`${ten}: nút khóa (sai hệ / giới tính)`); continue; }
    const fac0 = String((G('S') || {}).fac || ''); b.click(); await sleep(800);
    const ok = await waitFor(() => $('#askBox [data-a="1"]'), 3000); if (ok) ok.click();
    if (await waitFor(() => { const f = String((G('S') || {}).fac || ''); return f && f !== fac0 && hasFac() === true; }, 4000)) { await closeAll(); return { ok: true, msg: `đã vào ${ten}` + (notes.length ? ` (${notes.join('; ')})` : '') }; }
    notes.push(`${ten}: ${toastTxt() || 'không đổi'}`);
    if (!$('#mBody [data-j]')) break;
  }
  await closeAll(); return notes.length ? { ok: false, why: 'chưa vào được phái — ' + notes.join('; '), soi: soi('vào phái: game không nhận') } : null;
}
const ATTR_K = { suc: 'str', than: 'dex', sinh: 'vit', noi: 'eng' };
async function tiemNangGame(row, lv) {
  const S0 = G('S'); if (!S0 || S0.attrPts == null) return null;
  const free = S0.attrPts | 0; if (!free) return { ok: true, skip: 'không còn điểm tiềm năng' };
  if (!await openTab('#t-char', 'nv', 'char')) return null;
  if (!$('#t-char .plus[data-a]')) return null;
  const plan = chia(free, row), done = {}, names = { suc: 'Sức', than: 'Thân', sinh: 'Sinh', noi: 'Nội' };
  for (const [k] of STATS) {
    const v = plan[k]; if (!v) continue; const pts = () => (G('S') || {}).attrPts | 0; if (!pts()) break;
    const b = $(`#t-char .plus[data-a="${ATTR_K[k]}"]`); if (!b || b.disabled) continue;
    const a0 = pts(); b.click();
    const inp = await waitFor(() => { const e = $('#apN'); return e && vis(e) ? e : null; }, 2500);
    if (inp) { setVal(inp, String(Math.min(v, a0))); await sleep(120); $('#apOk') && $('#apOk').click(); }   // ô nhập số điểm
    await waitFor(() => pts() < a0, 3000);
    if (!inp && pts() < a0) for (let i = 1; i < Math.min(v, a0) && pts() > 0; i++) { const b2 = $(`#t-char .plus[data-a="${ATTR_K[k]}"]`); if (!b2 || b2.disabled) break; const p0 = pts(); b2.click(); if (!await waitFor(() => pts() < p0, 1500)) break; }   // bản không có ô nhập: mỗi lần + 1
    const n = a0 - pts(); if (n > 0) done[k] = n;
  }
  const left = (G('S') || {}).attrPts | 0; await closeAll();
  const tot = Object.values(done).reduce((a, b) => a + b, 0); if (!tot) return null;
  return { ok: true, msg: `cộng ${tot}/${free} tiềm năng (cấp ${lv}): ` + Object.entries(done).map(([k, n]) => `${names[k]} +${n}`).join(', ') + (left ? ` · còn ${left}` : '') };
}
const skName = id => { const SK = G('SK') || {}; const x = SK[id] || skInfo(id); return String((x && (x.n || x.name || x.ten)) || '').trim(); };
const skIds = () => { const seen = new Set(), out = []; for (const el of $$('#t-skill .plus[data-id], #t-skill .u2k[data-id], #t-skill .skl[data-id], #t-skill [data-id]')) { const id = el.dataset.id; if (id && !seen.has(id)) { seen.add(id); out.push(id); } } return out; };

// ---------- [1.8.2] TỰ CỘNG THEO PHÁI khi danh sách không khớp phái của acc (vd danh sách Hỏa mà acc là Thiếu Lâm) ----------
// Bản cũ cộng vào ô "đang sáng" đầu tiên → Thiếu Lâm dồn hết vào Thiếu Lâm Quyền Pháp (chiêu bị động) thay vì chiêu đánh.
// Giờ: đọc lưới Võ công theo cột cấp (Lv10, Lv20…), chiêu nào là chiêu ĐÁNH (JX.skills[id].enemy) → dồn điểm vào chiêu đánh
// cột cao nhất đã mở; thừa điểm thì cộng chiêu bị động / hỗ trợ từ cột 20 trở lên; chiêu bị động cột 10 (Quyền / Côn / Đao pháp…)
// không tự cộng (dễ sai đường) — muốn cộng thì đặt danh sách riêng cho phái. Đủ cấp thì đặt chiêu đánh đó làm chiêu chính.
const skInfo = id => { const J = window.JX && window.JX.skills; if (!J) return null; return J[id] || J[+id] || Object.values(J).find(x => x && String(x.id) === String(id)) || null; };
const isAtk = id => { const k = skInfo(id) || (G('SK') || {})[id]; if (!k) return null; if ('enemy' in k) return !!k.enemy; if ('passive' in k) return !k.passive; if ('pas' in k) return !k.pas; return null; };
const routeOf = id => { const k = skInfo(id) || {}; for (const f of ['weapon', 'wp', 'wtype', 'wt', 'route', 'duong']) if (k[f] != null && k[f] !== '') return String(k[f]); return null; };
function skGrid() {
  const cur = curLvl();
  if (!$('#t-skill .u2kc')) return $$('#t-skill .u2k[data-id]').map((e, col) => ({ id: e.dataset.id, lv: 0, col, lock: e.classList.contains('lock'), main: e.classList.contains('main') }));   // bảng không chia cột cấp
  // [1.8.4] cột "Nhập môn" (không ghi số) = cấp 1, "Trấn Phái" ≈ cấp 55 (giữa Lv50 và Lv60); ô khóa nhìn theo class lock
  return $$('#t-skill .u2kc').map(c => { const h = khongDau(txt(c.querySelector('.u2kh'))), m = /(\d+)/.exec(h), lv = m ? +m[1] : /nhap mon/.test(h) ? 1 : /tran phai/.test(h) ? 55 : 0;
    return $$('.u2k[data-id]', c).map((e, col) => ({ id: e.dataset.id, lv, col, lock: e.classList.contains('lock') || (lv > 0 && cur > 0 && lv > cur), main: e.classList.contains('main') })); }).flat();
}
// ---------- [1.8.4] bảng Võ công thật có 4 thẻ: Quyền Pháp / Côn Pháp / Đao Pháp / Thông dụng khác (#t-skill .u2tabs [data-tab]) — mỗi thẻ 1 lưới chiêu riêng.
// Bản trước chỉ đọc thẻ đang mở (luôn là thẻ 1 = Quyền) → acc đường nào cũng bị cộng chiêu đường Quyền. Giờ đọc đủ các thẻ, cộng chiêu nào thì mở đúng thẻ đó.
const skTabs = () => $$('#t-skill .u2tabs [data-tab]');
const tabOn = () => { const t = skTabs().find(b => b.classList.contains('on')); return t ? t.dataset.tab : null; };
async function gotoTab(tab) { if (tab == null) return; if (!vis($('#t-skill'))) await openTab('#t-skill', 'kn', 'skill'); const b = skTabs().find(x => x.dataset.tab === String(tab)); if (b && !b.classList.contains('on')) { b.click(); await waitFor(() => tabOn() === String(tab), 1500); await sleep(250); } }
// id → { tab, nhan (tên thẻ), lv, col, lock, main } cho mọi thẻ
async function skMap() {
  const out = new Map(), tabs = skTabs();
  if (!tabs.length) { for (const c of skGrid()) out.set(c.id, { ...c, tab: null, nhan: '' }); return out; }
  const t0 = tabOn();
  for (const b of tabs) { await gotoTab(b.dataset.tab); for (const c of skGrid()) if (!out.has(c.id)) out.set(c.id, { ...c, tab: b.dataset.tab, nhan: txt(b) }); }
  if (t0 != null) await gotoTab(t0);
  return out;
}
// nút + của game mở hộp chọn số điểm (+1 / +5 / Tối đa (+N) / ô số / Cộng [data-x="1"]) → đặt số rồi bấm Cộng
async function hopCong(muon) {
  const ok = await waitFor(() => $$('[data-x="1"]').filter(vis).find(b => /cộng/i.test(txt(b))), 900); if (!ok) return null;
  let box = ok.parentElement; for (let k = 0; k < 4 && box && !box.querySelector('input[type="number"]'); k++) box = box.parentElement;
  const inp = box && box.querySelector('input[type="number"]'), toiDa = box && $$('[data-n]', box).find(b => /tối đa/i.test(txt(b)));
  const cap = toiDa ? +toiDa.dataset.n || 0 : 0, n = Math.max(1, Math.min(muon, cap || muon));
  if (inp) setVal(inp, String(n)); else if (toiDa && n >= cap) toiDa.click();
  await sleep(150); ok.click(); return n;
}
const plusFor = id => { const b = $(`#t-skill .plus[data-id="${id}"]`); if (b && vis(b)) return b; const cell = $(`#t-skill .u2k[data-id="${id}"]`); return cell ? $$('*', cell).filter(vis).find(isPlus) || null : null; };
function autoPlan(M, duong) {
  const S = G('S') || {}, lvOf = id => (S.sk || {})[id] | 0;
  let all = M ? [...M.values()] : skGrid();
  // chọn ĐƯỜNG (thẻ): tên đường đặt trong app khớp tên thẻ (vd "Côn" ↔ "Côn Pháp") → thẻ có chiêu đánh đã học → thẻ đầu. Thẻ "Thông dụng khác" luôn được dùng.
  const tabs = [...new Set(all.map(c => c.tab).filter(t => t != null))];
  if (tabs.length > 1) {
    const nhanOf = t => khongDau((all.find(c => c.tab === t) || {}).nhan || ''), chung = t => /thong dung|chung|khac/.test(nhanOf(t));
    const dk = khongDau(duong || '').replace(/\b(phap|duong)\b/g, '').trim();
    const theoTen = dk && tabs.find(t => !chung(t) && nhanOf(t).includes(dk));
    const daHoc = tabs.find(t => !chung(t) && all.some(c => c.tab === t && isAtk(c.id) === true && lvOf(c.id) > 0));
    const chon = theoTen || daHoc || tabs.find(t => !chung(t)) || tabs[0];
    all = all.filter(c => c.tab === chon || chung(c.tab));
  }
  const cells = all.filter(c => !c.lock);
  if (!cells.length) return null;
  const atk = cells.filter(c => isAtk(c.id) === true);
  if (!cells.some(c => isAtk(c.id) !== null)) {   // game không cho biết loại chiêu → chỉ cộng chiêu game đang đánh dấu là chiêu chính
    const sm = String(S.main || ''), m = (sm && sm !== '0' && cells.find(c => c.id === sm)) || cells.find(c => c.main && lvOf(c.id) > 0);
    return m ? { order: [m.id], main: null, why: '' } : { order: [], main: null, why: 'không đọc được loại chiêu (đặt danh sách riêng cho phái này)' };
  }
  if (!atk.length) return { order: [], main: null, why: 'chưa mở chiêu đánh nào' };
  const byLv = atk.slice().sort((a, b) => lvOf(b.id) - lvOf(a.id));
  const cur = [String(S.main || ''), (cells.find(c => c.main) || {}).id].find(id => id && id !== '0' && atk.some(c => c.id === id)) || (lvOf(byLv[0].id) > 0 ? byLv[0].id : null);
  const top = Math.max(...atk.map(c => c.lv)); let tier = atk.filter(c => c.lv === top);
  const r0 = cur && routeOf(cur); if (r0) { const same = tier.filter(c => routeOf(c.id) === r0); if (same.length) tier = same; }
  const pick = tier.find(c => c.id === cur) || tier.find(c => c.main) || tier.slice().sort((a, b) => lvOf(b.id) - lvOf(a.id) || b.col - a.col)[0];
  const phu = cells.filter(c => isAtk(c.id) === false && c.lv > 10).sort((a, b) => b.lv - a.lv || a.col - b.col).map(c => c.id);
  return { order: [pick.id, ...phu], main: pick.id, cur, why: '' };
}
// đặt chiêu chính (tay phải): thử bấm ô chiêu trong Võ công → nút "Chiêu chính / Tay phải", nút Phải [data-tay=p], rồi nút ▾ của ô tay phải
const mainTitle = () => String(($('#bMain') || {}).title || '').replace(/^Chiêu chính:\s*/, '').trim();
const isMainNow = id => String((G('S') || {}).main || '') === String(id) || (!!skName(id) && norm(mainTitle()) === norm(skName(id)));
async function datChieuChinh(id) {
  const nm = skName(id) || '#' + id; if (isMainNow(id)) return { ok: true, skip: `chiêu chính đã là ${nm}` };
  const ok = async () => { if (await waitFor(() => isMainNow(id), 2500)) { await closeAll(); return { ok: true, msg: `đặt chiêu chính: ${nm}` }; } return null; };
  const cellOf = () => $(`#t-skill .u2k[data-id="${id}"]`);
  if (await openTab('#t-skill', 'kn', 'skill') && cellOf()) {
    cellOf().click(); await sleep(700);
    const b = leaf(document, /chiêu chính|tay phải|đặt (làm )?chính|dùng làm chính/, 24); if (b) { b.click(); await sleep(600); if ($('#askBox [data-a="1"]')) await askYes(); }
    let r = await ok(); if (r) return r;
    const tp = $('[data-tay="p"]'); if (tp && vis(tp)) { tp.click(); await sleep(500); if (!vis($('#t-skill'))) await openTab('#t-skill', 'kn', 'skill'); if (cellOf()) { cellOf().click(); await sleep(700); } r = await ok(); if (r) return r; }
    await closeAll();
  }
  const pk = $('#bTayP .pk') || $('#bTayP');
  if (pk && vis(pk)) {
    pk.click(); await sleep(800);
    const ic = $$('img, i, b, span, button, div').filter(vis).filter(e => !e.closest('#bTayP, #bMain, #t-skill, #pad .pbtn.sk')).find(e => ((e.getAttribute('src') || '') + ' ' + ((e.style && e.style.backgroundImage) || '')).includes(`/s/${id}.png`));
    if (ic) { (ic.closest('button, [data-id], [data-sk], [data-k], li, .it') || ic).click(); await sleep(700); }
    const r = await ok(); if (r) return r;
  }
  const s = soi('chiêu chính: chưa đặt được ' + nm); await closeAll();
  return { ok: false, why: `chưa đặt được chiêu chính ${nm} (đã lưu bản Soi)`, soi: s };
}
async function kyNangGame(list, o) {
  o = o || {};
  const S0 = G('S'); if (!S0 || S0.skPts == null) return null;
  const pts = () => (G('S') || {}).skPts | 0, lvOf = id => ((G('S') || {}).sk || {})[id] | 0;
  if (!pts() && o.chinh === false) return { ok: true, skip: 'không còn điểm kỹ năng' };
  if (!await openTab('#t-skill', 'kn', 'skill')) return null;
  await sleep(300); const grid = !!$('#t-skill .u2k[data-id]');
  if (!skIds().length || (!grid && !$('#t-skill .plus[data-id]'))) return null;
  const M = grid ? await skMap() : null, ids = M ? [...M.keys()] : skIds();
  const byName = ten => { const t = String(ten).trim(); if (/^#?\d+$/.test(t)) return ids.find(id => id === t.replace('#', '')); const k = norm(t); return ids.find(id => norm(skName(id)) === k) || ids.find(id => skName(id) && norm(skName(id)).startsWith(k)); };
  const add = async (id, max) => {
    let n = 0;
    for (let g = 0; g < 40 && pts() > 0; g++) {
      if (max && lvOf(id) >= max) break;
      if (!vis($('#t-skill')) && !await openTab('#t-skill', 'kn', 'skill')) break;
      if (M && M.get(id) && M.get(id).tab != null && tabOn() !== M.get(id).tab) await gotoTab(M.get(id).tab);
      const b = plusFor(id); if (!b || b.disabled) break;
      const p0 = pts(), l0 = lvOf(id); b.click(); await sleep(200);
      if ($('#askBox [data-a="1"]')) await askYes();
      await hopCong(Math.min(p0, max ? max - l0 : 99));
      if (!await waitFor(() => pts() < p0, 2500)) { if (modalOpen()) { $('#mClose')?.click(); await sleep(300); } break; }
      n += Math.max(1, lvOf(id) - l0 || p0 - pts());
    }
    return n;
  };
  const free0 = pts(), got = [], miss = [], notes = [];
  for (const it of list) { if (!pts()) break; const id = byName(it.ten); if (!id) { miss.push(it.ten); continue; } const n = await add(id, +it.max || 0); if (n) got.push(`${skName(id) || it.ten} +${n}`); }
  const tuDong = miss.length === list.length;   // danh sách trống / không có chiêu nào của phái này → tự cộng theo phái
  let plan = null, sois = [];
  if (tuDong && grid) {
    plan = autoPlan(M, o.duong);
    if (plan) {
      if (plan.why) notes.push(plan.why);
      for (const id of plan.order) { if (!pts()) break; const n = await add(id, 0); if (n) got.push(`${skName(id) || '#' + id} +${n}${id === plan.main ? ' (chiêu đánh)' : !plan.main ? ' (chiêu chính)' : ''}`); }
      if (pts() > 0 && plan.main) notes.push(`giữ ${pts()} điểm chờ chiêu mới`);
    }
  } else if (tuDong && !grid && pts() > 0) {   // giao diện cũ: cộng vào chiêu chính game đang dùng
    const main = S0.main != null && ids.includes(String(S0.main)) ? String(S0.main) : null; if (main) { const n = await add(main, 0); if (n) got.push(`${skName(main) || 'chiêu chính'} +${n} (chiêu chính)`); }
  }
  // chiêu chính: đổi sang chiêu đánh mới khi nó đủ cấp (≥ 1/2 cấp chiêu cũ, tối đa cần 10)
  if (plan && plan.main && o.chinh !== false && lvOf(plan.main) > 0) {
    const lc = plan.cur && plan.cur !== plan.main ? lvOf(plan.cur) : 0, need = Math.min(10, Math.max(1, Math.ceil(lc / 2)));
    if (lvOf(plan.main) >= need) { const r = await datChieuChinh(plan.main); if (r.msg) notes.push(r.msg); else if (!r.ok) { notes.push('❗ ' + r.why); if (r.soi) sois.push(r.soi); } }
    else notes.push(`chiêu chính giữ ${skName(plan.cur) || '#' + plan.cur} tới khi ${skName(plan.main)} đạt cấp ${need}`);
  }
  const soiTu = tuDong && free0 && !got.length && grid ? soi('kỹ năng: tự cộng theo phái không cộng được') : null;
  await closeAll();
  const tail = (pts() && !(plan && plan.main) ? ` · còn ${pts()} điểm` : '') + (notes.length ? ' · ' + notes.join(' · ') : '') + (miss.length && !tuDong ? ` · phái này không có ${miss.slice(0, 4).join(', ')}` : '');
  const res = got.length ? { ok: true, msg: 'cộng kỹ năng: ' + got.join(', ') + tail } : { ok: true, skip: (free0 ? (tuDong ? 'tự cộng theo phái: không cộng được' : 'các kỹ năng đã đủ cấp đặt') : 'không còn điểm kỹ năng') + tail };
  if (sois.length) res.soiOnce = sois[0];
  if (soiTu) res.soiOnce = res.soiOnce || soiTu;
  return res;
}

// ---------- vào phái ----------
async function vaoPhai(o) {
  const lv = curLvl(); if (lv && lv < 10) return { ok: true, skip: `cấp ${lv} < 10` };
  const h = hasFac(); if (h === true) return { ok: true, skip: 'đã có phái (' + facText().trim() + ')' };
  const want = [o.ten, ...(o.ds || [])].filter(Boolean);
  try { const g = await vaoPhaiGame(want); if (g && g.ok) return g; if (g && !g.ok && hasFac() !== true) { const r0 = g; await closeAll(); if (!leaf(document, /gia nhập (môn )?phái|nhập phái|vào phái|chọn (môn )?phái|bái sư/, 30)) return r0; } } catch {}
  const findFac = root => { for (const w of want) { const e = leaf(root, new RegExp('^' + fkey(w).replace(/ /g, '\\s*') + '( phái| giáo| bang)?$'), 24); if (e) return { e, ten: w }; } return null; };
  let pick = findFac(document);
  if (!pick && !leaf(document, /gia nhập (môn )?phái|nhập phái|vào phái|chọn (môn )?phái|bái sư/, 30)) {   // giao diện mới: chưa có phái → nút vào phái nằm trong bảng Võ công
    await dongUyThac(); const kn = $('.vn-n21[data-n="kn"], [data-n="kn"]'); if (kn && vis(kn)) { kn.click(); await sleep(1200); }
    pick = findFac(document);
  }
  if (!pick) {
    const entry = leaf(document, /gia nhập (môn )?phái|nhập phái|vào phái|chọn (môn )?phái|bái sư/, 30)
      || [...$$('#u20menu .u20mi, [data-u]')].find(e => /phái|mp|fac|bai/.test(String(e.dataset.u || '')) || /môn phái|phái/.test(norm(txt(e))));
    if (!entry) return h === false ? { ok: false, why: 'chưa có phái nhưng không thấy nút Gia nhập môn phái', soi: soi('vào phái: không thấy nút') } : { ok: true, skip: 'không rõ đã vào phái chưa (không thấy nút Gia nhập)', soiOnce: soi('vào phái: không rõ trạng thái') };
    entry.click(); await sleep(1300);
    pick = findFac(document);
    if (!pick) { const s = soi('vào phái: không thấy tên phái'); await closeAll(); return { ok: false, why: `mở bảng phái nhưng không thấy ${want[0]}`, soi: s }; }
  }
  // thử lần lượt: phái ưu tiên (hệ đã đặt) rồi các phái đã chọn cho hệ khác — game chỉ nhận phái đúng hệ của nhân vật
  const tried = new Set(), notes = [];
  for (let k = 0; k < 4; k++) {
    if (!pick) { const entry = leaf(document, /gia nhập (môn )?phái|nhập phái|vào phái|chọn (môn )?phái|bái sư/, 30) || [...$$('#u20menu .u20mi, [data-u]')].find(e => /phái|mp|fac|bai/.test(String(e.dataset.u || '')) || /môn phái|phái/.test(norm(txt(e)))); if (entry) { entry.click(); await sleep(1200); } pick = findFac(document); }
    if (!pick || tried.has(pick.ten)) break;
    tried.add(pick.ten);
    const fac0 = String((G('S') || {}).fac || ''), t0 = toastTxt();
    pick.e.click(); await sleep(900);
    const go = leaf(document, /^(gia nhập|xác nhận|đồng ý|bái sư|vào phái|chọn)$/, 14); if (go && go !== pick.e) { go.click(); await sleep(900); }
    await askYes(); await sleep(1500);
    const msg = toastTxt() !== t0 ? toastTxt() : '';
    const fac1 = String((G('S') || {}).fac || '');
    if (hasFac() === true || (fac1 && fac1 !== fac0) || /thành công|đã gia nhập|chúc mừng/i.test(msg)) { const ten = pick.ten; await closeAll(); return { ok: true, msg: `đã vào ${ten}` + (notes.length ? ` (${notes.join('; ')})` : '') }; }
    notes.push(`${pick.ten}: ${msg || 'không đổi'}`);
    const rest = want.filter(w => !tried.has(w)); pick = null;
    for (const w of rest) { const e = leaf(document, new RegExp('^' + fkey(w).replace(/ /g, '\\s*') + '( phái| giáo| bang)?$'), 24); if (e) { pick = { e, ten: w }; break; } }
  }
  const s0 = soi('vào phái: game không nhận'); await closeAll();
  return { ok: false, why: 'chưa vào được phái — ' + (notes.join('; ') || 'không thấy phái đã chọn'), soi: s0 };
}

// ---------- tiềm năng ----------
const STATS = [['suc', /^sức mạnh/], ['than', /^thân pháp/], ['sinh', /^sinh khí/], ['noi', /^nội công/]];
const TN_RE = /(?:điểm tiềm năng|tiềm năng còn lại|tiềm năng|điểm còn lại|chưa phân phối)\s*(?:còn)?\s*:?\s*(\d+)/i;
function chia(points, ratio) {   // chia theo tỉ lệ, phần dư cho chỉ số tỉ lệ lớn nhất
  const keys = STATS.map(s => s[0]), sum = keys.reduce((t, k) => t + Math.max(0, ratio[k] | 0), 0); if (!sum) return null;
  const out = {}; let used = 0; for (const k of keys) { out[k] = Math.floor(points * Math.max(0, ratio[k] | 0) / sum); used += out[k]; }
  const order = keys.slice().sort((a, b) => (ratio[b] | 0) - (ratio[a] | 0)); for (let i = 0; used < points; i++, used++) out[order[i % order.length]]++;
  return out;
}
async function tiemNang(o) {
  const rows = (o.rows || []).filter(r => (r.suc | 0) + (r.than | 0) + (r.sinh | 0) + (r.noi | 0) > 0); if (!rows.length) return { ok: true, skip: 'bảng tiềm năng trống' };
  const lv = curLvl(), row = rows.find(r => lv >= (r.tu | 0) && lv <= ((r.den | 0) || 999)) || rows[rows.length - 1];
  try { const g = await tiemNangGame(row, lv); if (g) return g; } catch {}
  if (!await openPanel(/^sức mạnh/, ['nv', 'char', 'hero', 'info', 'stat', 'attr'], /nhân vật|thuộc tính|tiềm năng|chỉ số/)) return { ok: false, why: 'không mở được bảng Tiềm năng (Sức mạnh / Thân pháp…)', soi: soi('tiềm năng: không thấy bảng') };
  let free = readNum(null, TN_RE);
  if (!free) { await closeAll(); return { ok: true, skip: free === 0 ? 'không còn điểm tiềm năng' : 'không đọc được số điểm tiềm năng', soiOnce: free == null ? soi('tiềm năng: không đọc được số điểm') : null }; }
  const plan = chia(free, row), done = {}; let miss = [];
  for (const [k, re] of STATS) {
    const n = plan[k]; if (!n) continue; const plusNow = () => { const lab = leaf(document, re, 40); return lab && plusOf(lab); };
    if (!plusNow()) { miss.push(k); continue; }
    done[k] = 0;
    for (let i = 0; i < n; i++) { const f0 = readNum(null, TN_RE); const plus = plusNow(); if (!plus) break; plus.click(); await sleep(160); const f1 = readNum(null, TN_RE); if (f0 != null && f1 != null && f1 >= f0) { await sleep(400); if ((readNum(null, TN_RE) | 0) >= f0) break; } done[k]++; }
  }
  const ok2 = leaf(document, /^(xác nhận|lưu|đồng ý|ok|áp dụng)$/, 12); if (ok2) { ok2.click(); await sleep(800); await askYes(); }
  const left = readNum(null, TN_RE); await closeAll();
  const names = { suc: 'Sức', than: 'Thân', sinh: 'Sinh', noi: 'Nội' };
  const tot = Object.values(done).reduce((a, b) => a + b, 0);
  if (!tot) return { ok: false, why: miss.length ? 'không thấy nút + của ' + miss.map(k => names[k]).join(', ') : 'bấm + nhưng điểm không giảm', soi: soi('tiềm năng: không cộng được') };
  return { ok: true, msg: `cộng ${tot}/${free} tiềm năng (cấp ${lv}): ` + Object.entries(done).filter(([, n]) => n).map(([k, n]) => `${names[k]} +${n}`).join(', ') + (left ? ` · còn ${left}` : '') };
}

// ---------- kỹ năng ----------
const KN_RE = /(?:điểm kỹ năng|kỹ năng còn lại|điểm võ công|điểm kĩ năng|điểm skill)\s*(?:còn)?\s*:?\s*(\d+)/i;
const isPlus = x => /^(\+|＋|➕)$/.test(txt(x)) || /(^|[-_])(add|plus|up|inc)([-_]|$)/i.test(String(x.className) + ' ' + (x.id || '')) || x.hasAttribute('data-add') || x.hasAttribute('data-plus');
const LV_RE = /^(cấp|lv\.?|level)\s*\d+|^\d+(\s*\/\s*\d+)?$|^(\+|＋)$/i;
// mỗi nút + là 1 hàng kỹ năng: hàng = cha gần nhất có chữ khác ngoài nút; tên = phần tử con đầu tiên không phải cấp / nút
const attrName = el => { for (const e of [el, ...$$('[title], img[alt], [data-name], [data-ten], [aria-label]', el)]) { const v = e.getAttribute && (e.getAttribute('title') || e.getAttribute('data-name') || e.getAttribute('data-ten') || e.getAttribute('aria-label') || (e.tagName === 'IMG' && e.getAttribute('alt'))); if (v && v.trim() && !/^\+$/.test(v.trim())) return v.trim().split(/\n/)[0]; } return ''; };
function knRows() {
  const out = [];
  for (const p of $$('button, [data-add], [data-plus], .plus, .add, span, a, i, b').filter(vis).filter(isPlus)) {
    // giao diện mới: lưới biểu tượng chiêu, dấu + đỏ nằm trong ô chiêu — tên lấy từ title / alt / data-* của ô
    const cell = p.parentElement, an = cell && (attrName(cell) || (cell.parentElement && txt(cell.parentElement).replace(/[\d+＋\s]/g, '').length < 2 ? attrName(cell.parentElement) : ''));
    if (an) { out.push({ r: cell, p, ten: an.replace(/\s*(cấp|lv\.?)\s*\d+.*$/i, '').trim(), icon: true }); continue; }
    if (cell && txt(cell).replace(/[\d+＋\s]/g, '') === '') { out.push({ r: cell, p, ten: '', icon: true }); continue; }   // ô chiêu chỉ có số cấp + dấu +, không có tên
    let r = p.parentElement; for (let i = 0; i < 3 && r && txt(r).replace(txt(p), '').trim().length < 2; i++) r = r.parentElement;
    if (!r || txt(r).length > 90) continue;
    const kids = [...r.children].filter(c => c !== p && !c.contains(p)), nameEl = kids.find(c => { const t = txt(c); return t && !LV_RE.test(t) && !/điểm/i.test(t); });
    const ten = nameEl ? txt(nameEl) : String(r.innerText || '').split(/\n+/).map(x => x.trim()).find(x => x && !LV_RE.test(x));
    if (ten) out.push({ r, p, ten: ten.replace(/\s*(cấp|lv\.?)\s*\d+.*$/i, '').trim() });
  }
  return out;
}
const findKn = ten => { const k = norm(ten); return knRows().find(x => norm(x.ten) === k) || knRows().find(x => norm(x.ten).startsWith(k)); };
async function openKn() { return openPanel(/điểm kỹ năng|kỹ năng còn|điểm võ công|điểm kĩ năng/, ['kn', 'skill', 'sk', 'vc', 'vocong'], /kỹ năng|võ công|kĩ năng|skill/); }
function lvlOfRow(r) { const n = txt(r).replace(/[+＋]/g, '').trim(); if (/^\d{1,2}$/.test(n)) return +n;   // ô chiêu: chỉ có số cấp
  const m = /(?:cấp|lv\.?|level)\s*(\d+)|(\d+)\s*\/\s*\d+/i.exec(txt(r)); return m ? +(m[1] || m[2]) : null; }
async function kyNang(o) {
  const fac0 = String((G('S') || {}).fac || ''), byFac = o.phai && fac0 && Array.isArray(o.phai[fac0]) && o.phai[fac0].length ? o.phai[fac0] : null;   // [LuoiSpeed] danh sách riêng theo phái + đường
  const list = (byFac || o.list || []).filter(x => x && String(x.ten || '').trim());
  try { const g = await kyNangGame(list, { ...o, duong: (o.duong && o.duong[fac0]) || '' }); if (g) return g; } catch (e) { log('kỹ năng (bảng game) lỗi: ' + (e && e.message)); }
  if ($('#t-skill .u2k[data-id]')) { const s = soi('kỹ năng: lỗi khi cộng theo bảng game'); await closeAll(); return { ok: false, why: 'không cộng được theo bảng Võ công của game', soi: s }; }   // giao diện mới: không rơi xuống cách dò chữ cũ (dễ cộng nhầm)
  if (!list.length) return { ok: true, skip: 'danh sách kỹ năng trống' };
  if (!await openKn()) return { ok: false, why: 'không mở được bảng Kỹ năng', soi: soi('kỹ năng: không thấy bảng') };
  let free = readNum(null, KN_RE);
  if (!free) { await closeAll(); return { ok: true, skip: free === 0 ? 'không còn điểm kỹ năng' : 'không đọc được số điểm kỹ năng', soiOnce: free == null ? soi('kỹ năng: không đọc được số điểm') : null }; }
  const got = [], miss = list.filter(it => !findKn(it.ten)).map(it => it.ten);
  for (const it of list) {
    if (!free) break;
    let n = 0;
    for (let g = 0; g < 30 && free > 0; g++) {
      const row = findKn(it.ten); if (!row) break;   // tìm lại mỗi lần: game vẽ lại bảng sau khi bấm +
      const cur = lvlOfRow(row.r); if (it.max && cur != null && cur >= it.max) break;
      if (row.p.disabled) break;
      row.p.click(); await sleep(220); await askYes();
      const f1 = readNum(null, KN_RE); if (f1 == null || f1 >= free) break; free = f1; n++;
    }
    if (n) got.push(`${it.ten} +${n}`);
  }
  let chinh = false;
  if (!got.length && free > 0 && miss.length === list.length) {   // không đọc được tên chiêu: cộng vào ô đang chọn / chiêu chính (viền sáng)
    const hit = re => knRows().find(x => re.test(String(x.r.className)) || re.test(String(x.r.parentElement && x.r.parentElement.className)));
    const pick = () => hit(/(^|\s)main(\s|$)/) || hit(/(^|\s)(on|sel|selected|active|cur)(\s|$)/);   // [1.8.2] ưu tiên ô có dấu chiêu chính (giao diện mới không bao giờ tới đây)
    let n = 0; for (let g = 0; g < 30 && free > 0; g++) { const row = pick(); if (!row || row.p.disabled) break; row.p.click(); await sleep(220); await askYes(); const f1 = readNum(null, KN_RE); if (f1 == null || f1 >= free) break; free = f1; n++; }
    if (n) { got.push(`chiêu chính +${n}`); chinh = true; }
  }
  const ok2 = leaf(document, /^(xác nhận|lưu|đồng ý|học|ok)$/, 10); if (ok2) { ok2.click(); await sleep(700); await askYes(); }
  const soiKn = chinh ? soi('kỹ năng: không đọc được tên chiêu (cộng vào chiêu chính)') : null;
  await closeAll();
  if (soiKn) return { ok: true, msg: 'cộng kỹ năng: ' + got.join(', ') + (free ? ` · còn ${free} điểm` : ''), soiOnce: soiKn };
  if (!got.length) return miss.length ? { ok: false, why: 'không thấy kỹ năng: ' + miss.slice(0, 4).join(', '), soi: soi('kỹ năng: không thấy tên trong bảng') } : { ok: true, skip: 'các kỹ năng đã đủ cấp đặt' };
  return { ok: true, msg: 'cộng kỹ năng: ' + got.join(', ') + (free ? ` · còn ${free} điểm` : '') + (miss.length ? ` · không thấy ${miss.join(', ')}` : '') };
}
async function quetKn() {
  try { if (await openTab('#t-skill', 'kn', 'skill')) { await sleep(300); const S = G('S') || {}, out = [], seen = new Set(); const M = await skMap(); for (const [id, c] of M) { const ten = skName(id); if (ten && !seen.has(ten)) { seen.add(ten); const d = isAtk(id); out.push({ ten, cap: (S.sk || {})[id] | 0, lv: c.lv || 0, danh: d == null ? undefined : d, duong: c.nhan || '' }); } } if (out.length) { const free = S.skPts != null ? S.skPts | 0 : readNum(null, KN_RE); await closeAll(); return { ok: true, list: out, free, fac: String(S.fac || '') }; } } } catch {}
  if (!await openKn()) return { ok: false, why: 'không mở được bảng Kỹ năng', soi: soi('quét kỹ năng: không thấy bảng') };
  const seen = new Set(), out = [];
  for (const x of knRows()) { if (x.ten && !seen.has(x.ten) && x.ten.length < 40) { seen.add(x.ten); out.push({ ten: x.ten, cap: lvlOfRow(x.r) }); } }
  const free = readNum(null, KN_RE); await closeAll();
  return out.length ? { ok: true, list: out, free } : { ok: false, why: 'không đọc được tên kỹ năng', soi: soi('quét kỹ năng: không đọc được') };
}
async function phatTrien(a) {
  a = a || {}; const res = { ok: true, lines: [], sois: [] }; await dongUyThac();
  const step = async (name, on, fn) => { if (!on) return; try { const r = await fn(); if (r.soi) res.sois.push(r.soi); if (r.soiOnce) res.soiOnce = r.soiOnce; if (!r.ok) res.ok = false; res.lines.push(`${name}: ${r.ok ? (r.msg || r.skip || 'xong') : '❌ ' + r.why}`); res[name] = r; } catch (e) { res.ok = false; res.lines.push(`${name}: lỗi ${e && e.message}`); } };
  await step('phái', a.phai && a.phai.on, () => vaoPhai(a.phai));
  await step('tiềm năng', a.tn && a.tn.on, () => tiemNang(a.tn));
  await step('kỹ năng', a.kn && a.kn.on, () => kyNang(a.kn));
  res.lvl = curLvl(); res.fac = facText().trim();
  return res;
}
ipcRenderer.on('vll:cmd', async (_e, rid, cmd, arg) => {
  if (cmd !== 'phatTrien' && cmd !== 'quetKn') return;
  let r; try { r = cmd === 'phatTrien' ? await phatTrien(arg) : await quetKn(); } catch (e) { r = { ok: false, why: String(e && e.message) }; }
  ipcRenderer.send('vll:reply', rid, r);
});
