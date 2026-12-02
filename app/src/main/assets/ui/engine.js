// Võ Lâm Lười Android — BỘ ĐIỀU PHỐI XOAY NHÓM (như LuoiSpeed): mở 1 nhóm 4–8 acc → (đăng ký nhanh) → đăng nhập → (tạo nhân vật Hỏa/Nữ)
// → nhận quà/KNB + Hồng Bao → để chơi tới hết "thời gian chạy nhóm" (1–180 phút) → ủy thác → đóng → nhóm kế.
// Không phụ thuộc Android: host = { open(slot, creds), reload(slot, creds), close(slot), send(slot, kênh, [tham số]), dec(passEnc) }.
(function (root) {
  'use strict';
  const vnDay = t => new Date((t || Date.now()) + 7 * 3600e3).toISOString().slice(0, 10);
  const DEFAULT_CFG = { dt: false, dg: false, wb: false, tower: false, bossHK: false, autoFight: false, dtReward: 'xp', dtRewardOrder: ['xp', 'item', 'gold', 'luck'], farmMap: '', bossReturn: 'farm' };
  const DEF = () => ({ nhom: 4, phut: 30, dangKy: true, taoNv: true, he: 'hoa', sex: 'nu', tenKieu: 'user', tenTien: '', knb: true, hb: true, uyThac: true, lap: false, vaoGame: 5,
    ip: false, ipHet: 'dung', proxyEnc: '', the: true, theKhong: 'doi',
    phaiOn: true, phai: { kim: 'Thiên Vương', moc: 'Đường Môn', thuy: 'Thúy Yên', hoa: 'Thiên Nhẫn', tho: 'Võ Đang' },
    nghi: 10, tnOn: false, tnRows: [{ tu: 1, den: 200, suc: 0, than: 0, sinh: 2, noi: 3 }], knOn: false, knList: [], knChinh: true, knDs: {},
    toDoi: true, thu: false, gui: { on: false, to: '', knb: true, giu: 0, pho: true, hkmp: true, bk: true, them: '' }, gs: { on: false, xanh: true, keep: 1000000, hop: true, do: false, n: 20, giaMax: 100 },
      ipMode: 'proxy', gateCc: 'VN,JP,KR,TH', gateRetry: 5, vpnList: [], vpnN: 3, vpnStart: true, ipLoi: true,     // đổi IP: proxy | vpn (OpenVPN); mỗi N acc; đổi khi bắt đầu; gặp lỗi đổi + chạy lại
    cheDo: 'day-du', dkUyThac: false, locAcc: 'tatca',
    uyKhiXong: false, knPhai: {}, pxKieu: 'auto', nhomPx: 0 });   // pxKieu: kiểu proxy khi dòng không ghi http:// / socks5:// · nhomPx: 4 = nhóm qua proxy chỉ mở 4 acc   // [LuoiSpeed] chỉ ủy thác khi quà/KNB + Hồng Bao xong · kỹ năng theo phái: { mã phái: { duong, routes: { tên đường: [{ten,max}] } } }                   // chế độ: đầy đủ | chỉ đăng ký nhanh (+ ủy thác ngay); lọc acc: tất cả | chưa ĐK | đã ĐK
  const FAC = { kim: ['Thiếu Lâm', 'Thiên Vương'], moc: ['Đường Môn', 'Ngũ Độc'], thuy: ['Nga My', 'Thúy Yên'], hoa: ['Thiên Nhẫn', 'Cái Bang'], tho: ['Côn Lôn', 'Võ Đang'] };
  // Danh sách proxy: mỗi dòng 1 cái — host:port | host:port:user:pass | user:pass@host:port | http(s)://… | socks5://host:port
  function parseProxies(text, defScheme) {
    const out = [];
    for (let ln of String(text || '').split(/\r?\n/)) {
      ln = ln.trim(); if (!ln || ln.startsWith('#')) continue;
      let scheme = defScheme === 'socks5' ? 'socks5' : defScheme === 'auto' ? 'auto' : 'http', m = /^(https?|socks5?|socks4):\/\/(.*)$/i.exec(ln); if (m) { scheme = m[1].toLowerCase(); if (scheme === 'socks') scheme = 'socks5'; ln = m[2]; }
      let user = '', pass = '', host = '', port = 0;
      if ((m = /^([^:@\s]+):([^@\s]*)@([^:\s]+):(\d{1,5})\/?$/.exec(ln))) [, user, pass, host, port] = m;
      else if ((m = /^([^:\s]+):(\d{1,5}):([^:\s]+):(\S+)$/.exec(ln))) [, host, port, user, pass] = m;
      else if ((m = /^([^:\s]+):(\d{1,5})\/?$/.exec(ln))) [, host, port] = m;
      else { out.push({ bad: 'không đọc được dòng: ' + ln.slice(0, 40) }); continue; }
      port = +port; if (!(port > 0 && port < 65536)) { out.push({ bad: 'cổng sai: ' + ln.slice(0, 40) }); continue; }
      out.push({ scheme, host, port, user, pass, label: `${host}:${port}` });
    }
    return out;
  }
  function createEngine(o) {
    const host = o.host, store = o.store, now = o.now || (() => Date.now());
    const sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    const setT = o.setTimeout || ((f, ms) => setTimeout(f, ms)), clrT = o.clearTimeout || (t => clearTimeout(t));
    const T = (name, ms) => (o.times && o.times[name]) || ms;   // cho kiểm thử rút ngắn thời gian chờ
    const logs = [];
    const log = m => { const d = new Date(now() + 7 * 3600e3); const s = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${m}`; logs.unshift(s); if (logs.length > 400) logs.length = 400; o.onLog && o.onLog(s); };
    const load = (k, d) => { try { const v = JSON.parse(store.getItem(k)); return v == null ? d : v; } catch { return d; } };
    const save = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { log('lỗi lưu ' + k + ': ' + e); } };
    let accs = load('vll.accs', []), cfg = { ...DEF(), ...load('vll.cfg', {}) }, cyc = load('vll.cycle', { done: {}, pending: {} });
    let soiList = load('vll.soi', []);
    const saveAccs = () => save('vll.accs', accs), saveCfg = () => save('vll.cfg', cfg), saveCyc = () => save('vll.cycle', cyc);
    const run = { on: false, round: 0, batch: 0, batches: 0, deadline: 0, start: 0, stopReq: false, ip: '', proxy: '' };
    const proxyList = () => { let t = ''; try { t = cfg.proxyEnc ? host.dec(cfg.proxyEnc) : ''; } catch {} return parseProxies(t, cfg.pxKieu).filter(p => !p.bad); };
    const isVpn = () => cfg.ipMode === 'vpn' || cfg.ipMode === 'gate';
    const isXen = () => cfg.ipMode === 'xen';   // [LuoiSpeed] xen kẽ mỗi lượt: IP máy → 1 proxy cố định → IP máy …
    const gateCc = () => String(cfg.gateCc || '').toUpperCase().split(/[^A-Z]+/).filter(x => /^[A-Z]{2}$/.test(x)).slice(0, 20);
    // VPN Gate: 1 mục duy nhất — mỗi lần gọi, máy tự lấy máy chủ VPN Gate mới (IP chưa dùng trong 24 giờ)
    const ipList = () => cfg.ipMode === 'gate' ? [{ id: 'gate', gate: true, cc: gateCc(), name: 'VPN Gate', label: 'VPN Gate', vpn: true }] : isVpn() ? (cfg.vpnList || []).filter(v => v && v.on && v.id).map(v => ({ id: v.id, name: v.name, label: v.name || v.id, vpn: true })) : proxyList();
    const setVpn = v => host.vpn ? Promise.resolve(host.vpn(v)).then(r => r || { ok: false, why: 'không có kết quả' }) : Promise.resolve({ ok: false, why: 'máy này chưa hỗ trợ OpenVPN' });
    const setIp = p => isVpn() ? setVpn(p) : setProxy(p);
    const setProxy = p => host.proxy ? Promise.resolve(host.proxy(p)).then(r => r || { ok: false, why: 'không có kết quả' }) : Promise.resolve({ ok: false, why: 'app chưa hỗ trợ proxy' });
    // Nhóm thứ b dùng proxy thứ b (quay vòng khi hết danh sách). Proxy lỗi → thử proxy kế; lỗi trong lượt chạy này thì bỏ qua tới hết lượt.
    async function ipForBatch(b, bad) {
      const L = ipList(); if (!L.length) return { ok: false, why: isVpn() ? 'chưa tick VPN nào' : 'danh sách proxy trống' };
      for (let k = 0; k < L.length; k++) {
        const idx = (b + k) % L.length, p = L[idx]; if (bad.has(p.label)) continue;
        const r = await setIp(p); if (stopped()) return { ok: false, why: 'đã dừng' };
        if (r.ok && r.kieu && p.scheme === 'auto') p = { ...p, label: `${p.label} ${r.kieu}` };   // [1.8.2] kiểu proxy máy tự nhận
        if (r.ok) { run.ip = r.ip; run.proxy = p.gate ? `VPN Gate ${r.cc || ''} ${r.server || ''}`.trim() : `${idx + 1}/${L.length} ${p.label}`; emit(); return { ok: true, ip: r.ip, idx, p: p.gate ? { ...p, label: `VPN Gate ${r.cc || ''} ${r.server || ''} qua ${r.via || '?'}` } : p }; }
        if (p.gate) { log(`❌ VPN Gate: ${r.why || 'lỗi'}`); return { ok: false, why: 'VPN Gate: ' + (r.why || 'lỗi') }; }
        bad.add(p.label); log(`❌ ${p.vpn ? 'VPN' : 'proxy'} ${idx + 1} (${p.label}): ${r.why || 'lỗi'} → thử ${p.vpn ? 'VPN' : 'proxy'} kế`);
      }
      return { ok: false, why: isVpn() ? 'mọi VPN đều lỗi' : 'mọi proxy đều lỗi' };
    }
    const slots = [];   // slot i: { acc, st, msg, phase, status, at }
    const waiters = [];
    const emit = () => { o.onChange && o.onChange(); };

    // ---- tin từ ô game ----
    function onGame(i, m) {
      if (!Array.isArray(m)) return; const s = slots[i]; const ch = m[0];
      if (s) {
        if (ch === 'bot:phase') { if (s.phase !== m[1]) { s.phase = m[1]; emit(); } }
        else if (ch === 'bot:status') { s.status = m[1] || {}; }
        else if (ch === 'vll:screen') { s.screen = m[1]; }
        else if (ch === 'bot:log' || ch === 'lab:auto:log') { const t = m.slice(1).join(' '); if (!/^\s*$/.test(t) && !/quét|chạy né|giữ khoảng cách/.test(t)) log(`${s.acc.user}: ${t}`); }
        else if (ch === 'vll:event' && m[1] && m[1].soi) addSoi(s.acc, m[1].soi);
      }
      for (const w of waiters.slice()) if (w.i === i) { let v; try { v = w.test(m); } catch { v = null; } if (v) { done(w); w.res(v); } }
    }
    function done(w) { clrT(w.t); const k = waiters.indexOf(w); if (k >= 0) waiters.splice(k, 1); }
    const waitMsg = (i, test, ms) => new Promise(res => { const w = { i, test, res }; w.t = setT(() => { done(w); res(null); }, ms); waiters.push(w); });
    let seq = 0;
    async function sCmd(i, cmd, arg, ms) { const rid = 'a' + (++seq) + '_' + now(); host.send(i, 'lab:sched:cmd', [rid, cmd, arg == null ? null : arg]); const r = await waitMsg(i, m => m[0] === 'lab:sched:reply' && m[1] === rid && (m[2] || { ok: false, err: 'rỗng' }), ms); return r || { ok: false, err: 'ô không trả lời' }; }
    async function vCmd(i, cmd, arg, ms) { const rid = 'v' + (++seq) + '_' + now(); host.send(i, 'vll:cmd', [rid, cmd, arg == null ? {} : arg]); const r = await waitMsg(i, m => m[0] === 'vll:reply' && m[1] === rid && (m[2] || { ok: false, why: 'rỗng' }), ms); return r || { ok: false, why: 'ô không trả lời' }; }
    const ptOn = () => cfg.phaiOn || cfg.tnOn || cfg.knOn;
    const ptArg = () => ({ phai: { on: !!cfg.phaiOn, ten: (cfg.phai || {})[cfg.he] || FAC[cfg.he][0], ds: Object.keys(FAC).map(h => (cfg.phai || {})[h] || FAC[h][0]) },
      tn: { on: !!cfg.tnOn, rows: cfg.tnRows || [] }, kn: { on: !!cfg.knOn, list: cfg.knList || [], phai: knPhaiArg(), duong: Object.fromEntries(Object.entries(cfg.knPhai || {}).map(([f, v]) => [f, (v && v.duong) || ''])), chinh: cfg.knChinh !== false } });
    const knPhaiArg = () => { const o = {}; for (const [f, v] of Object.entries(cfg.knPhai || {})) { const L = v && v.routes && v.routes[v.duong]; if (Array.isArray(L) && L.some(x => x && x.ten)) o[f] = L.filter(x => x && x.ten); } return o; };
    const soiOnceSeen = new Set();
    async function phatTrien(i, acc) {
      const r = await vCmd(i, 'phatTrien', ptArg(), T('pt', 150000)); if (stopped()) return;
      for (const sx of r.sois || []) addSoi(acc, sx);
      if (r.soiOnce && !soiOnceSeen.has(acc.user + r.soiOnce.why)) { soiOnceSeen.add(acc.user + r.soiOnce.why); addSoi(acc, r.soiOnce); }
      if (r.lines && r.lines.length) log(`${acc.user}: ${r.lvl ? 'cấp ' + r.lvl + ' · ' : ''}${r.lines.join(' · ')}`); else if (!r.ok) log(`${acc.user}: phát triển nhân vật lỗi: ${r.why || '?'}`);
      if (r.lvl) { acc.lvl = r.lvl; if (r.fac) acc.fac = r.fac; saveAccs(); }
    }
    function addSoi(acc, soi) { soiList.unshift({ user: acc.user, ...soi });
      // giữ riêng: 10 bản Soi bấm tay + 12 bản tự lưu mới nhất (bản tự lưu khi chạy không đẩy mất bản bấm tay)
      const tay = soiList.filter(x => /^bấm Soi/.test(x.why || '')).slice(0, 10), tu = soiList.filter(x => !/^bấm Soi/.test(x.why || '')).slice(0, 12);
      soiList = [...tay, ...tu].sort((a, b) => (b.at || 0) - (a.at || 0)); save('vll.soi', soiList); log(`${acc.user}: đã lưu bản Soi giao diện (${soi.why || ''}) — mở Nhật ký › Gửi bản Soi`); }
    // [1.8.3] game chặn đăng ký trên 1 IP ("Thử đăng ký quá nhiều lần — thử lại sau 15 phút") → nhớ hạn chặn theo IP,
    // các acc còn lại cần đăng ký trên IP đó tạm bỏ qua (không tính lỗi, không chạy lại ngay), IP khác (lượt proxy) vẫn đăng ký được
    const dkKhoa = {}; let dkHang = Promise.resolve(); const ipKey = () => run.ip || run.proxy || 'IP máy';
    const gio = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const choErr = msg => Object.assign(new Error(msg), { cho: true });
    const HE_TEN = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ' };
    const nvTen = () => `hệ ${HE_TEN[cfg.he] || cfg.he} ${cfg.sex === 'nam' ? 'Nam' : 'Nữ'}`;
    // [1.8.5] tổ đội: trưởng tổ = ô 1 của nhóm (chỉ khi ô 1 lỗi / đã đóng mới lấy ô đang chơi kế tiếp)
    const tenSlot = x => x && ((x.status && x.status.name) || x.ten);
    const dangChoi = () => slots.slice(0, 8).filter(x => x && x.phase === 'ingame');
    const leaderTen = () => { const s0 = slots[0]; if (s0 && s0.st !== 'lỗi' && s0.phase !== 'closed') return tenSlot(s0) || ''; const v = dangChoi()[0]; return (v && tenSlot(v)) || ''; };
    const toDoiLan = async (i) => {
      const vao = dangChoi(), team = vao.filter(tenSlot).map(tenSlot);
      const r = await vCmd(i, 'toDoi', { team, leader: leaderTen(), full: vao.length > 1 && team.length === vao.length }, T('toDoiCmd', 45000));
      if (r && r.ten && slots[i]) slots[i].ten = r.ten; return r || {};
    };
    const tenOf = (acc) => cfg.tenKieu === 'tien' && cfg.tenTien ? cfg.tenTien + String(accs.indexOf(acc) + 1) : acc.user;
    function creds(acc, x) {
      let pass = ''; try { pass = host.dec(acc.pass) || ''; } catch {}
      return { user: acc.user, pass, cfg: { ...DEFAULT_CFG }, autoLogin: x.autoLogin !== false,
        android: { dangKy: !!x.dangKy, taoNv: !!cfg.taoNv && acc.char !== 'ok', he: cfg.he, sex: cfg.sex, ten: tenOf(acc) } };
    }
    const AUTO = () => ({ farm: false, tt: false, rc: true, daily: false, qua: { knb: !!cfg.knb, dd: true, dhb: !!cfg.hb, hb: !!cfg.hb, doi: false, tri: false, pd: false, mohb: !!cfg.hb, mohbn: !!cfg.hb }, me: {} });
    const stopped = () => run.stopReq || !run.on;
    const chk = () => { if (stopped()) throw new Error('đã dừng'); };

    // ---- 1 tài khoản trong nhóm ----
    async function flow(i, acc, ctx) {
      const s = slots[i] = { acc, st: 'mở ô', msg: '', phase: '', status: {}, at: now() }; emit();
      const set = (st, msg) => { s.st = st; if (msg != null) s.msg = msg; emit(); };
      const chiDk = cfg.cheDo === 'dang-ky';
      const canNv = !!cfg.taoNv && acc.char !== 'ok';   // chỉ đăng ký nhưng có tick tạo nhân vật → phải tạo xong NV mới đóng ô
      if ((cfg.dangKy || chiDk) && acc.reg !== 'ok') {
        // [1.8.3] đăng ký LẦN LƯỢT từng acc trong nhóm (không gửi cùng lúc) → game vừa chặn là các acc sau dừng đăng ký ngay
        set('chờ lượt đăng ký'); const truoc = dkHang; let xongLuot; dkHang = new Promise(r => { xongLuot = r; });
        let e;
        try {
          await truoc; chk();
          const kk = ipKey(); if ((dkKhoa[kk] || 0) > now()) throw choErr(`chờ đăng ký: game đang chặn đăng ký trên ${kk} tới ${gio(dkKhoa[kk])}`);
          set('đăng ký nhanh'); host.open(i, creds(acc, { dangKy: true, autoLogin: false }));
          e = await waitMsg(i, m => m[0] === 'vll:event' && m[1] && m[1].type === 'reg' && m[1], T('reg', 120000)); chk();
        } finally { setT(xongLuot, T('dkCach', 1500)); }
        const kk = ipKey();
        if (!e) throw new Error('đăng ký quá 2 phút');
        if (!e.ok && /quá nhiều|thử lại sau/i.test(e.why || '')) {
          const m = /(\d+)\s*phút/.exec(e.why), het = now() + (m ? +m[1] : 15) * 60e3 + 30e3, moi = !((dkKhoa[kk] || 0) > now());
          dkKhoa[kk] = Math.max(dkKhoa[kk] || 0, het);
          if (moi) log(`⛔ game chặn đăng ký trên ${kk} (đăng ký quá nhiều lần) → tạm bỏ đăng ký trên IP này tới ${gio(dkKhoa[kk])}; acc đã đăng ký vẫn chạy bình thường. Mẹo: đăng ký ít acc / 1 IP (Cài nhanh 3 acc / 1 IP)`);
          throw choErr(`chờ đăng ký: game chặn đăng ký trên ${kk} tới ${gio(dkKhoa[kk])}`);
        }
        if (!e.ok) throw new Error('đăng ký: ' + e.why);
        acc.reg = 'ok'; saveAccs(); log(`${acc.user}: ${e.exists ? 'tài khoản đã có sẵn' : 'đăng ký nhanh xong'}${chiDk && !cfg.dkUyThac && !canNv ? '' : canNv ? ' → đăng nhập, tạo nhân vật' : ' → đăng nhập'}`);
        if (chiDk && !cfg.dkUyThac && !canNv) { cyc.done[acc.id] = vnDay(now()); delete cyc.pending[acc.id]; saveCyc(); set('xong'); host.close(i); return; }   // chỉ đăng ký
        await sleep(T('afterReg', 1500)); chk();
        host.reload(i, creds(acc, { autoLogin: true }));
      } else host.open(i, creds(acc, { autoLogin: true }));
      set('đăng nhập');
      const charFail = waitMsg(i, m => m[0] === 'vll:event' && m[1] && m[1].type === 'char' && !m[1].ok && m[1], T('vaoGame', cfg.vaoGame * 60e3));
      let inGame = s.phase === 'ingame' ? true : await Promise.race([waitMsg(i, m => m[0] === 'bot:phase' && m[1] === 'ingame', T('vaoGame', cfg.vaoGame * 60e3)), charFail.then(c => c ? { fail: c } : null)]);
      chk();
      if (inGame && inGame.fail) throw new Error('tạo nhân vật: ' + inGame.fail.why);
      if (!inGame) throw new Error(`quá ${cfg.vaoGame} phút chưa vào game (${s.screen || s.phase || '?'})`);
      if (acc.char !== 'ok') { acc.char = 'ok'; saveAccs(); if (canNv) log(`${acc.user}: ✅ đã tạo nhân vật, vào game`); }
      if (acc.reg !== 'ok') { acc.reg = 'ok'; saveAccs(); }   // [1.8.3] vào được game = tài khoản đã có (acc nhập với dấu "chưa đăng ký")
      if (cfg.toDoi) { const t = await vCmd(i, 'tenNv', {}, T('tenNv', 8000)); if (t && t.ten && slots[i]) slots[i].ten = t.ten; }   // [1.8.2] đọc tên nhân vật ngay → các ô khác biết trưởng tổ / người cùng nhóm sớm
      // [1.8.5] TỔ ĐỘI NGAY KHI VÀO GAME (trước quà / KNB / kỹ năng): ô 1 là trưởng tổ mời 7 ô còn lại, các ô kia chờ nhận lời mời của ô 1 (tối đa 90 giây)
      if (cfg.toDoi && !chiDk) {
        set('tổ đội'); const het = now() + T('toDoiDau', 90000); let r = {}, lastM = '';
        while (now() < het) {
          r = await toDoiLan(i); chk();
          const m = r.ok ? (r.msg || '') : 'lỗi: ' + (r.why || '?'); if (m && m !== lastM) { lastM = m; log(`${acc.user}: tổ đội — ${m}`); }
          const me = r.ten || (slots[i] && slots[i].ten), lead = leaderTen();
          if (me && lead && me === lead) { if (r.inParty && r.n >= dangChoi().length && dangChoi().length > 1) break; }   // trưởng tổ: đủ người thì thôi
          else if (r.inParty || r.skip === 'nhóm chỉ có 1 nhân vật') break;   // thành viên: đã vào tổ
          await sleep(T('toDoiNhanh', 4000));
        }
      }
      if (chiDk && !cfg.dkUyThac) { cyc.done[acc.id] = vnDay(now()); delete cyc.pending[acc.id]; saveCyc(); set('xong'); host.close(i); return; }   // chỉ đăng ký + tạo NV: xong là đóng
      host.send(i, 'lab:auto:cfg', [AUTO()]);
      if (!chiDk) {   // chế độ "chỉ đăng ký + ủy thác": bỏ quà / phát triển / thời gian chơi, ủy thác ngay
      {   // quà ngày luôn nhận; KNB + Hồng Bao theo tick
        set('nhận quà');
        const d = await sCmd(i, 'daily', { knbDone: true, triDone: true }, T('daily', 180000)); chk();   // quà ngày (KNB đổi riêng ở dưới, sau khi kiểm Thẻ Giao Dịch)
        log(`${acc.user}: quà ${d.ok ? (d.got && d.got.length ? d.got.join(', ') : 'đã nhận hết') : 'lỗi: ' + (d.err || '?')}`);
        if (cfg.knb) {
          set('thẻ GD + đổi KNB');
          const k = await vCmd(i, 'doiKnb', { the: cfg.the !== false, theKhong: 'doi', theAt: acc.theAt || 0 }, T('knb', 180000)); chk();
          if (k.theBought) { acc.theAt = now(); saveAccs(); }
          if (k.soi) addSoi(acc, k.soi);
          // [1.8.4] giữ vạn vì chưa đủ điều kiện thẻ (cấp < 100…) = xong, vẫn ủy thác
          if (cfg.uyKhiXong && (!k.ok || (k.skip && !k.giu))) { log(`${acc.user}: ${k.skip ? '⏸ ' + k.why : 'đổi KNB lỗi: ' + (k.why || '?')}`); throw new Error('quà/KNB chưa xong → không ủy thác' + (k.skip ? ' (' + String(k.why || '').slice(0, 80) + ')' : '')); }
          log(`${acc.user}: ${k.skip ? '⏸ ' + k.why : k.ok ? `đổi ${k.bought == null ? '?' : k.bought} ${k.knbLoai || 'KNB'}${k.total != null ? ` (hôm nay ${k.total})` : ''}` : 'đổi KNB lỗi: ' + (k.why || '?')}`);
        }
        if (cfg.hb) { const h = await sCmd(i, 'hbAll', null, T('hb', 120000)); chk(); log(`${acc.user}: Hồng Bao ${h.ok ? 'xong' : 'lỗi: ' + (h.err || '?')}`); if (cfg.uyKhiXong && !h.ok) throw new Error('Hồng Bao/Đại Hồng Bao chưa xong → không ủy thác'); }
      }
      if (cfg.thu) { set('nhận thư + mặc đồ'); const r = await vCmd(i, 'nhanThu', { mac: true }, T('thu', 180000)); chk(); log(`${acc.user}: thư — ${r.ok ? r.msg : 'lỗi: ' + (r.why || '?')}`); }
      if (cfg.gs && cfg.gs.on) { set('Giáng Sinh'); const r = await vCmd(i, 'giangSinh', { ...cfg.gs }, T('gs', 300000)); chk(); log(`${acc.user}: 🎄 Giáng Sinh — ${r.ok ? (r.msg || r.skip) : 'lỗi: ' + (r.why || '?')}`); }
      if (ptOn()) { set('phái / tiềm năng / kỹ năng'); await phatTrien(i, acc); chk(); }
      set('đang chơi', '');
      let ptAt = now(), tdAt = 0, tdMsg = '', tdGap = T('toDoiNhanh', 8000);
      while (now() < ctx.deadline) {
        chk(); await sleep(Math.min(T('tick', 5000), Math.max(10, ctx.deadline - now())));
        if (cfg.toDoi && now() - tdAt >= tdGap) {   // tự tổ đội (tiếp tục trong lúc chơi): ô 1 là trưởng tổ
          tdAt = now(); const r = await toDoiLan(i); chk();
          tdGap = r.inParty && !/mời /.test(r.msg || '') ? T('toDoi', 45000) : T('toDoiNhanh', 8000);   // chưa vào tổ / còn mời → hỏi lại sau 8 giây
          const m = r.ok ? (r.msg || '') : 'lỗi: ' + (r.why || '?'); if (m && m !== tdMsg) { tdMsg = m; log(`${acc.user}: tổ đội — ${m}`); }
        }
        if (ptOn() && now() - ptAt >= T('ptGap', 10 * 60e3) && ctx.deadline - now() > 60e3) { ptAt = now(); set('phái / tiềm năng / kỹ năng'); await phatTrien(i, acc); set('đang chơi'); }   // lên cấp trong lúc chơi → cộng tiếp
      }
      }
      chk();
      if (!chiDk && cfg.gui && cfg.gui.on && cfg.gui.to) {   // gửi KNB + đồ chọn về acc chính trước khi ủy thác
        set('gửi về acc chính'); const g = cfg.gui;
        const r = await vCmd(i, 'guiChinh', { to: g.to, knb: !!g.knb, giu: g.giu | 0, pho: !!g.pho, hkmp: !!g.hkmp, bk: !!g.bk, them: String(g.them || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean) }, T('gui', 300000)); chk();
        log(`${acc.user}: 📮 ${r.ok ? (r.msg || r.skip) : 'gửi về acc chính lỗi: ' + (r.why || '?')}`);
      }
      if (cfg.uyThac) {
        set('ủy thác');
        await sCmd(i, 'prepExit', null, T('prep', 5000)); chk();
        host.send(i, 'ui:cmd', ['delegate']);
        const r = await waitMsg(i, m => (m[0] === 'game:delegated' && { ok: true }) || (m[0] === 'game:action-result' && m[1] === 'delegate' && { ok: !!m[2], msg: m[3] }), T('delegate', 120000)); chk();
        if (!r) throw new Error('ủy thác quá 2 phút chưa xác nhận');
        if (!r.ok) throw new Error('ủy thác: ' + (r.msg || 'game báo lỗi'));
        log(`${acc.user}: ✅ đã ủy thác`);
      } else { set('đăng xuất'); host.send(i, 'ui:cmd', ['logout!']); await waitMsg(i, m => m[0] === 'game:action-result' && m[1] === 'logout', T('logout', 30000)); log(`${acc.user}: đã đăng xuất (không ủy thác)`); }
      cyc.done[acc.id] = vnDay(now()); delete cyc.pending[acc.id]; saveCyc();
      set('xong'); host.close(i);
    }
    async function runAll() {
      run.on = true; run.stopReq = false; run.round = 0; run.ip = ''; run.proxy = ''; run.ipSw = 0; emit();
      const badProxy = new Set();
      if (cfg.ip && isXen() && !proxyList().length) { log('❌ chế độ IP máy ↔ proxy: chưa dán proxy cố định'); run.on = false; emit(); return; }
      if (cfg.ip && !ipList().length) { log(isVpn() ? '❌ bật Đổi IP (OpenVPN) nhưng chưa tick VPN nào' : '❌ bật Đổi IP nhưng danh sách proxy trống'); run.on = false; emit(); return; }
      const chiDk = cfg.cheDo === 'dang-ky';
      log(`▶ bắt đầu${chiDk ? ' — CHỈ ĐĂNG KÝ NHANH' + (cfg.dkUyThac ? ' + ủy thác ngay' : '') : ''}: nhóm ${cfg.nhom} acc${cfg.ip ? (isVpn() ? ` · đổi ${cfg.ipMode === 'gate' ? 'VPN Gate (' + gateCc().join(',') + ')' : 'OpenVPN'} ${cfg.vpnStart ? 'ngay khi bắt đầu, ' : ''}mỗi ${cfg.vpnN} acc (${ipList().length} VPN)` : ` / 1 IP (${proxyList().length} proxy)`) : ''}, chạy ${cfg.phut} phút/nhóm${cfg.dangKy ? ', đăng ký nhanh' : ''}${cfg.taoNv ? ', tạo nhân vật ' + nvTen() : ''}${cfg.uyThac ? ', ủy thác cuối nhóm' : ''}`);
      try {
        do {
          run.round++;
          const today = vnDay(now());
          const loc = chiDk ? 'chua' : (cfg.locAcc || 'tatca');
          const list = accs.filter(a => !a.off && (cfg.lap ? true : cyc.done[a.id] !== today) && (loc === 'chua' ? a.reg !== 'ok' || (chiDk && cfg.taoNv && a.char !== 'ok') : loc === 'da' ? a.reg === 'ok' : true));
          if (!list.length) {
            if (loc === 'chua') { log(chiDk && cfg.taoNv ? 'không còn acc chưa đăng ký / chưa có nhân vật' : 'không còn acc chưa đăng ký'); break; }
            // [1.8.3] nói rõ vì sao không có acc nào chạy
            const bat = accs.filter(a => !a.off), chuaDk = bat.filter(a => a.reg !== 'ok'), xong = bat.filter(a => cyc.done[a.id] === today);
            const vd = L => L.slice(0, 3).map(a => a.user).join(', ') + (L.length > 3 ? '…' : '');
            if (!bat.length) log('❌ không có acc nào đang bật (tab Tài khoản: bỏ tắt acc)');
            else if (loc === 'da' && chuaDk.length && (cfg.lap || chuaDk.some(a => cyc.done[a.id] !== today))) log(`❌ "Chạy acc: Chỉ acc đã đăng ký" nhưng ${chuaDk.length} acc còn dấu CHƯA đăng ký (${vd(chuaDk)}) → không acc nào chạy. Nếu acc đã có trong game: chọn "Chạy acc: Tất cả" (vào được game app tự đánh dấu đã đăng ký); nếu chưa có: bật "Đăng ký nhanh acc chưa có" (game chỉ cho đăng ký vài acc / 1 IP mỗi 15 phút)`);
            else if (xong.length) log(`không còn acc nào cần chạy hôm nay (${xong.length} acc đã chạy xong hôm nay — muốn chạy lại: tick "Hết danh sách thì chạy lại từ nhóm đầu" hoặc tab Tài khoản › Làm lại hôm nay)`);
            else log('không còn acc nào cần chạy hôm nay');
            break;
          }
          const N = Math.max(3, Math.min(8, cfg.nhom | 0));
          const perIp = isVpn() ? Math.max(1, cfg.vpnN | 0) : N, ipStart = isVpn() ? cfg.vpnStart !== false : true;
          run.batches = Math.ceil(list.length / N);
          // đổi IP lúc mọi ô đã đóng; trả false nếu phải dừng
          const doiIp = async (lyDo) => {
            const ipCu = run.ip;
            let r = await ipForBatch(run.ipSw | 0, badProxy); run.ipSw = (run.ipSw | 0) + 1; if (stopped()) return false;
            if (r.ok && cfg.ipMode === 'gate' && ipCu && r.ip === ipCu) r = { ok: false, why: `IP không đổi (vẫn ${r.ip})` };
            // VPN Gate: phải ra IP MỚI mới chạy tiếp → lỗi thì chờ 1 phút thử lại (không mở acc bằng IP cũ)
            for (let k = 1; !r.ok && cfg.ipMode === 'gate' && cfg.ipHet !== 'that' && k <= Math.max(0, cfg.gateRetry | 0); k++) {
              log(`⏳ đổi VPN Gate chưa được (${r.why}) → chờ 1 phút thử lại (${k}/${cfg.gateRetry})`); emit();
              for (let t = 0; t < 60 && !stopped(); t++) await sleep(1000);
              if (stopped()) return false;
              r = await ipForBatch(run.ipSw | 0, badProxy); if (stopped()) return false;
              if (r.ok && ipCu && r.ip === ipCu) r = { ok: false, why: `IP không đổi (vẫn ${r.ip})` };
            }
            if (r.ok) { log(`🌐 ${lyDo}: ${r.p.vpn ? 'VPN' : 'proxy'} ${r.idx + 1} (${r.p.label}) → IP ${r.ip}`); return true; }
            if (cfg.ipHet === 'that') { const d = await setIp(null); run.ip = d.ip || ''; run.proxy = 'IP thật'; log(`⚠ ${r.why} → chạy bằng IP thật ${d.ip || ''}`); return true; }
            log(`❌ ${r.why} → dừng (Cài đặt › Đổi IP: chọn "chạy bằng IP thật" nếu muốn chạy tiếp)`); run.stopReq = true; return false;
          };
          // chạy 1 nhóm acc song song; trả danh sách acc lỗi
          const chayNhom = async (batch, nhan) => {
            run.start = now(); run.deadline = now() + Math.max(1, Math.min(180, cfg.phut | 0)) * 60e3; emit();
            log(`— vòng ${run.round} · ${nhan}: ${batch.map(a => a.user).join(', ')}`);
            const ctx = { deadline: run.deadline }, loi = [];
            await Promise.all(batch.map((a, i) => flow(i, a, ctx).catch(async e => {
              const msg = String(e && e.message || e).slice(0, 200);
              if (!stopped()) { if (!(e && e.cho)) loi.push(a); cyc.pending[a.id] = msg; saveCyc(); log(`${a.user}: ${e && e.cho ? '⏸' : '❌'} ${msg}`); if (slots[i]) { slots[i].st = e && e.cho ? 'chờ' : 'lỗi'; slots[i].msg = msg; } }
              try { host.send(i, 'login:disable', []); if (slots[i] && slots[i].phase === 'ingame') { host.send(i, 'ui:cmd', ['logout!']); await sleep(T('close', 1500)); } } catch {}
              host.close(i); emit();
            })));
            for (let i = 0; i < 8; i++) slots[i] = null; emit();
            return loi;
          };
          let since = 0;
          // [1.8.3] nghỉ giữa 2 nhóm (mặc định 10 giây) — mọi ô đã đóng hẳn rồi mới đổi IP / mở nhóm sau
          const nghi = async (giay) => { const g = Math.max(0, Math.min(600, giay != null ? giay : cfg.nghi != null ? cfg.nghi | 0 : 10)); if (!g) return; run.nghiDen = now() + g * 1000; emit(); for (const den = now() + T('gap', g * 1000); now() < den && !stopped();) await sleep(Math.min(500, den - now())); run.nghiDen = 0; emit(); };
          // [LuoiSpeed] xen kẽ: lượt chẵn = IP máy, lượt lẻ = proxy cố định (dòng đầu danh sách). Proxy lỗi → theo "Khi proxy lỗi".
          const xenSet = async (lyDo) => {
            const k = run.ipSw | 0; run.ipSw = k + 1; const P = proxyList()[0];
            if (k % 2 === 0 || !P) { const d = await setIp(null); if (stopped()) return false; run.ip = d.ip || ''; run.proxy = 'IP máy'; log(`🌐 ${lyDo}: IP máy${d.ip ? ' → ' + d.ip : ''}`); return true; }
            { const r = await setIp(P); if (stopped()) return false; if (r.ok) { run.ip = r.ip; run.proxy = P.label + (r.kieu && P.scheme === 'auto' ? ' ' + r.kieu : ''); log(`🌐 ${lyDo}: proxy ${P.label} → IP ${r.ip}`); return true; } log(`❌ proxy ${P.label}: ${r.why || 'lỗi'}`); }
            if (cfg.ipHet === 'that') { const d = await setIp(null); run.ip = d.ip || ''; run.proxy = 'IP máy'; log(`⚠ proxy lỗi → lượt này chạy bằng IP máy ${d.ip || ''}`); return true; }
            log('❌ proxy lỗi → dừng (Cài đặt › Đổi IP: chọn "chạy bằng IP thật" nếu muốn chạy tiếp)'); run.stopReq = true; return false;
          };
          if (cfg.ip && isXen()) {   // nhóm qua proxy có thể nhỏ hơn (4 acc) để proxy lỗi thì ít acc bị kẹt
            const NP = (cfg.nhomPx | 0) === 4 ? Math.min(4, N) : N; let pos = 0, b = 0;
            const sizeAt = k => ((run.ipSw | 0) + k) % 2 === 1 && proxyList().length ? NP : N;
            { let left = list.length, k = 0; run.batches = 0; while (left > 0) { left -= sizeAt(k++); run.batches++; } }
            while (pos < list.length && !stopped()) {
              const sz = sizeAt(0), batch = list.slice(pos, pos + sz); pos += sz; run.batch = ++b;
              if (!await xenSet(`lượt ${b}/${run.batches}`)) break;
              const loi = await chayNhom(batch, `nhóm ${b}/${run.batches} · ${run.proxy} · ${batch.length} acc`);
              if (loi.length && cfg.ipLoi !== false && !stopped()) {
                log(`${loi.map(a => a.user).join(', ')}: thử lại sau ${Math.max(5, cfg.nghi | 0)} giây`); await nghi(Math.max(5, cfg.nghi | 0));
                if (stopped() || !await xenSet('chạy lại acc lỗi')) break;
                await chayNhom(loi, `chạy lại ${loi.length} acc lỗi · ${run.proxy}`);
              }
              if (!stopped() && pos < list.length) await nghi();
            }
          }
          for (let b = 0; b < run.batches && !stopped() && !(cfg.ip && isXen()); b++) {   // các kiểu đổi IP khác (như cũ)
            const batch = list.slice(b * N, b * N + N); run.batch = b + 1;
            if (cfg.ip && ((b === 0 && run.round === 1 && ipStart) || since >= perIp)) { if (!await doiIp(b === 0 && run.round === 1 ? 'bắt đầu chạy' : `đủ ${since} acc`)) break; since = 0; }
            const loi = await chayNhom(batch, `nhóm ${b + 1}/${run.batches}`); since += batch.length;
            if (cfg.ip && cfg.ipLoi !== false && loi.length && !stopped()) {   // gặp lỗi → đổi IP ngay rồi chạy lại các acc lỗi
              if (!await doiIp(`gặp lỗi ở ${loi.map(a => a.user).join(', ')}`)) break;
              if (!stopped()) { await nghi(); await chayNhom(loi, `chạy lại ${loi.length} acc lỗi`); since = loi.length; }
            }
            if (!stopped() && b + 1 < run.batches) await nghi();
          }
          if (cfg.lap && !stopped()) await nghi();
        } while (cfg.lap && !stopped());
      } finally {
        for (let i = 0; i < 8; i++) { try { host.close(i); } catch {} slots[i] = null; }
        if (cfg.ip) { try { await setIp(null); } catch {} run.proxy = ''; }   // trả máy về IP thật
        for (const w of waiters.slice()) { done(w); w.res(null); }
        log(run.stopReq ? '■ đã dừng' : '■ xong hết các nhóm');
        run.on = false; run.stopReq = false; emit();
      }
    }
    return {
      onGame, onSlot(i, ev) { if (ev === 'crash' && slots[i]) log(`${slots[i].acc.user}: ô game bị Android đóng (thiếu RAM?)`); },
      start() { if (run.on) return false; if (!accs.length) { log('chưa có tài khoản'); return false; } runAll(); return true; },
      stop() { if (!run.on) return; run.stopReq = true; for (const w of waiters.slice()) { done(w); w.res(null); } log('đang dừng…'); emit(); },
      state: () => ({ run: { ...run }, slots: slots.map(s => s && { user: s.acc.user, st: s.st, msg: s.msg, phase: s.phase, lv: s.status && s.status.lv, map: s.status && s.status.map, name: s.status && s.status.name }), cfg: { ...cfg }, accs, cyc, logs, soi: soiList, today: vnDay(now()) }),
      setCfg(p) { for (const k of Object.keys(DEF())) if (k in p) cfg[k] = p[k]; cfg.nhom = Math.max(3, Math.min(8, cfg.nhom | 0)); cfg.phut = Math.max(1, Math.min(180, cfg.phut | 0)); cfg.vaoGame = Math.max(1, Math.min(30, cfg.vaoGame | 0)); saveCfg(); emit(); return cfg; },
      addBulk(prefix, a, b, passEnc, chuaDk) {
        prefix = String(prefix || '').trim(); a = a | 0; b = b | 0;
        if (!/^[a-zA-Z][a-zA-Z0-9_]{0,20}$/.test(prefix) || a < 0 || b < a || b - a > 999) throw new Error('Kiểm tra tiền tố (chữ đầu, không dấu) và số đầu/cuối (tối đa 1000 acc)');
        const used = new Set(accs.map(x => x.user.toLowerCase())); let n = 0;
        for (let k = a; k <= b; k++) { const user = prefix + k; if (used.has(user.toLowerCase())) continue; accs.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), user, pass: passEnc, reg: chuaDk ? 'can' : 'ok', char: '?' }); used.add(user.toLowerCase()); n++; }
        saveAccs(); emit(); return n;
      },
      addList(lines, encFn, chuaDk) { let n = 0; const used = new Set(accs.map(x => x.user.toLowerCase())); for (const ln of String(lines || '').split(/\r?\n/)) { const m = /^\s*([^\s|:;,]+)\s*[|:;,\s]\s*(\S+)\s*$/.exec(ln); if (!m || used.has(m[1].toLowerCase())) continue; accs.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), user: m[1], pass: encFn(m[2]), reg: chuaDk ? 'can' : 'ok', char: '?' }); used.add(m[1].toLowerCase()); n++; } saveAccs(); emit(); return n; },
      remove(ids) { if (run.on) throw new Error('Dừng chạy trước khi xóa'); const s = new Set(ids); accs = accs.filter(a => !s.has(a.id)); saveAccs(); emit(); },
      setAcc(id, p) { const a = accs.find(x => x.id === id); if (!a) return; for (const k of ['off', 'reg', 'char']) if (k in p) a[k] = p[k]; saveAccs(); emit(); },
      resetToday() { cyc = { done: {}, pending: {} }; saveCyc(); emit(); },
      clearLog() { logs.length = 0; emit(); },
      proxies: () => proxyList(), parseProxies, FAC, ipList: () => ipList(),
      async quetKn(i) { const s = slots[i]; if (!s || s.phase !== 'ingame') return { ok: false, why: 'ô này chưa vào game' }; if (!['đang chơi', 'xong'].includes(s.st)) return { ok: false, why: 'ô đang làm việc khác (' + s.st + '), chờ tới "đang chơi"' };
        const r = await vCmd(i, 'quetKn', {}, T('quet', 60000)); if (r.soi) addSoi(s.acc, r.soi); if (r.ok) log(`${s.acc.user}: quét được ${r.list.length} kỹ năng`); return r; },
      // nút 📷 Soi khi đang xem 1 ô: chụp giao diện đang mở (bảng Nhân vật / Võ công / vào phái…) để gửi chỉnh lại app
      async soiNow(i) { const s = slots[i]; if (!s) return { ok: false, why: 'ô này chưa mở' }; const r = await vCmd(i, 'soi', {}, T('soi', 15000)); if (r && r.soi) { addSoi(s.acc, r.soi); return { ok: true, user: s.acc.user }; } return { ok: false, why: (r && r.why) || 'ô không trả lời' }; },
      async testProxies() { const L = proxyList(), out = []; for (let k = 0; k < L.length; k++) { const p = L[k]; const r = host.check ? await Promise.resolve(host.check(p)) : { ok: false, why: 'app chưa hỗ trợ' }; out.push({ k: k + 1, label: p.label, ...r }); log(`kiểm proxy ${k + 1} (${p.label}): ${r.ok ? 'IP ' + r.ip : '❌ ' + r.why}`); } return out; }
    };
  }
  root.VLLEngine = { createEngine, vnDay };
  if (typeof module !== 'undefined') module.exports = root.VLLEngine;
})(typeof window !== 'undefined' ? window : globalThis);
