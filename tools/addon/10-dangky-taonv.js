// [Android] ĐĂNG KÝ NHANH + TẠO NHÂN VẬT (hệ Hỏa, giới tính Nữ) + SOI GIAO DIỆN.
// Bật theo tài khoản: creds.android = { dangKy: bool, taoNv: bool, he: 'hoa', sex: 'nu', ten: 'tên nhân vật' }.
// Đăng ký: màn chào → nút "Đăng Ký" → điền tài khoản + mật khẩu (+ nhập lại) → bấm Đăng Ký → báo app ('vll:event' reg).
// Tạo nhân vật: thấy màn #cnew → chọn hệ Hỏa + Nữ → điền tên → bấm Tạo. Trùng tên thì thêm 2 chữ cái rồi thử lại (tối đa 4 lần).
// Chỉ bấm nút / ô có sẵn của game. Không thấy nút → gửi bản Soi giao diện về app để chỉnh.
const { ipcRenderer } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => document.querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const vis = el => { if (!el || !el.isConnected) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { if (e.hidden || (e.classList && e.classList.contains('hidden'))) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || (e === el && cs.visibility === 'hidden')) return false; } return true; };
const txt = el => String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim();
const norm = s => String(s || '').normalize('NFC').toLowerCase().trim();
const until = async (fn, ms = 8000, st = 200) => { const t = Date.now() + ms; while (Date.now() < t) { try { const v = fn(); if (v) return v; } catch {} await sleep(st); } return null; };
const ev = (type, o) => ipcRenderer.send('vll:event', { type, at: Date.now(), ...o });
const log = m => ipcRenderer.send('lab:auto:log', '[Android] ' + m);
const toastTxt = () => { const t = $('#toast'); return t && vis(t) ? txt(t) : ''; };
function setVal(el, v) { const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); for (const t of ['input', 'change', 'keyup']) el.dispatchEvent(new Event(t, { bubbles: true })); }
const clickables = root => $$('button, a, [role="button"], [data-a], [onclick], .btn, .bt, label, li, span, div', root).filter(vis);
// phần tử nhỏ nhất có chữ khớp (tránh bấm cả khung lớn chứa chữ đó)
function leafByText(root, re, maxLen = 24) {
  const c = clickables(root).filter(e => { const t = norm(txt(e)); return t && t.length <= maxLen && re.test(t); });
  return c.filter(e => !c.some(o => o !== e && e.contains(o)))[0] || null;
}
function byAttr(root, re) { return $$('*', root).filter(vis).find(e => [...e.attributes].some(a => /^(data-|value|title|alt|aria-label)/.test(a.name) && re.test(norm(a.value)))) || null; }
const looksOn = e => { for (let x = e, i = 0; x && i < 3; x = x.parentElement, i++) { if (/(^|\s)(on|active|sel|selected|chon|cur|checked)(\s|$)/i.test(String(x.className || '')) || x.getAttribute && x.getAttribute('aria-pressed') === 'true') return true; const inp = x.querySelector && x.querySelector('input[type=radio],input[type=checkbox]'); if (inp && inp.checked) return true; } return false; };
function pick(el) { if (!el) return false; const inp = el.matches('label') ? (el.control || el.querySelector('input')) : null; (inp || el).click(); return true; }

