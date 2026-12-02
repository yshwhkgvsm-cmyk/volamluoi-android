// [Android/Windows] TỔ ĐỘI · THƯ · GỬI VỀ ACC CHÍNH · GIÁNG SINH — chỉ bấm nút có sẵn của game.
// Mã nút lấy từ module Doanh Trại 1.6.0 (đã chạy thật, 28/11/2026) + giao diện nút .vn-n21[data-n] mới (bản Soi 30/11):
//  tổ đội: bảng Tổ đội (#xwPt: ô tên #xwPtQ, nút Mời [data-b=moi]), lời mời (#ptInv #ptY/#ptN · #vnMoiIc → #xwPtMoi [data-b=y|n]), trạng thái H5.G('PT');
//  thư: #u20mail → #netTabs [data-nt=mail] → Nhận tất cả #nmAll / [data-take]; gửi: #nmTo, bỏ Thư giao dịch #nmGdOn, KNB #nmGold, món #nmInv [data-uid] (≤ 10), #nmSend → #askBox đúng tên;
//  mặc đồ tốt: Hành trang → #bBest; mở khóa món: Hành trang → món → #bLock;
//  Giáng Sinh: Phần thưởng (#giftBtn / #u20gift) → #giftTabs [data-g=gs] → nút [data-gs=...].
const { ipcRenderer } = require('electron');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = s => document.querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const vis = el => !!el && el.isConnected && !el.closest('[hidden],.hidden') && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
const plain = s => norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const G = k => { try { const g = window.H5 && window.H5.G; return typeof g === 'function' ? g(k) : undefined; } catch { return undefined; } };
const S = () => G('S') || {};
const modalOpen = () => { const m = $('#modal'); return !!m && !m.classList.contains('hidden'); };
const toastTxt = () => String(($('#toast') && $('#toast').textContent) || '').trim();
const log = m => ipcRenderer.send('lab:auto:log', '[Thư/Tổ đội] ' + m);
const waitFor = async (f, ms) => { for (let i = 0; ; i++) { const v = f(); if (v) return v; if (i * 300 >= ms) return null; await sleep(300); } };
const wallet = () => { const t = window.H5 && window.H5.st; if (t && t.wallet && t.wallet.knb != null) return { knb: t.wallet.knb | 0, knbk: t.wallet.knbk | 0 }; const s = S(); return { knb: s.knb | 0, knbk: s.knbk | 0 }; };
const invOf = () => (S().inv || []);
const inInv = u => invOf().some(x => x && x.uid === u);
const invFree = () => { const cap = +G('INV_MAX') || 0; return cap ? cap - invOf().length : 99; };
const PHO = new Set(["An Bang Băng Tinh Thạch Hạng Liên", "An Bang Cúc Hoa Thạch Chỉ Hoàn", "An Bang Kê Huyết Thạch Giới Chỉ", "An Bang Điền Hoàng Thạch Ngọc Bội", "Càn Khôn Giới Chỉ", "Hiệp Cốt Thiết Huyết Sam", "Hiệp Cốt Tình ý Kết", "Hiệp Cốt Đa Tình Hoàn", "Hiệp Cốt Đan Tâm Giới", "Hồng ảnh Kiếm Bài", "Hồng ảnh Mục Túc", "Hồng ảnh Thẩm Viên Uyển", "Hồng ảnh Tụ Chiêu", "Kim Phong Công Cẩn Tam Thán", "Kim Phong Hậu Nghệ Dẫn Cung", "Kim Phong Kỳ Lân Huyết", "Kim Phong Lan Đình Ngọc", "Kim Phong Thanh Dương Khôi", "Kim Phong Thiên Lý Thảo Thượng Phi", "Kim Phong Trạc Liên Quang", "Kim Phong Đoạt Hồn Ngọc Đái", "Kim Phong Đồng Tước Xuân Thâm", "Nhu Tình Cân Quốc Nghê Thường", "Nhu Tình Phụng Nghi Giới Chỉ", "Nhu Tình Thục Nữ Hạng Liên", "Nhu Tình Tuệ Tâm Ngọc Bội", "Thiên Hoàng Long Bàn Long Côi", "Thiên Hoàng Long Bạch Long Tức", "Thiên Hoàng Long Cửu Hiện Chỉ", "Thiên Hoàng Long Hoàng Kim Lân", "Thiên Hoàng Long Long Khốc Thiên Lý", "Thiên Hoàng Long Long Đài", "Thiên Hoàng Long Ngọc Tiêu Diêu", "Thiên Hoàng Long Nộ Long Đồng", "Thiên Hoàng Long Trấn Minh Liên", "Thương Phương Giới", "Trấn Nhạc Giới", "Vô Danh Chỉ Hoàn", "Vô Danh Giới Chỉ", "Định Quốc Ngân Tàm Yêu Đái", "Định Quốc Thanh Sa Trường Sam", "Định Quốc Tử Đằng Hộ Uyển", "Định Quốc Xích Quyên Nhuyễn Ngoa", "Định Quốc Ô Sa Phát Quán", "Động Sát Bạch Kim Tú Phụng Giới", "Động Sát Bạch Kim Điêu Long Giới", "Động Sát Bạch Ngọc Càn Khôn Bội", "Động Sát Phỉ Thúy Ngọc Hạng Khuyên"].map(norm));   // bộ Hoàng Kim chung đang rơi (Hồng Ảnh, An Bang, Động Sát, Định Quốc, Thiên Hoàng, Kim Phong, Hiệp Cốt, Nhu Tình, Vô Danh, Càn Khôn)
const HKMP = new Set(["Bích Hải Hoàn Châu Vũ Liên", "Bích Hải Hồng Linh Kim Ti Đái", "Bích Hải Hồng Lăng Ba", "Bích Hải Khiên Tế Chỉ Hoàn", "Bích Hải Uyên Ương Liên Hoàn Đao", "Băng Hàn Huyền Thiên Băng Hỏa Bội", "Băng Hàn Huyền Y Thúc Giáp", "Băng Hàn Nguyệt ảnh Ngoa", "Băng Hàn Tâm Tiễn Yêu Khấu", "Băng Hàn Đơn Chỉ Phi Đao", "Chú Phược Băng Hỏa Thực Cốt Ngoa", "Chú Phược Diệt Lôi Cảnh Phù", "Chú Phược Phá Giáp Đầu Hoàn", "Chú Phược U ảo Chỉ Hoàn", "Chú Phược Xuyên Tâm Độc Uyển", "Cập Phong Chân Vũ Kiếm", "Cập Phong Huyền Ti Tam Đoạn Cẩm", "Cập Phong Tam Thanh Phù", "Cập Phong Thanh Tùng Pháp Giới", "Cập Phong Thúy Ngọc Huyền Hoàng Bội", "Hám Thiên Hổ đầu Khẩn Thúc Uyển", "Hám Thiên Kim Hoàn Đại Nhãn Thần Chùy", "Hám Thiên Thừa Long Chiến Ngoa", "Hám Thiên Uy Vũ Thúc Yêu Đái", "Hám Thiên Vũ Thần Tương Kim Giáp", "Kế Nghiệp Bôn Lôi Toàn Long thương", "Kế Nghiệp Bạch Hổ Vô Song khấu", "Kế Nghiệp Chu Tước Lăng Vân Ngoa", "Kế Nghiệp Huyền Vũ Hoàng Kim Khải", "Kế Nghiệp Hỏa Vân Kỳ Lân Thủ", "Lôi Khung Cửu Thiên Dẫn Lôi Giới", "Lôi Khung Hàn Tung Băng Bạch quan", "Lôi Khung Linh Ngọc Uẩn Lôi", "Lôi Khung Phong Lôi Thanh Cẩm Đái", "Lôi Khung Thiên Địa Hộ Phù", "Lăng Nhạc Nộ Lôi Giới", "Lăng Nhạc Nộ Lôi Giới (kỳ hạn)", "Lăng Nhạc Thiên Địa Huyền Hoàng Giới", "Lăng Nhạc Thái Cực Kiếm", "Lăng Nhạc Vô Cực Huyền Ngọc Bội", "Lăng Nhạc Vô Ngã Đạo Bào", "Ma Hoàng Huyết Y Thú Trạc", "Ma Hoàng Khê Cốc Thúc Yêu Đái", "Ma Hoàng Kim Giáp Khôi", "Ma Hoàng án Xuất Hổ Hạng Khuyên", "Ma Hoàng Đăng Đạp Ngoa", "Ma Sát Cử Hỏa Liêu Thiên Uyển", "Ma Sát Quỷ Cốc U Minh Thương", "Ma Sát Tàn Dương ảnh Huyết Giáp", "Ma Sát Vân Long Thổ Châu Giới", "Ma Sát Xích Ký Tỏa Yêu Khấu", "Ma Thị Huyết Ngọc Thất Sát Bội", "Ma Thị Liệt Diệm Quán Miện", "Ma Thị Lệ Ma Phệ Tâm Liên", "Ma Thị Nghiệp Hỏa U Minh Giới", "Ma Thị Sơn Hải Phi Hồng Lý", "Minh ảo Hủ Cốt Hộ Uyển", "Minh ảo Song Hoàn Xà Hài", "Minh ảo Tà Sát Độc Nhận", "Minh ảo U Độc ám Y", "Minh ảo Độc Yết Chỉ Hoàn", "Mộng Long Chính Hồng Tăng Mão", "Mộng Long Huyền Ti Phát Đái", "Mộng Long Kim Ti Chính Hồng Cà Sa", "Mộng Long Phật Pháp Huyền Bội", "Mộng Long Đạt Ma Tăng Hài", "Ngự Long Chiến Thần Phi Quải Giáp", "Ngự Long Lượng Ngân Bảo Đao", "Ngự Long Thiên Môn Thúc Yêu Hoàn", "Ngự Long Tuyệt Mệnh Chỉ Hoàn", "Ngự Long Tấn Phong Hộ Uyển", "Phục Ma Huyền Hoàng Cà Sa", "Phục Ma Phật Tâm Nhuyễn Khấu", "Phục Ma Phổ Độ Tăng Hài", "Phục Ma Tử Kim Côn", "Phục Ma Ô Kim Nhuyễn Điều", "Sâm Hoang Huyền Thiết Tương Ngọc Bội", "Sâm Hoang Hồn Giảo Yêu Thúc", "Sâm Hoang Kim Tiền Liên Hoàn Giáp", "Sâm Hoang Phi Tinh Đoạt Hồn", "Sâm Hoang Tinh Vẫn Phi Lý", "Sương Tinh Ngạo Sương Đạo Bào", "Sương Tinh Phong Bạo Chỉ Hoàn", "Sương Tinh Thanh Phong Lũ Đái", "Sương Tinh Thiên Niên Hàn Thiết", "Sương Tinh Thiên Tinh Băng Tinh Thủ", "Thiên Quang Hoa Vũ Mạn Thiên", "Thiên Quang Song Bạo Hàn Thiết Trạc", "Thiên Quang Sâm La Thúc Đái", "Thiên Quang Thúc Thiên Phược Địa Hoàn", "Thiên Quang Định Tâm Ngưng Thần Phù", "Tê Hoàng Băng Tung Cẩm Uyển", "Tê Hoàng Phong Tuyết Bạch Vân Thúc Đái", "Tê Hoàng Phụng Nghi Đao", "Tê Hoàng Thúy Ngọc Chỉ Hoàn", "Tê Hoàng Tuệ Tâm Khinh Sa Y", "Tứ Không Giáng Ma Giới Đao", "Tứ Không Giới Luật Pháp Giới", "Tứ Không Hộ pháp Yêu Đái", "Tứ Không Nhuyễn Bì Hộ Uyển", "Tứ Không Tử Kim Cà Sa", "U Lung Kim Xà Phát Đái", "U Lung Mặc Thù Nhuyễn Lý", "U Lung Ngân Thềm Hộ Uyển", "U Lung Thanh Ngô Triền Yêu", "U Lung Xích Yết Mật Trang", "Vô Gian Bạch Ngọc Bàn Chỉ", "Vô Gian Cầm Vận Hộ Uyển", "Vô Gian Phất Vân Ti Đái", "Vô Gian Thanh Phong Truy Y", "Vô Gian ỷ Thiên Kiếm", "Vô Ma Băng Tinh Chỉ Hoàn", "Vô Ma Hồng Truy Nhuyễn Tháp Hài", "Vô Ma Ma Ni Quán", "Vô Ma Tẩy Tượng Ngọc Khấu", "Vô Ma Tử Khâm Cà Sa", "Vô Trần Ngọc Nữ Tố Tâm Quán", "Vô Trần Phật Quang Chỉ Hoàn", "Vô Trần Phật Tâm Từ Hữu Yêu Phối", "Vô Trần Thanh Tâm Hướng Thiện Châu", "Vô Trần Từ Bi Ngọc Ban Chỉ", "Vụ ảo Bắc Minh Đạo Quán", "Vụ ảo Ki Bán Phù Chú", "Vụ ảo Thanh ảnh Huyền Ngọc Bội", "Vụ ảo Thúc Tâm Chỉ Hoàn", "Vụ ảo Tung Phong Tuyết ảnh Ngoa", "Địa Phách Hắc Diệm Xung Thiên Liên", "Địa Phách Khấu Tâm Trạc", "Địa Phách Ngũ Hành Liên Hoàn Quán", "Địa Phách Tích Lịch Lôi Hỏa Giới", "Địa Phách Địa Hành Thiên Lý Ngoa", "Địch Khái Cẩu Tích Bì Hộ Uyển", "Địch Khái Cửu Đại Cái Y", "Địch Khái Lục Ngọc Trượng", "Địch Khái Thảo Gian Thạch Giới", "Địch Khái Triền Mãng Yêu Đái", "Đồng Cừu Giáng Long Cái Y", "Đồng Cừu Kháng Long Hộ Uyển", "Đồng Cừu Kiến Long Ban Chỉ", "Đồng Cừu Phi Long Đầu Hoàn", "Đồng Cừu Tiềm Long Yêu Đái"].map(norm));   // Hoàng Kim môn phái cấp 80–99
const baseName = n => norm(n).replace(/\s*\+\d+$/, '').replace(/\s*\[[^\]]*\]\s*/g, ' ').trim();

