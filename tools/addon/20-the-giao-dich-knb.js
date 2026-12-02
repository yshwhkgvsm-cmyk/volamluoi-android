// [Android] THẺ GIAO DỊCH → ĐỔI KNB BẰNG VẠN.
// Thẻ Giao Dịch (200 KNB khóa, 24 giờ, cộng dồn; cần cấp 100 + tài khoản ≥ 3 ngày): có thẻ thì vạn đổi ra KNB thường, không thẻ ra KNB khóa.
// Lệnh 'doiKnb' { the: bật thẻ trước, theKhong: 'giu' | 'doi', theAt: lần mua thẻ gần nhất (ms) }:
//   1) kiểm thẻ còn hạn (dữ liệu nhân vật / chữ trên thẻ trong Kỳ Trân Các / mua < 23 giờ trước);
//   2) chưa có → mua Thẻ Giao Dịch trong Kỳ Trân Các → dùng trong túi (nếu vào túi);
//   3) có thẻ (hoặc chọn "vẫn đổi") → đổi KNB như bản PC (Kỳ Trân Các › Kim Nguyên Bảo).
const { ipcRenderer } = require('electron');
let vlmApi = null; try { vlmApi = require('./tasks').vlmApi; } catch {}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => document.querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const txt = el => String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim();
const modalOpen = () => { const m = $('#modal'); return !!m && !m.classList.contains('hidden'); };
const toastTxt = () => txt($('#toast'));
const log = m => ipcRenderer.send('lab:auto:log', '[Thẻ GD] ' + m);
const THE_RE = /thẻ\s*giao\s*dịch/i;