// ---------- SOI ----------
const desc = e => { const d = {}; for (const a of e.attributes) if (/^(id|class|data-|name|type|placeholder|maxlength|value|for|role)/.test(a.name)) d[a.name] = String(a.value).slice(0, 60); return { tag: e.tagName.toLowerCase(), ...d, t: txt(e).slice(0, 50), on: looksOn(e) || undefined }; };
function soi(why) {
  const out = { why, at: Date.now(), url: location.href, screen: screen(), toast: toastTxt(), items: [], html: {} };
  const seen = new Set();
  for (const e of $$('input, select, textarea, button, a, [role="button"], [data-a], [onclick], label').filter(vis)) { if (seen.has(e)) continue; seen.add(e); out.items.push(desc(e)); if (out.items.length >= 160) break; }
  for (const s of ['#cnew', '#csel', '#modal', '#ngStart', '.ngbox']) { const e = $(s); if (e && vis(e)) out.html[s] = e.outerHTML.replace(/\s+/g, ' ').slice(0, 7000); }
  // bảng đang mở trong game (giao diện mới): khung quanh Tiềm năng / Điểm kỹ năng / Gia nhập phái / Trợ Thủ / cửa sổ #u20win
  for (const [k, re] of [['tiem-nang', /^tiềm năng/i], ['ky-nang', /điểm kỹ năng|kỹ năng còn/i], ['phai', /gia nhập|vào phái|nhập phái|bái sư|môn phái/i], ['tro-thu', /^trợ thủ/i]]) {
    let e = $$('button, span, div, td, label, h3, b').filter(vis).filter(x => { const t = String(x.innerText || '').replace(/\s+/g, ' ').trim(); return t && t.length <= 40 && re.test(t); }).pop();
    for (let i = 0; e && i < 6 && String(e.innerText || '').length < 300 && e.parentElement && e.parentElement !== document.body; i++) e = e.parentElement;
    if (e && e !== document.body) out.html['~' + k] = e.outerHTML.replace(/\s+/g, ' ').slice(0, 15000);
  }
  for (const s of ['#u20win', '.u20win', '#mBody']) { const e = $(s); if (e && vis(e) && e !== document.body && !out.html[s]) out.html[s] = e.outerHTML.replace(/\s+/g, ' ').slice(0, 15000); }
  try { const S = window.H5 && window.H5.G && window.H5.G('S'); if (S) out.state = { fac: S.fac, sex: S.sex, lvl: S.lvl, attr: S.attr, attrPts: S.attrPts, skPts: S.skPts, sk: S.sk, main: S.main }; } catch {}
  if (!Object.keys(out.html).length) { const ov = $$('body > div').filter(vis).map(e => e.outerHTML.replace(/\s+/g, ' ').slice(0, 2500)); out.html.body = ov.slice(0, 4).join('\n'); }
  return out;
}
function screen() {
  if (vis($('#cnew'))) return 'tao-nhan-vat';
  if (vis($('#csel'))) return 'chon-nhan-vat';
  if (vis($('#ngU')) && vis($('#ngIn'))) return 'dang-nhap';
  if (vis($('#ngStart'))) return 'man-chao';
  const h = txt($('#heroName')); if ((h && h !== 'Võ Lâm Idle') || txt($('#stageLbl'))) return 'trong-game';
  return 'dang-tai';
}