async function closeAll() {
  if ($('#h5sl')) { $('#h5slX') && $('#h5slX').click(); await sleep(200); }
  for (let i = 0; i < 3 && modalOpen(); i++) { const b = $('#offOk') || $('#mClose') || $('#modal .x') || $('#askBox [data-a="0"]'); if (!b) break; b.click(); await sleep(400); }
  if (document.body.classList.contains('u20win') || vis($('#u20wx'))) { const x = $('#u20wx'); if (x && vis(x)) { x.click(); await sleep(300); } }
}
// mở 1 bảng: giao diện mới .vn-n21[data-n] (nv · dc · kn · doi · ht), cũ #u20menu .u20mi[data-u]
const NEW = { char: 'nv', inv: 'dc', skill: 'kn', team: 'doi', more: 'ht' };
async function openU(u, ready) {
  if (ready && ready()) return true;
  await closeAll();
  for (const s of [`.vn-n21[data-n="${NEW[u]}"]`, `#u20menu .u20mi[data-u="${u}"]`, `[data-n="${NEW[u]}"]`, `[data-u="${u}"]`]) { const b = $(s); if (b && vis(b)) { b.click(); if (!ready || await waitFor(ready, 4000)) return true; } }
  return !!(ready && ready());
}
const bagCell = u => $(`#u2bagw .it[data-uid="${u}"]`) || $(`#t-inv .it[data-uid="${u}"]`) || $(`.it[data-uid="${u}"]`);
const bagOpen = () => vis($('#u2bagw')) || vis($('#t-inv')) || vis($('#bBest'));
async function unlock(u) {
  const it = invOf().find(x => x && x.uid === u); if (!it || !it.lock) return '';
  if (!await openU('inv', bagOpen)) return 'không mở được Hành trang';
  const el = bagCell(u); if (!el) return 'không thấy món trong Hành trang';
  el.click(); const b = await waitFor(() => $('#bLock'), 3000); if (!b) { await closeAll(); return 'không thấy nút Khóa / Mở khóa'; }
  if (/Mở khóa/.test(b.textContent)) b.click();
  const ok = await waitFor(() => { const x = invOf().find(v => v && v.uid === u); return x && !x.lock; }, 6000); await closeAll();
  return ok ? '' : 'chưa mở khóa được';
}
async function wearBest() { if (!await openU('inv', () => vis($('#bBest')))) return false; $('#bBest').click(); await sleep(2500); await closeAll(); return true; }