function charData() {
  try {
    const H = window.H5, t = H && H.st, c = t && t.char; if (!c) return null;
    const G = H.oldItem, one = id => { try { return typeof G === 'function' ? G(id) : null; } catch { return null; } };
    return { c, t, lvl: c.lvl | 0, buf: c.buf || {}, knbk: (t.wallet && t.wallet.knbk) | 0, inv: (c.bag || []).map(one).filter(Boolean) };
  } catch { return null; }
}
// tìm hạn thẻ trong dữ liệu nhân vật: khóa có chữ gd / giao / trade, giá trị là mốc giờ tương lai (hoặc {until})
function theUntil(D) {
  if (!D) return 0;
  const now = Date.now(), re = /(^|_)(gd|tgd|thegd|giaodich|giao_dich|trade|tradecard)($|_)|giaodich|trade/i;
  const val = v => { const x = v && typeof v === 'object' ? +(v.until || v.exp || v.t || 0) : +v; return x > now ? x : 0; };
  for (const src of [D.buf, D.c, D.t]) { if (!src || typeof src !== 'object') continue; for (const k of Object.keys(src)) { if (!re.test(k)) continue; const u = val(src[k]); if (u) return u; } }
  return 0;
}
async function closeModal() { if ($('#askBox')) { $('#askBox [data-a="0"]')?.click(); await sleep(200); } if (modalOpen()) { $('#mClose')?.click(); await sleep(350); } }
async function openKtc() {
  await closeModal();
  const open = $('#u20ktc'); if (!open) return 'không thấy nút Kỳ Trân Các';
  open.click(); await sleep(1100);
  const kb = $('#mBody [data-kb="1"]'); if (kb && !kb.classList.contains('on')) { kb.click(); await sleep(700); }
  return modalOpen() ? '' : 'không mở được Kỳ Trân Các';
}
const cardOf = b => b.closest('.u2card, .shoprow') || b.parentElement;
// tìm ô hàng có chữ khớp re (đi qua các mục [data-kc] nếu cần)
async function findCard(re) {
  const look = () => { for (const b of $$('#mBody [data-ktc]')) { const c = cardOf(b); if (c && re.test(txt(c))) return { b, c, key: b.getAttribute('data-ktc') }; } return null; };
  let f = look(); if (f) return f;
  for (const k of $$('#mBody [data-kc]')) { k.click(); await sleep(650); if ((f = look())) return f; }
  return null;
}
function soi(why) {
  const items = $$('#mBody button, #mBody [data-ktc], #mBody [data-kc], #mBody [data-kb]').slice(0, 120).map(e => { const d = { tag: e.tagName.toLowerCase(), t: txt(e).slice(0, 50) }; for (const a of e.attributes) if (/^(id|class|data-)/.test(a.name)) d[a.name] = String(a.value).slice(0, 50); return d; });
  return { why, at: Date.now(), screen: 'ky-tran-cac', toast: toastTxt(), items, html: { '#mBody': ($('#mBody') ? $('#mBody').outerHTML.replace(/\s+/g, ' ').slice(0, 9000) : '') } };
}
async function useFromBag(key, uid) {
  if (vlmApi && key) { try { const r = await vlmApi('dungTui', { k: key }); if (r && r.ok && r.n > 0) return true; } catch {} }
  // dùng qua túi đồ như bản PC (nút #kiUse)
  const bag = () => document.body.classList.contains('u2bagon') || (document.body.classList.contains('u20win') && !!$('#u20menu .u20mi.on[data-u="inv"]'));
  if (!bag()) { ($('#u20menu .u20mi[data-u="inv"]') || $('#tabs [data-t="inv"]'))?.click(); await sleep(900); }
  const el = $(`#t-inv .it[data-uid="${uid}"]`) || $(`.it[data-uid="${uid}"]`); let ok = false;
  if (el) { el.click(); await sleep(650); const use = $('#kiUse') || $$('#mBody button').find(b => /^(dùng|sử dụng|kích hoạt)$/i.test(txt(b))); if (use && modalOpen()) { use.click(); ok = true; await sleep(800); } await closeModal(); }
  try { if (document.body.classList.contains('u2bagon')) ($('#u2bwx') || $('#u20menu .u20mi[data-u="inv"]'))?.click(); } catch {}
  return ok;
}
// Trợ Thủ Kiếm Hiệp (Hệ thống → #smTt) có ô "Tự mua Thẻ Giao Dịch" (#tTgd): bật lên là game tự mua khi có KNB khóa
const visEl = el => !!el && el.isConnected && el.getClientRects().length > 0;
async function batTuMuaThe() {
  const offOk = $('#offOk'); if (visEl(offOk)) { offOk.click(); await sleep(700); }
  let cb = $('#tTgd');
  if (!visEl(cb) && !visEl(cb && cb.closest('label'))) {
    if (!visEl($('#smTt'))) { const ht = $('.vn-n21[data-n="ht"], [data-n="ht"]'); if (ht) { ht.click(); await sleep(900); } }
    const tt = $('#smTt'); if (!tt) return { ok: false, why: 'không thấy nút Trợ Thủ Kiếm Hiệp trong Hệ thống' };
    tt.click(); await sleep(1000);
    const tab = $('[data-tt="fight"]'); if (tab && !tab.classList.contains('on')) { tab.click(); await sleep(500); }
    cb = $('#tTgd');
  }
  if (!cb) { const w = $('#u20wx'); if (w) w.click(); return { ok: false, why: 'không thấy ô Tự mua Thẻ Giao Dịch trong Trợ Thủ' }; }
  const was = !!cb.checked;
  if (!was) { cb.click(); await sleep(400); if (!cb.checked) { const l = cb.closest('label'); if (l) { l.click(); await sleep(400); } } }
  const on = !!cb.checked; const w = $('#u20wx'); if (w && visEl(w)) { w.click(); await sleep(300); }
  return on ? { ok: true, was } : { ok: false, why: 'bấm ô Tự mua Thẻ Giao Dịch nhưng không bật được' };
}
// [1.8.4] giu: true = chưa có thẻ vì ĐIỀU KIỆN (cấp < 100, KNB khóa < 200, thẻ Tự mua chưa có hiệu lực…) → giữ vạn là đúng, KHÔNG phải lỗi
// (bản cũ coi là lỗi → "quà/KNB chưa xong → không ủy thác" với mọi acc cấp thấp)
async function ensureThe(arg) {
  const D0 = charData();
  if (D0 && D0.lvl && D0.lvl < 100) return { ok: false, giu: true, why: `cấp ${D0.lvl} < 100, chưa dùng được Thẻ Giao Dịch → giữ vạn` };   // cấp thấp: không mở Trợ Thủ / Kỳ Trân Các
  const tu = await batTuMuaThe().catch(e => ({ ok: false, why: String(e && e.message) }));
  if (tu.ok) log(tu.was ? 'Trợ Thủ: Tự mua Thẻ Giao Dịch đã bật sẵn' : 'Trợ Thủ: đã bật Tự mua Thẻ Giao Dịch');
  else log('Trợ Thủ: ' + tu.why + ' → thử mua ở Kỳ Trân Các');
  let D = charData();
  if (tu.ok) {   // game tự mua khi đủ điều kiện → chỉ xem thẻ đang có hiệu lực chưa, không tự đi mua nữa
    if (theUntil(D)) return { ok: true, active: true, how: 'còn hạn · Tự mua bật trong Trợ Thủ' };
    if (arg.theAt && Date.now() - arg.theAt < 23 * 3600e3) return { ok: true, active: true, how: 'mua chưa tới 23 giờ trước · Tự mua bật trong Trợ Thủ' };
    return { ok: false, tuMua: true, giu: true, why: 'đã bật Tự mua Thẻ Giao Dịch trong Trợ Thủ — thẻ chưa có hiệu lực (game tự mua khi có KNB khóa và đủ điều kiện) → giữ vạn' };
  }
  if (D && D.lvl && D.lvl < 100) return { ok: false, giu: true, why: `cấp ${D.lvl} < 100 (Thẻ Giao Dịch cần cấp 100 + tài khoản ≥ 3 ngày)` };
  if (theUntil(D)) return { ok: true, active: true, how: 'còn hạn (dữ liệu nhân vật)' };
  if (arg.theAt && Date.now() - arg.theAt < 23 * 3600e3) return { ok: true, active: true, how: 'mua chưa tới 23 giờ trước' };
  const e = await openKtc(); if (e) return { ok: false, why: e };
  const f = await findCard(THE_RE);
  if (!f) { const s = soi('không thấy Thẻ Giao Dịch trong Kỳ Trân Các'); await closeModal(); return { ok: false, why: 'không thấy Thẻ Giao Dịch trong Kỳ Trân Các', soi: s }; }
  const ct = txt(f.c);
  if (/còn\s*\d+\s*(giờ|h\b|phút)|đang\s*(hiệu lực|dùng|kích hoạt)|đã\s*kích hoạt|hết hạn lúc|hạn\s*:?\s*\d/i.test(ct) && !/hết hạn\s*$/i.test(ct)) { await closeModal(); return { ok: true, active: true, how: 'Kỳ Trân Các báo còn hạn' }; }
  if (D && D.knbk && D.knbk < 200) { await closeModal(); return { ok: false, giu: true, why: `KNB khóa ${D.knbk} < 200, chưa mua được thẻ` }; }
  const invBefore = new Set((charData() || { inv: [] }).inv.map(x => x.uid)), t0 = toastTxt(), k0 = D ? D.knbk : null;
  if (f.b.disabled) { await closeModal(); return { ok: false, giu: true, why: 'nút mua Thẻ Giao Dịch bị khóa (chưa đủ cấp / ngày tuổi / KNB khóa)' }; }
  f.b.click(); await sleep(900);
  if ($('#askBox')) { const box = $('#askBox'); if (/thẻ|giao dịch|mua|xác nhận|khóa/i.test(txt(box))) { box.querySelector('[data-a="1"]')?.click(); await sleep(1200); } else { box.querySelector('[data-a="0"]')?.click(); await closeModal(); return { ok: false, why: 'hộp xác nhận lạ: ' + txt(box).slice(0, 80) }; } }
  await sleep(800);
  const msg = toastTxt() !== t0 ? toastTxt() : '';
  await closeModal();
  if (/không đủ|thiếu|cần cấp|chưa đủ|ngày tuổi/i.test(msg)) return { ok: false, giu: true, why: 'game báo: ' + msg };
  if (/không thể|thất bại/i.test(msg)) return { ok: false, why: 'game báo: ' + msg };
  D = charData();
  const spent = k0 != null && D && D.knbk < k0;
  if (theUntil(D)) return { ok: true, active: true, bought: true, how: 'đã mua, thẻ có hiệu lực' };
  const it = D && D.inv.find(x => !invBefore.has(x.uid) && (THE_RE.test(x.n || '') || (x.ktc && x.ktc.k === f.key)));
  if (it) {
    const used = await useFromBag(f.key, it.uid); await sleep(600);
    return used ? { ok: true, active: true, bought: true, how: 'đã mua và dùng thẻ trong túi' } : { ok: false, bought: true, why: 'đã mua thẻ nhưng không bấm Dùng được trong túi' };
  }
  if (spent || msg) return { ok: true, active: true, bought: true, how: 'đã mua (' + (msg || `KNB khóa ${k0} → ${D.knbk}`) + ')' };
  return { ok: false, why: 'bấm mua nhưng không thấy thay đổi', soi: soi('mua Thẻ Giao Dịch không thấy thay đổi') };
}
// đổi KNB bằng vạn — giống buyKnb() của bản PC
async function buyKnb() {
  const e = await openKtc(); if (e) return { ok: false, err: e };
  if (!$('#mBody [data-ktc="knb"]')) for (const c of $$('#mBody [data-kc]')) { c.click(); await sleep(600); if ($('#mBody [data-ktc="knb"]')) break; }
  const card = () => $('#mBody [data-ktc="knb"]')?.closest('.u2card, .shoprow');
  const cnt = () => { const t = (card() && card().innerText) || ''; const m = /đã đổi\s*([\d.]+)/i.exec(t) || /([\d.]+)\s*\/\s*1\.?000/.exec(t); return m ? +m[1].replace(/\./g, '') : null; };
  if (!card()) { await closeModal(); return { ok: false, err: 'không thấy ô Kim Nguyên Bảo' }; }
  const n0 = cnt();
  for (const [attr, max] of [['data-ktc100', 10], ['data-ktc10', 10], ['data-ktc', 9]]) for (let i = 0; i < max; i++) {
    const b = $(`#mBody [${attr}="knb"]`); if (!b || b.disabled) break;
    const c0 = cnt(); b.click(); await sleep(1200); const c1 = cnt(); if (c0 != null && c1 != null && c1 <= c0) break;
  }
  const n1 = cnt(); await closeModal();
  return { ok: true, bought: n0 != null && n1 != null ? n1 - n0 : null, total: n1 };
}
async function doiKnb(arg) {
  arg = arg || {};
  let the = null;
  if (arg.the !== false) {
    the = await ensureThe(arg);
    log(the.ok ? `Thẻ Giao Dịch: ${the.how}` : `Thẻ Giao Dịch chưa bật được: ${the.why}`);
    if (!the.ok && arg.theKhong !== 'doi') return the.giu
      ? { ok: true, skip: true, giu: true, the, why: `giữ vạn, không đổi KNB — ${the.why}` }   // điều kiện chưa đủ: xong phần KNB, vẫn ủy thác
      : { ok: false, skip: true, the, why: `chưa bật được Thẻ Giao Dịch (${the.why}) → giữ vạn, không đổi KNB`, soi: the.soi };
  }
  const k = await buyKnb();
  return { ok: !!k.ok, bought: k.bought, total: k.total, why: k.err, the, theBought: !!(the && the.bought), knbLoai: the && the.ok ? 'KNB thường' : 'KNB khóa' };
}
ipcRenderer.on('vll:cmd', async (_e, rid, cmd, arg) => {
  if (cmd !== 'doiKnb' && cmd !== 'theGd') return;
  let r; try { r = cmd === 'doiKnb' ? await doiKnb(arg) : await ensureThe(arg || {}); } catch (e) { r = { ok: false, why: String(e && e.message) }; }
  ipcRenderer.send('vll:reply', rid, r);
});
