// Võ Lâm Lười Android — bảng điều khiển. Nói chuyện với phần Android qua window.VLLHost (Java).
(function () {
  'use strict';
  const H = window.VLLHost || {};
  const call = (f, ...a) => { try { return typeof H[f] === 'function' ? H[f](...a) : null; } catch (e) { console.warn(f, e); return null; } };
  const host = {
    open: (i, c) => call('open', i, JSON.stringify(c)),
    reload: (i, c) => call('reload', i, JSON.stringify(c)),
    close: i => call('close', i),
    send: (i, ch, args) => call('toGame', i, ch, JSON.stringify(args || [])),
    dec: s => call('dec', s) || '',
    // proxy: Java đặt proxy cho mọi ô rồi kiểm IP → gọi lại window.vllOnProxy(id, kết quả). p = null → bỏ proxy (IP thật).
    proxy: p => ask('setProxy', p), check: p => ask('checkProxy', p),
    // OpenVPN (Android: app "OpenVPN for Android"; Windows: OpenVPN GUI). v = { id, name } hoặc null = ngắt
    vpn: v => ask('vpnSet', v), vpnList: () => ask('vpnList', null), vpnImport: o => ask('vpnImport', o)
  };
  const pend = {}; let pid = 0;
  function ask(fn, p) {
    return new Promise(res => { const id = 'p' + (++pid); const t = setTimeout(() => { delete pend[id]; res({ ok: false, why: 'quá 40 giây không có kết quả' }); }, 40000);
      pend[id] = r => { clearTimeout(t); delete pend[id]; res(r); };
      if (call(fn, id, JSON.stringify(p || null)) === null && typeof H[fn] !== 'function') pend[id]({ ok: false, why: 'app chưa hỗ trợ proxy' }); });
  }
  window.vllOnProxy = (id, json) => { const f = pend[id]; if (f) { let r; try { r = JSON.parse(json); } catch { r = { ok: false, why: 'kết quả lạ' }; } f(r); } };
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toast = m => call('toast', m) == null && console.log(m);
  // Hộp hỏi Có/Không tự vẽ (confirm() của WebView Android có máy không hiện → luôn trả "Hủy")
  function hoi(msg, yes = 'Đồng ý', no = 'Hủy') {
    return new Promise(res => {
      const w = document.createElement('div'); w.className = 'ask';
      w.innerHTML = `<div class="askb"><p>${E(msg)}</p><div class="row" style="justify-content:flex-end"><button class="b" data-v="0">${E(no)}</button><button class="b p" data-v="1">${E(yes)}</button></div></div>`;
      w.onclick = e => { const v = e.target.dataset && e.target.dataset.v; if (v == null && e.target !== w) return; w.remove(); res(v === '1'); };
      document.body.appendChild(w);
    });
  }
  let dirty = false, wasOn = false;
  const eng = VLLEngine.createEngine({ host, store: localStorage, onChange: () => { dirty = true; }, onLog: () => { dirty = true; } });
  window.vllOnGame = (i, json) => { try { eng.onGame(i, typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { console.warn(e); } };
  window.vllOnSlot = (i, ev) => eng.onSlot(i, ev);
  window.vllBack = () => { call('show', 'ui'); return true; };
  window.vllSoi = async i => { const r = await eng.soiNow(i); call('toast', r.ok ? `📷 đã Soi ô ${i + 1} (${r.user}) — Nhật ký › Gửi bản Soi` : `Soi ô ${i + 1}: ${r.why}`); };

  // ---- tab ----
  for (const b of $$('nav button')) b.onclick = () => { for (const x of $$('nav button')) x.classList.toggle('on', x === b); for (const s of $$('section')) s.classList.toggle('on', s.id === b.dataset.t); render(true); };
  if (typeof H.gateInfo !== 'function') { const g = document.querySelector('#cIpMode option[value=gate]'); if (g) g.remove(); const b = $('#preTao3'); if (b) b.remove(); }
  { const br = call('brand'); if (br && br !== 'Võ Lâm Lười') { $('#brand').textContent = br; document.title = br; const t = $('#pinTip'); if (t) t.textContent = t.textContent.replace('Võ Lâm Lười', br); } }   // bản VLL Luan Pham
  // [LuoiSpeed] bản LuoiSpeed / LuoiSpeed LuanPham: lần đầu mở → cài sẵn 8 acc/nhóm, 3 phút, IP máy ↔ proxy, chỉ ủy thác khi quà/KNB + Hồng Bao xong
  if (call('kind') === 'speed') {
    const sm = document.querySelector('header h1 small'); if (sm) sm.innerHTML = '<span id="plat">' + E($('#plat').textContent) + '</span> · 8 acc/nhóm · IP máy ↔ proxy · thẻ GD → KNB · ủy thác';
    if (!localStorage.getItem('vll.cfg')) eng.setCfg({ nhom: 8, phut: 3, ipMode: 'xen', ipHet: 'dung', ipLoi: true, dangKy: false, taoNv: true, knb: true, the: true, theKhong: 'giu', hb: true, uyThac: true, uyKhiXong: true,
      pxKieu: 'socks5', toDoi: true, thu: true, gs: { on: true, xanh: true, keep: 1000000, hop: true, do: false, n: 20, giaMax: 100 }, phaiOn: true, tnOn: true, knOn: true });
  }
  if (call('platform') === 'windows') { document.title = (call('brand') || 'Võ Lâm Lười') + ' Windows'; $('#plat').textContent = 'Windows VPS'; const t = $('#pinTip'); if (t) t.textContent = 'Trên VPS: tắt chế độ ngủ của Windows; thu nhỏ cửa sổ vẫn chạy. Đổi VPN cần OpenVPN (có OpenVPN GUI) — mở app bằng Run as administrator để app tự chạy openvpn.exe.'; }
  if (call('multiProfile') === 'false') $('#warn').innerHTML = '<div class="banner">⚠ WebView của máy chưa hỗ trợ nhiều hồ sơ — không chạy được nhiều acc cùng lúc. Hãy cập nhật <b>Android System WebView</b> / Chrome trên CH Play.</div>';

  // ---- Chạy ----
  $('#go').onclick = () => { const S = eng.state(); if (S.run.on) { eng.stop(); call('keepAlive', false); } else if (eng.start()) { call('keepAlive', true); if (S.cfg.awake) call('keepScreen', true); } render(true); };
  $('#viewAll').onclick = () => call('show', 'grid');
  const fmt = ms => { ms = Math.max(0, ms); const m = Math.floor(ms / 60e3), s = Math.floor(ms % 60e3 / 1000); return `${m}:${String(s).padStart(2, '0')}`; };
  function renderRun(S) {
    $('#go').textContent = S.run.on ? (S.run.stopReq ? '… đang dừng' : '■ Dừng') : '▶ Chạy';
    $('#go').classList.toggle('p', !S.run.on);
    const today = S.today, done = S.accs.filter(a => S.cyc.done[a.id] === today).length, active = S.accs.filter(a => !a.off).length;
    $('#sNhom').textContent = S.run.on ? `${S.run.batch}/${S.run.batches}` : '–';
    $('#sCon').textContent = S.run.on ? (S.run.nghiDen > Date.now() ? `nghỉ ${Math.ceil((S.run.nghiDen - Date.now()) / 1000)}s` : fmt(S.run.deadline - Date.now())) : '–';
    $('#sXong').textContent = `${done}/${active}`;
    $('#sum').textContent = (S.run.on ? `vòng ${S.run.round} · nhóm ${S.cfg.nhom} acc · ${S.cfg.phut} phút/nhóm` : `${active} acc · nhóm ${S.cfg.nhom} · ${S.cfg.phut} phút/nhóm`) + (S.cfg.ip ? (S.cfg.ipMode === 'vpn' ? ` · OpenVPN mỗi ${S.cfg.vpnN} acc` : ' · đổi IP mỗi nhóm') : '') + (S.cfg.cheDo === 'dang-ky' ? ' · CHỈ ĐĂNG KÝ' + (S.cfg.dkUyThac ? ' + ủy thác' : '') : S.cfg.locAcc === 'chua' ? ' · acc chưa ĐK' : S.cfg.locAcc === 'da' ? ' · acc đã ĐK' : '');
    $('#ipNow').innerHTML = S.run.on && S.cfg.ip ? `🌐 IP nhóm này: <b>${E(S.run.ip || '…')}</b> <span class="mu">(${E(S.run.proxy || '')})</span>` : '';
    const n = Math.max(4, S.cfg.nhom); let h = '';
    for (let i = 0; i < n; i++) { const s = S.slots[i];
      h += s ? `<div class="slot" data-i="${i}"><b>${E(s.user)}</b><span class="st ${s.st === 'lỗi' ? 'bad' : s.st === 'xong' ? 'ok' : ''}">${E(s.st)}</span>${s.name || s.lv ? `<div class="mu">${E(s.name || '')} ${s.lv ? 'cấp ' + E(s.lv) : ''}</div>` : ''}${s.msg ? `<div class="mu bad">${E(s.msg).slice(0, 80)}</div>` : ''}</div>`
        : `<div class="slot empty"><b>Ô ${i + 1}</b><span class="mu">trống</span></div>`; }
    $('#slots').innerHTML = h;
    for (const el of $$('.slot[data-i]')) el.onclick = () => call('show', 'slot:' + el.dataset.i);
  }
  // ---- Tài khoản ----
  $('#add').onclick = () => {
    const pw = $('#pw').value; if (pw.length < 6) return ($('#addMsg').textContent = 'mật khẩu ≥ 6 ký tự');
    try { const enc = call('enc', pw); if (!enc) throw new Error('không mã hóa được mật khẩu'); const n = eng.addBulk($('#pf').value, +$('#a1').value, +$('#a2').value, enc, $('#chuaDk').checked); $('#addMsg').textContent = `đã thêm ${n} acc`; $('#pw').value = ''; }
    catch (e) { $('#addMsg').textContent = e.message; }
    render(true);
  };
  $('#addList').onclick = () => { const n = eng.addList($('#list').value, p => call('enc', p), $('#chuaDk').checked); toast(`đã thêm ${n} acc`); $('#list').value = ''; render(true); };
  $('#del').onclick = async () => {
    const ids = $$('[data-sel]:checked').map(x => x.dataset.sel); if (!ids.length) return toast('Chưa chọn acc nào — tick ô vuông trước tên acc');
    const S = eng.state(); if (S.run.on) return toast('Đang chạy — bấm ■ Dừng trước khi xóa');
    const users = S.accs.filter(a => ids.includes(a.id)).map(a => a.user);
    if (!await hoi(`Xóa ${ids.length} acc: ${users.slice(0, 6).join(', ')}${users.length > 6 ? '…' : ''}?`, 'Xóa')) return;
    try { eng.remove(ids); users.forEach(u => call('dropProfile', u)); toast(`đã xóa ${ids.length} acc`); } catch (e) { toast(e.message); }
    $('#selAll').checked = false; render(true);
  };
  $('#selAll').onchange = e => { for (const c of $$('[data-sel]')) c.checked = e.target.checked; selInfo(); };
  const selInfo = () => { const n = $$('[data-sel]:checked').length; $('#del').textContent = n ? `Xóa ${n} acc đã chọn` : 'Xóa đã chọn'; };
  $('#accs').onchange = e => { if (e.target.matches('[data-sel]')) selInfo(); };
  $('#reset').onclick = async () => { if (await hoi('Xóa dấu "xong hôm nay" của mọi acc để chạy lại?')) { eng.resetToday(); render(true); } };
  function renderAcc(S) {
    $('#nAcc').textContent = `(${S.accs.length})`;
    $('#accs').innerHTML = S.accs.map(a => { const d = S.cyc.done[a.id] === S.today, p = S.cyc.pending[a.id];
      return `<div class="acc"><input type="checkbox" data-sel="${E(a.id)}"><div><span class="u">${E(a.user)}</span>${a.reg !== 'ok' ? '<span class="tag warn">chưa ĐK</span>' : ''}${a.char === 'ok' ? '<span class="tag">có NV</span>' : ''}${a.off ? '<span class="tag">bỏ qua</span>' : ''}
        <div class="mu">${d ? '<span class="ok">✓ xong hôm nay</span>' : p ? `<span class="bad">${E(p).slice(0, 90)}</span>` : 'chưa chạy hôm nay'}</div></div>
        <button class="b" data-off="${E(a.id)}">${a.off ? 'Bật' : 'Bỏ qua'}</button></div>`; }).join('') || '<p class="mu">Chưa có tài khoản. Thêm nhanh ở trên.</p>';
    selInfo();
    for (const b of $$('[data-off]')) b.onclick = () => { const a = S.accs.find(x => x.id === b.dataset.off); eng.setAcc(a.id, { off: !a.off }); render(true); };
  }
  // ---- Cài đặt ----
  const chips = (el, vals, cur, fn, lab = v => v) => { el.innerHTML = vals.map(v => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${lab(v)}</button>`).join(''); for (const b of el.querySelectorAll('button')) b.onclick = () => { fn(+b.dataset.v); render(true); }; };
  const bind = (sel, key, get = el => el.checked) => { $(sel).onchange = () => { eng.setCfg({ [key]: get($(sel)) }); render(true); }; };
  bind('#cThe', 'the'); bind('#cTheK', 'theKhong', el => el.value);
  bind('#cLap', 'lap'); bind('#cDk', 'dangKy'); bind('#cTao', 'taoNv'); bind('#cKnb', 'knb'); bind('#cHb', 'hb'); bind('#cUt', 'uyThac');
  bind('#cPhut', 'phut', el => +el.value); bind('#cVao', 'vaoGame', el => +el.value);
  bind('#cHe', 'he', el => el.value); bind('#cSex', 'sex', el => el.value); bind('#cTen', 'tenKieu', el => el.value); bind('#cTenTien', 'tenTien', el => el.value.trim());
  // ---- chế độ chạy ----
  for (const r of $$('input[name=cheDo]')) r.onchange = () => { eng.setCfg({ cheDo: r.value }); render(true); };
  if ($('#preTao3')) $('#preTao3').onclick = async () => {
    if (!(await hoi('Đặt: Chỉ đăng ký nhanh (tạo nhân vật), nhóm 3 acc, đổi VPN Gate ngay khi bắt đầu và sau mỗi 3 acc — đổi ra IP mới mới chạy tiếp 3 acc khác?'))) return;
    eng.setCfg({ cheDo: 'dang-ky', dkUyThac: false, nhom: 3, ip: true, ipMode: 'gate', vpnN: 3, vpnStart: true, ipLoi: true, ipHet: 'dung', dangKy: true, taoNv: true });
    render(true); toast('Đã đặt: tạo 3 acc → đổi IP mới → 3 acc tiếp');
  };
  $('#cDkUt').onchange = e => eng.setCfg({ dkUyThac: e.target.checked });
  $('#cLoc').onchange = e => eng.setCfg({ locAcc: e.target.value });
  // ---- OpenVPN ----
  const vpnInfo = () => { try { return JSON.parse(call('vpnInfo') || 'null') || { ok: false, why: 'app chưa hỗ trợ OpenVPN' }; } catch { return { ok: false, why: '?' }; } };
  async function vpnReload(msg) {
    const r = await host.vpnList(); const old = Object.fromEntries((eng.state().cfg.vpnList || []).map(v => [v.id, v]));
    if (r.ok) eng.setCfg({ vpnList: (r.list || []).map(v => ({ id: v.id, name: v.name, on: old[v.id] ? !!old[v.id].on : true })) });
    $('#vpnMsg').innerHTML = r.ok ? E(msg || `${(r.list || []).length} cấu hình VPN`) : `<span class="bad">${E(r.why)}</span>`; render(true);
  }
  $('#cIpMode').onchange = e => { eng.setCfg({ ipMode: e.target.value }); if (e.target.value === 'gate' && eng.state().cfg.vpnN > 3) eng.setCfg({ vpnN: 3 }); render(true); if (e.target.value === 'vpn' && !(eng.state().cfg.vpnList || []).length) vpnReload(); };
  $('#cGateCc').onchange = e => eng.setCfg({ gateCc: e.target.value });
  $('#gateTry').onclick = async e => { e.target.disabled = true; $('#gateMsg').textContent = 'đang tìm máy chủ VPN Gate… (có thể tới 2–3 phút)';
    const r = await host.vpn({ id: 'gate', gate: true, cc: String(eng.state().cfg.gateCc || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean) }); e.target.disabled = false;
    $('#gateMsg').innerHTML = r.ok ? `<span class="ok">✓ ${E(r.before || '?')} → IP ${E(r.ip)}</span> (${E(r.cc || '')} ${E(r.server || '')} qua ${E(r.via || '?')})` : `<span class="bad">✗ ${E(r.why)}</span>${r.tries ? '<br>' + r.tries.slice(0, 6).map(E).join('<br>') : ''}`; };
  $('#gateOff').onclick = async e => { e.target.disabled = true; const r = await host.vpn(null); e.target.disabled = false; $('#gateMsg').innerHTML = r.ok ? `đã ngắt · IP ${E(r.ip || '?')}` : `<span class="bad">${E(r.why)}</span>`; };
  $('#cIpLoi').onchange = e => eng.setCfg({ ipLoi: e.target.checked });
  $('#cVpnStart').onchange = e => eng.setCfg({ vpnStart: e.target.checked });
  $('#cVpnN').onchange = e => eng.setCfg({ vpnN: Math.max(1, +e.target.value | 0) });
  $('#vpnRe').onclick = () => vpnReload();
  $('#vpnAdd').onclick = async e => { e.target.disabled = true; $('#vpnMsg').textContent = 'chọn tệp .ovpn…';
    const r = await host.vpnImport({ user: $('#vpnUser').value.trim(), pass: $('#vpnPass').value }); e.target.disabled = false; $('#vpnPass').value = '';
    if (!r.ok) { $('#vpnMsg').innerHTML = `<span class="bad">${E(r.why)}</span>`; return; } await vpnReload(`đã thêm ${r.added || 0} cấu hình`); };
  $('#vpnOff').onclick = async e => { e.target.disabled = true; const r = await host.vpn(null); e.target.disabled = false; $('#vpnMsg').innerHTML = r.ok ? `đã ngắt · IP ${E(r.ip || '?')}` : `<span class="bad">${E(r.why)}</span>`; };
  $('#tVpn').onchange = () => { const on = Object.fromEntries($$('#tVpn [data-vid]').map(c => [c.dataset.vid, c.checked])); eng.setCfg({ vpnList: (eng.state().cfg.vpnList || []).map(v => ({ ...v, on: !!on[v.id] })) }); };
  $('#tVpn').onclick = async e => { const b = e.target.closest('[data-vtry]'); if (!b) return; const v = (eng.state().cfg.vpnList || []).find(x => x.id === b.dataset.vtry); b.disabled = true; b.textContent = 'đang nối…';
    const r = await host.vpn(v); b.disabled = false; b.textContent = 'Nối thử'; $('#vpnMsg').innerHTML = r.ok ? `${E(v.name)} → <span class="ok">IP ${E(r.ip)}</span>` : `<span class="bad">${E(v.name)}: ${E(r.why)}</span>`; };
  function renderIp(S) {
    const c = S.cfg, gate = c.ipMode === 'gate', vpn = c.ipMode === 'vpn';
    $('#vpnCommon').style.display = vpn || gate ? '' : 'none'; $('#xenTip').style.display = $('#xenPx').style.display = c.ipMode === 'xen' ? '' : 'none'; $('#cNhomPx').checked = (c.nhomPx | 0) === 4; $('#gateBox').style.display = gate ? '' : 'none';
    if (document.activeElement !== $('#cGateCc')) $('#cGateCc').value = c.gateCc || 'VN,JP,KR,TH';
    if (gate) { let inf = null; try { inf = JSON.parse(call('gateInfo') || 'null'); } catch { } $('#vpnInfo').innerHTML = !inf ? '<span class="bad">⚠ app chưa hỗ trợ VPN Gate</span>' : inf.ok ? `✓ ${E(inf.msg)}` : `<span class="bad">⚠ ${E(inf.why || inf.msg)}</span>`; }
    $('#cIpMode').value = c.ipMode || 'proxy'; $('#cIpLoi').checked = c.ipLoi !== false; $('#cVpnStart').checked = c.vpnStart !== false;
    if (document.activeElement !== $('#cVpnN')) $('#cVpnN').value = c.vpnN || 3;
    $('#vpnBox').style.display = vpn ? '' : 'none'; $('#proxyBox').style.display = vpn || gate ? 'none' : '';
    if (vpn) { const inf = vpnInfo(); $('#vpnInfo').innerHTML = inf.ok ? `✓ ${E(inf.msg || 'OpenVPN sẵn sàng')}` : `<span class="bad">⚠ ${E(inf.why)}</span>`;
      const L = c.vpnList || []; $('#tVpn').innerHTML = L.length ? '<tr><th>Xoay</th><th>Cấu hình VPN</th><th></th></tr>' + L.map(v => `<tr><td><input type="checkbox" data-vid="${E(v.id)}" ${v.on ? 'checked' : ''}></td><td>${E(v.name)}</td><td><button data-vtry="${E(v.id)}">Nối thử</button></td></tr>`).join('') : '<tr><td class="mu">Chưa có cấu hình — bấm "Thêm tệp .ovpn" hoặc "Đọc lại danh sách".</td></tr>'; }
  }
  // ---- ô cài đặt gắn theo data-k (đường dẫn trong cfg, vd "gui.to"); gs.keepVan = gs.keep / 10.000 ----
  const getK = (c, k) => k === 'gs.keepVan' ? Math.round(((c.gs || {}).keep || 0) / 1e4) : k.split('.').reduce((o, x) => (o == null ? o : o[x]), c);
  function setK(k, v) {
    const c = eng.state().cfg; if (k === 'gs.keepVan') { k = 'gs.keep'; v = Math.max(0, +v || 0) * 1e4; }
    const [a, b] = k.split('.'); if (!b) return eng.setCfg({ [a]: v }); eng.setCfg({ [a]: { ...(c[a] || {}), [b]: v } });
  }
  for (const el of $$('[data-k]')) el.onchange = () => setK(el.dataset.k, el.type === 'checkbox' ? el.checked : el.type === 'number' ? (+el.value || 0) : el.value.trim());
  function renderK(S) { for (const el of $$('[data-k]')) { if (document.activeElement === el) continue; const v = getK(S.cfg, el.dataset.k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v; } }
  let proxyDirty = false;
  $('#cIp').onchange = async e => { const on = e.target.checked, vpn = ['vpn', 'gate'].includes(eng.state().cfg.ipMode), xen = eng.state().cfg.ipMode === 'xen';
    if (on && !vpn && !eng.parseProxies($('#cProxy').value, eng.state().cfg.pxKieu).some(x => !x.bad)) { e.target.checked = false; return toast('Dán danh sách proxy trước'); }
    if (on && vpn && eng.state().cfg.ipMode === 'vpn' && !(eng.state().cfg.vpnList || []).some(v => v.on)) { e.target.checked = false; return toast('Thêm / tick ít nhất 1 cấu hình VPN trước'); }
    eng.setCfg({ ip: on }); if (on && !xen && eng.state().cfg.nhom > 3 && await hoi(vpn ? 'Đặt mỗi nhóm 3 acc (đổi VPN mỗi 3 acc)?' : 'Đặt mỗi nhóm 3 acc / 1 IP?')) eng.setCfg({ nhom: 3, vpnN: 3 }); render(true); };
  $('#cNhomPx').onchange = e => { eng.setCfg({ nhomPx: e.target.checked ? 4 : 0 }); };
  $('#cIpHet').onchange = e => { eng.setCfg({ ipHet: e.target.value }); };
  $('#cProxy').oninput = () => { proxyDirty = true; render(true); };
  $('#cProxy').onchange = () => { const t = $('#cProxy').value.trim(); const enc = t ? call('enc', t) : ''; if (t && !enc) return toast('không mã hóa được danh sách proxy'); eng.setCfg({ proxyEnc: enc }); proxyDirty = false; render(true); };
  $('#cProxyTest').onclick = async e => { $('#cProxy').onchange(); e.target.disabled = true; e.target.textContent = 'Đang kiểm…'; const r = await eng.testProxies(); e.target.disabled = false; e.target.textContent = 'Kiểm tra proxy';
    $('#cProxyRes').innerHTML = r.map(x => `<div>${x.k}. ${E(x.label)}: ${x.ok ? `<span class="ok">IP ${E(x.ip)}</span>` : `<span class="bad">${E(x.why)}</span>`}</div>`).join('') || 'danh sách trống'; };
  $('#cAwake').onchange = e => { localStorage.setItem('vll.awake', e.target.checked ? '1' : ''); if (eng.state().run.on) call('keepScreen', e.target.checked); };
  // ---- phát triển nhân vật ----
  const HE = [['kim', 'Kim'], ['moc', 'Mộc'], ['thuy', 'Thủy'], ['hoa', 'Hỏa'], ['tho', 'Thổ']];
  const GIOI = { 'Thiếu Lâm': 'nam', 'Nga My': 'nu', 'Thúy Yên': 'nu' };
  const editing = id => { const a = document.activeElement; return a && a.closest && a.closest('#' + id); };
  function renderPt(S) {
    const c = S.cfg, F = eng.FAC;
    $('#cPhaiOn').checked = !!c.phaiOn; $('#cTnOn').checked = !!c.tnOn; $('#cKnOn').checked = !!c.knOn;
    $('#tPhai').innerHTML = '<tr><th>Hệ</th><th colspan="2">Phái khi lên cấp 10</th></tr>' + HE.map(([h, n]) => `<tr${h === c.he ? ' style="font-weight:600"' : ''}><td>${n}${h === c.he ? ' ★' : ''}</td>${F[h].map(f => `<td><label><input type="radio" name="ph_${h}" value="${E(f)}" ${(c.phai || {})[h] === f ? 'checked' : ''}> ${E(f)}${GIOI[f] ? ` <span class="mu">(${GIOI[f] === 'nam' ? 'Nam' : 'Nữ'})</span>` : ''}</label></td>`).join('')}</tr>`).join('');
    const sel = (c.phai || {})[c.he], g = GIOI[sel];
    $('#phaiNote').innerHTML = (g && g !== c.sex ? `<span class="bad">⚠ ${E(sel)} chỉ nhận ${g === 'nam' ? 'Nam' : 'Nữ'} — nhân vật tạo mới đang chọn ${c.sex === 'nam' ? 'Nam' : 'Nữ'}.</span> ` : '') + '★ = hệ dùng khi tạo nhân vật mới. Acc đã có nhân vật: app chọn phái đã đặt cho hệ của nhân vật đó (theo danh sách game hiện).';
    for (const r of $$('#tPhai input[type=radio]')) r.onchange = () => { const ph = { ...(eng.state().cfg.phai || {}) }; ph[r.name.slice(3)] = r.value; eng.setCfg({ phai: ph }); render(true); };
    if (!editing('tTn')) { $('#tTn').innerHTML = '<tr><th>Từ cấp</th><th>Đến</th><th>Sức</th><th>Thân</th><th>Sinh</th><th>Nội</th><th></th></tr>' + (c.tnRows || []).map((r, k) => `<tr data-k="${k}">${['tu', 'den', 'suc', 'than', 'sinh', 'noi'].map(f => `<td><input type="number" min="0" max="999" data-f="${f}" value="${r[f] | 0}"></td>`).join('')}<td><button data-del="${k}">✕</button></td></tr>`).join('');
      for (const b of $$('#tTn [data-del]')) b.onclick = () => { const rows = (eng.state().cfg.tnRows || []).filter((_, k) => k !== +b.dataset.del); eng.setCfg({ tnRows: rows }); render(true); }; }
    knRenderSel(c);
    if (!editing('tKn')) knRenderTable(c); else knRenderPick(c);
    const sl = S.slots.map((x, i) => x && x.phase === 'ingame' ? `<option value="${i}">ô ${i + 1}: ${E(x.user)}</option>` : '').join('');
    if (!editing('knSlot')) $('#knSlot').innerHTML = sl || '<option value="">(chưa có ô nào trong game)</option>';
  }
  // ---- [LuoiSpeed] kỹ năng theo phái + đường: knSel.fac '' = danh sách Chung (knList như cũ) ----
  const knSel = { fac: '' };
  const knGet = c => { if (!knSel.fac) return c.knList || []; const v = (c.knPhai || {})[knSel.fac] || {}; return ((v.routes || {})[v.duong] || []); };
  function knSet(L) { const c = eng.state().cfg; if (!knSel.fac) return eng.setCfg({ knList: L }); const kp = JSON.parse(JSON.stringify(c.knPhai || {})); const v = kp[knSel.fac] = kp[knSel.fac] || { duong: 'Đường 1', routes: {} }; if (!v.duong) v.duong = 'Đường 1'; v.routes = v.routes || {}; v.routes[v.duong] = L; eng.setCfg({ knPhai: kp }); }
  function knRenderSel(c) {
    if (!editing('knFac')) $('#knFac').value = knSel.fac; $('#knDuongBox').style.display = knSel.fac ? '' : 'none';
    if (knSel.fac) { const v = (c.knPhai || {})[knSel.fac] || { duong: 'Đường 1', routes: {} }, names = [...new Set([...Object.keys(v.routes || {}), v.duong || 'Đường 1'])];
      if (!editing('knDuong')) $('#knDuong').innerHTML = names.map(n => `<option ${n === v.duong ? 'selected' : ''}>${E(n)}</option>`).join(''); }
  }
  $('#knFac').onchange = e => { knSel.fac = e.target.value; render(true); };
  $('#knDuong').onchange = e => { const kp = JSON.parse(JSON.stringify(eng.state().cfg.knPhai || {})); const v = kp[knSel.fac] = kp[knSel.fac] || { routes: {} }; v.duong = e.target.value; v.routes = v.routes || {}; if (!v.routes[v.duong]) v.routes[v.duong] = []; eng.setCfg({ knPhai: kp }); render(true); };
  $('#knDuongAdd').onclick = () => { const n = $('#knDuongTen').value.trim().slice(0, 20); if (!n) return toast('Nhập tên đường (vd Quyền, Côn, Đao) rồi bấm ＋ Đường'); $('#knDuongTen').value = ''; const kp = JSON.parse(JSON.stringify(eng.state().cfg.knPhai || {})); const v = kp[knSel.fac] = kp[knSel.fac] || { routes: {} }; v.routes = v.routes || {}; if (!v.routes[n]) v.routes[n] = []; v.duong = n; eng.setCfg({ knPhai: kp }); render(true); };
  $('#knDuongDel').onclick = async () => { const kp = JSON.parse(JSON.stringify(eng.state().cfg.knPhai || {})); const v = kp[knSel.fac]; if (!v || !v.duong) return; if (!await hoi(`Xóa đường "${v.duong}"?`)) return; delete (v.routes || {})[v.duong]; v.duong = Object.keys(v.routes || {})[0] || ''; if (!v.duong) delete kp[knSel.fac]; eng.setCfg({ knPhai: kp }); render(true); };
  const readTable = (id, fields) => $$(`#${id} tr[data-k]`).map(tr => { const o = {}; for (const f of fields) { const el = tr.querySelector(`[data-f="${f}"]`); o[f] = f === 'ten' ? el.value.trim() : Math.max(0, +el.value | 0); } return o; });
  $('#tTn').onchange = () => { eng.setCfg({ tnRows: readTable('tTn', ['tu', 'den', 'suc', 'than', 'sinh', 'noi']) }); };
  // [1.8.2] bảng chiêu như Doanh Trại / Mộ Binh: chọn chiêu theo thứ tự 1-2-3…, mỗi chiêu "Luôn max" hoặc "Tới cấp N", ↑ ↓ ✕, Xóa hết để cài lại
  const knDsOf = c => { const D = c.knDs || {}; if (knSel.fac) return D[knSel.fac] || []; const seen = new Set(), out = []; for (const L of Object.values(D)) for (const x of L || []) if (!seen.has(x.ten)) { seen.add(x.ten); out.push(x); } return out; };
  function knRenderPick(c) {
    const L = knGet(c), ds = knDsOf(c);
    const have = new Set(L.map(x => x.ten)), rest = ds.filter(x => !have.has(x.ten));
    if (!editing('knPick')) $('#knPick').innerHTML = `<option value="">＋ Chọn chiêu ${L.length + 1}…${ds.length ? '' : ' (bấm Quét kỹ năng trước)'}</option>` + rest.map(x => `<option value="${E(x.ten)}">${x.duong ? E(x.duong) + ' · ' : ''}${x.lv ? (x.lv === 1 ? 'Nhập môn' : x.lv === 55 ? 'Trấn Phái' : 'Lv' + x.lv) + ' · ' : ''}${E(x.ten)}${x.danh === true ? ' (đánh)' : x.danh === false ? ' (hỗ trợ)' : ''}</option>`).join('')
      + (rest.length > 1 ? `<option value="*">＋ Thêm tất cả ${rest.length} chiêu còn lại</option>` : '');
  }
  function knRenderTable(c) {
    const L = knGet(c), ds = knDsOf(c), info = new Map(ds.map(x => [x.ten, x]));
    const tag = x => { const i = info.get(x.ten); return i ? `<span class="mu">${i.duong ? E(i.duong) + ' · ' : ''}${i.lv ? (i.lv === 1 ? 'Nhập môn' : i.lv === 55 ? 'Trấn Phái' : 'Lv' + i.lv) : ''}${i.danh === true ? ' · đánh' : i.danh === false ? ' · hỗ trợ' : ''}</span>` : ''; };
    $('#tKn').innerHTML = L.length ? '<tr><th>#</th><th>Chiêu</th><th>Tăng</th><th></th></tr>' + L.map((x, k) => { const mx = (x.max | 0) > 0;
      return `<tr data-k="${k}"><td><b>${k + 1}</b></td><td><input class="t" data-f="ten" value="${E(x.ten)}"> ${tag(x)}</td>`
        + `<td><select data-f="mode"><option value="max" ${mx ? '' : 'selected'}>Luôn max</option><option value="cap" ${mx ? 'selected' : ''}>Tới cấp</option></select>${mx ? ` <input type="number" min="1" max="99" data-f="max" value="${x.max | 0}">` : ''}</td>`
        + `<td style="white-space:nowrap"><button data-up="${k}" ${k ? '' : 'disabled'}>↑</button> <button data-dn="${k}" ${k < L.length - 1 ? '' : 'disabled'}>↓</button> <button data-del="${k}">✕</button></td></tr>`; }).join('')
      : '<tr><td class="mu">Chưa chọn chiêu nào — app tự cộng theo phái (chiêu đánh cột cao nhất). Muốn tự sắp: Quét kỹ năng rồi chọn chiêu ở ô ＋ Chọn chiêu.</td></tr>';
    knRenderPick(c);
    const lai = () => { const a = document.activeElement; if (a && a.closest && a.closest('#tKn')) a.blur(); render(true); };   // nút trong bảng còn giữ focus → bỏ focus rồi vẽ lại
    const mv = (k, d) => { const L2 = [...knGet(eng.state().cfg)], j = k + d; if (j < 0 || j >= L2.length) return; [L2[k], L2[j]] = [L2[j], L2[k]]; knSet(L2); lai(); };
    for (const b of $$('#tKn [data-del]')) b.onclick = () => { knSet(knGet(eng.state().cfg).filter((_, k) => k !== +b.dataset.del)); lai(); };
    for (const b of $$('#tKn [data-up]')) b.onclick = () => mv(+b.dataset.up, -1);
    for (const b of $$('#tKn [data-dn]')) b.onclick = () => mv(+b.dataset.dn, 1);
  }
  $('#tKn').onchange = e => {
    const L = $$('#tKn tr[data-k]').map(tr => { const ten = tr.querySelector('[data-f="ten"]').value.trim(), mode = tr.querySelector('[data-f="mode"]').value, n = tr.querySelector('[data-f="max"]');
      return { ten, max: mode === 'max' ? 0 : Math.max(1, Math.min(99, n ? +n.value | 0 : 0) || 20) }; }).filter(x => x.ten);
    knSet(L); if (e.target.dataset.f === 'mode') { e.target.blur(); render(true); }   // hiện / ẩn ô số cấp
  };
  $('#knPick').onchange = e => { const v = e.target.value; e.target.value = ''; if (!v) return; const c = eng.state().cfg, L = knGet(c), have = new Set(L.map(x => x.ten));
    const add = v === '*' ? knDsOf(c).filter(x => !have.has(x.ten)).map(x => ({ ten: x.ten, max: 0 })) : have.has(v) ? [] : [{ ten: v, max: 0 }];
    knSet([...L, ...add]); render(true); };
  $('#knXoa').onclick = async () => { if (!knGet(eng.state().cfg).length) return; if (!await hoi(`Xóa hết chiêu${knSel.fac ? ' của phái / đường đang chọn' : ' danh sách Chung'} để chọn lại từ đầu?`)) return; knSet([]); render(true); };
  $('#tnAdd').onclick = () => { const rows = [...(eng.state().cfg.tnRows || [])], last = rows[rows.length - 1]; rows.push(last ? { ...last, tu: (last.den | 0) + 1, den: (last.den | 0) + 50 } : { tu: 1, den: 200, suc: 0, than: 0, sinh: 2, noi: 3 }); eng.setCfg({ tnRows: rows }); render(true); };
  for (const b of $$('#tnPre button')) b.onclick = () => { const [suc, than, sinh, noi] = b.dataset.p.split(',').map(Number); const rows = (eng.state().cfg.tnRows || []).length ? eng.state().cfg.tnRows.map(r => ({ ...r, suc, than, sinh, noi })) : [{ tu: 1, den: 200, suc, than, sinh, noi }]; eng.setCfg({ tnRows: rows, tnOn: true }); render(true); };
  $('#knAdd').onclick = () => { knSet([...knGet(eng.state().cfg), { ten: '', max: 0 }]); render(true); setTimeout(() => { const ins = $$('#tKn input.t'); if (ins.length) ins[ins.length - 1].focus(); }, 50); };
  $('#knQuet').onclick = async e => { const i = $('#knSlot').value; if (i === '') return toast('Chưa có ô nào trong game — bấm ▶ Chạy trước'); e.target.disabled = true; $('#knMsg').textContent = 'đang quét…';
    const r = await eng.quetKn(+i); e.target.disabled = false;
    if (!r.ok) { $('#knMsg').innerHTML = `<span class="bad">${E(r.why)}</span>`; return; }
    // [1.8.2] quét chỉ nạp danh sách để chọn (không tự đổ hết vào bảng) — chọn chiêu theo thứ tự ở ô ＋ Chọn chiêu
    const fac = r.fac || knSel.fac || '_', D = JSON.parse(JSON.stringify(eng.state().cfg.knDs || {})); D[fac] = r.list.map(x => ({ ten: x.ten, lv: x.lv | 0, danh: x.danh, duong: x.duong || '' }));
    if (r.fac && !knSel.fac && $(`#knFac option[value="${r.fac}"]`)) knSel.fac = r.fac;   // tự chuyển sang phái của ô vừa quét
    eng.setCfg({ knDs: D }); $('#knMsg').textContent = `quét được ${r.list.length} chiêu${r.free != null ? ` · còn ${r.free} điểm` : ''} — chọn chiêu 1, 2, 3… ở ô ＋ Chọn chiêu`; render(true); };
  bind('#cPhaiOn', 'phaiOn'); bind('#cTnOn', 'tnOn'); bind('#cKnOn', 'knOn');
  function renderCfg(S) {
    const c = S.cfg; renderPt(S); renderIp(S); renderK(S);
    for (const r of $$('input[name=cheDo]')) r.checked = r.value === (c.cheDo || 'day-du');
    $('#cDkUt').checked = !!c.dkUyThac; $('#cDkUt').disabled = c.cheDo !== 'dang-ky'; $('#cLoc').value = c.locAcc || 'tatca'; $('#cLoc').disabled = c.cheDo === 'dang-ky';
    chips($('#cNhom'), [3, 4, 5, 6, 7, 8], c.nhom, v => eng.setCfg({ nhom: v }));
    $('#cIp').checked = !!c.ip; $('#cIpHet').value = c.ipHet || 'dung';
    if (document.activeElement !== $('#cProxy') && !proxyDirty) { $('#cProxy').value = c.proxyEnc ? (call('dec', c.proxyEnc) || '') : ''; }
    const L = eng.parseProxies($('#cProxy').value, eng.state().cfg.pxKieu), good = L.filter(x => !x.bad).length, badL = L.filter(x => x.bad);
    $('#cProxyInfo').innerHTML = `${good} proxy hợp lệ${badL.length ? ` · <span class="bad">${badL.length} dòng lỗi: ${E(badL[0].bad)}</span>` : ''}${good && S.accs.length ? ` · ${Math.ceil(S.accs.filter(a => !a.off).length / c.nhom)} nhóm / lượt` : ''}`;
    chips($('#cPhutQ'), [1, 2, 3, 5, 10, 15, 30, 60, 90, 120, 180], c.phut, v => eng.setCfg({ phut: v }), v => v + "'");
    for (const [s, k] of [['#cLap', 'lap'], ['#cDk', 'dangKy'], ['#cTao', 'taoNv'], ['#cKnb', 'knb'], ['#cHb', 'hb'], ['#cUt', 'uyThac'], ['#cThe', 'the']]) $(s).checked = !!c[k];
    $('#cTheK').value = c.theKhong || 'giu'; $('#theBox').style.opacity = c.knb ? 1 : .45;
    for (const [s, k] of [['#cPhut', 'phut'], ['#cVao', 'vaoGame'], ['#cHe', 'he'], ['#cSex', 'sex'], ['#cTen', 'tenKieu'], ['#cTenTien', 'tenTien']]) if (document.activeElement !== $(s)) $(s).value = c[k];
    $('#cTenTien').style.display = c.tenKieu === 'tien' ? '' : 'none';
    $('#cAwake').checked = !!localStorage.getItem('vll.awake');
  }
  // ---- Nhật ký ----
  $('#clr').onclick = () => { eng.clearLog(); render(true); };
  $('#soi').onclick = () => { const s = eng.state().soi; if (!s.length) return toast('chưa có bản Soi nào — mở 1 ô game rồi bấm nút 📷 Soi'); call('share', JSON.stringify(s, null, 1), 'soi-vll-android.json'); };
  function renderLog(S) { $('#logs').textContent = S.logs.join('\n') || '(trống)'; }
  // ---- vẽ ----
  function render(force) {
    if (!force && !dirty && !eng.state().run.on) return; dirty = false;
    const S = eng.state(); S.cfg.awake = !!localStorage.getItem('vll.awake');
    const tab = ($('nav button.on') || {}).dataset.t;
    renderRun(S); if (tab === 'acc' || force) renderAcc(S); if (tab === 'cfg' || force) renderCfg(S); if (tab === 'log' || force) renderLog(S);
    if (wasOn && !S.run.on) { call('keepScreen', false); call('keepAlive', false); }   // chạy xong → thả màn hình + dịch vụ nền
    wasOn = S.run.on;
  }
  setInterval(() => render(false), 1000);
  render(true);
  window.__vllEngine = eng;
})();