// ================= TỔ ĐỘI (tối đa 8, các acc cùng nhóm / cùng tab) =================
// [1.8.2] sửa: trưởng tổ cố định = ô đầu nhóm (bảng điều khiển gửi a.leader, chưa biết tên thì chờ, không tự nhận làm trưởng);
// ô chưa biết đủ tên cả nhóm thì KHÔNG bấm Từ chối (trước đây từ chối nhầm lời mời của trưởng tổ khi tên trưởng tổ chưa kịp đọc);
// mọi ô bỏ tick "Tự động từ chối tổ đội" (tick này làm game tự từ chối lời mời); trưởng tổ mời hết người còn thiếu trong 1 lượt.
let tcDone = false;
async function boTuChoi() {
  if (tcDone) return '';
  const cur = $('#xwPtTc'); if (cur && !cur.checked) { tcDone = true; return ''; }
  if (!await openU('team', () => $('#xwPtTc'))) return '';
  const tc = $('#xwPtTc'); let m = '';
  if (tc && tc.checked) { tc.click(); await sleep(400); if (!tc.checked) m = 'bỏ tick "Tự động từ chối tổ đội"'; }
  if (tc && !tc.checked) tcDone = true;
  const x = $('#xwPt [data-b="x"]'); if (x && vis(x)) x.click(); else await closeAll();
  return m;
}
async function toDoi(a) {
  const me = S(), my = norm(me.name), team = (a.team || []).map(norm).filter(Boolean), lead = norm(a.leader);
  if (!me.name) return { ok: false, why: 'chưa đọc được tên nhân vật' };
  const notes = []; try { const m = await boTuChoi(); if (m) notes.push(m); } catch {}
  const PT = () => G('PT') || {}, inP = () => !!PT().pid, out = (o) => ({ ...o, inParty: inP(), n: (PT().mem || []).length, msg: [o.msg, ...notes].filter(Boolean).join(' · ') || undefined });
  // 1) lời mời đang chờ: đồng ý trưởng tổ / người cùng nhóm; chỉ từ chối khi đã biết đủ tên cả nhóm (a.full)
  const quyet = t => { t = norm(t); if (inP()) return 'n'; if ((lead && lead !== my && t.includes(lead)) || team.some(n => n !== my && t.includes(n))) return 'y'; return a.full && team.length >= 2 ? 'n' : ''; };
  const box = $('#ptInv');
  if (box && vis(box)) { const q = quyet(box.textContent); if (q) { const b = q === 'y' ? $('#ptY') : $('#ptN'); if (b) b.click(); await sleep(1500); return out({ ok: true, msg: 'lời mời tổ đội → ' + (q === 'y' ? 'đồng ý' : 'từ chối') }); } return out({ ok: true, skip: 'có lời mời nhưng chưa biết đủ tên nhóm — chờ' }); }
  let mw = $('#xwPtMoi');
  if (!mw && $('#vnMoiIc') && vis($('#vnMoiIc'))) { $('#vnMoiIc').click(); mw = await waitFor(() => $('#xwPtMoi'), 3000); }
  if (mw) { const q = quyet((mw.querySelector('.xm') || mw).textContent); const b = q && mw.querySelector(`[data-b="${q}"]`); if (b) { b.click(); await sleep(1500); return out({ ok: true, msg: 'lời mời tổ đội → ' + (q === 'y' ? 'đồng ý' : 'từ chối') }); } if (!q) { const x = mw.querySelector('.xwx, [data-b="x"]'); if (x) x.click(); } }
  if (team.length < 2) return out({ ok: true, skip: 'nhóm chỉ có 1 nhân vật' });
  const P = PT(), mem = new Set((P.mem || P.members || []).map(m => norm(typeof m === 'string' ? m : (m && (m.name || m.n || m.ten)))));
  // [1.8.5] trưởng tổ = ô 1 (bảng điều khiển gửi tên) — xác định theo TÊN, không dựa PT.me.leader (game thật có thể không có trường này → trước đây trưởng tổ mời 1 người là thôi)
  if (!lead || lead !== my) return out({ ok: true, skip: inP() ? `đã trong tổ (${mem.size || '?'} người)` : lead ? `chờ trưởng tổ ${a.leader} mời` : 'chờ biết tên trưởng tổ (ô 1)' });
  // 2) trưởng tổ mời hết người còn thiếu (tối đa 8 người / tổ)
  const miss = (a.team || []).filter(n => norm(n) !== my && !mem.has(norm(n)));
  if (!miss.length) return out({ ok: true, skip: `tổ đủ ${mem.size} người` });
  if ((P.mem || []).length >= 8 || P.closed) return out({ ok: true, skip: 'tổ đã đầy / đóng' });
  if (modalOpen()) await closeAll();
  if (!await openU('team', () => $('#xwPtQ'))) return out({ ok: false, why: 'không mở được bảng Tổ đội' });
  const tc = $('#xwPtTc'); if (tc && tc.checked) { tc.click(); await sleep(300); }
  const moiDuoc = [], khoa = [];
  for (const who of miss.slice(0, Math.max(0, 8 - Math.max(1, mem.size)))) {
    const inp = $('#xwPtQ'), moi = $('#xwPt [data-b="moi"]') || $('[data-b="moi"]');
    if (!inp || !moi) { if (!moiDuoc.length) { await closeAll(); return out({ ok: false, why: 'bảng Tổ đội không có ô mời' }); } break; }
    setVal(inp, who); await sleep(400);
    if (moi.disabled) { khoa.push(who); continue; }
    moi.click(); moiDuoc.push(who); await sleep(900);
  }
  const x = $('#xwPt [data-b="x"]'); if (x && vis(x)) x.click(); else await closeAll();
  return out({ ok: true, msg: (moiDuoc.length ? `mời ${moiDuoc.join(', ')} vào tổ` : '') + (khoa.length ? `${moiDuoc.length ? ' · ' : ''}chưa mời được ${khoa.join(', ')} (nút Mời khóa)` : '') });
}