// ---------- ĐĂNG KÝ ----------
const REG_RE = /^(đăng\s*ký|dang\s*ky|tạo\s*tài\s*khoản|đăng\s*ký\s*nhanh)$/i;
async function dangKy(user, pass) {
  await until(() => screen() !== 'dang-tai', 30000, 500);
  // đang ở form đăng nhập → đóng / quay lại màn chào nếu có nút Đăng Ký ở đó
  let btn = leafByText(document, REG_RE) || leafByText(document, /đăng\s*ký/i, 20);
  if (!btn && vis($('#ngU'))) { const back = leafByText(document, /^(quay lại|trở về|←|x|đóng)$/i, 10); if (back) { back.click(); await sleep(800); btn = leafByText(document, REG_RE) || leafByText(document, /đăng\s*ký/i, 20); } }
  if (!btn) return { ok: false, why: 'không thấy nút Đăng Ký ở màn chào', soi: soi('dang-ky: không thấy nút') };
  btn.click(); await sleep(900);
  // form đăng ký: ô chữ đầu = tài khoản, mọi ô mật khẩu = mật khẩu (có ô nhập lại)
  const form = await until(() => { const pw = $$('input[type=password]').filter(vis); if (!pw.length) return null; const TX = 'input:not([type]), input[type=text], input[type=email], input[type=tel]', okTx = e => vis(e) && !/chat/i.test(e.id + ' ' + e.className) && !e.closest('[id*="chat" i], [class*="chat" i]');
    let box = pw[0].parentElement; while (box && box !== document.body && !$$(TX, box).some(okTx)) box = box.parentElement;   // khung nhỏ nhất chứa cả ô tài khoản
    if (!box || box === document.body) return null; const tx = $$(TX, box).filter(okTx); return tx.length ? { box, tx, pw: $$('input[type=password]', box).filter(vis) } : null; }, 6000);
  if (!form) return { ok: false, why: 'bấm Đăng Ký nhưng không thấy ô tài khoản / mật khẩu', soi: soi('dang-ky: không thấy form') };
  if (form.tx[0] === $('#ngU') && !$$('input[type=password]', form.box).some(e => e !== $('#ngP'))) return { ok: false, why: 'chỉ thấy form đăng nhập, không thấy form đăng ký', soi: soi('dang-ky: nhầm form đăng nhập') };
  setVal(form.tx[0], user); await sleep(250);
  for (const p of form.pw) { setVal(p, pass); await sleep(200); }
  for (const c of $$('input[type=checkbox]', form.box).filter(vis)) if (!c.checked) c.click();   // ô đồng ý điều khoản (nếu có)
  const toast0 = toastTxt();
  const sub = leafByText(form.box, /^(đăng\s*ký|tạo\s*tài\s*khoản|xác\s*nhận|hoàn\s*tất|ok|đồng\s*ý)$/i, 20) || leafByText(form.box, /đăng\s*ký/i, 20);
  if (!sub) return { ok: false, why: 'điền xong nhưng không thấy nút gửi Đăng Ký', soi: soi('dang-ky: không thấy nút gửi') };
  sub.click();
  const res = await until(() => { const t = toastTxt(); if (t && t !== toast0) return t; if (!form.pw.some(vis)) return 'form-dong'; return null; }, 12000, 250);
  await sleep(600);
  const t = norm(res || toastTxt() || txt(form.box));
  if (/tồn tại|đã có|đã được|trùng|exists/.test(t)) return { ok: true, exists: true, msg: res || 'tài khoản đã có' };
  if (/thành công|đã tạo|hoàn tất|success/.test(t) || res === 'form-dong' || ['dang-nhap', 'chon-nhan-vat', 'tao-nhan-vat', 'trong-game'].includes(screen())) return { ok: true, msg: res === 'form-dong' ? 'form đăng ký đã đóng' : res };
  return { ok: false, why: 'game báo: ' + (res || '(không rõ)'), soi: soi('dang-ky: lỗi sau khi gửi') };
}

