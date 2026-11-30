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
const log = m => ipcRenderer.send('lab:auto:log', '[Phát triển] ' + m);
const modalOpen = () => { const m = $('#modal'); return !!m && !m.classList.contains('hidden'); };
const toastTxt = () => txt($('#toast'));
const FACS = ['Thiếu Lâm', 'Thiên Vương', 'Đường Môn', 'Ngũ Độc', 'Nga My', 'Thúy Yên', 'Thiên Nhẫn', 'Cái Bang', 'Côn Lôn', 'Võ Đang'];
const fkey = s => norm(s).replace(/thuý/g, 'thúy').replace(/nga mi/g, 'nga my');
const G = k => { try { return window.H5 && typeof window.H5.G === 'function' ? window.H5.G(k) : null; } catch { return null; } };
const snap = () => { const S = G('S') || {}; const pick = o => { try { return JSON.parse(JSON.stringify(o)); } catch { return null; } }; return { fac: S.fac, sex: S.sex, lvl: S.lvl, attr: pick(S.attr), sk: pick(S.sk), keys: Object.keys(S).slice(0, 80), jx: window.JX ? Object.keys(window.JX).slice(0, 60) : null }; };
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

// ---------- vào phái ----------
async function vaoPhai(o) {
  const lv = curLvl(); if (lv && lv < 10) return { ok: true, skip: `cấp ${lv} < 10` };
  const h = hasFac(); if (h === true) return { ok: true, skip: 'đã có phái (' + facText().trim() + ')' };
  const want = [o.ten, ...(o.ds || [])].filter(Boolean);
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
  const list = (o.list || []).filter(x => x && String(x.ten || '').trim()); if (!list.length) return { ok: true, skip: 'danh sách kỹ năng trống' };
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
    const pick = () => knRows().find(x => /(^|\s)(on|sel|selected|active|cur|main)(\s|$)/.test(String(x.r.className)) || /(^|\s)(on|sel|selected|active|cur|main)(\s|$)/.test(String(x.r.parentElement && x.r.parentElement.className)));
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