// ================= THƯ: nhận hết + mặc đồ tốt nhất =================
async function mailOpen() {
  if (modalOpen() && !$('#netTabs')) await closeAll();
  if (!(modalOpen() && $('#netTabs'))) { const b = $('#u20mail'); if (!b) throw new Error('không thấy nút Thư'); b.click(); if (!await waitFor(() => modalOpen() && $('#netTabs'), 8000)) throw new Error('không mở được bảng Giang hồ online'); }
  const t = $('#netTabs [data-nt="mail"]'); if (t && !t.classList.contains('on')) t.click();
  if (!await waitFor(() => $('#netTabs [data-nt="mail"].on') && $('#netBody .ml-box'), 10000)) throw new Error('không tải được tab Thư');
  const err = $('#netBody .reqbad'); if (err) throw new Error(err.textContent.trim().slice(0, 100));
}
async function nhanThu(a) {
  const k0 = wallet().knb, inv0 = new Set(invOf().map(x => x && x.uid)); let n = 0, why = '';
  await mailOpen();
  const all = $('#nmAll');
  if (all && !all.disabled) { const t0 = toastTxt(); all.click(); await waitFor(() => !$('#nmAll') || (toastTxt() !== t0 && /Đã nhận|đầy|không/i.test(toastTxt())), 30000); await sleep(800); const m = /Đã nhận (\d+) thư/.exec(toastTxt()); if (m) n = +m[1]; if (/đầy/i.test(toastTxt())) why = 'túi đầy'; }
  for (let i = 0; i < 40 && !why; i++) {   // thư lẻ còn lại (có đồ đính kèm)
    await mailOpen(); const b = $$('[data-take]').find(x => !x.disabled); if (!b) break;
    if (invFree() <= 0) { why = 'túi đầy — để thư lại'; break; }
    b.click(); await sleep(1500); n++;
  }
  await closeAll();
  const moi = invOf().filter(x => x && !inv0.has(x.uid));
  let mac = 0;
  if (a.mac !== false && (moi.length || a.macLuon)) { const eq0 = new Set(Object.values(S().eq || {}).filter(Boolean).map(v => v.uid)); if (await wearBest()) mac = Object.values(S().eq || {}).filter(v => v && !eq0.has(v.uid)).length; }
  return { ok: true, n, moi: moi.length, mac, knb: Math.max(0, wallet().knb - k0), msg: `nhận ${n} thư${moi.length ? `, ${moi.length} món mới` : ''}${mac ? `, mặc thêm ${mac} món tốt hơn` : ''}${wallet().knb > k0 ? `, +${wallet().knb - k0} KNB` : ''}${why ? ' · ' + why : ''}` };
}