// ---------- TẠO NHÂN VẬT ----------
const HE = { hoa: /^(hệ\s*)?(hỏa|hoả)(\s*hệ)?$|^(hỏa|hoả)\b/, kim: /^(hệ\s*)?kim$/, moc: /^(hệ\s*)?mộc$/, thuy: /^(hệ\s*)?(thủy|thuỷ)$/, tho: /^(hệ\s*)?thổ$/ };
const HE_ATTR = { hoa: /^(hoa|hỏa|hoả|fire|huo|3)$/, kim: /^(kim|metal|0)$/, moc: /^(moc|mộc|wood|1)$/, thuy: /^(thuy|thủy|water|2)$/, tho: /^(tho|thổ|earth|4)$/ };
const SEX = { nu: /^(nữ|nu|nữ giới|female|♀)$/, nam: /^(nam|nam giới|male|♂)$/ };
// Màn tạo nhân vật của game (đối chiếu bản Soi 29/11): hệ = #cnew .cn-ser [data-se] (0 Kim · 1 Mộc · 2 Thủy · 3 Hỏa · 4 Thổ),
// giới tính = [data-sx] (0 Nam · 1 Nữ), tên = #ncName (tối đa 14), nút Xác Định = #ncGo, lỗi hiện ở #ncWarn. Đổi hệ → game vẽ lại bảng → chọn hệ TRƯỚC rồi mới chọn giới tính.
const SE = { kim: 0, moc: 1, thuy: 2, hoa: 3, tho: 4 };
const warnTxt = () => txt($('#ncWarn'));
async function taoNv(o) {
  const box0 = await until(() => vis($('#cnew')) && $('#cnew'), 15000); if (!box0) return { ok: false, why: 'không thấy màn tạo nhân vật' };
  const he = o.he || 'hoa', sex = o.sex === 'nam' ? 0 : 1, box = () => $('#cnew') || box0;
  const pickOn = async (sel, fallback) => {   // bấm tới khi nút có lớp "on" (tìm lại mỗi lần vì game vẽ lại)
    for (let k = 0; k < 4; k++) { const e = box().querySelector(sel) || (fallback && fallback()); if (!e) return false; if (looksOn(e)) return true; e.click(); await sleep(500); const e2 = box().querySelector(sel) || (fallback && fallback()); if (e2 && looksOn(e2)) return true; }
    return false;
  };
  const okHe = await pickOn(`[data-se="${SE[he]}"]`, () => leafByText(box(), new RegExp('(^|\\s)(' + { kim: 'kim', moc: 'mộc', thuy: 'thủy|thuỷ', hoa: 'hỏa|hoả', tho: 'thổ' }[he] + ')$'), 12));
  const okSex = await pickOn(`[data-sx="${sex}"]`, () => leafByText(box(), sex ? SEX.nu : SEX.nam, 10));
  if (!okHe || !okSex) return { ok: false, why: 'không chọn được ' + [!okHe && 'hệ', !okSex && 'giới tính'].filter(Boolean).join(' + '), soi: soi('tao-nv: không chọn được hệ / giới tính') };
  let name = String(o.ten || '').trim().slice(0, 14);
  for (let tries = 0; tries < 4; tries++) {
    const inp = $('#ncName') || $$('input:not([type]), input[type=text]', box()).filter(vis)[0];
    if (!inp) return { ok: false, why: 'không thấy ô tên nhân vật', soi: soi('tao-nv: không thấy ô tên') };
    if (!name) return { ok: false, why: 'chưa có tên nhân vật' };
    setVal(inp, name); await sleep(300);
    // chọn lại nếu game reset sau khi gõ tên
    await pickOn(`[data-se="${SE[he]}"]`); await pickOn(`[data-sx="${sex}"]`);
    const go = $('#ncGo') || leafByText(box(), /^(xác định|xác nhận|tạo|tạo nhân vật|hoàn tất|ok)$/i, 16);
    if (!go) return { ok: false, why: 'không thấy nút Xác Định', soi: soi('tao-nv: không thấy nút Xác Định') };
    const t0 = toastTxt(), w0 = warnTxt(); go.click();
    const r = await until(() => !vis($('#cnew')) ? 'xong' : (warnTxt() && warnTxt() !== w0 ? warnTxt() : (toastTxt() && toastTxt() !== t0 ? toastTxt() : null)), 10000, 250);
    if (r === 'xong') return { ok: true, ten: name };
    const ab = $('#askBox'); if (ab) { const y = ab.querySelector('[data-a="1"]'); if (y) { y.click(); await sleep(1500); if (!vis($('#cnew'))) return { ok: true, ten: name }; } }
    const m = norm(r || warnTxt());
    if (/tên|name/.test(m) && /tồn tại|trùng|đã có|đã được|được dùng|sử dụng/.test(m)) { name = (name.slice(0, 11) || 'Hoa') + String.fromCharCode(97 + Math.random() * 26 | 0, 97 + Math.random() * 26 | 0); log(`tên trùng → thử "${name}"`); continue; }
    if (/ký tự|kí tự|độ dài|quá ngắn|quá dài|không hợp lệ/.test(m)) { name = (name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'HoaNu') + (10 + Math.random() * 89 | 0); log(`tên không hợp lệ (${r}) → thử "${name}"`); continue; }
    return { ok: false, why: 'bấm Xác Định nhưng chưa tạo được — game báo: ' + (r || '(không có)'), soi: soi('tao-nv: lỗi sau khi bấm Xác Định') };
  }
  return { ok: false, why: 'tên bị trùng / không hợp lệ 4 lần' };
}

