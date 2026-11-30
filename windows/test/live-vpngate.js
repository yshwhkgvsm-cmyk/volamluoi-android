// Thử THẬT trên máy Windows (GitHub windows-latest, có quyền admin): đổi VPN Gate liên tiếp, mỗi lần phải ra IP công khai mới.
// Đạt khi đổi thành công ≥ 5 lần (mặc định thử 6 lần đổi). Ghi kết quả ra vpngate-live.txt.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { createGate } = require('../vpngate');
const WANT = +(process.env.VLL_WANT || 6), ROUNDS = +(process.env.VLL_ROUNDS || 8), L2TP = process.env.VLL_L2TP === '1';
const out = [];
const log = m => { const s = new Date().toISOString().slice(11, 19) + ' ' + m; console.log(s); out.push(s); };
(async () => {
  const gate = createGate({ dataDir: path.join(os.tmpdir(), 'vll-live'), log, verbose: process.env.VLL_VERBOSE === '1' });
  const inf = await gate.ovpnInfo(true); log('OpenVPN: ' + JSON.stringify(inf));
  const goc = await gate.publicIp(); log('IP gốc: ' + goc);
  const all = await gate.list(); log(`danh sách VPN Gate: ${all.length} máy chủ (${[...new Set(all.map(s => s.cc))].slice(0, 15).join(',')}…), có cấu hình OpenVPN: ${all.filter(s => s.ovpn).length}`);
  const ips = new Set([goc]); let ok = 0, tried = 0; const rows = [];
  for (let k = 1; k <= ROUNDS; k++) {
    const t0 = Date.now();
    const r = await gate.next({ cc: ['JP', 'KR', 'VN', 'TH', 'US'], max: 12, l2tp: L2TP });
    tried++;
    const sec = Math.round((Date.now() - t0) / 1000);
    if (r.ok) {
      const fresh = !ips.has(r.ip); ips.add(r.ip);
      if (fresh) ok++;
      rows.push(`lần ${k}: ✓ ${r.before} → ${r.ip} (${r.cc} ${r.server} qua ${r.via}, ${sec}s, thử ${r.tries.length + 1} máy)${fresh ? '' : ' ⚠ IP trùng lần trước'}`);
    } else rows.push(`lần ${k}: ✗ ${r.why} (${sec}s) · ${(r.tries || []).slice(0, 4).join(' | ')}`);
    log(rows[rows.length - 1]);
  }
  await gate.off();
  const back = await gate.publicIp(); log(`ngắt VPN → IP ${back} ${back === goc ? '(về IP gốc ✓)' : '(⚠ khác IP gốc)'}`);
  const pass = ok >= WANT && back === goc;
  log(`KẾT QUẢ: đổi thành công ${ok}/${tried} lần, ${ips.size - 1} IP khác nhau · ${pass ? 'ĐẠT' : 'CHƯA ĐẠT'} (cần ≥ ${WANT} và ngắt xong về IP gốc)`);
  fs.writeFileSync('vpngate-live.txt', out.join('\n') + '\n');
  process.exit(pass ? 0 : 1);
})().catch(e => { log('LỖI: ' + (e && e.stack || e)); fs.writeFileSync('vpngate-live.txt', out.join('\n') + '\n'); process.exit(1); });