// ================= GỬI VỀ ACC CHÍNH (KNB · đồ phổ · HKMP · Bạch Kim · từ khóa) =================
const tradeList = () => { try { const t = G('KTC_TRADE'); return Array.isArray(t) ? t : null; } catch { return null; } };
const whyNot = (it, trade) => it.mn ? 'món khóa vĩnh viễn — game không cho gửi thư' : (it.ktc && trade && !trade.includes(it.ktc.k)) ? 'vật phẩm Kỳ Trân Các không gửi thư được' : '';
function loaiMon(it, a) {
  const n = baseName(it.n);
  if (a.pho && PHO.has(n)) return 'đồ phổ';
  if (a.hkmp && HKMP.has(n)) return 'HKMP';
  if (a.bk && (/bạch kim/i.test(it.n || '') || it.bk || it.bachKim || it.plat)) return 'Bạch Kim';
  for (const w of a.them || []) if (w && plain(it.n).includes(plain(w))) return 'từ khóa "' + w + '"';
  return '';
}
async function mailItems(to, uids, knb) {
  const out = { sent: [], skip: [], why: '', knb: 0 }; knb = Math.max(0, knb | 0);
  for (const u of uids) { const w = await unlock(u); if (w) out.skip.push({ uid: u, why: '🔒 ' + w }); }
  const pick = uids.filter(u => !out.skip.some(x => x.uid === u) && inInv(u)); if (!pick.length && !knb) return out;
  await mailOpen();
  const toEl = await waitFor(() => $('#nmTo'), 5000); if (!toEl) { out.why = 'Hộp thư không có ô Gửi cho (nhân vật chưa vào phái?)'; await closeAll(); return out; }
  setVal(toEl, to);
  const gd = $('#nmGdOn'); if (gd && gd.checked) { gd.click(); await sleep(250); } if (gd && gd.checked) { out.why = 'không bỏ được ô Thư giao dịch'; await closeAll(); return out; }
  const gEl = $('#nmGold'); if (gEl && gEl.value) setVal(gEl, '');
  if (knb) { if (!gEl || !/KNB/.test(($('#nmGoldL') && $('#nmGoldL').textContent) || '')) { out.why = 'ô số lượng không phải KNB'; await closeAll(); return out; } setVal(gEl, String(knb)); }
  for (const c of $$('#nmInv .it.ep-on[data-uid]')) if (!pick.includes(+c.dataset.uid) && !pick.includes(c.dataset.uid)) { c.click(); await sleep(80); }
  const chosen = [];
  for (const u of pick) { const el = $(`#nmInv [data-uid="${u}"]`); if (!el) { out.skip.push({ uid: u, why: 'không hiện trong ô chọn thư' }); continue; } if (!el.classList.contains('ep-on')) { el.click(); await sleep(150); } if ($(`#nmInv [data-uid="${u}"]`).classList.contains('ep-on')) chosen.push(u); else out.skip.push({ uid: u, why: 'game không cho chọn (' + toastTxt().slice(0, 40) + ')' }); }
  if (!chosen.length && !knb) { await closeAll(); return out; }
  const k0 = wallet().knb; $('#nmSend') && $('#nmSend').click();
  const box = await waitFor(() => $('#askBox'), 5000);
  if (box) { if (!norm(box.textContent).includes(norm(to))) { const c = box.querySelector('[data-a="0"]'); if (c) c.click(); out.why = 'hộp xác nhận không đúng người nhận — đã Hủy'; await closeAll(); return out; } const y = box.querySelector('[data-a="1"]'); if (y) y.click(); }
  await waitFor(() => chosen.every(u => !inInv(u)) && (!knb || wallet().knb <= k0 - knb), 15000);
  for (const u of chosen) if (!inInv(u)) out.sent.push(u);
  if (knb) out.knb = Math.min(knb, Math.max(0, k0 - wallet().knb));
  if ((!out.sent.length && !out.knb) || (knb && !out.knb)) out.why = 'gửi thư không thành công' + (toastTxt() ? ': ' + toastTxt().slice(0, 70) : '') + ' (giới hạn thư / ngày?)';
  await closeAll(); return out;
}
async function guiChinh(a) {
  const to = String(a.to || '').trim(); if (!to) return { ok: false, why: 'chưa đặt tên nhân vật acc chính' };
  const me = S(); if (!me.name) return { ok: false, why: 'chưa đọc được nhân vật' };
  if (norm(me.name) === norm(to)) return { ok: true, skip: 'đây là acc chính' };
  const trade = tradeList(), sent = [], skip = [], loai = {}; let knbSent = 0, why = '';
  const nameOf = u => { const it = invOf().find(x => x && x.uid === u); return it ? it.n + (it.enh ? ' +' + it.enh : '') : String(u); };
  const want = invOf().filter(it => it && it.uid != null && loaiMon(it, a)).filter(it => { const w = whyNot(it, trade); if (w) { skip.push(`${it.n}: ${w}`); return false; } return true; });
  for (const it of want) loai[it.uid] = loaiMon(it, a);
  let knb = a.knb ? Math.max(0, wallet().knb - Math.max(0, a.giu | 0)) : 0;
  for (let i = 0; i < 6 && (want.some(it => inInv(it.uid) && !sent.includes(it.n)) || knb > 0); i++) {
    const part = want.filter(it => inInv(it.uid)).slice(0, 10).map(it => it.uid);
    if (!part.length && !knb) break;
    const names = Object.fromEntries(part.map(u => [u, nameOf(u)]));
    const m = await mailItems(to, part, knb);
    for (const u of m.sent) sent.push(names[u]);
    for (const x of m.skip) skip.push(`${names[x.uid] || x.uid}: ${x.why}`);
    if (m.knb) { knbSent += m.knb; knb = 0; }
    if (m.why) { why = m.why; break; }
    if (!m.sent.length && !m.knb) break;
    await sleep(1500);
  }
  const msg = (sent.length ? `gửi ${sent.length} món (${sent.slice(0, 6).join(', ')}${sent.length > 6 ? '…' : ''})` : 'không có món cần gửi') + (knbSent ? `, ${knbSent} KNB` : '') + ` → ${to}` + (skip.length ? ` · bỏ ${skip.length} món: ${skip.slice(0, 3).join('; ')}` : '');
  return why ? { ok: false, why: why + ' · ' + msg, sent, knb: knbSent } : { ok: true, msg, sent, knb: knbSent };
}

