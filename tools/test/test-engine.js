// Kiểm bộ điều phối xoay nhóm với ô game giả (phản hồi như vll-game.js).
'use strict';
const path = require('path');
const { createEngine, vnDay } = require(path.resolve(__dirname, '../../app/src/main/assets/ui/engine.js'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const mem = () => { const m = {}; return { getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, m }; };
let clock = Date.parse('2026-11-27T03:00:00Z');
const timers = new Set();
const fSet = (f, ms) => { const t = { at: clock + ms, f }; timers.add(t); return t; }, fClr = t => timers.delete(t);
const fire = () => { for (const t of [...timers].sort((a, b) => a.at - b.at)) if (t.at <= clock) { timers.delete(t); t.f(); } };
const sleep = ms => { clock += ms; fire(); return new Promise(r => setImmediate(r)); };   // bài kiểm thử đẩy đồng hồ
const eSleep = ms => new Promise(r => fSet(r, ms));                                     // bộ điều phối chờ theo hẹn giờ
function fakeHost(behave) {
  const H = { opened: [], closed: [], sent: [], live: {}, maxOpen: 0, eng: null };
  const reply = (i, m) => setImmediate(() => H.eng.onGame(i, m));
  function boot(i, c) {
    H.live[i] = c; H.maxOpen = Math.max(H.maxOpen, Object.keys(H.live).length);
    const b = behave(c.user) || {};
    if (c.android.dangKy) { reply(i, ['vll:event', b.regFail ? { type: 'reg', ok: false, why: b.regWhy || 'không thấy nút Đăng Ký', soi: { why: 'x', items: [] } } : { type: 'reg', ok: true }]); return; }
    if (b.noLogin) { reply(i, ['bot:phase', 'login']); return; }
    if (c.android.taoNv && b.charFail) { reply(i, ['vll:event', { type: 'char', ok: false, why: 'không thấy nút chọn hệ Hỏa' }]); return; }
    reply(i, ['bot:phase', 'ingame']);
  }
  Object.assign(H, {
    open: (i, c) => { H.opened.push([i, c.user, JSON.parse(JSON.stringify(c))]); boot(i, c); },
    reload: (i, c) => { H.opened.push([i, c.user + '(tải lại)', JSON.parse(JSON.stringify(c))]); boot(i, c); },
    close: i => { if (H.live[i]) H.closed.push(H.live[i].user); delete H.live[i]; },
    dec: s => s === 'ENC' ? 'abc123' : '',
    send: (i, ch, args) => { const c = H.live[i]; if (!c) return; H.sent.push([c.user, ch, args]); const b = behave(c.user) || {};
      if (ch === 'lab:sched:cmd') { const [rid, cmd] = args; reply(i, ['lab:sched:reply', rid, cmd === 'daily' ? { ok: true, got: ['điểm danh'], knbDone: true } : { ok: true }]); }
      if (ch === 'vll:cmd' && args[1] === 'doiKnb') { H.knb = H.knb || []; H.knb.push([c.user, args[2]]); const fresh = !args[2].theAt; reply(i, ['vll:reply', args[0], { ok: true, bought: 1000, total: 1000, theBought: fresh, knbLoai: 'KNB thường', the: { ok: true, how: fresh ? 'đã mua' : 'mua chưa tới 23 giờ trước' } }]); }
      if (ch === 'vll:cmd' && ['nhanThu', 'giangSinh', 'guiChinh', 'toDoi'].includes(args[1])) { H.moi = H.moi || []; H.moi.push([c.user, args[1], args[2]]); reply(i, ['vll:reply', args[0], args[1] === 'toDoi' ? { ok: true, ten: 'NV_' + c.user, msg: args[2].leader === 'NV_' + c.user ? 'mời' : '' } : { ok: true, msg: args[1] + ' xong' }]); }
      if (ch === 'vll:cmd' && args[1] === 'phatTrien') { H.pt = H.pt || []; H.pt.push([c.user, args[2]]); reply(i, ['vll:reply', args[0], { ok: true, lines: ['phái: đã vào Thiên Nhẫn', 'tiềm năng: cộng 5'], lvl: 12, fac: 'Thiên Nhẫn Giáo' }]); }
      if (ch === 'ui:cmd' && args[0] === 'delegate') reply(i, b.delegFail ? ['game:action-result', 'delegate', false, 'chưa lưu xong'] : ['game:delegated']);
      if (ch === 'ui:cmd' && args[0] === 'logout!') reply(i, ['game:action-result', 'logout', true, '']); }
  });
  return H;
}
(async () => {
  const st = mem(); const beh = {};
  const H = fakeHost(u => beh[u]);
  const TIMES = { tick: 60000 };
  const E = createEngine({ host: H, store: st, now: () => clock, sleep: eSleep, setTimeout: fSet, clearTimeout: fClr, times: TIMES }); H.eng = E;
  ok(E.state().cfg.nhom === 4 && E.state().cfg.phut === 30, 'mặc định: nhóm 4 acc, 30 phút');
  ok(E.addBulk('con', 1, 10, 'ENC', true) === 10 && E.state().accs.every(a => a.reg === 'can'), 'thêm nhanh con1…con10, đánh dấu chưa đăng ký');
  ok(E.addBulk('con', 5, 12, 'ENC', true) === 2, 'thêm trùng → chỉ thêm con11, con12');
  let err = ''; try { E.addBulk('1x', 1, 2, 'E'); } catch (e) { err = e.message; } ok(/tiền tố/.test(err), 'tiền tố sai → báo');
  E.setCfg({ nhom: 6, phut: 2 }); ok(E.state().cfg.nhom === 6, 'đổi nhóm 6 acc');
  E.setCfg({ nhom: 12, phut: 999 }); ok(E.state().cfg.nhom === 8 && E.state().cfg.phut === 180, 'kẹp nhóm ≤ 8, phút ≤ 180');
  E.setCfg({ nhom: 4, phut: 3 });
  beh.con3 = { regFail: true }; beh.con6 = { charFail: true }; beh.con7 = { delegFail: true }; beh.con9 = { noLogin: true };
  const t0 = clock; E.start();
  while (E.state().run.on) await sleep(1000);
  const S = E.state(), today = vnDay(clock);
  ok(H.maxOpen <= 4, `không bao giờ mở quá 4 ô cùng lúc (tối đa ${H.maxOpen})`);
  const first = H.opened.find(o => o[1] === 'con1')[2];
  ok(first.android.dangKy && !first.autoLogin && first.pass === 'abc123', 'acc mới: mở với Đăng ký nhanh, chưa tự đăng nhập, giải mã mật khẩu');
  const re = H.opened.find(o => o[1] === 'con1(tải lại)'); ok(re && re[2].autoLogin && !re[2].android.dangKy && re[2].android.taoNv && re[2].android.he === 'hoa' && re[2].android.sex === 'nu', 'đăng ký xong → tải lại ô để đăng nhập, bật tạo nhân vật hệ Hỏa Nữ');
  ok(S.accs.find(a => a.user === 'con1').reg === 'ok' && S.accs.find(a => a.user === 'con1').char === 'ok', 'con1: lưu đã đăng ký + đã có nhân vật');
  ok(H.sent.some(x => x[0] === 'con1' && x[1] === 'lab:sched:cmd' && x[2][1] === 'daily' && x[2][2].knbDone === true) && H.sent.some(x => x[0] === 'con1' && x[2][1] === 'hbAll'), 'vào game → nhận quà (không đổi KNB trong bước quà) + Hồng Bao');
  const k1 = (H.knb || []).find(x => x[0] === 'con1'); ok(k1 && k1[1].the === true && k1[1].theKhong === 'doi' && !k1[1].theAt, '[1.8.5] đổi KNB: bật Tự mua Thẻ GD trước, rồi luôn đổi KNB hằng ngày');
  ok(S.accs.find(a => a.user === 'con1').theAt > 0, 'mua thẻ → nhớ giờ mua của acc (không mua lại trong 23 giờ)');
  ok(H.sent.some(x => x[0] === 'con1' && x[1] === 'lab:auto:cfg' && x[2][0].qua.knb === true && x[2][0].daily === false), 'gửi cài đặt quà cho ô (lịch tự động của client tắt, điều phối lo)');
  const done = Object.keys(S.cyc.done).map(id => S.accs.find(a => a.id === id).user).sort();
  ok(JSON.stringify(done) === JSON.stringify(['con1', 'con10', 'con11', 'con12', 'con2', 'con4', 'con5', 'con8']), 'ủy thác xong 8 acc: ' + done.join(','));
  const pend = Object.fromEntries(Object.entries(S.cyc.pending).map(([id, m]) => [S.accs.find(a => a.id === id).user, m]));
  ok(/đăng ký/.test(pend.con3) && /tạo nhân vật/.test(pend.con6) && /ủy thác/.test(pend.con7) && /chưa vào game/.test(pend.con9), 'ghi lỗi từng acc: ' + JSON.stringify(pend).slice(0, 220));
  ok(S.soi.length === 1 && S.soi[0].user === 'con3', 'đăng ký lỗi → lưu bản Soi');
  const mins = (clock - t0) / 60e3; ok(mins >= 9 && mins < 30, `3 nhóm × 3 phút (+ chờ lỗi vào game 5 phút) ≈ ${mins.toFixed(1)} phút`);
  ok(H.closed.length >= 12 && !Object.keys(H.live).length, 'mọi ô đóng sau mỗi nhóm');
  // chạy lại cùng ngày: bỏ acc đã xong
  H.opened.length = 0; delete beh.con3; delete beh.con6; delete beh.con7; delete beh.con9; E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.opened.filter(o => !/tải lại/.test(o[1])).map(o => o[1]).sort().join() === 'con3,con6,con7,con9', 'chạy lại hôm nay: chỉ chạy 4 acc còn lỗi');
  E.resetToday(); H.knb = []; E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.knb.find(x => x[0] === 'con1')[1].theAt > 0, 'lần chạy sau: gửi giờ mua thẻ cũ → ô biết thẻ còn hạn');
  // dừng giữa chừng
  E.resetToday(); E.setCfg({ phut: 60 }); E.start(); for (let k = 0; k < 300; k++) await sleep(1000); E.stop(); while (E.state().run.on) await sleep(1000);
  ok(!Object.keys(H.live).length && E.state().logs.some(l => /đã dừng/.test(l)), 'Dừng: đóng hết ô, ghi "đã dừng"');
  ok(Object.keys(E.state().cyc.done).length === 0, 'dừng giữa chừng → không đánh dấu xong');
  // lặp lại
  E.setCfg({ phut: 1, lap: true }); H.opened.length = 0; E.start(); for (let k = 0; k < 480; k++) await sleep(1000); const opened = H.opened.length; E.stop(); while (E.state().run.on) await sleep(1000);
  ok(opened > 12, `"chạy lại từ đầu": hết danh sách quay lại nhóm đầu (${opened} lượt mở trong 8 phút)`);
  ok(st.m['vll.accs'] && st.m['vll.cfg'] && st.m['vll.cycle'], 'lưu acc / cài đặt / tiến độ');
  // ---- phát triển nhân vật ----
  E.setCfg({ ip: false, lap: false, phut: 5, nhom: 4, tnOn: true, knOn: true, knList: [{ ten: 'Vân Long Kích', max: 10 }] }); TIMES.ptGap = 120000; H.pt = []; E.resetToday(); E.start(); while (E.state().run.on) await sleep(1000);
  const p1 = H.pt.find(x => x[0] === 'con1');
  ok(p1 && p1[1].phai.on && p1[1].phai.ten === 'Thiên Nhẫn' && p1[1].phai.ds.length === 5 && p1[1].phai.ds.includes('Thiên Vương'), 'vào game → gửi lệnh vào phái: hệ Hỏa ưu tiên Thiên Nhẫn + phái đã chọn của 5 hệ');
  ok(p1[1].tn.on && p1[1].tn.rows[0].noi === 3 && p1[1].kn.list[0].ten === 'Vân Long Kích', 'gửi kèm bảng tiềm năng + danh sách kỹ năng');
  ok(H.pt.filter(x => x[0] === 'con1').length >= 2, `trong lúc chơi cứ ${TIMES.ptGap / 60000} phút cộng điểm lại (con1: ${H.pt.filter(x => x[0] === 'con1').length} lần)`);
  ok(E.state().accs.find(a => a.user === 'con1').lvl === 12 && E.state().logs.some(l => /con1: cấp 12 · phái: đã vào Thiên Nhẫn/.test(l)), 'lưu cấp + phái của acc, ghi nhật ký');
  E.setCfg({ phai: { ...E.state().cfg.phai, hoa: 'Cái Bang' } }); H.pt = []; E.resetToday(); E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.pt[0][1].phai.ten === 'Cái Bang', 'đổi phái hệ Hỏa sang Cái Bang → gửi Cái Bang');
  E.setCfg({ phaiOn: false, tnOn: false, knOn: false }); H.pt = []; E.resetToday(); E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.pt.length === 0, 'tắt cả 3 → không gửi lệnh phát triển');
  TIMES.ptGap = undefined;
  // ---- đổi IP theo nhóm (proxy) ----
  const P = E.parseProxies('1.1.1.1:8080\n2.2.2.2:3128:u2:p2\nu3:p3@px3.vn:8000\nsocks5://4.4.4.4:1080\nhttp://u5:p5@5.5.5.5:80\n# chú thích\nrác\n6.6.6.6:99999');
  ok(P.length === 7 && P[0].host === '1.1.1.1' && P[0].port === 8080 && P[1].user === 'u2' && P[1].pass === 'p2' && P[2].host === 'px3.vn' && P[2].user === 'u3' && P[3].scheme === 'socks5' && P[4].scheme === 'http' && P[4].user === 'u5' && P[5].bad && P[6].bad, 'đọc 5 kiểu proxy, báo dòng lỗi / cổng sai');
  E.stop(); while (E.state().run.on) await sleep(1000);
  const proxCalls = []; let order = [];
  H.dec = s => s.startsWith('ENC') ? 'abc123' : s.startsWith('PX:') ? s.slice(3) : '';
  H.proxy = p => { proxCalls.push(p && p.label); order.push('proxy:' + (p ? p.label : 'thật')); if (p && p.host === '9.9.9.9') return { ok: false, why: 'hết thời gian' }; return { ok: true, ip: p ? '103.0.0.' + p.host.split('.')[0] : '45.45.45.45' }; };
  const open0 = H.open; H.open = (i, c) => { order.push('open:' + c.user); open0(i, c); };
  E.resetToday(); E.setCfg({ ip: true, nhom: 3, phut: 1, lap: false, proxyEnc: 'PX:1.1.1.1:8080\n9.9.9.9:80\n3.3.3.3:80' });
  ok(E.state().cfg.nhom === 3, 'cho chọn nhóm 3 acc');
  E.start(); while (E.state().run.on) await sleep(1000);
  const opensAfter = k => { const i = order.indexOf(k); return i >= 0 ? order.slice(i + 1).find(x => x.startsWith('proxy:')) : null; };
  ok(order[0].startsWith('proxy:') && order[1].startsWith('open:'), 'đổi IP trước khi mở ô đầu tiên');
  const grp = order.filter(x => x.startsWith('open:') && !/tải lại/.test(x)).length;
  ok(proxCalls.filter(x => x && x !== '9.9.9.9:80').length === 4, `12 acc / 3 = 4 nhóm → 4 lần đổi IP thành công (${proxCalls.join(', ')})`);
  ok(proxCalls[0] === '1.1.1.1:8080' && proxCalls[1] === '9.9.9.9:80' && proxCalls[2] === '3.3.3.3:80', 'nhóm 2: proxy 2 lỗi → tự chuyển proxy 3');
  ok(proxCalls.filter(x => x === '9.9.9.9:80').length === 1, 'proxy lỗi không thử lại trong cùng lượt');
  ok(proxCalls[proxCalls.length - 1] === null, 'chạy xong → trả về IP thật');
  ok(E.state().logs.some(l => /bắt đầu chạy: proxy 1 \(1\.1\.1\.1:8080\) → IP 103\.0\.0\.1/.test(l)) && E.state().logs.some(l => /đủ 3 acc: proxy/.test(l)), 'nhật ký ghi IP từng lần đổi');
  // mọi proxy lỗi
  H.proxy = p => { proxCalls.push(p && p.label); return p ? { ok: false, why: 'chết' } : { ok: true, ip: '45.45.45.45' }; };
  E.resetToday(); E.setCfg({ ipHet: 'dung' }); H.opened.length = 0; E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.opened.length === 0 && E.state().logs.some(l => /mọi proxy đều lỗi → dừng/.test(l)), 'mọi proxy lỗi + "dừng chạy" → không mở ô nào');
  E.resetToday(); E.setCfg({ ipHet: 'that' }); H.opened.length = 0; E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.opened.length > 0 && E.state().logs.some(l => /chạy bằng IP thật/.test(l)), 'mọi proxy lỗi + "chạy bằng IP thật" → vẫn chạy');
  // ---- OpenVPN: đổi khi bắt đầu, mỗi N acc, gặp lỗi đổi + chạy lại ----
  const vpnCalls = [], vOrder = []; let vErr = {};
  H.vpn = v => { vpnCalls.push(v && v.name); vOrder.push('vpn:' + (v ? v.name : 'ngắt')); if (v && v.name === 'VN-chet') return { ok: false, why: 'AUTH_FAILED' }; return { ok: true, ip: v ? '10.8.0.' + v.name.slice(-1) : '45.45.45.45' }; };
  H.proxy = p => { throw new Error('không được gọi proxy khi dùng OpenVPN'); };
  const open1 = H.open; H.open = (i, c) => { vOrder.push('open:' + c.user); open1(i, c); };
  E.resetToday(); E.setCfg({ ip: true, ipMode: 'vpn', vpnList: [{ id: 'u1', name: 'VN-1', on: true }, { id: 'u2', name: 'VN-chet', on: true }, { id: 'u3', name: 'VN-3', on: true }, { id: 'u4', name: 'VN-4', on: false }], vpnN: 6, vpnStart: true, ipLoi: true, nhom: 3, ipHet: 'dung', phut: 1 });
  beh.con2 = { regFail: true };
  E.state().accs.forEach(a => E.setAcc(a.id, { reg: 'can' }));
  E.start(); while (E.state().run.on) await sleep(1000);
  ok(vOrder[0] === 'vpn:VN-1' && vOrder[1].startsWith('open:'), 'OpenVPN: đổi VPN ngay khi bắt đầu, trước khi mở ô');
  ok(!vpnCalls.includes('VN-4'), 'VPN không tick thì không dùng');
  const iErr = vOrder.indexOf('vpn:VN-chet'), iRetry = vOrder.findIndex((x, k) => k > iErr && x === 'open:con2');
  ok(iErr > 0 && vOrder[iErr + 1] === 'vpn:VN-3' && iRetry > iErr, 'con2 đăng ký lỗi → đổi VPN ngay (VN-chet lỗi xác thực → VN-3) → chạy lại con2: ' + vOrder.slice(0, 14).join(' '));
  ok(E.state().logs.some(l => /gặp lỗi ở con2: VPN/.test(l)) && E.state().logs.some(l => /chạy lại 1 acc lỗi: con2/.test(l)), 'nhật ký: gặp lỗi → đổi VPN → chạy lại acc lỗi');
  const sw = vOrder.filter(x => x.startsWith('vpn:VN') && x !== 'vpn:VN-chet').length;
  ok(sw >= 3 && vOrder[vOrder.length - 1] === 'vpn:ngắt', `đổi theo mỗi 6 acc + khi lỗi (${sw} lần), xong thì ngắt VPN`);
  E.resetToday(); vOrder.length = 0; E.setCfg({ vpnStart: false, vpnN: 3, ipLoi: false }); delete beh.con2; E.start(); while (E.state().run.on) await sleep(1000);
  ok(vOrder[0].startsWith('open:') && vOrder.filter(x => /^vpn:VN/.test(x) && x !== 'vpn:VN-chet').length === 3, `không đổi lúc bắt đầu, mỗi 3 acc đổi 1 lần → 12 acc đổi 3 lần: ${vOrder.filter(x => /^vpn/.test(x)).join(' ')}`);
  // ---- VPN Gate: mỗi lần đổi máy tự lấy máy chủ mới; 1 lần lỗi không làm "hết VPN" ----
  let gN = 0; const gCalls = [];
  H.vpn = v => { gCalls.push(v ? (v.gate ? 'gate:' + v.cc.join('') : v.name) : 'ngắt'); if (!v) return { ok: true, ip: '45.45.45.45' }; gN++; return gN === 2 ? { ok: false, why: 'thử 12 máy chủ VPN Gate đều lỗi' } : { ok: true, ip: '219.100.37.' + gN, cc: 'JP', server: '1.2.3.' + gN, via: 'OpenVPN' }; };
  E.resetToday(); vOrder.length = 0; E.setCfg({ ipMode: 'gate', gateCc: 'jp, kr', vpnStart: true, vpnN: 3, ipLoi: false, ipHet: 'that' }); E.start(); while (E.state().run.on) await sleep(1000);
  ok(gCalls[0] === 'gate:JPKR' && vOrder[1].startsWith('open:'), 'VPN Gate: đổi ngay khi bắt đầu, gửi nước ưu tiên JP,KR: ' + gCalls.slice(0, 3).join(' '));
  ok(gCalls.filter(x => x.startsWith('gate')).length === 4 && gCalls[gCalls.length - 1] === 'ngắt', `12 acc, mỗi 3 acc đổi → 4 lần gọi VPN Gate (1 lần lỗi → chạy IP thật nhóm đó), xong ngắt: ${gCalls.join(' ')}`);
  ok(E.state().logs.some(l => /VPN Gate JP 1\.2\.3\.1 qua OpenVPN\) → IP 219\.100\.37\.1/.test(l)) && E.state().logs.some(l => /VPN Gate: thử 12 máy chủ/.test(l)), 'nhật ký ghi máy chủ VPN Gate + IP, và lý do lỗi');
  // ---- tạo 3 acc → đổi VPN Gate ra IP mới → 3 acc tiếp; đổi lỗi thì chờ 1 phút thử lại, không mở acc bằng IP cũ ----
  gN = 0; gCalls.length = 0; vOrder.length = 0;
  H.vpn = v => { if (!v) { vOrder.push('vpn:ngắt'); return { ok: true, ip: '45.45.45.45' }; } gN++; const r = gN === 3 || gN === 4 ? { ok: false, why: 'thử 12 máy chủ VPN Gate đều lỗi' } : gN === 5 ? { ok: true, ip: '219.100.37.2', cc: 'JP', server: 'x', via: 'OpenVPN' } : { ok: true, ip: '219.100.37.' + gN, cc: 'JP', server: 's' + gN, via: 'OpenVPN' }; vOrder.push('vpn:' + (r.ok ? r.ip : 'lỗi')); return r; };
  E.state().accs.forEach(a => E.setAcc(a.id, { reg: 'can' })); E.resetToday();
  E.setCfg({ cheDo: 'dang-ky', dkUyThac: false, nhom: 3, ip: true, ipMode: 'gate', vpnN: 3, vpnStart: true, ipLoi: true, ipHet: 'dung', gateRetry: 5 });
  const tg0 = clock; E.start(); while (E.state().run.on) await sleep(1000);
  const seq = vOrder.map(x => x.startsWith('open:') ? 'o' : x === 'vpn:lỗi' ? 'x' : x === 'vpn:ngắt' ? 'n' : 'V').join('');
  ok(/^Vooo/.test(seq) && seq.replace(/x/g, '').match(/Vooo/g).length === 4, 'mỗi 3 acc mới đổi IP 1 lần, đổi xong mới mở 3 acc tiếp: ' + seq);
  ok(/oxxVVooo/.test(seq) && E.state().logs.filter(l => /chờ 1 phút thử lại/.test(l)).length === 3, 'đổi lỗi 2 lần + ra IP trùng IP cũ 1 lần → chờ 1 phút thử lại, KHÔNG mở acc nào bằng IP cũ');
  ok(E.state().logs.some(l => /IP không đổi \(vẫn 219\.100\.37\.2\)/.test(l)), 'IP mới trùng IP vừa dùng → không tính là đổi được');
  E.setCfg({ cheDo: 'day-du' });
  // ---- 4 tính năng mới: thư + Giáng Sinh trước khi chơi, tổ đội trong lúc chơi (tên lấy từ các ô cùng nhóm), gửi về acc chính trước khi ủy thác ----
  { const AA = E.state().accs; AA.forEach(a => E.setAcc(a.id, { reg: 'ok', char: 'ok', off: false })); E.resetToday(); H.moi = []; H.sent.length = 0;
    E.setCfg({ cheDo: 'day-du', ip: false, nhom: 3, phut: 2, thu: true, toDoi: true, gs: { on: true, xanh: true, keep: 1e6, hop: true }, gui: { on: true, to: 'AccChinh', knb: true, giu: 50, pho: true, hkmp: false, bk: true, them: 'Tinh Hồng, Huyền Tinh' }, uyThac: true, phaiOn: false, tnOn: false, knOn: false, knb: false, hb: false });
    E.start(); while (E.state().run.on && clock < 3 * 3600e3 + E.state().run.start) await sleep(1000); E.stop && E.stop();
    const by = u => H.moi.filter(x => x[0] === u).map(x => x[1]);
    const u0 = AA[0].user, seq = by(u0);
    { const u = [...new Set(seq)]; ok(u.join() === 'toDoi,nhanThu,giangSinh,guiChinh', `[1.8.5] thứ tự 1 acc: tổ đội NGAY khi vào game → nhận thư → Giáng Sinh → gửi về acc chính: ${u.join(' → ')}`); }
    const g = H.moi.find(x => x[1] === 'guiChinh'); ok(g && g[2].to === 'AccChinh' && g[2].giu === 50 && g[2].knb && !g[2].hkmp && g[2].them.join('|') === 'Tinh Hồng|Huyền Tinh', 'gửi về acc chính: đúng tên, giữ 50 KNB, đúng loại đồ + từ khóa tách dấu phẩy');
    const td = H.moi.filter(x => x[1] === 'toDoi' && x[2].team.length === 3); ok(td.length && td.every(x => x[2].leader === x[2].team[0]) && new Set(td.map(x => x[2].team.join())).size >= 1 && td.every(x => x[2].team.length <= 8), 'tổ đội: gửi đủ 3 tên các ô cùng nhóm, trưởng tổ = ô đầu: ' + (td[0] ? td[0][2].team.join(', ') : 'chưa có'));
    const gs = H.moi.find(x => x[1] === 'giangSinh'); ok(gs && gs[2].keep === 1e6 && gs[2].hop, 'Giáng Sinh: gửi đúng cài đặt (giữ 100 vạn, nhận Hộp Quà)');
    E.setCfg({ thu: false, toDoi: false, gs: { on: false }, gui: { on: false }, phut: 60 }); }
  E.setCfg({ ip: false, ipMode: 'proxy' }); H.open = open1;
  // ---- chế độ chạy + lọc acc ----
  const A = E.state().accs; A.forEach((a, k) => E.setAcc(a.id, { reg: k < 4 ? 'can' : 'ok' }));
  E.resetToday(); H.opened.length = 0; H.sent.length = 0; E.setCfg({ cheDo: 'dang-ky', dkUyThac: false, nhom: 4 }); E.start(); while (E.state().run.on) await sleep(1000);
  let us = [...new Set(H.opened.map(o => o[1].replace('(tải lại)', '')))].sort();
  ok(us.join() === 'con1,con2,con3,con4', 'Chỉ đăng ký nhanh: chỉ mở 4 acc chưa đăng ký: ' + us.join());
  ok(!H.opened.some(o => /tải lại/.test(o[1])) && !H.sent.some(x => x[1] === 'ui:cmd'), 'không tick ủy thác → đăng ký xong đóng luôn (không đăng nhập, không ủy thác)');
  ok(E.state().accs.filter(a => a.reg === 'ok').length === 12, 'cả 4 acc thành "đã đăng ký"');
  // lỗi thật (bản Soi kimhung159–164): chỉ đăng ký + tick tạo nhân vật → đóng ô ngay sau đăng ký, NV chưa tạo
  A.forEach((a, k) => E.setAcc(a.id, { reg: k < 2 ? 'can' : 'ok', char: k < 4 ? '' : 'ok' }));
  E.resetToday(); H.opened.length = 0; H.sent.length = 0; E.setCfg({ cheDo: 'dang-ky', dkUyThac: false, taoNv: true, nhom: 4 }); E.start(); while (E.state().run.on) await sleep(1000);
  us = [...new Set(H.opened.map(o => o[1].replace('(tải lại)', '')))].sort();
  ok(us.join() === 'con1,con2,con3,con4', 'Chỉ đăng ký + tạo NV: chạy cả acc đã đăng ký nhưng CHƯA có nhân vật (con3, con4): ' + us.join());
  ok(H.opened.filter(o => /tải lại/.test(o[1])).length === 2 && H.opened.filter(o => /tải lại/.test(o[1])).every(o => o[2].android.taoNv && o[2].autoLogin), 'acc mới: đăng ký xong → đăng nhập lại để tạo nhân vật (không đóng ô ngay)');
  ok(E.state().accs.slice(0, 4).every(a => a.char === 'ok') && !H.sent.some(x => x[1] === 'ui:cmd') && E.state().logs.filter(l => /đã tạo nhân vật/.test(l)).length === 4, 'tạo xong nhân vật, vào game → đóng ô (không ủy thác, không chơi)');
  A.forEach((a, k) => E.setAcc(a.id, { reg: k < 4 ? 'can' : 'ok' }));
  E.resetToday(); H.opened.length = 0; H.sent.length = 0; E.setCfg({ dkUyThac: true, phut: 60 }); const tq = clock; E.start(); while (E.state().run.on) await sleep(1000);
  ok(H.opened.filter(o => /tải lại/.test(o[1])).length === 4 && H.sent.filter(x => x[1] === 'ui:cmd' && x[2][0] === 'delegate').length === 4, 'Chỉ đăng ký + ủy thác: đăng ký → đăng nhập → ủy thác ngay cả 4 acc');
  ok(!H.sent.some(x => x[1] === 'lab:sched:cmd' && x[2][1] === 'daily') && (clock - tq) < 10 * 60e3, `bỏ quà / thời gian chơi 60 phút (xong sau ${((clock - tq) / 60e3).toFixed(1)} phút)`);
  E.setCfg({ cheDo: 'day-du', locAcc: 'da', phut: 1 }); A.forEach((a, k) => E.setAcc(a.id, { reg: k < 4 ? 'can' : 'ok' })); E.resetToday(); H.opened.length = 0; E.start(); while (E.state().run.on) await sleep(1000);
  us = [...new Set(H.opened.map(o => o[1].replace('(tải lại)', '')))];
  ok(us.length === 8 && !us.includes('con1'), 'Chạy acc: chỉ acc đã đăng ký (8 acc)');
  E.setCfg({ locAcc: 'chua' }); E.resetToday(); H.opened.length = 0; E.start(); while (E.state().run.on) await sleep(1000);
  us = [...new Set(H.opened.map(o => o[1].replace('(tải lại)', '')))].sort(); ok(us.join() === 'con1,con2,con3,con4', 'Chạy acc: chỉ acc chưa đăng ký: ' + us.join());
  E.setCfg({ locAcc: 'tatca' });
  E.setCfg({ ip: true, ipMode: 'proxy', proxyEnc: '' }); E.start(); ok(!E.state().run.on && E.state().logs.some(l => /danh sách proxy trống/.test(l)), 'bật đổi IP mà danh sách trống → không chạy');

  // ---- [LuoiSpeed] xen kẽ IP máy ↔ 1 proxy cố định, 8 acc/lượt, 3 phút, chỉ ủy thác khi quà/KNB + Hồng Bao xong ----
  {
    const st2 = mem(), beh2 = {}, H2 = fakeHost(u => beh2[u]), net = [];
    H2.proxy = p => { net.push(p ? 'proxy' : 'máy'); return p ? { ok: true, ip: '103.9.9.9' } : { ok: true, ip: '45.45.45.45' }; };
    const E2 = createEngine({ host: H2, store: st2, now: () => clock, sleep: eSleep, setTimeout: fSet, clearTimeout: fClr, times: { tick: 60000 } }); H2.eng = E2;
    E2.addBulk('ls', 1, 24, 'ENC', false);
    E2.setCfg({ nhom: 8, phut: 3, ip: true, ipMode: 'xen', proxyEnc: 'PX', dangKy: false, taoNv: false, uyKhiXong: true, ipLoi: true });
    H2.dec = s => s === 'ENC' ? 'abc123' : s === 'PX' ? 'http://u:p@1.2.3.4:8080' : '';
    const opens = []; const op = H2.open; H2.open = (i, c) => { opens.push([c.user, net[net.length - 1]]); op(i, c); };
    const tx = clock; E2.start(); while (E2.state().run.on) await sleep(1000);
    const L = E2.state().logs.join('\n');
    ok(H2.maxOpen === 8, `mỗi lượt mở đủ 8 acc (tối đa ${H2.maxOpen} ô)`);
    ok(net.slice(0, 3).join() === 'máy,proxy,máy' && net[net.length - 1] === 'máy', 'lượt 1 IP máy → lượt 2 proxy → lượt 3 IP máy, xong trả về IP máy: ' + net.join(','));
    ok(opens.filter(o => o[1] === 'proxy').map(o => o[0]).join() === 'ls9,ls10,ls11,ls12,ls13,ls14,ls15,ls16', 'acc 9–16 chạy qua proxy, còn lại qua IP máy');
    ok(Object.keys(E2.state().cyc.done).length === 24 && (clock - tx) < 15 * 60e3, `24 acc xong, mỗi lượt ~3 phút (tổng ${((clock - tx) / 60e3).toFixed(1)} phút)`);
    // KNB chưa xong (thẻ GD chưa hiệu lực) → không ủy thác, thử lại 1 lần sau 5 giây bằng mạng còn lại
    const oSend = H2.send; H2.send = (i, ch, args) => { const c = H2.live[i]; if (c && /^ls[23]$/.test(c.user) && ch === 'vll:cmd' && args[1] === 'doiKnb') { setImmediate(() => H2.eng.onGame(i, ['vll:reply', args[0], c.user === 'ls2' ? { ok: false, skip: true, why: 'thẻ chưa có hiệu lực' } : { ok: true, skip: true, giu: true, why: 'giữ vạn, không đổi KNB — cấp 16 < 100' }])); return; } oSend(i, ch, args); };
    E2.resetToday(); net.length = 0; H2.sent.length = 0; E2.start(); while (E2.state().run.on) await sleep(1000);
    const S2 = E2.state(), id2 = S2.accs.find(a => a.user === 'ls2').id;
    ok(!S2.cyc.done[id2] && /không ủy thác/.test(S2.cyc.pending[id2] || ''), 'Thẻ GD chưa hiệu lực → không đổi KNB → không ủy thác ls2: ' + (S2.cyc.pending[id2] || ''));
    ok(!H2.sent.some(x => x[0] === 'ls2' && x[1] === 'ui:cmd' && x[2][0] === 'delegate'), 'ls2 không bị ủy thác');
    { const id3 = S2.accs.find(a => a.user === 'ls3').id; ok(S2.cyc.done[id3] && H2.sent.some(x => x[0] === 'ls3' && x[1] === 'ui:cmd' && x[2][0] === 'delegate'), '[1.8.4] acc cấp < 100 (giữ vạn vì chưa đủ điều kiện thẻ) → vẫn ủy thác, tính xong'); }
    ok(/ls2: thử lại sau 10 giây/.test(S2.logs.join('\n')) && net.slice(0, 2).join() === 'máy,proxy', '[1.8.3] acc lỗi thử lại 1 lần sau 10 giây (nghỉ giữa 2 nhóm), đổi sang proxy: ' + net.slice(0, 4).join(','));
    E2.setCfg({ proxyEnc: '' }); E2.start(); ok(!E2.state().run.on && /chưa dán proxy cố định/.test(E2.state().logs.join('\n')), 'chưa dán proxy → không chạy, báo rõ');
    // kỹ năng theo phái + đường: chỉ gửi đường đang chọn
    E2.setCfg({ ip: false, knOn: true, knPhai: { shaolin: { duong: 'Côn', routes: { 'Côn': [{ ten: 'Thiếu Lâm Côn Pháp', max: 20 }], 'Quyền': [{ ten: 'Thiếu Lâm Quyền Pháp', max: 20 }] } }, emei: { duong: 'Kiếm', routes: { 'Kiếm': [] } } } });
    E2.resetToday(); E2.start(); await sleep(1000); while (E2.state().run.on) await sleep(1000);
    const pa = (H2.pt || []).slice(-1)[0]; ok(pa && JSON.stringify(pa[1].kn.phai) === JSON.stringify({ shaolin: [{ ten: 'Thiếu Lâm Côn Pháp', max: 20 }] }), 'kỹ năng theo phái: gửi đúng đường đang chọn (Thiếu Lâm › Côn), bỏ đường trống');
    // [1.8.1] SOCKS5 có user:pass (như Volamluoi Proxy) + nhóm qua proxy chỉ 4 acc
    {
      const Q = E2.parseProxies('103.1.2.3:1080:u1:p@ss\nsocks5://u2:p2@9.8.7.6:1080\nhttp://5.5.5.5:80', 'socks5');
      ok(Q[0].scheme === 'socks5' && Q[0].user === 'u1' && Q[0].pass === 'p@ss' && Q[1].scheme === 'socks5' && Q[2].scheme === 'http', 'kiểu mặc định SOCKS5: ip:port:user:pass → socks5 có mật khẩu; dòng ghi http:// vẫn là HTTP');
      const QA = E2.parseProxies('103.1.2.3:1080:u1:p1\nsocks5://9.8.7.6:1080\nhttp://5.5.5.5:80', 'auto');
      ok(QA[0].scheme === 'auto' && QA[0].user === 'u1' && QA[1].scheme === 'socks5' && QA[2].scheme === 'http', '[1.8.2] kiểu "Tự nhận": dòng không ghi kiểu → auto (máy tự thử SOCKS5 rồi HTTP); dòng ghi rõ giữ nguyên');
      ok(E2.parseProxies('1.2.3.4:8080:u:p')[0].scheme === 'http', 'bản cũ (không chọn kiểu) vẫn hiểu là HTTP như trước');
      const got = []; H2.proxy = p => { got.push(p ? p.scheme + ':' + (p.user || '') : 'máy'); net.push(p ? 'proxy' : 'máy'); return p ? { ok: true, ip: '103.9.9.9' } : { ok: true, ip: '45.45.45.45' }; };
      H2.dec = s => s === 'ENC' ? 'abc123' : s === 'PX5' ? '103.1.2.3:1080:u1:p@ss' : '';
      H2.send = oSend;   // bỏ lỗi giả của ls2
      E2.setCfg({ ip: true, ipMode: 'xen', proxyEnc: 'PX5', pxKieu: 'socks5', nhomPx: 4, knOn: false });
      E2.resetToday(); net.length = 0; opens.length = 0; E2.start(); while (E2.state().run.on) await sleep(1000);
      const L5 = E2.state().logs.join('\n');
      ok(got.includes('socks5:u1') && !/không dùng được/.test(L5), 'SOCKS5 có user:pass được dùng (không còn bị từ chối)');
      const sizes = []; let cur = null; for (const [u, n] of opens) { if (!cur || cur.n !== n) { cur = { n, c: 0 }; sizes.push(cur); } cur.c++; }
      ok(sizes.map(x => x.n + x.c).join(',') === 'máy8,proxy4,máy8,proxy4', 'nhóm IP máy 8 acc, nhóm proxy chỉ 4 acc: ' + sizes.map(x => x.n + x.c).join(','));
      ok(Object.keys(E2.state().cyc.done).length === 24, 'vẫn chạy hết 24 acc');
      // [1.8.3] nghỉ 10 giây giữa 2 nhóm: ô nhóm trước đóng hết rồi ≥ 10 giây mới mở nhóm sau
      const ev = []; const oo = H2.open, oc = H2.close; H2.open = (i, c) => { ev.push(['o', clock, c.user]); oo(i, c); }; H2.close = i => { ev.push(['c', clock]); oc(i); };
      E2.setCfg({ nhomPx: 0 }); E2.resetToday(); E2.start(); while (E2.state().run.on) await sleep(1000);
      const firstOpen = u => (ev.find(x => x[0] === 'o' && x[2] === u) || [])[1], lastCloseBefore = t => Math.max(...ev.filter(x => x[0] === 'c' && x[1] <= t).map(x => x[1]));
      const g1 = firstOpen('ls9') - lastCloseBefore(firstOpen('ls9')), g2 = firstOpen('ls17') - lastCloseBefore(firstOpen('ls17'));
      ok(g1 >= 10000 && g2 >= 10000, `nghỉ giữa 2 nhóm ≥ 10 giây (${g1 / 1000}s, ${g2 / 1000}s)`);
      ok(/tạo nhân vật|bắt đầu/.test(E2.state().logs.join('\n')), 'có nhật ký bắt đầu');
      H2.open = oo; H2.close = oc;
    }
  }
  // ---- [1.8.3] log Hệ / Giới tính đúng cài đặt; "Chỉ acc đã đăng ký" mà acc còn dấu chưa đăng ký → báo rõ; game chặn đăng ký trên IP → tạm bỏ đăng ký, acc khác vẫn chạy ----
  {
    const st3 = mem(), beh3 = {}, H3 = fakeHost(u => beh3[u]);
    const E3 = createEngine({ host: H3, store: st3, now: () => clock, sleep: eSleep, setTimeout: fSet, clearTimeout: fClr, times: { tick: 60000, gap: 10 } }); H3.eng = E3;
    E3.addBulk('kh', 1, 4, 'ENC', true);
    E3.setCfg({ nhom: 4, phut: 1, he: 'kim', sex: 'nam', taoNv: true, dangKy: false, locAcc: 'da', lap: true });
    E3.start(); while (E3.state().run.on) await sleep(1000);
    let L = E3.state().logs.join('\n');
    ok(/tạo nhân vật hệ Kim Nam/.test(L) && !/Hỏa Nữ/.test(L), 'nhật ký ghi đúng "hệ Kim Nam" (không còn báo nhầm Hỏa Nữ)');
    ok(/Chỉ acc đã đăng ký" nhưng 4 acc còn dấu CHƯA đăng ký/.test(L), 'không acc nào chạy → nói rõ lý do (acc còn dấu chưa đăng ký)');
    // đăng ký nhanh: game chặn từ acc thứ 2 → acc 3, 4 không đăng ký nữa (chờ), không chạy lại ngay; acc đã có chạy bình thường
    const regN = []; const oOpen3 = H3.open; H3.open = (i, c) => { if (c.android && c.android.dangKy) regN.push(c.user); oOpen3(i, c); };
    for (const u of ['kh2', 'kh3', 'kh4']) beh3[u] = { regFail: true, regWhy: 'game báo: Thử đăng ký quá nhiều lần — thử lại sau 15 phút' };
    E3.addBulk('cu', 1, 2, 'ENC', false);
    E3.setCfg({ locAcc: 'tatca', dangKy: true, lap: false, ip: false }); E3.resetToday(); E3.start(); while (E3.state().run.on) await sleep(1000);
    L = E3.state().logs.join('\n'); const S3 = E3.state(), dn = u => !!S3.cyc.done[S3.accs.find(a => a.user === u).id];
    ok(/⛔ game chặn đăng ký trên/.test(L) && (L.match(/⛔/g) || []).length === 1, 'game chặn đăng ký → báo 1 lần, nêu giờ mở lại');
    ok(regN.join() === 'kh1,kh2' && dn('kh1') && dn('cu1') && dn('cu2'), `acc đã đăng ký + acc đăng ký được vẫn chạy xong (đã gửi đăng ký ${regN.length} lần: ${regN.join(',')})`);
    ok(!/kh[234][^\n]*thử lại sau/.test(L), 'acc chờ đăng ký không bị chạy lại ngay');
    ok(/⏸ chờ đăng ký/.test(L) && !S3.accs.filter(a => /^kh[234]$/.test(a.user)).some(a => S3.cyc.done[a.id]), 'acc bị chặn đăng ký: ⏸ chờ, chưa tính xong (lượt sau / IP khác đăng ký tiếp)');
  }
  // ---- [1.8.5] tổ đội 8 acc: ô 1 là trưởng tổ, mời 7 ô còn lại NGAY khi vào game; 7 ô kia vào tổ của ô 1 trước khi làm quà / thư ----
  {
    const st4 = mem(), H4 = fakeHost(() => ({})), party = new Set(), leaders = new Set(), order = [];
    const E4 = createEngine({ host: H4, store: st4, now: () => clock, sleep: eSleep, setTimeout: fSet, clearTimeout: fClr, times: { tick: 60000, gap: 10 } }); H4.eng = E4;
    const oSend = H4.send;
    H4.send = (i, ch, args) => { const c = H4.live[i]; if (!c) return; const me = 'NV_' + c.user, rep = v => setImmediate(() => E4.onGame(i, ['vll:reply', args[0], v]));
      if (ch === 'vll:cmd' && args[1] === 'tenNv') return rep({ ok: true, ten: me });
      if (ch === 'vll:cmd' && args[1] === 'toDoi') { const a = args[2]; leaders.add(a.leader || '-'); order.push([c.user, 'toDoi']);
        if (a.leader === me) { party.add(me); for (const n of a.team) if (n !== me) party.add('moi:' + n); return rep({ ok: true, ten: me, inParty: true, n: [...party].filter(x => !x.startsWith('moi:')).length, msg: 'mời' }); }
        if (a.leader && party.has('moi:' + me)) { party.add(me); return rep({ ok: true, ten: me, inParty: true, msg: 'lời mời tổ đội → đồng ý' }); }
        return rep({ ok: true, ten: me, inParty: party.has(me), skip: 'chờ trưởng tổ mời' }); }
      if (ch === 'vll:cmd' && args[1] === 'nhanThu') order.push([c.user, 'nhanThu']);
      oSend(i, ch, args); };
    E4.addBulk('td', 1, 8, 'ENC', true);
    E4.setCfg({ nhom: 8, phut: 1, toDoi: true, thu: true, knb: false, hb: false, uyThac: false, ip: false, dangKy: false, taoNv: false, phaiOn: false, tnOn: false, knOn: false, locAcc: 'tatca', lap: false });
    E4.start(); while (E4.state().run.on) await sleep(1000);
    const mems = [...party].filter(x => !x.startsWith('moi:'));
    ok([...leaders].every(l => l === 'NV_td1' || l === '') && mems.length === 8, `trưởng tổ luôn là ô 1 (NV_td1), đủ 8 người vào tổ: ${mems.length} · trưởng tổ đã gửi: ${[...leaders].join(',')}`);
    const firstThu = order.findIndex(x => x[1] === 'nhanThu'), joined = u => order.findIndex(x => x[0] === u && x[1] === 'toDoi');
    ok(firstThu > 0 && ['td2', 'td5', 'td8'].every(u => joined(u) >= 0 && joined(u) < firstThu + 8), '7 ô còn lại vào tổ ngay khi vào game (trước khi nhận thư)');
  }
  console.log(`\n${pass}/${pass + fail} đạt`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