// ---------- màn CHỌN nhân vật còn trống (acc mới) → bấm "Tạo nhân vật" để mở #cnew ----------
// Game có 2 giao diện chọn nhân vật: #csel (mới, toàn màn hình) và modal cũ #mBody [data-play].
const NO_CHAR = /^(\+|＋|trống|ô trống|chưa có( nhân vật)?|tạo( nhân vật| mới)?|empty|new)$/i;
function cselEmpty() {
  const cs = $('#csel'); if (!vis(cs)) return null;
  const slots = $$('.cs-slot', cs);
  const hasChar = slots.some(sl => { const t = txt(sl); return t && !NO_CHAR.test(norm(t)) && !/tạo/.test(norm(t)); });
  return hasChar ? null : cs;
}
function legacyEmpty() {
  const m = $('#modal'); if (!m || m.classList.contains('hidden')) return null;
  if ($$('#mBody [data-play]').some(vis)) return null;
  return leafByText($('#mBody') || m, /tạo\s*nhân\s*vật|tạo\s*mới/i, 24) ? m : null;
}
async function moManTao() {
  const root = cselEmpty() || legacyEmpty(); if (!root) return false;
  const b = $('#csNew') || leafByText(root, /^(tạo nhân vật|tạo mới|tạo|tạo nv)$/i, 16) || leafByText(root, /^(\+|＋)$/i, 4) || leafByText(root, /tạo\s*nhân\s*vật/i, 24)
    || $$('.cs-slot', root).find(sl => NO_CHAR.test(norm(txt(sl))) || !txt(sl));
  if (!b) return 'không thấy nút Tạo nhân vật ở màn chọn nhân vật';
  b.click(); await sleep(1200);
  if (!vis($('#cnew'))) { const go = leafByText(root, /tạo\s*nhân\s*vật|tạo\s*mới|xác\s*nhận/i, 24); if (go && go !== b) { go.click(); await sleep(1200); } }
  return vis($('#cnew')) ? true : 'bấm Tạo nhân vật nhưng chưa thấy màn tạo';
}

// ---------- điều phối theo tài khoản ----------
let A = {};
window.addEventListener('DOMContentLoaded', async () => {
  let creds = null; try { creds = JSON.parse(window.VLLAndroid.creds() || 'null'); } catch {}
  A = (creds && creds.android) || {};
  if (A.dangKy && creds) {
    log('đăng ký nhanh tài khoản ' + creds.user);
    const r = await dangKy(creds.user, creds.pass).catch(e => ({ ok: false, why: String(e && e.message) }));
    ev('reg', r); log(`đăng ký ${creds.user}: ${r.ok ? (r.exists ? 'tài khoản đã có' : 'xong') : r.why}`);
    return;   // app sẽ tải lại ô để đăng nhập
  }
  if (A.taoNv) {   // trông màn chọn / tạo nhân vật suốt phiên
    let busy = false, done = 0, mo = 0, soiSent = {};
    const soiOnce = k => { if (soiSent[k]) return; soiSent[k] = 1; ev('soi', { ok: true, soi: soi('tự lưu lần đầu thấy ' + k) }); };
    setInterval(async () => {
      if (busy || done >= 2) return; busy = true;
      try {
        if (vis($('#cnew'))) {
          soiOnce('màn tạo nhân vật');
          const r = await taoNv(A); done++; ev('char', r); log(`tạo nhân vật: ${r.ok ? `xong "${r.ten}" (hệ ${({ kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ' })[A.he] || A.he}, ${A.sex === 'nam' ? 'Nam' : 'Nữ'})` : r.why}`);
        } else if (cselEmpty() || legacyEmpty()) {
          soiOnce('màn chọn nhân vật trống');
          if (mo < 3) { mo++; const r = await moManTao(); if (r !== true) { log(r || 'không mở được màn tạo nhân vật'); if (mo >= 3) ev('char', { ok: false, why: r || 'không mở được màn tạo nhân vật', soi: soi('chọn nhân vật: không mở được màn tạo') }); } }
        }
      } catch (e) { ev('char', { ok: false, why: String(e && e.message) }); }
      busy = false;
    }, 2000);
  }
});
ipcRenderer.on('vll:cmd', async (_e, rid, cmd, arg) => {
  if (!['soi', 'screen', 'dangKy', 'taoNv'].includes(cmd)) return;   // lệnh của addon khác
  let r;
  try { r = cmd === 'soi' ? { ok: true, soi: soi('bấm Soi') } : cmd === 'screen' ? { ok: true, screen: screen() } : cmd === 'dangKy' ? await dangKy(arg.user, arg.pass) : await taoNv(arg || A); }
  catch (e) { r = { ok: false, why: String(e && e.message) }; }
  ipcRenderer.send('vll:reply', rid, r);
});
setInterval(() => ipcRenderer.send('vll:screen', screen()), 5000);