// ================= GIÁNG SINH (Phần thưởng › Giáng Sinh) =================
const GS_LV = 30;
async function openGs() {
  const has = () => $('#mBody [data-gs]') && $('#giftTabs [data-g="gs"].on');
  if (has()) return true;
  await closeAll(); const b = $('#giftBtn') || $('#u20gift'); if (!b) return false; b.click();
  if (!await waitFor(() => $('#giftTabs'), 5000)) return false;
  const t = $('#giftTabs [data-g="gs"]'); if (!t) return false; if (!t.classList.contains('on')) t.click();
  return !!(await waitFor(has, 5000));
}
const gsRowEl = k => { const b = $(`#mBody [data-gs="${k}"]`); return b && b.closest('.qrow'); };
const gsB = k => { const r = gsRowEl(k), b = r && r.querySelector('span b'); return b ? (+(b.textContent || '').replace(/\D/g, '') || 0) : null; };
const gsBtn = k => { const b = $(`#mBody [data-gs="${k}"]`); return b && !b.disabled ? b : null; };
async function confirmAsk(ms) { const a = await waitFor(() => $('#askBox [data-a="1"]'), ms || 1200); if (a) a.click(); }
async function gsClick(k, until, ms) {
  if (!await openGs()) return false; const b = gsBtn(k); if (!b) return false; b.click();
  if (!until) { await sleep(350); return true; }
  if (await waitFor(() => $('#mBody [data-gs]') && until(), ms || 8000)) return true;
  if (!$('#mBody [data-gs]') && await openGs()) return !!until();
  return false;
}
// mỗi ngày: ghép + tặng 40 Người Tuyết Khăn Xanh (mua Khăn Choàng Xanh bằng lượng, giữ lại `keep` lượng) → nhận mốc điểm → Hộp Quà Ông Già Noel
async function gsXanh(keep) {
  if (!await openGs()) return { ok: false, why: 'không mở được bảng Phần thưởng › Giáng Sinh' };
  const B = k => $(`#mBody [data-gs="${k}"]`), en = k => { const b = B(k); return b && !b.disabled ? b : null; };
  const rowN = k => gsB(k) || 0;
  const chip = re => { for (const c of $$('#mBody .chip2')) if (re.test(c.textContent || '')) { const b = c.querySelector('b'); return b ? +(b.textContent || '').replace(/\D/g, '') || 0 : 0; } return 0; };
  const CAP = 40, dn = () => { const m = /hôm nay\s*(\d+)/i.exec((gsRowEl('du:bo:1') || {}).textContent || ''); return m ? +m[1] : ((((G('GS') || {}).me) || {}).bo_dn | 0); };
  const cnt = () => ({ t: rowN('du:thiep:1'), bo: rowN('du:bo:1'), gg: rowN('gg:sl'), cr: chip(/Cà Rốt/), ct: chip(/Cành Thông/), non: chip(/Nón/), hoa: chip(/Hoa Tuyết/) });
  const parts = []; let need = Math.max(0, CAP - dn());
  if (need && B('du:bo:1')) {
    let c = cnt(); const craft = Math.max(0, need - c.bo);
    let x = craft; for (; x > 0; x--) { const nt = Math.max(0, x - c.t); if (nt <= Math.min(c.cr, c.ct, c.non) && 2 * nt + 3 * x <= c.hoa) break; }
    if (x > 0) {
      const buy = Math.max(0, x - c.gg), can = Math.max(0, Math.floor(((+S().gold || 0) - keep) / 1e5)), nb = Math.min(buy, can);
      if (nb > 0) { const inp = $('#mBody .gsSl[data-k="gg"]'), b = en('gg:sl'); if (inp && b) { setVal(inp, String(nb)); const g0 = c.gg; b.click(); await confirmAsk(); if (await waitFor(() => rowN('gg:sl') > g0, 8000)) parts.push(`mua ${rowN('gg:sl') - g0} Khăn Choàng Xanh`); } }
      else if (buy > 0) parts.push(`thiếu lượng mua Khăn Choàng Xanh (giữ ${Math.round(keep / 1e4)} vạn)`);
      c = cnt(); x = Math.min(x, c.gg);
      let k = 0; for (let i = 0; i < Math.max(0, x - c.t); i++) { const b = en('gh:thiep:1'); if (!b) break; const t0 = rowN('du:thiep:1'); b.click(); if (!await waitFor(() => rowN('du:thiep:1') > t0, 5000)) break; k++; }
      if (k) parts.push(`ghép ${k} Người Tuyết`);
      k = 0; for (let i = 0; i < x; i++) { const b = en('gh:bo:1'); if (!b) break; const b0 = rowN('du:bo:1'); b.click(); if (!await waitFor(() => rowN('du:bo:1') > b0, 5000)) break; k++; }
      if (k) parts.push(`ghép ${k} Khăn Xanh`);
    }
    need = Math.max(0, CAP - dn()); let k = 0;
    for (let i = 0; i < need; i++) { const b = en('du:bo:1'); if (!b) break; const d0 = dn(), b0 = rowN('du:bo:1'); b.click(); if (!await waitFor(() => dn() > d0 || rowN('du:bo:1') < b0, 6000)) break; k++; }
    if (k) parts.push(`tặng ${k} Khăn Xanh (hôm nay ${dn()}/${CAP})`);
  }
  return { ok: true, dn: dn(), parts };
}
// Khăn Đỏ (tùy chọn, tốn KNB): mua Khăn Choàng Đỏ (≤ giaMax KNB/cái) → ghép Người Tuyết → ghép Khăn Đỏ → tặng
async function gsDo(n, giaMax) {
  const parts = [];
  if (!await openGs()) return { ok: false, why: 'không mở được bảng Giáng Sinh' };
  const lmRow = gsRowEl('lm:sl'), sm = lmRow && lmRow.querySelector('small'), small = sm ? sm.textContent : '';
  const gm = /^\s*(\d+)\s*KNB\s*\/\s*cái/i.exec(small); const gia = gm ? +gm[1] : null;
  if (gia == null) return { ok: true, parts: ['không đọc được giá Khăn Choàng Đỏ — bỏ Khăn Đỏ'] };
  if (gia > giaMax) return { ok: true, parts: [`giá Khăn Choàng Đỏ ${gia} KNB > trần ${giaMax} — bỏ Khăn Đỏ`] };
  const cnt = () => ({ lm: gsB('lm:sl') | 0, nt: gsB('du:thiep:1') | 0, lang: gsB('du:lang:1') | 0 });
  let c = cnt(); const want = Math.max(0, n | 0);
  const buy = Math.max(0, want - c.lang - c.lm), w = wallet();
  if (buy) {
    if (w.knb + w.knbk < buy * gia) return { ok: true, parts: [`thiếu KNB mua ${buy} Khăn Choàng Đỏ (cần ${buy * gia})`] };
    const inp = $('#mBody .gsSl[data-k="lm"]'); if (!inp) return { ok: true, parts: ['không thấy ô số lượng Khăn Choàng Đỏ'] };
    setVal(inp, String(buy)); await sleep(200); const lm0 = c.lm;
    if (!await gsClick('lm:sl', () => (cnt().lm) >= lm0 + buy, 20000)) return { ok: true, parts: ['mua Khăn Choàng Đỏ chưa xong: ' + toastTxt().slice(0, 60)] };
    parts.push(`mua ${buy} Khăn Choàng Đỏ (${buy * gia} KNB)`); c = cnt();
  }
  for (let i = 0; i < 300 && c.nt + c.lang < want; i++) { const n0 = c.nt; if (!await gsClick('gh:thiep:1', () => cnt().nt > n0, 4000)) break; c = cnt(); }
  for (let i = 0; i < 300 && c.lang < want; i++) { const n0 = c.lang; if (!await gsClick('gh:lang:1', () => cnt().lang > n0, 4000)) break; c = cnt(); }
  if (c.lang > 0) { const t = c.lang; if (await gsClick('du:lang:1000', () => cnt().lang === 0, 30000)) parts.push(`tặng ${t} Khăn Đỏ`); }
  if (c.lang < want) parts.push(`chỉ ghép được ${c.lang}/${want} Khăn Đỏ (thiếu nguyên liệu)`);
  return { ok: true, parts };
}
async function giangSinh(a) {
  const me = S(), GS = G('GS') || {};
  if ((me.lvl | 0) < GS_LV) return { ok: true, skip: `cấp ${me.lvl | 0} < ${GS_LV}` };
  if (G('GS') && !GS.bat && !GS.on) return { ok: true, skip: 'sự kiện Giáng Sinh chưa mở / đã hết' };
  const parts = [];
  try {
    if (a.do && (a.n | 0) > 0) { const d = await gsDo(a.n, a.giaMax | 0 || 100); parts.push(...(d.parts || [])); if (!d.ok) return { ok: false, why: d.why }; }
    if (a.xanh !== false) { const x = await gsXanh(Math.max(0, +a.keep || 0)); if (!x.ok) return { ok: false, why: x.why }; parts.push(...x.parts); }
    let m = 0; for (let i = 0; i < 6; i++) { if (!await openGs()) break; const b = $$('#mBody [data-gs^="moc:"]').find(x => !x.disabled); if (!b) break; b.click(); await confirmAsk(); await sleep(1500); m++; }
    if (m) parts.push(`nhận ${m} mốc điểm`);
    if (a.hop !== false && gsBtn('hop')) { gsBtn('hop').click(); await confirmAsk(); await sleep(1500); parts.push('nhận Hộp Quà Ông Già Noel'); }
  } finally { await closeAll(); }
  return { ok: true, msg: parts.length ? parts.join(', ') : 'không có gì để đổi hôm nay' };
}

const CMDS = { toDoi: async a => ({ ...(await toDoi(a)), ten: S().name || '' }), tenNv: async () => ({ ok: !!S().name, ten: S().name || '' }), nhanThu, guiChinh, giangSinh };
ipcRenderer.on('vll:cmd', async (_e, rid, cmd, arg) => {
  if (!CMDS[cmd]) return;
  let r; try { r = await CMDS[cmd](arg || {}); } catch (e) { r = { ok: false, why: String(e && e.message || e).slice(0, 160) }; try { await closeAll(); } catch {} }
  ipcRenderer.send('vll:reply', rid, r);
});
