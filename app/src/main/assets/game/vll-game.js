/* Võ Lâm Lười Android — phần chạy trong game. Gói tự động từ LuoiSpeed V1.0 (V11.20.1) + phần Android. 2026-12-02 */
(function () {
'use strict';
if (window.top !== window || window.__vllGame) return; window.__vllGame = 1;
if (!window.VLLAndroid) { console.warn('[VLL] thiếu cầu nối Android'); return; }
const __defs = {}, __cache = {};
function __req(name) {
  if (name === 'electron') return __electron;
  const k = name.replace(/\.js$/, '');
  if (!(k in __defs)) throw new Error('[VLL] thiếu mô-đun ' + name);
  if (__cache[k]) return __cache[k].exports;
  const module = { exports: {} }; __cache[k] = module; __defs[k](module, module.exports, __req); return module.exports;
}
// ---- thay cho require('electron') trong WebView Android ----
// Ô game → app: VLLAndroid.send(JSON [kênh, ...tham số]); app → ô game: window.__vllIpc(kênh, [tham số]).
const __listeners = {};
function __vllSend(ch, ...args) { try { window.VLLAndroid.send(JSON.stringify([ch, ...args])); } catch (e) { console.warn('[VLL] gửi lỗi', ch, e); } }
window.__vllIpc = function (ch, args) {
  const ls = __listeners[ch]; if (!ls) return 0;
  for (const f of ls.slice()) { try { f({ sender: null }, ...(Array.isArray(args) ? args : [])); } catch (e) { console.error('[VLL] lỗi xử lý', ch, e); } }
  return ls.length;
};
const __electron = {
  ipcRenderer: {
    on(ch, f) { (__listeners[ch] = __listeners[ch] || []).push(f); return this; },
    once(ch, f) { const g = (...a) => { this.removeListener(ch, g); f(...a); }; return this.on(ch, g); },
    removeListener(ch, f) { const ls = __listeners[ch]; if (ls) { const i = ls.indexOf(f); if (i >= 0) ls.splice(i, 1); } return this; },
    send(ch, ...args) { __vllSend(ch, ...args); },
    sendSync(ch) { if (ch === 'lab:mod:preloads') return []; try { return JSON.parse(window.VLLAndroid.sync(ch) || 'null'); } catch { return null; } },
    invoke(ch) {
      if (ch === 'bot:creds') { try { return Promise.resolve(JSON.parse(window.VLLAndroid.creds() || 'null')); } catch { return Promise.resolve(null); } }
      return Promise.resolve(null);
    }
  },
  webFrame: { getZoomFactor: () => 1 }
};

__defs["./tasks"] = function (module, exports, require) {
// Logic tự động cho Võ Lâm Idle. Chạy trong trang game (preload, contextIsolation: false).
// Game có sẵn "Chế Độ" (Luyện Công / Phó Bản / Nhiệm Vụ / Leo Tháp) nên bot chỉ đổi chế độ rồi chờ game tự làm.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);
const $ = (s) => document.querySelector(s);
const visible = (el) => !!el && el.getClientRects().length > 0;
const state = { task: '', paused: false, onLog: null };
const log = (...a) => { console.log('[bot]', ...a); try { state.onLog?.(a.join(' ')); } catch {} };

async function waitFor(sel, timeout = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { const el = $(sel); if (visible(el)) return el; await sleep(150); }
  return null;
}
async function waitGone(sel, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (!visible($(sel))) return true; await sleep(200); }
  return false;
}
async function click(el) {
  if (!el) return false;
  el.click();
  await sleep(rnd(300, 800));
  return true;
}
function setVal(el, v) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------- thời gian (giờ Việt Nam GMT+7, không phụ thuộc múi giờ máy) ----------
const vnDate = () => new Date(Date.now() + 7 * 3600e3);
const today = () => vnDate().toISOString().slice(0, 10);
const weekKey = () => String(Math.floor((vnDate() - Date.UTC(1970, 0, 5)) / (7 * 864e5)));   // tuần bắt đầu thứ Hai
const vnMinutes = () => { const d = vnDate(); return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60; };
const flag = (k) => localStorage.getItem('bot_' + k);
const setFlag = (k, v) => localStorage.setItem('bot_' + k, v);

// ---------- chế độ của game ----------
const curMode = () => $('#mswMenu [data-msw].on')?.dataset.msw || null;   // farm | dg | quest | tower
// [LITE v10.9] lệnh ẩn #vlmAuto của game (bản 990+): làm việc không cần mở bảng / bấm giao diện
async function vlmApi(act, arg = {}, ms = 15000) {
  const b = document.createElement('button'); b.id = 'vlmAuto'; b.type = 'button'; b.style.display = 'none';
  b.dataset.act = act; b.dataset.arg = JSON.stringify(arg || {});
  (document.body || document.documentElement).appendChild(b);
  try {
    b.click(); const end = Date.now() + ms;
    while (!b.dataset.xong && Date.now() < end) await sleep(120);
    if (!b.dataset.xong) return { ok: false, why: 'hết giờ' };
    try { return JSON.parse(b.dataset.kq || '{}'); } catch { return { ok: false, why: 'kết quả lạ' }; }
  } finally { b.remove(); }
}
let modeSetAt = 0;   // [LITE v10.10] lúc client đổi chế độ (để phân biệt với game tự đổi khi gục ở Tháp)
async function setMode(m) {
  if (curMode() === m) return true;
  modeSetAt = Date.now();
  { // [LITE v10.9] đổi chế độ bằng lệnh ẩn: không mở menu, không giật chuột khi bạn đang xem; game cũ không có lệnh → bấm menu như trước
    const r = await vlmApi('cheDo', { m });
    if (r.ok) { await sleep(800); const ok = r.m === m; log(ok ? 'đã chuyển chế độ: ' + m : `chuyển chế độ ${m} chưa được (đang ở ${r.m})`); return ok; }
    if (!/lệnh lạ|hết giờ/.test(r.why || '')) { log(`chuyển chế độ ${m} chưa được: ${r.why || '?'}`); return false; }
  }
  const menu = $('#mswMenu');
  if (menu?.classList.contains('hidden')) { await click($('#mswBtn')); await sleep(300); }
  const b = $(`#mswMenu [data-msw="${m}"]`);
  if (!b) { log('không thấy nút chế độ', m); return false; }
  await click(b);
  await sleep(1500);
  if (menu && !menu.classList.contains('hidden')) await click($('#mswBtn'));   // đóng menu nếu còn mở
  const ok = curMode() === m;
  log(ok ? 'đã chuyển chế độ: ' + m : `chuyển chế độ ${m} chưa được (đang ở ${curMode()})`);
  return ok;
}

// ---------- bảng Nhiệm vụ (chỉ dùng cho Dã Tẩu trả nhiệm vụ và Boss tuần) ----------
let botOpened = false;
const panelOpen = () => visible($('#u20wh')) && visible($('#t-quest'));
async function openQuest(sub) {
  if (!panelOpen()) {
    await click($('#actBtn'));
    if (!await waitFor('#t-quest', 2500)) {
      await click($('#u20menu [data-u="quest"]') || $('#tabs [data-t="quest"]'));
      if (!await waitFor('#t-quest', 2500)) return false;
    }
    botOpened = true;
  }
  const tab = $(`[data-qt="${sub}"]`);
  if (!tab) return false;
  if (!tab.classList.contains('on')) { await click(tab); await sleep(300); }
  return true;
}
async function closePanel() {                       // chỉ đóng bảng do bot mở, không đóng bảng bạn đang xem
  if (!botOpened) return;
  const x = $('#u20wx');
  if (visible(x)) await click(x);
  botOpened = false;
}
const hasDot = (sel) => !!$(sel)?.classList.contains('on');   // chấm đỏ = class "on"

// ---------- Dã Tẩu: trả nhiệm vụ khi có chấm đỏ ----------
// Dã Tẩu: game hiển thị tối đa 3 thưởng ở các nút .dtopt sau khi nhiệm vụ hoàn thành.
// Không thay đổi phép tính thưởng; chỉ ưu tiên click vào một nút đang có thật.
const DT_TYPES = { xp:/kinh nghiệm/i, item:/vật phẩm/i, gold:/tiền/i, luck:/thử vận may/i };
const REWARD_DEFAULT = ['xp', 'item', 'gold', 'luck'];
function rewardOrder(cfg) {
  const input=Array.isArray(cfg.dtRewardOrder)?cfg.dtRewardOrder:[cfg.dtReward||'xp'];
  return [...new Set([...input,...REWARD_DEFAULT].filter(k=>DT_TYPES[k]))];
}
function chooseReward(buttons, cfg) {
  const valid=buttons.filter(b=>b && !b.disabled && (!b.getClientRects || visible(b)));
  for(const type of rewardOrder(cfg)) {
    const found=valid.find(b=>DT_TYPES[type].test(b.textContent||''));
    if(found) return found;
  }
  return valid[0] || null;
}
async function manualRewardMode() {
  const self=$('#dtSelf');
  // dtSelf.checked = true -> game đặt dt.auto=false: hiện 3 lựa chọn thủ công.
  if (self && !self.checked) { self.checked=true; self.dispatchEvent(new Event('change',{bubbles:true})); await sleep(200); }
}
let rewardPrepared=false;
async function prepareRewardSelection() {
  if(rewardPrepared)return;
  if(!await openQuest('dt'))return;
  const self=await waitFor('#dtSelf',1200);
  if(!self) return;
  await manualRewardMode();
  rewardPrepared=true;
  await closePanel();
}
async function doDaTau(cfg) {
  if (!await openQuest('dt')) return;
  await waitFor('#dtSelf');
  await manualRewardMode();
  let done=0;
  for(let i=0;i<45;i++) {
    if(!await openQuest('dt')) break;
    await manualRewardMode();
    // Quan trọng: chọn ngay nút thưởng thực tế khi game có thể trả nhiệm vụ.
    const chosen=chooseReward([...document.querySelectorAll('#t-quest .dtopt')],cfg);
    if(chosen) { await click(chosen); done++; await sleep(500); continue; }
    const btn=$('#dtDo'); if(!btn || btn.disabled) break;
    await click(btn); done++; await sleep(rnd(450,900));
  }
  if(done) log('Dã Tẩu: xử lý',done,'lượt theo ưu tiên thưởng');
  // Không bấm #dtCancel (mất chuỗi) hoặc #dtLdt (tốn Lệnh Bài).
}

// ---------- Boss tuần ----------
async function doBossTuan() {
  const stat=readGame();
  if(!stat || stat.wbDone) return !!stat?.wbDone;
  if (!await openQuest('wb')) return false;
  const claim=$('#wbClaim');
  if(claim && !claim.disabled){
    await click(claim);
    if(readGame()?.wbDone){log('Boss tuần đã nhận rương và hoàn thành');return true;}
  }
  const remaining=readGame()?.wbRemaining;
  if(remaining===0){log('Boss tuần đã hết lượt, chờ rương có thể nhận');return false;}
  const go=$('#wbGo');
  if(!go || go.disabled){log('Boss tuần: chưa đủ điều kiện khiêu chiến hoặc đang đánh');return false;}
  await click(go);
  log('Boss tuần: đã yêu cầu bắt đầu một lượt, còn',remaining,'lượt trước khi vào');
  // Boss chạy bên trong game. Tránh bấm liên tục trong suốt trận và không đánh dấu hoàn thành sớm.
  return false;
}

// ---------- Boss Hoàng Kim: về luyện công quanh giờ boss ----------
const {readGame} = require('./game-progress');
const BOSS_HK = [12 * 60, 15 * 60 + 30, 19 * 60 + 30, 22 * 60];
const LEAD=1,LEN=30,TAIL=1;
const activeBossWindow = () => {
  const n=vnMinutes(); const index=BOSS_HK.findIndex(t=>n>=t-LEAD && n<t+LEN+TAIL);
  return index<0 ? null : {index, end:(BOSS_HK[index]+LEN)*60000};
};
const inBossWindow=()=>!!activeBossWindow();
const minsToBoss=()=>{ const n=vnMinutes(),next=BOSS_HK.find(t=>t-LEAD>n); return (next??BOSS_HK[0]+1440)-LEAD-n; };
let lastBossReturnKey=null;
function bossCompletedHere() {
  const g=readGame()?.gb, w=activeBossWindow();
  if(!g || !w || !g.done) return false;
  const d=vnDate(), start=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())).getTime();
  const expectedEnd=start + (BOSS_HK[w.index]+LEN)*60000 - 7*3600000;
  return Math.abs(g.end-expectedEnd)<1000 && g.key.endsWith('#'+w.index);
}
// ---------- tiện ích ----------
async function ensureAuto() {                                 // nút "Auto" (tự động đánh) phải đang bật
  const b = $('#ctrlBtn');
  if (b && visible(b) && !b.classList.contains('on')) { await click(b); log('bật Auto đánh'); }
}
// đổi sang chế độ rồi chờ game tự quay về Luyện Công. true = xong; false = bị ngắt/quá giờ
async function runModeTask(cfg, mode, label, maxMs) {
  if (!await setMode(mode)) return false;
  log(label + ': bắt đầu');
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    await sleep(5000);
    if (state.paused) return false;
    if (curMode() !== mode) { log(label + ': xong'); return true; }
    if (cfg.bossHK && inBossWindow()) { log(label + ': dừng vì đến giờ Boss Hoàng Kim'); await setMode('farm'); return false; }
  }
  log(label + ': quá thời gian chờ');
  await setMode('farm');
  return false;
}
const towerLog = [];
async function goTower() {                                    // tránh vòng lặp gục ngã liên tục
  const now = Date.now();
  while (towerLog.length && now - towerLog[0] > 600000) towerLog.shift();
  if (curMode() === 'tower') return true;
  if (towerLog.length >= 4) return false;
  const ok = await setMode('tower');
  if (ok) towerLog.push(now);
  return ok;
}

// ---------- vòng chính ----------
async function loop(cfg) {
  let busy = false;
  const cool = {};
  const ready = (k) => !(cool[k] > Date.now());
  const later = (k, ms) => { cool[k] = Date.now() + ms; };
  const tick = async () => {
    if (busy) return;
    if (state.paused) { state.task = 'Tạm dừng'; return; }
    busy = true;
    try {
      // Tắt chọn thưởng mặc định của game NGAY KHI bật Dã Tẩu, trước khi trả nhiệm vụ đầu.
      if (cfg.dt) await prepareRewardSelection();
      if (cfg.autoFight !== false) await ensureAuto();

      if (cfg.bossHK && inBossWindow()) {
        const window=activeBossWindow();
        const key=today()+':'+window.index;
        if (bossCompletedHere()) {
          state.task='Boss Hoàng Kim hoàn thành';
          if (lastBossReturnKey !== key) {
            lastBossReturnKey=key;
            const next=['farm','tower','quest','dg'].includes(cfg.bossReturn)?cfg.bossReturn:'farm';
            await setMode(next);
            state.task='Sau Boss HK: '+next;
            log('Boss HK đã hạ, chuyển về chế độ',next);
          }
        } else if (lastBossReturnKey !== key) {
          state.task = 'Boss Hoàng Kim (luyện công)';
          await setMode('farm');
          const town=$('#townBar');
          if(town && !town.classList.contains('hidden')) await click($('#bBack'));
        }
      } else {
        const safe = !cfg.bossHK || minsToBoss() > 2;

        if (cfg.dt && hasDot('#dotQuest') && ready('dtdot')) {
          state.task = 'Dã Tẩu (trả nhiệm vụ)';
          await doDaTau(cfg); await closePanel();
          later('dtdot', 120000);
        }
        if (cfg.dt && safe && flag('quest_done') !== today() && ready('quest')) {
          state.task = 'Nhiệm vụ ngày';
          if (await runModeTask(cfg, 'quest', 'Nhiệm vụ ngày', 40 * 60e3)) setFlag('quest_done', today());
          else later('quest', 10 * 60e3);
        }
        if (cfg.dg && safe && !readGame()?.dgDone && flag('dg_done') !== today() && ready('dg')) {
          state.task = 'Phó bản';
          await runModeTask(cfg, 'dg', 'Phó bản', 45 * 60e3);
          if(readGame()?.dgDone)setFlag('dg_done', today());
          else later('dg', 10 * 60e3);
        }
        if (cfg.wb && safe && !readGame()?.wbDone && flag('wb_done') !== weekKey() && ready('wb')) {
          state.task = 'Boss tuần';
          await setMode('farm');
          await doBossTuan(); await closePanel();
          if(readGame()?.wbDone)setFlag('wb_done', weekKey());
          else later('wb', 5 * 60e3);
        }
        if (cfg.tower) {
          if (ready('tower')) {
            const ok = await goTower();
            state.task = ok ? 'Leo tháp' : 'Luyện công (tháp tạm nghỉ)';
            if (!ok) later('tower', 120000);
          }
        } else state.task = 'Luyện công';
      }
    } catch (e) { console.error('[bot] lỗi tick', e); }
    busy = false;
  };
  await tick();
  setInterval(tick, 15000);
}


// Một lần duy nhất: nhấn Luyện Công chọn bãi theo index của window.JW.zones.
// Bấm lại nếu game đã chuyển chế độ/map. Không tạo vòng lặp điều hướng liên tục.
let movingFarm=false;
async function farmOnce(mapIndex, altIndex=0) {
  if(movingFarm)return false;
  movingFarm=true;
  try {
    // Dùng dữ liệu JW runtime làm nguồn xác thực; file maps chỉ dùng làm dự phòng.
    const live=window.JW;
    const main=live?.zones?.[mapIndex];
    const alt=altIndex ? live?.zalt?.[mapIndex]?.[altIndex-1] : main;
    const target=alt || require('./maps.json').find(m=>m.index===mapIndex&&m.altIndex===altIndex);
    if(!target) {log('Bãi luyện công không hợp lệ:',mapIndex,altIndex);return false;}
    if(!await setMode('farm'))return false;
    const selector=`#u20zl .zrow[data-z="${mapIndex}"]`;
    let row=$(selector), list=$('#u20zl');
    if(!list || list.classList.contains('hidden') || !visible(row))await click($('#u20zb'));
    row=await waitFor(selector,3500);
    if(!row || row.disabled) {log('Bãi luyện công chưa mở khóa:',target.n||target.name);return false;}
    // data-zf nằm trong nút .zrow: gọi handler trực tiếp để không click nhầm map gốc.
    if((live?.zalt?.[mapIndex]||[]).length){
      let chip=$(`#u20zl [data-za="${mapIndex}:${altIndex}"]`);
      if(!chip){const fold=row.querySelector(`[data-zf="${mapIndex}"]`);if(fold && typeof fold.onclick==='function'){fold.onclick();await sleep(250);}}
      chip=await waitFor(`#u20zl [data-za="${mapIndex}:${altIndex}"]`,1500);
      if(chip && !chip.disabled)await click(chip);
      else if(altIndex===0)await click(row);
      else{log('Không có bản đồ phụ hoặc chưa được mở:',target.n||target.name);return false;}
    } else if(altIndex===0)await click(row);
    else {log('Bản đồ phụ không còn ở dữ liệu game mới');return false;}
    if($('#ctrlBtn') && !$('#ctrlBtn').classList.contains('on')) await ensureAuto();
    log('Luyện công: đã yêu cầu chuyển tới',target.n||target.name);
    return true;
  } catch(e){log('Lỗi chuyển map:',e.message);return false;}
  finally {movingFarm=false;}
}

module.exports = { modeSetAt: () => modeSetAt, vlmApi, loop, state, log, sleep, waitFor, waitGone, setVal, click, $, visible, setMode, curMode, farmOnce, chooseReward, rewardOrder, bossCompletedHere };

};
__defs["./game-progress"] = function (module, exports, require) {
// Đọc trạng thái game theo cùng slot với extension; không viết vào file lưu game.
'use strict';
const dungeons = [
{id:'dvc',lv:20}, {id:'tbk',lv:50}, {id:'lal',lv:80}, {id:'pdq',lv:110}, {id:'kct',lv:140}, {id:'mcb',lv:170}, {id:'hsl',lv:190}
];
const valid = n => Number.isFinite(Number(n)) ? Number(n) : 0;
function activeSlot(store = localStorage, session = sessionStorage) {
  const file = n => n > 0 ? 'jxidle_' + (n + 1) : 'jxidle';
  const has = n => !!store.getItem(file(n));
  const ss = session.getItem('jxidle_in');
  if (ss !== null && Number.isInteger(+ss) && +ss >= 0 && +ss < 3 && has(+ss)) return file(+ss);
  const ls = store.getItem('jxidle_slot');
  if (ls !== null && Number.isInteger(+ls) && +ls >= 0 && +ls < 3) return file(+ls);
  for(let n=0;n<3;n++) if(has(n)) return file(n);
  return 'jxidle';
}
function readGame(store = localStorage, session = sessionStorage, now = new Date()) {
  try {
    const raw=store.getItem(activeSlot(store, session)); if(!raw)return null;
    const parsed=JSON.parse(raw); const D=JSON.parse(parsed.d);
    if (!D || !D.fac) return null;
    const today = `${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`;
    const monday = new Date(now); monday.setHours(0,0,0,0); monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
    const week = `${monday.getFullYear()}-${monday.getMonth()+1}-${monday.getDate()}`;
    const dg = D.dg || {}; const dayFresh=dg.day===today, weekFresh=dg.week===week;
    const info = { mode: D.mode || 'farm', mapIndex: valid(D.stage), gb: D.gb ? { key:String(D.gb.key||''), done:D.gb.done===true, end:valid(D.gb.end) } : null,
      towerBest:valid(D.rw?.stat?.towerBest), dgDone:false, wbDone:false, dgKnown:true, wbKnown:true, dgRemaining:null, wbRemaining:null, wbClaimed:false, wbRank:'' };
    // Phó bản hiện có trong bản game. Nếu thay phiên bản, dùng danh sách đi cùng file maps.
    const eligible=dungeons.filter(x => valid(D.lvl)>=x.lv || valid(D.rw?.stat?.reborn)>0);
    const remain=eligible.map(x => 2 - (dayFresh ? valid(dg.runs?.[x.id]) : 0));
    info.dgRemaining=remain.reduce((a,b)=>a+Math.max(0,b),0);
    info.dgDone=eligible.length>0 && info.dgRemaining===0;
    info.wbRemaining=Math.max(0,3-(weekFresh?valid(dg.wbTries):0));
    info.wbClaimed=weekFresh && dg.wbClaimed===true;
    info.wbRank=weekFresh ? String(dg.wbRank||'') : '';
    info.wbDone=weekFresh && dg.wbClaimed===true && (valid(dg.wbTries)>=3 || dg.wbRank==='S');
    return info;
  } catch { return null; }
}
module.exports = { activeSlot, readGame, dungeons };

};
__defs["./game-commands"] = function (module, exports, require) {
'use strict';
/**
 * V5.6: HTML-first game controller verified against the 21/10 03:55 HTML and app.js.
 * No access to game closure, no private variables, no game mechanics altered.
 * Esc is the documented system-menu shortcut (game Pm("Escape") -> Nl()).
 */
const sleep = ms => new Promise(done => setTimeout(done, ms));
function createGameCommands(doc, hooks = {}) {
  const $ = sel => doc.querySelector(sel);
  const all = sel => Array.from(doc.querySelectorAll(sel));
  function visible(el) {
    if (!el || el.hidden || el.closest?.('[hidden],.hidden')) return false;
    const style=doc.defaultView?.getComputedStyle?.(el);
    return !style || (style.display !== 'none' && style.visibility !== 'hidden');
  }
  const shown = selector => {const el=$(selector);return visible(el)?el:null};
  async function waitFor(get, timeout=6500, ms=130) {
    const end=Date.now()+timeout;
    do {const el=get();if(el)return el;await sleep(ms);}while(Date.now()<end);
    return null;
  }
  function press(el){
    if(!visible(el)||el.disabled||el.getAttribute?.('aria-disabled')==='true')return false;
    el.click();return true;
  }
  function isModal(){return visible($('#modal'));}
  // Chính HTML 03:55: game gắn onclick cho #mBody [data-play] sau khi tạo màn chọn nhân vật.
  // Chỉ bấm khi sự kiện thật đã được gắn, để không mất click lúc game chưa khởi tạo xong.
  function plays(){
    return all('#mBody [data-play]').filter(el =>
      visible(el) && !el.disabled && el.getAttribute?.('aria-disabled')!=='true' &&
      /^chơi$/iu.test(String(el.textContent||'').trim().replace(/\s+/g,' ')) &&
      /^\d+$/.test(String(el.dataset.play||'')));
  }
  function readyPlay(){return plays().find(el=>typeof el.onclick==='function')||null;}
  // Game 21/10 có HAI giao diện chọn nhân vật:
  //   * #csel #csGo (giao diện mới toàn màn hình, nằm ngoài #modal)
  //   * #mBody [data-play] (giao diện modal cũ)
  // Ưu tiên giao diện mới khi cả hai còn trong DOM.
  function chooseTarget(){
    if(shown('#csel')){
      const btn=shown('#csel #csGo');
      const selected=$('#csel .cs-slot.on') || $('#csel .cs-slot[data-i]');
      return {mode:'new',btn:btn && typeof btn.onclick==='function' && !btn.disabled ? btn : null,
        slot:String(selected?.dataset?.i ?? '?')};
    }
    const btn=readyPlay();
    if(btn)return {mode:'legacy',btn,slot:String(btn.dataset.play)};
    return null;
  }
  function state(){
    if(isModal()&&shown('#utBack'))return 'delegated';
    if(isModal()&&shown('#ngU')&&shown('#ngIn'))return 'login';
    if(shown('#ngStart')&&!shown('#ngU'))return 'title';   // [LITE v10.6] màn chào (bản 1031+): Bắt Đầu Trò Chơi / Đăng Ký / Quên Mật Mã
    // Không coi heroName/stageLbl là 'ingame' khi màn chọn nhân vật đang phủ lên.
    if(shown('#csel'))return chooseTarget()?.btn?'character-select':'character-select-pending';
    if(shown('#cnew'))return 'character-create';
    const ps=hooks.portState?.(); if(ps==='game')return 'ingame';   // [LITE v10] cổng trạng thái của game
    if(readyPlay())return 'character-select';
    if(isModal()&&plays().length)return 'character-select-pending';
    // Thanh tab Hệ thống tồn tại NGAY TRONG HTML ban đầu, kể cả chưa đăng nhập.
    // Không được dùng sự tồn tại của #tabs để kết luận đã vào nhân vật:
    // nếu không sẽ đánh dấu hadCharacter sớm rồi tắt auto-login nhầm.
    const hero=String($('#heroName')?.textContent||'').trim();
    const stage=String($('#stageLbl')?.textContent||'').trim();
    if((hero && hero!=='Võ Lâm Idle') || stage)return 'ingame';
    return 'loading';
  }
  let playBusy=false,lastPlayAt=0;
  function chooseCharacter(){
    if(playBusy || Date.now()-lastPlayAt<1700)return false;
    const target=chooseTarget();
    if(!target?.btn)return false;
    if(target.mode==='legacy' && !isModal())return false;
    // Chỉ dùng .click() trên nút HTML đã được game gắn onclick.
    // Với #csGo, onclick của game tự ghi slot vào local/sessionStorage rồi reload.
    playBusy=true;lastPlayAt=Date.now();
    const slot=target.slot;
    const ok=press(target.btn);
    if(!ok){playBusy=false;return false;}
    try{hooks.onCharacterSelected?.(slot);}catch{}
    setTimeout(()=>{playBusy=false;},1800);
    return true;
  }
  function keyboardEscape(){
    const win=doc.defaultView;
    if(!win?.KeyboardEvent)return false;
    // In app.js, window 'keydown' handler routes Escape to Pm -> Nl (System modal).
    const e=new win.KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true});
    const accepted=win.dispatchEvent(e);
    win.dispatchEvent(new win.KeyboardEvent('keyup',{key:'Escape',code:'Escape',bubbles:true}));
    return accepted;
  }
  async function openSystemMenu(action){
    const wanted=action==='delegate'?'#emUt':'#emOut';
    if(shown(wanted))return shown(wanted);
    if(state()!=='ingame')throw new Error('Chưa vào nhân vật hoặc game đang mở bảng khác.');
    // Priority: documented Escape key (directly opens system dialog in 03:55 game).
    // ESC can dismiss other dialogs; therefore check the actual HTML after each attempt.
    if(isModal() && shown('#mClose'))press(shown('#mClose'));
    keyboardEscape();
    let result=await waitFor(()=>shown(wanted),1400);
    if(result)return result;
    // Fallback: game desktop's Hệ thống tab, then its Menu Hệ thống button.
    const menuTab=shown('#tabs [data-t="more"]');
    if(menuTab){press(menuTab);const sys=await waitFor(()=>shown('#bEscM'),900);if(sys)press(sys);}
    result=await waitFor(()=>shown(wanted),1250);
    if(result)return result;
    // Fallback: mobile toolbar includes its own system settings screen.
    const u20=shown('#u20menu [data-u="more"]');
    if(u20){press(u20);const sys=await waitFor(()=>shown('#bEscM'),700);if(sys)press(sys);}
    result=await waitFor(()=>shown(wanted),1250);
    if(result)return result;
    // Current UI can expose #smOut/#smUt instead of desktop esc menu.
    const alternate=action==='delegate'?shown('#smUt')||shown('#bUyThac'):shown('#smOut')||shown('#bLogout');
    if(alternate)return alternate;
    throw new Error('Không tìm thấy lệnh '+(action==='delegate'?'Ủy thác':'Đăng xuất')+' trong HTML Hệ thống 03:55.');
  }
  let inFlight=false, abortFlag=false;
  async function exit(action, force){
    if(action!=='logout' && action!=='delegate')throw new Error('Lệnh game không hợp lệ.');
    // [LITE v10.4] đăng xuất bắt buộc (lịch: quá thời hạn ủy thác) → hủy lệnh ủy thác đang chờ rồi đăng xuất
    if(inFlight && action==='logout' && force){ abortFlag=true; await waitFor(()=>!inFlight||null,8000,200); if($('#modal') && visible($('#modal')) && shown('#mClose')) { press($('#mClose')); await sleep(400); } }
    if(inFlight)throw new Error('Game đang xử lý lệnh khác.');
    inFlight=true; abortFlag=false;
    try{
      if(state()!=='ingame')throw new Error('Phải vào nhân vật trước khi '+(action==='delegate'?'ủy thác':'đăng xuất')+'.');
      let entry=await openSystemMenu(action);
      if(!press(entry))throw new Error('Không bấm được lệnh trong HTML.');
      const confirmId=action==='delegate'?'#utY':'#loY';
      let confirm=await waitFor(()=>shown(confirmId),7000);
      if(!confirm)throw new Error('Game chưa hiển thị nút xác nhận '+(action==='delegate'?'Ủy thác':'Đăng xuất')+'. Có thể game đang khóa tính năng trong phó bản hoặc khi leo tháp.');
      if(action==='logout')hooks.onLogoutRequested?.();
      if(!press(confirm))throw new Error('Không nhấn được nút xác nhận.');
      if(action==='delegate'){
        // [LITE v10] game lưu lên máy chủ trước khi vào Đang Ủy Thác: còn "Đang lưu lên máy chủ…" thì chờ tiếp (tối đa 5 phút),
        // game báo "Chưa lưu được" thì dừng ngay — không bấm lặp.
        const t0=Date.now(); let proof=null;
        while(Date.now()-t0<300000){
          proof=await waitFor(()=>abortFlag||(state()==='delegated'&&shown('#utBack')),15000,300); if(abortFlag)throw new Error('Đã hủy ủy thác để đăng xuất.'); if(proof)break;
          const msg=String($('#loMsg')?.textContent||'');
          if(/Chưa lưu được/i.test(msg))throw new Error('Game chưa lưu được lên máy chủ ('+msg.slice(0,80)+'); giữ nguyên phiên.');
          if(!/Đang lưu/i.test(msg) && Date.now()-t0>75000)break;
        }
        if(!proof)throw new Error('Đã gửi lệnh nhưng game không xác nhận màn hình Đang Ủy Thác; giữ nguyên phiên để tránh mất ủy thác.');
        hooks.onDelegated?.();
        return 'Game đã hiện trạng thái Đang Ủy Thác.';
      }
      // [LITE v10.4] game không lưu được lên máy chủ → hiện "Vẫn đăng xuất" (tiến trình còn trên máy, tự tải lên lần đăng nhập sau) → bấm khi lịch yêu cầu
      const t1=Date.now(); let proof=null, forced=false;
      while(Date.now()-t1<120000){
        proof=await waitFor(()=>{const st=state();return (st==='login'&&shown('#ngIn'))||(st==='title'&&shown('#ngStart'));},5000,260); if(proof)break;
        const y=shown('#loY'); if(force && !forced && y && !y.disabled && /Vẫn đăng xuất/i.test(y.textContent||'')){ forced=true; press(y); }
      }
      if(!proof)throw new Error('Đã gửi Đăng xuất nhưng chưa thấy màn đăng nhập/màn chào mới; không tự đăng nhập lại.');
      return 'Game đã trở về màn hình đăng nhập.';
    }finally{inFlight=false;}
  }
  return {state,chooseCharacter,openSystemMenu,exit};
}
module.exports={createGameCommands};

};
__defs["./maps.json"] = function (module) { module.exports = [
  {
    "id": 121,
    "name": "Long Môn trấn",
    "index": 0,
    "altIndex": 0,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 53,
    "name": "Ba Lăng huyện",
    "index": 0,
    "altIndex": 1,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 99,
    "name": "Vĩnh Lạc trấn",
    "index": 0,
    "altIndex": 2,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 100,
    "name": "Chu Tiên trấn",
    "index": 0,
    "altIndex": 3,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 101,
    "name": "Đạo Hương thôn",
    "index": 0,
    "altIndex": 4,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 153,
    "name": "Thạch Cổ trấn",
    "index": 0,
    "altIndex": 5,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 174,
    "name": "Long Tuyền thôn",
    "index": 0,
    "altIndex": 6,
    "minLevel": 1,
    "maxLevel": 10
  },
  {
    "id": 2,
    "name": "Hoa Sơn",
    "index": 1,
    "altIndex": 0,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 195,
    "name": "Nhạn Đãng sơn",
    "index": 1,
    "altIndex": 1,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 140,
    "name": "Dược Vương Cốc",
    "index": 1,
    "altIndex": 2,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 1,
    "name": "Phượng Tường",
    "index": 1,
    "altIndex": 3,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 11,
    "name": "Thành Đô",
    "index": 1,
    "altIndex": 4,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 13,
    "name": "Nga My phái",
    "index": 1,
    "altIndex": 5,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 45,
    "name": "Thiên Nhẫn giáo",
    "index": 1,
    "altIndex": 6,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 46,
    "name": "Thiên Nhẫn Giáo tầng 1",
    "index": 1,
    "altIndex": 7,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 47,
    "name": "Thiên Nhẫn Giáo tầng 2",
    "index": 1,
    "altIndex": 8,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 48,
    "name": "Thiên Nhẫn Giáo tầng 2",
    "index": 1,
    "altIndex": 9,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 50,
    "name": "Thất Sát động",
    "index": 1,
    "altIndex": 10,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 54,
    "name": "Nam Nhạc trấn",
    "index": 1,
    "altIndex": 11,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 59,
    "name": "Thiên Vương Bang",
    "index": 1,
    "altIndex": 12,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 65,
    "name": "Thiên Vương đảo sơn động",
    "index": 1,
    "altIndex": 13,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 78,
    "name": "Tương Dương",
    "index": 1,
    "altIndex": 14,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 80,
    "name": "Dương Châu",
    "index": 1,
    "altIndex": 15,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 81,
    "name": "Võ Đang phái",
    "index": 1,
    "altIndex": 16,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 82,
    "name": "Mê cung Đáy giếng",
    "index": 1,
    "altIndex": 17,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 103,
    "name": "Thiếu Lâm phái",
    "index": 1,
    "altIndex": 18,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 131,
    "name": "Côn Lôn phái",
    "index": 1,
    "altIndex": 19,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 154,
    "name": "Thúy Yên môn",
    "index": 1,
    "altIndex": 20,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 162,
    "name": "Đại Lý",
    "index": 1,
    "altIndex": 21,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 176,
    "name": "Lâm An",
    "index": 1,
    "altIndex": 22,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 183,
    "name": "Ngũ Độc Giáo",
    "index": 1,
    "altIndex": 23,
    "minLevel": 10,
    "maxLevel": 20
  },
  {
    "id": 3,
    "name": "Kiếm Các Tây Bắc",
    "index": 2,
    "altIndex": 0,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 7,
    "name": "Tần Lăng",
    "index": 2,
    "altIndex": 1,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 19,
    "name": "Kiếm Các Tây Nam",
    "index": 2,
    "altIndex": 2,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 70,
    "name": "Vũ Lăng sơn",
    "index": 2,
    "altIndex": 3,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 43,
    "name": "Kiếm Các Trung Nguyên",
    "index": 2,
    "altIndex": 4,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 179,
    "name": "La Tiêu sơn",
    "index": 2,
    "altIndex": 5,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 14,
    "name": "Mãnh Hổ động",
    "index": 2,
    "altIndex": 6,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 71,
    "name": "Bạch Thủy động",
    "index": 2,
    "altIndex": 7,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 73,
    "name": "Phục Lưu động",
    "index": 2,
    "altIndex": 8,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 83,
    "name": "Hỏa Lang động",
    "index": 2,
    "altIndex": 9,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 115,
    "name": "Cái Bang",
    "index": 2,
    "altIndex": 10,
    "minLevel": 20,
    "maxLevel": 30
  },
  {
    "id": 92,
    "name": "Thục Cương sơn",
    "index": 3,
    "altIndex": 0,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 90,
    "name": "Phục Ngưu Sơn Đông",
    "index": 3,
    "altIndex": 1,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 193,
    "name": "Vũ Di sơn",
    "index": 3,
    "altIndex": 2,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 74,
    "name": "Miêu Lĩnh",
    "index": 3,
    "altIndex": 3,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 145,
    "name": "Tuyết Báo động tầng 1",
    "index": 3,
    "altIndex": 4,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 4,
    "name": "Kim Quang động",
    "index": 3,
    "altIndex": 5,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 8,
    "name": "Lăng Tần Thủy Hoàng",
    "index": 3,
    "altIndex": 6,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 22,
    "name": "Bạch Vân động",
    "index": 3,
    "altIndex": 7,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 77,
    "name": "Yến Tử động",
    "index": 3,
    "altIndex": 8,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 136,
    "name": "Khoái Hoạt Lâm",
    "index": 3,
    "altIndex": 9,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 141,
    "name": "Dược Vương động tầng 1",
    "index": 3,
    "altIndex": 10,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 146,
    "name": "Tuyết Báo động tầng 2",
    "index": 3,
    "altIndex": 11,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 170,
    "name": "Thổ Phỉ động",
    "index": 3,
    "altIndex": 12,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 190,
    "name": "Mê cung nhập môn",
    "index": 3,
    "altIndex": 13,
    "minLevel": 30,
    "maxLevel": 40
  },
  {
    "id": 171,
    "name": "Điểm Thương động tầng 1",
    "index": 4,
    "altIndex": 0,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 41,
    "name": "Phục Ngưu Sơn Tây",
    "index": 4,
    "altIndex": 1,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 122,
    "name": "Hoàng Hà Nguyên Đầu",
    "index": 4,
    "altIndex": 2,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 5,
    "name": "Kinh Hoàng động",
    "index": 4,
    "altIndex": 3,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 23,
    "name": "Thần Tiên động",
    "index": 4,
    "altIndex": 4,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 91,
    "name": "Mê cung Kê Quán động",
    "index": 4,
    "altIndex": 5,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 135,
    "name": "Kiến Tính Phong sơn động",
    "index": 4,
    "altIndex": 6,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 168,
    "name": "Phụng Nhãn động",
    "index": 4,
    "altIndex": 7,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 172,
    "name": "Điểm Thương động tầng 2",
    "index": 4,
    "altIndex": 8,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 173,
    "name": "Điểm Thương động tầng 3",
    "index": 4,
    "altIndex": 9,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 180,
    "name": "Long Cung động",
    "index": 4,
    "altIndex": 10,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 6,
    "name": "Tỏa Vân động",
    "index": 4,
    "altIndex": 11,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 167,
    "name": "Điểm Thương sơn",
    "index": 4,
    "altIndex": 12,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 21,
    "name": "Thanh Thành Sơn",
    "index": 4,
    "altIndex": 13,
    "minLevel": 40,
    "maxLevel": 50
  },
  {
    "id": 42,
    "name": "Thiên Tâm động",
    "index": 5,
    "altIndex": 0,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 24,
    "name": "Hưởng Thủy động",
    "index": 5,
    "altIndex": 1,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 66,
    "name": "Đáy Động Đình hồ tầng 1",
    "index": 5,
    "altIndex": 2,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 67,
    "name": "Đáy Động Đình hồ tầng 2",
    "index": 5,
    "altIndex": 3,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 116,
    "name": "Tường Vân động tầng 1",
    "index": 5,
    "altIndex": 4,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 125,
    "name": "Lưu Tiên động tầng 1",
    "index": 5,
    "altIndex": 5,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 132,
    "name": "Băng Huyệt động",
    "index": 5,
    "altIndex": 6,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 147,
    "name": "Tuyết Báo động tầng 3",
    "index": 5,
    "altIndex": 7,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 164,
    "name": "Thiên Tầm tháp tầng 1",
    "index": 5,
    "altIndex": 8,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 165,
    "name": "Thiên Tầm tháp tầng 2",
    "index": 5,
    "altIndex": 9,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 182,
    "name": "Nghiệt Long động",
    "index": 5,
    "altIndex": 10,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 194,
    "name": "Ngọc Hoa động",
    "index": 5,
    "altIndex": 11,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 163,
    "name": "Ác bá địa đạo",
    "index": 5,
    "altIndex": 12,
    "minLevel": 50,
    "maxLevel": 60
  },
  {
    "id": 56,
    "name": "Hoành Sơn Phái",
    "index": 6,
    "altIndex": 0,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 68,
    "name": "Thanh Loa đảo",
    "index": 6,
    "altIndex": 1,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 26,
    "name": "Trúc Tơ động tầng 1",
    "index": 6,
    "altIndex": 2,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 51,
    "name": "Thánh động tầng 1",
    "index": 6,
    "altIndex": 3,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 52,
    "name": "Thánh động tầng 2",
    "index": 6,
    "altIndex": 4,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 117,
    "name": "Tường Vân động tầng 2",
    "index": 6,
    "altIndex": 5,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 118,
    "name": "Tường Vân động tầng 3",
    "index": 6,
    "altIndex": 6,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 119,
    "name": "Tường Vân động tầng 4",
    "index": 6,
    "altIndex": 7,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 126,
    "name": "Lưu Tiên động tầng 2",
    "index": 6,
    "altIndex": 8,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 127,
    "name": "Lưu Tiên động tầng 3",
    "index": 6,
    "altIndex": 9,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 128,
    "name": "Lưu Tiên động tầng 4",
    "index": 6,
    "altIndex": 10,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 148,
    "name": "Tuyết Báo động tầng 4",
    "index": 6,
    "altIndex": 11,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 158,
    "name": "Mê cung cấm địa",
    "index": 6,
    "altIndex": 12,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 166,
    "name": "Thiên Tầm tháp tầng 3",
    "index": 6,
    "altIndex": 13,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 196,
    "name": "Dương Giác động",
    "index": 6,
    "altIndex": 14,
    "minLevel": 60,
    "maxLevel": 70
  },
  {
    "id": 319,
    "name": "Lâm Du Quan",
    "index": 7,
    "altIndex": 0,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 72,
    "name": "Đại Tù động",
    "index": 7,
    "altIndex": 1,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 120,
    "name": "Tường Vân động tầng 5",
    "index": 7,
    "altIndex": 2,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 129,
    "name": "Lưu Tiên động tầng 5",
    "index": 7,
    "altIndex": 3,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 142,
    "name": "Dược Vương động tầng 2",
    "index": 7,
    "altIndex": 4,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 130,
    "name": "Lưu Tiên động tầng 6",
    "index": 7,
    "altIndex": 5,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 55,
    "name": "Đào Hoa Nguyên",
    "index": 7,
    "altIndex": 6,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 76,
    "name": "Sơn Bảo động",
    "index": 7,
    "altIndex": 7,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 206,
    "name": "Tần Lăng tầng 2",
    "index": 7,
    "altIndex": 8,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 169,
    "name": "Long Nhãn động",
    "index": 7,
    "altIndex": 9,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 123,
    "name": "Lão Hổ động",
    "index": 7,
    "altIndex": 10,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 94,
    "name": "Linh Cốc động",
    "index": 7,
    "altIndex": 11,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 27,
    "name": "Trúc Tơ động tầng 2",
    "index": 7,
    "altIndex": 12,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 69,
    "name": "Thanh Loa đảo sơn động",
    "index": 7,
    "altIndex": 13,
    "minLevel": 70,
    "maxLevel": 80
  },
  {
    "id": 320,
    "name": "Chân núi Trường Bạch",
    "index": 8,
    "altIndex": 0,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 143,
    "name": "Dược Vương động tầng 3",
    "index": 8,
    "altIndex": 1,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 150,
    "name": "Tuyết Báo động tầng 6",
    "index": 8,
    "altIndex": 2,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 181,
    "name": "Lưỡng Thủy động",
    "index": 8,
    "altIndex": 3,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 199,
    "name": "Vũ Lăng động",
    "index": 8,
    "altIndex": 4,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 200,
    "name": "Cổ Dương động",
    "index": 8,
    "altIndex": 5,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 204,
    "name": "Phi Thiên động",
    "index": 8,
    "altIndex": 6,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 207,
    "name": "Tần Lăng tầng 3",
    "index": 8,
    "altIndex": 7,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 205,
    "name": "Dương Trung động",
    "index": 8,
    "altIndex": 8,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 201,
    "name": "Băng Hà động",
    "index": 8,
    "altIndex": 9,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 203,
    "name": "Vô Danh động",
    "index": 8,
    "altIndex": 10,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 202,
    "name": "Phù Dung động",
    "index": 8,
    "altIndex": 11,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 198,
    "name": "Thanh khê động",
    "index": 8,
    "altIndex": 12,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 10,
    "name": "Nhạn Thạch động",
    "index": 8,
    "altIndex": 13,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 224,
    "name": "Sa mạc địa biểu",
    "index": 8,
    "altIndex": 14,
    "minLevel": 80,
    "maxLevel": 90
  },
  {
    "id": 225,
    "name": "Sa mạc sơn động 1",
    "index": 9,
    "altIndex": 0,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 124,
    "name": "Cán Viên động",
    "index": 9,
    "altIndex": 1,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 144,
    "name": "Dược Vương động tầng 4",
    "index": 9,
    "altIndex": 2,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 152,
    "name": "Tuyết Báo động tầng 8",
    "index": 9,
    "altIndex": 3,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 340,
    "name": "Mạc Cao Quật",
    "index": 9,
    "altIndex": 4,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 227,
    "name": "Sa mạc sơn động 3",
    "index": 9,
    "altIndex": 5,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 75,
    "name": "Khoả Lang động",
    "index": 9,
    "altIndex": 6,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 93,
    "name": "Tiến Cúc động",
    "index": 9,
    "altIndex": 7,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 875,
    "name": "Hắc Sa động",
    "index": 9,
    "altIndex": 8,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 226,
    "name": "Sa mạc sơn động 2",
    "index": 9,
    "altIndex": 9,
    "minLevel": 90,
    "maxLevel": 100
  },
  {
    "id": 321,
    "name": "Trường Bạch sơn Nam",
    "index": 10,
    "altIndex": 0,
    "minLevel": 110,
    "maxLevel": 120
  },
  {
    "id": 322,
    "name": "Trường Bạch sơn Bắc",
    "index": 10,
    "altIndex": 1,
    "minLevel": 110,
    "maxLevel": 120
  },
  {
    "id": 336,
    "name": "Phong Lăng độ",
    "index": 11,
    "altIndex": 0,
    "minLevel": 120,
    "maxLevel": 130
  },
  {
    "id": 341,
    "name": "Mạc Bắc Thảo Nguyên",
    "index": 12,
    "altIndex": 0,
    "minLevel": 130,
    "maxLevel": 140
  },
  {
    "id": 342,
    "name": "Vi sơn đảo",
    "index": 12,
    "altIndex": 1,
    "minLevel": 130,
    "maxLevel": 140
  }
]; };
__defs["./game-preload"] = function (module, exports, require) {
const { ipcRenderer, webFrame } = require('electron');
// [LITE v10.39] Game 11/11: mục Độ phân giải (localStorage 'h5.khung'); chưa chọn → mặc định 1024×768, game chạy trong iframe của khung.html
// → client (preload ở khung trên) không đọc được trận. Đặt sẵn đúng như Hùng chọn trong Tùy chọn: Theo cửa sổ + PC, Cỡ chữ Lớn,
// Tiết kiệm pin, Ẩn người chơi khác (chỉ là thiết lập hiển thị của trình duyệt, không phải bản lưu nhân vật). Đang ở khung.html → về index.html.
try {
  if (/volamidle|volam-idle/.test(location.hostname)) {   // cả bản VLL Luan Pham (volam-idle.duckdns.org)
    const rd = k => { try { const v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
    const kh = rd('h5.khung'), khOk = kh.res === 'win' && kh.ui === 'pc';
    if (!khOk) localStorage.setItem('h5.khung', JSON.stringify({ ...kh, res: 'win', chon: 1, ui: 'pc' }));
    const ui = rd('jxidle_ui'), want = { fs: 2, saver: true, noSk: false, noAlly: true, black: false };
    if (Object.keys(want).some(k => ui[k] !== want[k])) localStorage.setItem('jxidle_ui', JSON.stringify({ ...ui, ...want }));
    if (/khung\.html$/.test(location.pathname)) { const q = new URLSearchParams(location.search); q.delete('khung'); location.replace('index.html' + (q.toString() ? '?' + q : '') + location.hash); }
  }
} catch {}
let kiteSynthAt = 0;
let userPingAt = 0;   // [LITE v10.22] báo shell là bạn đang thao tác trong ô game (để tự về Bảng tổng sau 1 phút)
for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, e => { if (e.isTrusted && Date.now() - kiteSynthAt > 500 && Date.now() - userPingAt > 5000) { userPingAt = Date.now(); try { ipcRenderer.send('lab:user'); } catch {} } }, true);   // [LITE v10.8] cú bấm do "Chạy vòng ở Tháp" gửi — không tính là bạn đang thao tác
const userEv = e => e.isTrusted && Date.now() - kiteSynthAt > 500;
// [LITE v10.8] lệnh ẩn #vlmAuto của game (bản 990+, Manager V6.1 cũng dùng): dùng vật phẩm không cần mở túi
async function vlmApi(act, arg, ms) { return require('./tasks').vlmApi(act, arg, ms); }
const tasks = require('./tasks');
// [V11] cài đặt tự động (chung + riêng acc này: LCFG.me) cho mọi khối bên dưới
let LCFG = {}; ipcRenderer.on('lab:auto:cfg', (_e, c) => { LCFG = c || {}; });
const autoOffMe = () => !!(LCFG.me && LCFG.me.auto === false);
const quaOn = k => (LCFG.qua || {})[k] !== false;
const thuocOn = k => (LCFG.thuoc || {})[k] !== false;
// [V11] Võ Lâm Mật Tịch / Tẩy Tủy Kinh: đã dùng S.useN[t], tối đa 15 (+5 VLMT / +15 TTK mỗi lần chuyển sinh), đang có ở H5.st.amat/mats
const bookReb = () => { try { return (window.H5.st.char.reborn | 0); } catch { return 0; } };
const bookMax = t => t === 'vlmt' ? 15 + 5 * bookReb() : 15 + 15 * bookReb();
const bookUsed = t => { try { const S = window.H5.G('S'); return (S && S.useN && S.useN[t]) | 0; } catch { return 0; } };
const bookHave = t => { try { const x = window.H5.st; return ((x.amat && x.amat[t]) | 0) || ((x.mats && x.mats[t]) | 0) || ((x.mats && x.mats['misc:' + t]) | 0); } catch { return 0; } };
const booksFull = t => bookUsed(t) + bookHave(t) >= bookMax(t);
const { readGame } = require('./game-progress');
const { sleep, waitFor, waitGone, setVal, $, visible } = tasks;

const cfg = {};
// [LITE v10] CỔNG TRẠNG THÁI CHÍNH THỨC của game (bản 1013+, dành cho Manager):
// game tự gửi trạng thái 2 giây/lần qua window.postMessage {vlm:'st'}; Manager được hỏi 3 việc {vlm:'hoi', k:'f5'|'luu'|'den'}.
// Thay cho đọc giao diện / đọc file lưu (nhẹ hơn, không gãy khi game cập nhật) và thay cách chen vào cài đặt hiển thị cũ.
let labToMacBac = null;   // [LITE v10.4] dùng chung: đưa nhân vật về Luyện Công ở Mạc Bắc
const LENH = {};   // [LITE v10.45] móc cho hộp thư lệnh từ chat (các khối bên dưới tự đăng ký)
const port = { st: null, at: 0, n: 0, wait: new Map(), sentAt: 0, sentSig: '', want: null, denAt: 0 };
const portFresh = (ms = 10000) => !!port.st && Date.now() - port.at < ms;
function portAsk(k, extra, ms = 10000) {
  return new Promise(res => {
    const id = 'lab' + (++port.n), t = setTimeout(() => { port.wait.delete(id); res(null); }, ms);
    port.wait.set(id, r => { clearTimeout(t); port.wait.delete(id); res(r || {}); });
    try { window.postMessage(Object.assign({ vlm: 'hoi', id, k }, extra || {}), location.origin); } catch { clearTimeout(t); port.wait.delete(id); res(null); }
  });
}
function portSync() {   // màn hình đen theo ô đang chọn
  const s = port.st; if (!s || port.want === null) return;
  if (!!s.den !== port.want && Date.now() - port.denAt > 4000) { port.denAt = Date.now(); portAsk('den', { on: port.want }, 4000); }
}
window.addEventListener('message', e => {
  const d = e.data; if (!d || typeof d !== 'object' || e.source !== window) return;
  if (d.vlm === 'st' && d.st && typeof d.st === 'object') {
    port.st = d.st; port.at = Date.now(); portSync();
    // gửi Manager: ngay khi trạng thái quan trọng đổi, còn lại 5 giây/lần
    const s = d.st, sig = [s.o, s.lt, s.phien, (s.moi || []).length && s.moi[s.moi.length - 1].id, (s.gb || []).join(''), s.dt && s.dt[0]].join('|');
    if (sig !== port.sentSig || Date.now() - port.sentAt > 5000) { port.sentSig = sig; port.sentAt = Date.now();
      // [LITE v10.34] gửi kèm Boss H5 + nhịp Tháp nhưng không bao giờ để cổng trạng thái chết (16:36 09/11: sau khi game cập nhật, cổng ngừng → client tải lại liên tục)
      let x = s, why = '';
      try { x = JSON.parse(JSON.stringify(Object.assign({}, s, { gbH5: gbLive(), tw: towerStat() }))); } catch (er) { x = s; why = 'gói ' + (er && er.message || er); }
      try { ipcRenderer.send('lab:port', x); } catch (er) { why = 'gửi ' + (er && er.message || er); try { ipcRenderer.send('lab:port', JSON.parse(JSON.stringify(s))); } catch {} }
      if (why && !port.errLog) { port.errLog = 1; try { ipcRenderer.send('lab:auto:log', 'cổng trạng thái lỗi: ' + String(why).slice(0, 160)); } catch {} } }
  } else if (d.vlm === 'tra' && typeof d.id === 'string') port.wait.get(d.id)?.(d.r);
});
ipcRenderer.on('lab:black', (_e, on) => {
  port.want = !!on; port.denAt = 0; portSync();
  if (!port.want && !portFresh()) { const a = document.getElementById('arena'); if (a) a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }
});
ipcRenderer.on('lab:port:ask', async (_e, rid, k, extra, ms) => { const r = await portAsk(k, extra, ms || 10000); ipcRenderer.send('lab:port:reply', rid, r); });
// Ngày theo cách game tính (giờ VN, không thêm số 0: 2026-11-1) — dùng để so với dt.day / dg.day trong file lưu
// [LITE v10.12] Từ khi game chạy máy chủ mới (H5), dữ liệu thật nằm ở window.H5.st; bản lưu localStorage 'jxidle' KHÔNG còn được ghi
// (SAVE_LOCK) → đọc bản lưu cũ ra số liệu cũ (dùng thừa Tiên Thảo Lộ, sót Đồ phổ…). gameSave(): dựng lại dữ liệu kiểu cũ từ H5 (giống hàm của game),
// các trường H5 không có thì lấy từ bản lưu cũ. Chỉ đọc.
function h5Save() {
  try {
    const H = window.H5, t = H && H.st, c = t && t.char, G = H && H.oldItem;
    if (!c || typeof G !== 'function') return null;
    const one = id => { try { return G(id); } catch { return null; } };
    const eq = {}; for (const [k, id] of Object.entries(c.eq || {})) { const r = one(id); if (r) eq[k] = r; }
    const all = t.items && typeof t.items.values === 'function' ? [...t.items.values()] : [];
    const byLoc = l => all.filter(e => e && e.loc === l).map(e => one(e.id)).filter(Boolean);
    const a = c.eqsA === 1 ? 1 : 0, off = {}; for (const e of all) if (e && e.loc === 'eqs' && e.eqSlot) { const r = one(e.id); if (r) off[e.eqSlot] = r; }
    const eqs = { v: 2, a, s: [null, null] }; eqs.s[1 - a] = Object.keys(off).length ? off : null;
    const chest = (Array.isArray(t.chest) ? t.chest : []).map(x => one(x && typeof x === 'object' ? x.id : x)).filter(Boolean);
    const known = new Set(['bag', 'ep', 'eqs', 'stable']), bagIds = new Set((c.bag || []).map(String));
    const other = all.filter(e => e && !known.has(e.loc) && !bagIds.has(String(e.id)) && !Object.values(c.eq || {}).map(String).includes(String(e.id))).map(e => one(e.id)).filter(Boolean);
    const mats = { ht: {}, ore: {}, shard: {}, misc: {}, dp: {} };
    for (const [k, v] of Object.entries({ ...(t.mats || {}), ...(t.amat || {}) })) {
      if (!(v > 0)) continue; const i = k.indexOf(':'), g = i < 0 ? k : k.slice(0, i), n = i < 0 ? '' : k.slice(i + 1);
      if (g === 'ruong' || g === 'tn' || g === 'fd' || g === 'pd') continue;
      if (g === 'ht') mats.ht[n] = v; else if (g === 'manh') mats.shard[n] = v; else if (g === 'ore') mats.ore[n] = v; else if (g === 'dp') mats.dp[n] = v; else if (g === 'pdl') mats.misc['fdl' + n] = v; else mats.misc[k] = v;
    }
    const w = t.wallet || {};
    return { h5: true, name: c.name, fac: c.fac, lvl: c.lvl, inv: (c.bag || []).map(one).filter(Boolean), eq, eqs, chest: chest.length ? chest : other, epBox: byLoc('ep'), stable: byLoc('stable'),
      buf: c.buf || {}, mats, knb: w.knb | 0, knbk: w.knbk | 0, reborn: c.reborn | 0, autoLdt: !!(c.dt && c.dt.aldt),
      dg: { day: gameDay(), runs: { ...((t.used && t.used.dg) || {}) } }, ldtMua: t.ldtMua || null };
  } catch { return null; }
}
function oldSave() { try { const raw = localStorage.getItem(require('./game-progress').activeSlot()); return raw ? JSON.parse(JSON.parse(raw).d) : null; } catch { return null; } }
function gameSave() {
  const h = h5Save(), o = oldSave();
  if (!h) return o;
  const D = Object.assign({}, o || {}, h);
  D.rw = Object.assign({}, (o && o.rw) || {}); D.rw.stat = Object.assign({}, D.rw.stat || {}, { reborn: h.reborn });
  if (h.ldtMua) D.rw.ldtBuy = { d: gameDay(), n: (h.ldtMua.n | 0) };
  // [LITE v10.35] Dã Tẩu: bản lưu localStorage đứng từ khi có H5 (SAVE_LOCK) → lấy S.dt sống (H5 đồng bộ từ máy chủ, sv = tổng máy chủ). Chỉ đọc (G 1 tham số) + sao chép JSON.
  try { const G = window.H5 && window.H5.G, S = typeof G === 'function' ? G('S') : null; if (S && S.dt) D.dt = JSON.parse(JSON.stringify(S.dt)); } catch {}
  return D;
}
const gameDay = () => { const n = new Date(Date.now() + 7 * 3600e3); return `${n.getUTCFullYear()}-${n.getUTCMonth() + 1}-${n.getUTCDate()}`; };
const DUNGEONS = [['dvc', 20], ['tbk', 50], ['lal', 80], ['pdq', 110], ['kct', 140], ['mcb', 170], ['hsl', 190]], DG_RUNS = 2;
// [LITE v10.42] Phó Bản quá 90 phút trong ngày (đánh thua lặp lại — bibi-vd2 12/11 kẹt 12 giờ) → coi như hết lượt, về Tháp.
const DGT = (() => { try { const v = JSON.parse(sessionStorage.getItem('lite_dgt') || 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } })();
const dgtSave = () => { try { sessionStorage.setItem('lite_dgt', JSON.stringify(DGT)); } catch {} };
let DG_MAX_MS = 90 * 60e3;   // [LITE v10.46] chỉnh từng acc qua autoCfg.dgMax[id] (phút; 0 = không giới hạn)
ipcRenderer.on('lab:dgmax', (_e, m) => { DG_MAX_MS = m === 0 ? 0 : (m > 0 ? m * 60e3 : 90 * 60e3); if (!DG_MAX_MS && DGT.cut) { DGT.cut = 0; DGT.moved = 0; try { sessionStorage.setItem('lite_dgt', JSON.stringify(DGT)); } catch {} } });
const dgCut = () => DG_MAX_MS > 0 && DGT.day === gameDay() && !!DGT.cut;
function dgLeft(D) {
  if (dgCut()) return 0;   // số lượt phó bản còn lại hôm nay (game: 2 lượt / phó bản / ngày, đủ cấp hoặc đã chuyển sinh)
  const reborn = ((D.rw && D.rw.stat && D.rw.stat.reborn) | 0) > 0, runs = (D.dg && D.dg.day === gameDay() && D.dg.runs) || {};
  return DUNGEONS.reduce((n, [id, lv]) => n + ((D.lvl | 0) >= lv || reborn ? Math.max(0, DG_RUNS - (runs[id] | 0)) : 0), 0);
}
// Khi BOT GAME bị ẩn: không khởi chạy tác vụ tự động. Giữ nguyên source và cấu hình để có thể bật lại sau.
const BOT_FEATURES_ENABLED = false;
let lastMapSignature='';
// Đọc trực tiếp dữ liệu đã được game 20/10 xử lý và cập nhật (kể cả bản đồ phụ).
function reportMaps() {
  const j=window.JW; if(!j || !Array.isArray(j.zones)) return;
  const maps=[]; j.zones.forEach((m,index)=>{
    if(!m || !m.n)return;
    maps.push({ id:m.id,name:m.n,index,altIndex:0,minLevel:m.lo,maxLevel:m.hi });
    (j.zalt?.[index]||[]).forEach((a,i)=>maps.push({id:a.id,name:a.n,index,altIndex:i+1,minLevel:a.lo??m.lo,maxLevel:a.hi??m.hi}));
  });
  const sig=JSON.stringify(maps); if(sig!==lastMapSignature && maps.length>10){lastMapSignature=sig;ipcRenderer.send('bot:maps',maps)}
}

const txt = (s) => ($(s)?.textContent || '').trim();

ipcRenderer.on('bot:cfg', (_e, c) => Object.assign(cfg, c));
ipcRenderer.on('bot:pause', (_e, p) => { tasks.state.paused = !!p; });
const {createGameCommands}=require('./game-commands');
const gameCommands=createGameCommands(document,{
  onLogoutRequested:()=>ipcRenderer.send('login:suppress'),
  onDelegated:()=>ipcRenderer.send('game:delegated'),
  onCharacterSelected:slot=>ipcRenderer.send('game:autoplay-attempt',slot),
  portState:()=>portFresh(8000)?port.st.o:null
});
// Cả nút thoát thủ công của game cũng phải chặn điền tài khoản sau khi reload.
document.addEventListener('click',e=>{
  if(e.target.closest?.('#loY,#bLogout,#utOut'))ipcRenderer.send('login:suppress');
},true);
const actionResult=(action,ok,message='')=>ipcRenderer.send('game:action-result',action,ok,message);
async function runExitAction(action, force){
  try {const message=await gameCommands.exit(action, force);actionResult(action,true,message);}
  catch(error){actionResult(action,false,error.message||String(error));}
}
ipcRenderer.on('ui:cmd', (_e, cmd) => {
  if(cmd==='logout' || cmd==='delegate'){void runExitAction(cmd);return;}
  if(cmd==='logout!'){void runExitAction('logout',true);return;}   // [LITE v10.4] đăng xuất bắt buộc do lịch
  if (cmd.startsWith('farm:')) { const parts=cmd.slice(5).split(':').map(Number); if(parts.length===2 && parts.every(Number.isInteger)) tasks.farmOnce(parts[0],parts[1]); }
  else if (cmd.startsWith('tab:')) { const t = cmd.slice(4); ($(`#u20menu [data-u="${t}"]`) || $(`#tabs [data-t="${t}"]`))?.click(); }
  else if (cmd === 'closeDialogs') for (const s of ['#u20wx', '#mClose']) { const el = $(s); if (visible(el)) el.click(); }
});

const wid = (s) => parseFloat($(s)?.style.width) || 0;
function readStatus() {
  const progress = BOT_FEATURES_ENABLED ? readGame() : null; // [LITE]
  const floorLabel = txt('#u20zn');
  const floorMatch = floorLabel.match(/(?:tháp|tầng)[^\d]{0,20}tầng\s*(\d+)|(?:·|\s)tầng\s*(\d+)/i);
  return { ...(progress || {}),
    towerFloor: floorMatch ? Number(floorMatch[1] || floorMatch[2]) : null,
    hpP: wid('#hpBar'), mpP: wid('#mpBar'), xpP: wid('#xpBar'), knb: txt('#knbTop'), mode: txt('#mswBtn b'),
    name: txt('#heroName'), fac: txt('#faction') || txt('#heroFaction') || txt('#fac'), lv: txt('#lv'), hp: txt('#hpTxt'), mp: txt('#mpTxt'), xp: txt('#xpTxt'),
    gold: txt('#gold'), map: txt('#stageLbl'),
    dialog: visible($('#u20wh')) ? txt('#u20wt') : '',
    task: tasks.state.task, paused: tasks.state.paused,
  };
}

async function autoLogin(creds, allowed=()=>true) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    if(!allowed()) return false;
    // [LITE v10.6] bản 1031+: form đăng nhập chỉ hiện sau khi bấm "Bắt Đầu Trò Chơi" ở màn chào
    const st = $('#ngStart');
    if (visible(st) && !visible($('#ngU'))) { tasks.log('màn chào → bấm Bắt Đầu Trò Chơi'); st.click(); await sleep(500 + Math.random() * 400); }
    const u = await waitFor('#ngU', attempt === 1 ? 10000 : 3000);
    if (!u) {
      if (visible($('#ngStart'))) { tasks.log('bấm Bắt Đầu Trò Chơi nhưng chưa thấy form đăng nhập'); continue; }
      tasks.log('không thấy form login → đã đăng nhập sẵn'); return true;
    }
    if(!allowed())return false;
    setVal(u, creds.user);
    await sleep(300 + Math.random() * 300);
    setVal($('#ngP'), creds.pass);
    await sleep(400 + Math.random() * 300);
    if(!allowed())return false;
    $('#ngIn')?.click();
    if (await waitGone('#ngU', 10000)) {
      if (visible($('#ngStart'))) { tasks.log('đăng nhập bị trả về màn chào:', txt('#toast') || '(không có thông báo)'); await sleep(2000); continue; }
      tasks.log('đăng nhập OK'); return true;
    }
    tasks.log('login lần', attempt, 'thất bại:', txt('#toast') || '(không có thông báo)');
    await sleep(2000);
  }
  return false;
}

// V5.5: vòng điều phối theo trạng thái của UI thay cho luồng một lần sau login.
// Cho phép tải game chậm, chọn nhân vật sau khi login, reload/F5 không kích đăng nhập
// sau khi người chơi chủ động đăng xuất trong cả Manager hoặc UI game.
window.addEventListener('DOMContentLoaded', async () => {
  const creds=await ipcRenderer.invoke('bot:creds');
  if(!creds){ipcRenderer.send('bot:phase','error');return;}
  Object.assign(cfg,creds.cfg);
  tasks.state.onLog=m=>ipcRenderer.send('bot:log',m);
  setInterval(()=>{ipcRenderer.send('bot:status',readStatus());},5000); // [LITE] 1s -> 5s
  reportMaps();setInterval(reportMaps,60000); // [LITE] map list: 1s -> 60s
  let canAutoLogin=creds.autoLogin!==false, manualLoginStarted=false, loginPending=false, choseAt=0, lastPhase='',
      hadCharacter=false, manuallySignedOut=false, loginSeenAt=0;
  let lastSentAt=0; const emitPhase=p=>{if(lastPhase!==p||Date.now()-lastSentAt>30000){lastPhase=p;lastSentAt=Date.now();ipcRenderer.send('bot:phase',p)}}; // [LITE v9.7] nhắc lại mỗi 30 giây
  ipcRenderer.on('login:disable',()=>{canAutoLogin=false;manuallySignedOut=true;manualLoginStarted=false;});
  // Bật toàn bộ/Bật nhóm gửi yêu cầu trực tiếp; vẫn giữ quyền chọn nhân vật tự động
  // sau lần reload từ màn login, không phụ thuộc thời gian render của modal.
  ipcRenderer.on('game:auto-play-request',()=>{ if(!manuallySignedOut){canAutoLogin=true;tryChooseCharacter();} });
  function tryChooseCharacter(){
    if(!canAutoLogin && !manualLoginStarted)return false;
    if(gameCommands.chooseCharacter()){choseAt=Date.now();return true;}
    return false;
  }
  // Modal chọn nhân vật của game được dựng bất đồng bộ. MutationObserver đánh thức
  // bộ chọn sau khi game vừa tạo/gắn nút, bên cạnh vòng kiểm tra 500ms.
  const autoPlayObserver=new MutationObserver(()=>{
    if(gameCommands.state()==='character-select' && (canAutoLogin || manualLoginStarted))tryChooseCharacter();
  });
  const OBS_OPT={subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']};
  autoPlayObserver.observe(document.documentElement,OBS_OPT);
  let obsOn=true;   // [LITE v10.24] trong game thì ngắt observer (game đổi DOM liên tục → tốn CPU), ra màn đăng nhập / chọn NV thì bật lại
  // Chặn autologin ngay ở renderer, kể cả chuyển đổi UI không reload.
  document.addEventListener('click',e=>{
    if(e.target.closest?.('#loY,#bLogout,#utOut')){canAutoLogin=false;manuallySignedOut=true;manualLoginStarted=false;ipcRenderer.send('login:suppress');}
    else if(e.target.closest?.('#ngIn') && !canAutoLogin){manualLoginStarted=true;}
  },true);
  async function tryLogin(){
    if(loginPending||!canAutoLogin)return;
    loginPending=true;
    try {
      const ok=await autoLogin(creds,()=>canAutoLogin);
      if(!ok)emitPhase('error');
    }finally{loginPending=false;}
  }
  function tick(){
    // [LITE v10] ưu tiên cổng trạng thái của game; màn đăng nhập / chọn nhân vật vẫn dùng cách đọc giao diện (cần cho tự đăng nhập)
    const ps=portFresh(8000)?port.st.o:null;
    const phase=ps==='game'?'ingame':ps==='uythac'&&gameCommands.state()==='delegated'?'delegated':gameCommands.state();
    { const want=phase!=='ingame'; if(want!==obsOn){ obsOn=want; if(want)autoPlayObserver.observe(document.documentElement,OBS_OPT); else autoPlayObserver.disconnect(); } }
    if(phase==='delegated'){emitPhase('delegated');return;}
    if(phase==='ingame'){
      hadCharacter=true;loginSeenAt=0;manualLoginStarted=false;emitPhase('ingame');
      return;
    }
    if(phase==='character-select' || phase==='character-select-pending'){
      loginSeenAt=0;
      emitPhase('character-select');
      // Đợi handler onclick gắn hoàn tất; observer và tick đều có thể đánh thức.
      if(canAutoLogin || manualLoginStarted)tryChooseCharacter();
      return;
    }
    if(phase==='login'||phase==='title'){   // [LITE v10.6] màn chào xử lý như màn đăng nhập
      // Phát hiện logout xảy ra bằng nút trong game, không tự đăng nhập lại.
      if(!loginSeenAt) loginSeenAt=Date.now();
      // Chỉ tự chặn một phiên đã vào game khi màn login tồn tại ổn định.
      // F5 có thể chớp màn login trong lúc game tải lại, không phải đăng xuất.
      if(hadCharacter&&!manuallySignedOut && Date.now()-loginSeenAt>2500){
        canAutoLogin=false;manuallySignedOut=true;ipcRenderer.send('login:suppress');
      }
      emitPhase(!canAutoLogin?'login-manual':'login');
      if(canAutoLogin && !loginPending){void tryLogin();}
      return;
    }
    loginSeenAt=0;
    if(!lastPhase)emitPhase('loading');
  }
  tick();setInterval(tick,500);
});

// [LITE v3] Quét đồ quý mỗi 5 phút: HKMP, Đồ phổ HK môn phái, Thần Mã
// Phạm vi: Đang mặc/cưỡi, Hành trang, Rương, Kho, Mã Trường (+ đồ phổ dạng nguyên liệu). Chỉ đọc bản lưu, không ghi gì.
(() => {
  const { activeSlot } = require('./game-progress');
  const WHERE = { inv: 'Hành trang', chest: 'Rương', epBox: 'Kho', stable: 'Mã Trường', mats: 'Nguyên liệu' };
  const isHK = it => !!(it && it.set && it.set.kind === 'gold' && Array.isArray(it.req) && it.req.some(r => Array.isArray(r) && r[0] === 39));
  // [LITE v10.5] Món quý khác: có dòng "Tất cả kỹ năng +n" (allskill_v, không gắn kỹ năng riêng) hoặc nhẫn đặc biệt của game
  const SPECIAL_RINGS = new Set(['Vô Danh Chỉ Hoàn', 'Vô Danh Giới Chỉ', 'Càn Khôn Giới Chỉ']);
  const SP_SKIP = new Set(['Nhu Tình Cân Quốc Nghê Thường']);   // áo Nhu Tình (kể cả [Cực phẩm])
  let allSkillId = null;
  const isSpecial = it => {
    const base = String(it.n || '').replace(/^\[[^\]]*\]\s*/, '').trim();
    if (SPECIAL_RINGS.has(base)) return true;
    if (SP_SKIP.has(base)) return false;   // [LITE v10.5.1] bỏ qua món có kỹ năng vốn có nhưng không quý
    if (isHK(it)) return false;   // [LITE v10.5.2] HKMP đã có mục báo riêng
    if (allSkillId == null) { try { allSkillId = Array.isArray(window.JX?.attr) ? window.JX.attr.indexOf('allskill_v') : -1; } catch { allSkillId = -1; } }
    const lines = [...(Array.isArray(it.mag) ? it.mag : []), ...(Array.isArray(it.ext) ? it.ext : [])];
    return lines.some(m => m && typeof m === 'object' && ((allSkillId >= 0 && m.a === allSkillId) || /kỹ năng vốn có|tất cả kỹ năng/i.test(m.n || '')) && Array.isArray(m.p) && !(m.p[2] > 0));
  };
  // [LITE v10.11] + nhận theo tên "Đồ phổ …" (gói Đồ phổ máy chủ gửi về); món lạ có pack/tên Đồ phổ mà không nhận ra → ghi 1 dòng chẩn đoán
  const dpName = it => String((typeof it.dp === 'string' && it.dp.trim()) || (it.pack && it.pack.k === 'dp' && (it.pack.n || it.n || 'Đồ phổ')) || (/^Đồ phổ\s/.test(String(it.n || '')) && it.n) || '').trim().replace(/^Đồ phổ\s+(?=\S)/, '');
  let diagDone = false;
  // [LITE v10.10] game nén món trong bản lưu (trường _c: tên / icon / yêu cầu… lấy theo bảng vật phẩm) → khôi phục giống game (islFull)
  let ISL = null, ISLAF = null;
  const ISL_F = [['n', 'n'], ['ic', 'i'], ['req', 'q'], ['price', 'c'], ['lvl', 'l'], ['base', 'b']];
  const islRow = (d, p) => { const J = window.JX; if (!J || !J.items) return null; if (!ISL) { ISL = {}; for (const k in J.items) { const a = ISL[k] = {}; for (const s of (J.items[k].list || [])) if (a[s.p] === undefined) a[s.p] = s; } } return (ISL[d] || {})[p]; };
  const islAffix = (m, pre) => { const J = window.JX; if (!J || !Array.isArray(J.affix)) return undefined; if (!ISLAF) { ISLAF = {}; for (const a of J.affix) (ISLAF[a.a + '|' + a.pre] = ISLAF[a.a + '|' + a.pre] || []).push(a); } const v = Array.isArray(m.p) ? m.p[0] : null; for (const a of ISLAF[m.a + '|' + pre] || []) { const r = a.p && a.p[0]; if (r && v >= Math.min(r[0], r[1]) && v <= Math.max(r[0], r[1])) return a.n; } };
  const islRev = (_k, v) => {
    if (!v || typeof v !== 'object' || typeof v._c !== 'string') return v;
    const c = v._c, row = islRow(v.d, v.p); delete v._c;
    if (row) for (const [a, s] of ISL_F) if (c.includes(s) && row[a] !== undefined) v[a] = JSON.parse(JSON.stringify(row[a]));
    if (c.includes('m') && Array.isArray(v.mag)) v.mag = v.mag.map((m, i) => { const pre = i % 2 === 0 ? 1 : 0; return { a: m.a, p: m.p, n: islAffix(m, pre), pre }; });
    return v;
  };
  function scan() {
    try {
      const h = h5Save();   // [LITE v10.12] máy chủ mới: đọc từ H5; game cũ: bản lưu localStorage
      let D = h ? gameSave() : null;
      if (!D) { const raw = localStorage.getItem(activeSlot()); if (!raw) return; D = JSON.parse(JSON.parse(raw).d, islRev); }
      if (!D || !D.fac) return;
      const out = { hk: {}, dp: {}, tm: {}, sp: {} };
      const add = (cat, name, n, where) => {
        name = String(name || 'Chưa rõ').replace(/\s*\[\d+(?::\d+){2,}\]\s*$/, '').trim();
        const e = out[cat][name] || (out[cat][name] = { n: name, c: 0, w: {} });
        e.c += n; e.w[where] = (e.w[where] || 0) + n;
      };
      // [LITE v3.1] thêm đồ đang mặc / ngựa đang cưỡi; chống đếm trùng theo uid
      const eqList = Object.entries(D.eq && typeof D.eq === 'object' ? D.eq : {}).map(([slot, it]) => [it, slot === 'horse' ? 'Đang cưỡi' : 'Đang mặc']);
      // [LITE v10.5] thêm bộ trang bị đang cất (Trang bị 1/2 không dùng)
      const eqsOff = (D.eqs && Array.isArray(D.eqs.s) ? D.eqs.s : []).flatMap((set, i) => set && typeof set === 'object' ? Object.values(set).map(it => [it, 'Trang bị ' + (i + 1)]) : []);
      const sources = [...eqList, ...eqsOff, ...['inv', 'chest', 'epBox', 'stable'].flatMap(k => (Array.isArray(D[k]) ? D[k] : []).map(it => [it, WHERE[k]]))];
      const seen = new Set();
      for (const [it, where] of sources) {
        if (!it || typeof it !== 'object') continue;
        if (it.uid != null) { if (seen.has(it.uid)) continue; seen.add(it.uid); }
        const dp = dpName(it);
        if (!dp && !diagDone && (it.pack || /Đồ phổ/.test(String(it.n || ''))) && !(it.pack && /^(shard|pdl)$/.test(it.pack.k))) { diagDone = true; try { ipcRenderer.send('lab:auto:log', 'chẩn đoán món lạ: ' + JSON.stringify({ n: it.n, d: it.d, p: it.p, dp: it.dp, pack: it.pack, k: Object.keys(it) }).slice(0, 300)); } catch {} }
        if (dp) add('dp', dp, it.pack && it.pack.k === 'dp' ? Math.max(1, +it.pack.c || 1) : 1, where);
        else if (isHK(it)) add('hk', it.n || 'Hoàng Kim Môn Phái', 1, where);
        if (it.thanma) add('tm', it.n || 'Thần Mã', 1, where);
        if (isSpecial(it)) add('sp', it.n || ('Món quý (loại ' + it.d + ' · ' + it.p + ')'), 1, where);   // [LITE v10.5] kỹ năng vốn có (Tất cả kỹ năng) / nhẫn đặc biệt
      }
      for (const [k, c] of Object.entries((D.mats && D.mats.dp) || {})) if (+c > 0) add('dp', k, +c, WHERE.mats);
      const list = cat => Object.values(out[cat]).map(e => ({ n: e.n, c: e.c,
        w: Object.entries(e.w).map(([a, b]) => b > 1 ? a + ' ×' + b : a).join(', ') }));
      const dt = D.dt || {};
      ipcRenderer.send('lab:treasure', { name: String(D.name || '').slice(0, 40), at: Date.now(), hk: list('hk'), dp: list('dp'), tm: list('tm'), sp: list('sp'), dtN: dt.n | 0, dtSv: dt.sv != null ? dt.sv | 0 : null, dgLeft: dgLeft(D) });
    } catch (e) { console.warn('[LITE] quét đồ quý lỗi', e); }
  }
  setTimeout(scan, 60000); setInterval(scan, 5 * 60000);   // [LITE v10.11] 30 → 5 phút: Đồ phổ nhặt được / món đã bán cập nhật nhanh (đọc bản lưu ~vài ms)   // [LITE v10] 5 → 30 phút; đồ mới nhặt đã có từ cổng trạng thái
  ipcRenderer.on('lab:treasure:scan', scan);
})();

// [LITE v10.25] Nhiệm vụ Dã Tẩu ở bản đồ cao hơn cấp hiện tại (vd nhận ở Vi Sơn Đảo 130+ rồi chuyển sinh về cấp 110):
// bản 1041 máy chủ không cho lên bản đồ đó → game bấm đi rồi bị trả về, lặp mãi. dtUnreach() = {zn, need, lvl} nếu đang kẹt như vậy.
function dtUnreach() {
  try {
    const G = window.H5 && window.H5.G; if (typeof G !== 'function') return null;
    const S = G('S'), Z = G('ZONES'), ZA = G('ZALT');
    const t = S && S.dt && S.dt.task; if (!t || t.zi == null || !Z || !Z[t.zi]) return null;
    const z = t.za ? (ZA && ZA[t.zi] && ZA[t.zi][t.za - 1]) : Z[t.zi]; if (!z || !(z.lo > 0)) return null;
    return (S.lvl | 0) < z.lo ? { zn: z.n, need: z.lo, lvl: S.lvl | 0 } : null;
  } catch { return null; }
}
let dtStuckNoLdt = false;
// [LITE v10.31] nhịp leo Tháp (farm Tháp không có kinh nghiệm): ghi lúc lên mỗi tầng → giây / tầng trong 30 phút gần nhất
const TW = { f: 0, at: 0, log: [] };
setInterval(() => {
  try {
    const G = window.H5 && window.H5.G; if (typeof G !== 'function') return;
    const R = G('R'), f = R && R.tower ? (R.tower.floor | 0) : 0; if (!f) return;
    const now = Date.now();
    if (f !== TW.f) { if (f > TW.f && TW.f) TW.log.push({ f, t: now }); else TW.log = [{ f, t: now }]; TW.f = f; TW.at = now; }
    TW.log = TW.log.filter(e => now - e.t < 30 * 60e3).slice(-200);
  } catch {}
}, 2000);
function towerStat() {
  let best = 0; try { const S = window.H5.G('S'); best = (S && S.rw && S.rw.stat && +S.rw.stat.towerBest) || 0; } catch {}   // kỷ lục tầng (chỉ đọc)
  if (!TW.f) return best ? { f: 0, best } : null;
  const L = TW.log, n = L.length >= 2 ? L[L.length - 1].f - L[0].f : 0;
  return { f: TW.f, best: Math.max(best, TW.f), spf: n > 0 ? Math.round((L[L.length - 1].t - L[0].t) / 1000 / n) : null, n, cur: Math.round((Date.now() - TW.at) / 1000) };
}   // kẹt mà hết Lệnh Bài → lịch bỏ qua Dã Tẩu hôm nay (không bấm Hủy vì mất chuỗi)
// [LITE v10.23] Boss HK hiện tại theo máy chủ H5 (chỉ đọc): on = Boss đợt này còn sống & nhân vật chưa hạ.
function gbLive() {
  try {
    const H = window.H5; if (!H || !H.st) return null;
    const g = H.st.gb, run = H.st.run && H.st.run.mode || '';
    let auto; try { const S = typeof H.G === 'function' ? H.G('S') : null; auto = S ? S.autoGb === true : undefined; } catch {}
    return { on: !!(g && g.key && g.ok && !g.killed), killed: !!(g && g.killed), key: g && g.key || '', n: g && g.n || '', run, autoGb: auto };
  } catch { return null; }
}
// [LITE v9] Lệnh cho "Tự chạy lịch" (Manager điều khiển). Chỉ dùng nút / ô chọn có sẵn của game.
(() => {
  const { activeSlot } = require('./game-progress');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s);
  const modalOpen = () => { const m = q('#modal'); return !!m && !m.classList.contains('hidden'); };
  const todayStr = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const readSave = () => gameSave();   // [LITE v10.12] dữ liệu máy chủ mới (H5)
  let lastUser = 0;
  for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, e => { if (userEv(e)) lastUser = Date.now(); }, true);
  // [LITE v10] info nhẹ: lấy từ cổng trạng thái + giao diện; chỉ đọc file lưu khi cần (full) hoặc game chưa có cổng
  const domMode = () => q('#mswMenu [data-msw].on')?.dataset.msw || null;
  function info(arg) {
    const kicked = !!q('#ssHere'), blocked = !!document.getElementById('tabLockBox'), idleMs = Date.now() - lastUser;
    const s = portFresh(10000) ? port.st : null;
    const full = !!(arg && arg.full) || !s;
    const D = full ? readSave() : null;
    if (s && s.o !== 'game') return { ok: false, o: s.o, kicked: kicked || s.phien === 'da', blocked, idleMs };
    if (!s && (!D || !D.fac)) return { ok: false, kicked, blocked, idleMs };
    const r = { ok: true, port: !!s, name: s ? s.ten : String(D.name || ''), mode: domMode() || (D && D.mode) || '', kicked: kicked || (s && s.phien === 'da'), blocked, idleMs,
      today: s && s.dt ? s.dt[0] | 0 : 0, cap: s && s.dt ? s.dt[1] | 0 : 0, gbArr: s && Array.isArray(s.gb) ? s.gb : null, luu: s ? s.luu : 0, lt: s ? s.lt : '', noi: s ? s.noi : '' };
    if (D) {
      const dt = D.dt || {}; if (!s) { r.today = dt.day === gameDay() ? (dt.today | 0) : 0; r.cap = (dt.du && dt.du === dt.day ? Math.min(200, dt.today | 0) : Math.min(200, 40 + (dt.extra | 0))); }
      r.ldt = (D.mats && D.mats.misc && D.mats.misc.ldt) | 0; r.autoLdt = D.autoLdt !== false; r.autoGb = D.autoGb !== false;
      r.pref = dt.pref || 'xp'; r.auto = dt.auto !== false; r.knbk = D.knbk | 0;
      r.ldtBought = (D.rw && D.rw.ldtBuy && D.rw.ldtBuy.n) | 0; r.dgLeft = dgLeft(D); r.dtTotal = dt.n | 0; r.dtSv = dt.sv != null ? dt.sv | 0 : null;
      r.gb = D.gb ? { key: D.gb.key || '', end: +D.gb.end || 0, done: D.gb.done === true } : null;
    }
    r.gbLive = gbLive();   // [LITE v10.23] Boss HK theo máy chủ H5
    r.dtStuck = dtStuckNoLdt && !!dtUnreach();   // [LITE v10.25]
    // Dã Tẩu xong: đủ 200, hoặc đạt mức hiện tại mà không còn Lệnh Bài / tắt tự dùng Lệnh Bài
    if (r.cap && r.today >= r.cap) { if (r.cap >= 200) r.done = true; else { const D2 = D || readSave(); if (D2) { const l = (D2.mats && D2.mats.misc && D2.mats.misc.ldt) | 0; r.done = l <= 0 || D2.autoLdt === false; if (!D) { r.ldt = l; r.autoLdt = D2.autoLdt !== false; } } } }
    else r.done = false;
    return r;
  }
  async function pref(v) {
    if (String(v).startsWith('ttk:')) { v = String(v).slice(4); if (!booksFull('ttk')) v = 'item'; }   // [V11] Tẩy Tủy Kinh chưa đủ → Vật phẩm (3% ra Tẩy Tủy Kinh)
    const D = readSave(), dt = (D && D.dt) || {};
    if ((dt.pref || 'xp') === v && dt.auto !== false) return { ok: true, changed: false };
    const wasOpen = document.body.classList.contains('u20win');
    let sel = q('#dtPref');
    if (!sel) {
      const b = q('#u20menu .u20mi[data-u="quest"]') || q('#tabs [data-t="quest"]'); if (b) b.click();
      await sleep(900);
      const tab = q('#t-quest [data-qt="dt"]'); if (tab && !tab.classList.contains('on')) { tab.click(); await sleep(600); }
      sel = q('#dtPref');
    }
    let ok = false;
    if (sel) {
      sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); ok = true; await sleep(300);
      const self = q('#dtSelf'); if (self && self.checked) { self.click(); await sleep(300); }
    }
    if (!wasOpen && document.body.classList.contains('u20win')) q('#u20wx')?.click();
    return { ok, changed: ok };
  }
  async function collect() {
    for (let i = 0; i < 8; i++) {
      const b = q('#offOk');
      if (b && modalOpen()) { b.click(); await sleep(500); return { ok: true, collected: true }; }
      await sleep(1000);
    }
    return { ok: true, collected: false };
  }
  // Mua tối đa Lệnh Bài Dã Tẩu ở Bảng KNB khóa. Game tự khóa nút khi hết KNB khóa hoặc đã đủ 100 lần/ngày.
  async function buyLdt(arg) {
    const before = readSave(); const n0 = (before && before.rw && before.rw.ldtBuy && before.rw.ldtBuy.n) | 0;
    // [LITE v10.42b] CHỈ acc chính (Hùng cho phép 12/11): thiếu KNB khóa để mua đủ 100 Lệnh Bài/ngày → đổi KNB thường → KNB khóa đúng phần thiếu (lệnh ẩn k2k của game)
    // [V11] vừa qua 00:00 mà game vẫn báo đã mua 100/100 (số của hôm qua, máy chủ chưa gửi ngày mới) → chưa mua được, giữ Dã Tẩu, thử lại sau
    const hh = new Date(Date.now() + 7 * 3600e3).getUTCHours(), pendK = 'lite_ldtPend_' + gameDay();
    if (n0 >= 100 && hh === 0) { try { localStorage.setItem(pendK, '1'); } catch {} return { ok: false, stale: true, err: 'game chưa sang ngày mới (vẫn báo đã mua 100/100) — 3 phút sau thử lại' }; }
    try { localStorage.removeItem(pendK); } catch {}
    let k2kMsg = '';
    if (arg && arg.k2k && n0 < 100) {
      try {
        const inf = await vlmApi('info', {}, 8000), d = inf && inf.ok !== false ? (inf.r || inf) : null;
        const gia = (d && d.gia && d.gia.ldt) | 0 || 20, mua = Math.max(0, ((d && d.ldtMax) | 0 || 100) - ((d && d.ldtMua) | 0)), need = mua * gia - ((d && d.knbk) | 0);
        if (d && need > 0) {
          const n = Math.min(need, (d.knb | 0), d.k2kCon == null ? need : (d.k2kCon | 0));
          if (n > 0) { const r = await vlmApi('k2k', { n }, 10000); const got = r && (r.n != null ? r.n : r.r && r.r.n); try { ipcRenderer.send('lab:spend', 'k2k', got != null ? got : n); } catch {} k2kMsg = `đổi ${got != null ? got : n} KNB → KNB khóa (thiếu ${need} để mua ${mua} Lệnh Bài)`; await sleep(800); }
          else k2kMsg = `thiếu ${need} KNB khóa nhưng không đủ KNB thường để đổi`;
        }
      } catch (e) { k2kMsg = 'đổi KNB khóa lỗi: ' + (e && e.message); }
      if (k2kMsg) try { ipcRenderer.send('lab:auto:log', k2kMsg); } catch {}
    }
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    const open = q('#u20ktc'); if (!open) return { ok: false, err: 'không thấy nút Kỳ Trân Các' };
    open.click(); await sleep(900);
    const bang = q('#mBody [data-kb="0"]'); if (bang && !bang.classList.contains('on')) { bang.click(); await sleep(600); }
    if (!q('#mBody [data-ktc="ldt"]')) {
      for (const c of document.querySelectorAll('#mBody [data-kc]')) { c.click(); await sleep(500); if (q('#mBody [data-ktc="ldt"]')) break; }
    }
    const btn = s => { const b = q(`#mBody [${s}="ldt"]`); return b && !b.disabled ? b : null; };
    if (!q('#mBody [data-ktc="ldt"]')) { if (modalOpen()) q('#mClose')?.click(); return { ok: false, err: 'không thấy Lệnh Bài Dã Tẩu trong Kỳ Trân Các' }; }
    let clicks = 0;
    let b = btn('data-ktc100'); if (b) { b.click(); clicks++; await sleep(700); }
    for (let i = 0; i < 10 && (b = btn('data-ktc10')); i++) { b.click(); clicks++; await sleep(600); }
    for (let i = 0; i < 9 && (b = btn('data-ktc')); i++) { b.click(); clicks++; await sleep(500); }
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    await sleep(11000);   // chờ game lưu
    const after = readSave(); const n1 = (after && after.rw && after.rw.ldtBuy && after.rw.ldtBuy.n) | 0;
    return { ok: true, bought: Math.max(0, n1 - n0), total: n1, knbk: (after && after.knbk) | 0, clicks };
  }
  // [LITE v9.6] Quà hằng ngày ở bảng Phần thưởng: Điểm danh, Mốc cấp, đổi Hồng Bao / Đại Hồng Bao (Tri Ân Nhà Giáo).
  // Chỉ bấm nút đang sáng của game; nút tối (không đủ điều kiện / đã nhận) thì bỏ qua.
  // [LITE v10] Kỳ Trân Các › Bảng Kim Nguyên Bảo › Đổi KNB: đổi lượng lấy KNB tới đủ 1.000 / ngày (game tự khóa nút khi đủ / thiếu lượng)
  async function buyKnb() {
    if (modalOpen()) { q('#mClose')?.click(); await sleep(400); }
    const open = q('#u20ktc'); if (!open) return { ok: false, err: 'không thấy nút Kỳ Trân Các' };
    open.click(); await sleep(1000);
    const kb = q('#mBody [data-kb="1"]'); if (kb && !kb.classList.contains('on')) { kb.click(); await sleep(700); }
    if (!q('#mBody [data-ktc="knb"]')) for (const c of document.querySelectorAll('#mBody [data-kc]')) { c.click(); await sleep(600); if (q('#mBody [data-ktc="knb"]')) break; }
    const card = () => q('#mBody [data-ktc="knb"]')?.closest('.u2card, .shoprow');
    const cnt = () => { const m = /đã đổi\s*([\d.]+)/i.exec(card()?.innerText || '') || /([\d.]+)\s*\/\s*1\.?000/.exec(card()?.innerText || ''); return m ? +m[1].replace(/\./g, '') : null; };
    if (!card()) { if (modalOpen()) q('#mClose')?.click(); return { ok: false, err: 'không thấy ô Kim Nguyên Bảo' }; }
    const n0 = cnt(); let clicks = 0;
    for (const [attr, max] of [['data-ktc100', 10], ['data-ktc10', 10], ['data-ktc', 9]]) {
      for (let i = 0; i < max; i++) {
        const b = q(`#mBody [${attr}="knb"]`); if (!b || b.disabled) break;
        const c0 = cnt(); b.click(); clicks++; await sleep(1200);
        const c1 = cnt(); if (c0 != null && c1 != null && c1 <= c0) break;   // không tăng: hết lượt / thiếu lượng
      }
    }
    const n1 = cnt();
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    return { ok: true, bought: n0 != null && n1 != null ? n1 - n0 : null, total: n1, clicks };
  }
  // [LITE v10] Tri Ân Nhà Giáo: đủ 40 Bó Hoa để tặng mỗi ngày — chỉ ghép phần còn thiếu (thiếu Giấy Gói thì mua, thiếu Thiệp thì ghép), rồi bấm "Hết" ở Bó Hoa
  async function triAn() {
    const ng = sel => q(`#mBody [data-ng="${sel}"]`);
    const rowTxt = sel => (ng(sel)?.closest('.qrow')?.innerText || '');
    const num = (t, re) => { const m = re.exec(t); return m ? +m[1] : null; };
    const boRow = () => rowTxt('du:bo:1');
    const dn = num(boRow(), /hôm nay\s*(\d+)/i), cap = num(boRow(), /tối đa\s*(\d+)\s*điểm/i) || 40;
    if (dn == null) return { ok: false, err: 'không thấy dòng Bó Hoa Tri Ân' };
    const need = Math.max(0, cap - dn); if (!need) return { ok: true, done: true, msg: `Bó Hoa hôm nay đã đủ ${dn}/${cap}` };
    const parts = [];
    let bo = num(boRow(), /Bó Hoa Tri Ân:\s*(\d+)/i) | 0;
    const craft = Math.max(0, need - bo);
    if (craft) {
      const gg = num(rowTxt('gg:10'), /Giấy Gói:\s*(\d+)/i) | 0, thiep = num(rowTxt('du:thiep:1'), /Thiệp Tri Ân:\s*(\d+)/i) | 0;
      let k = 0;
      for (let i = 0; i < Math.ceil(Math.max(0, craft - gg) / 10); i++) { const b = ng('gg:10'); if (!b || b.disabled) break; b.click(); k += 10; await sleep(900); }
      if (k) parts.push(`mua ${k} Giấy Gói`);
      k = 0;
      for (let i = 0; i < Math.max(0, craft - thiep); i++) { const b = ng('gh:thiep:1'); if (!b || b.disabled) break; b.click(); k++; await sleep(350); }
      if (k) parts.push(`ghép ${k} Thiệp`);
      k = 0;
      for (let i = 0; i < craft; i++) { const b = ng('gh:bo:1'); if (!b || b.disabled) break; b.click(); k++; await sleep(350); }
      if (k) parts.push(`ghép ${k} Bó Hoa`);
      await sleep(800);
    }
    const give = ng('du:bo:1000');
    if (give && !give.disabled) { give.click(); await sleep(3500); }
    const dn2 = num(boRow(), /hôm nay\s*(\d+)/i);
    parts.push(`tặng Bó Hoa (hôm nay ${dn2 != null ? dn2 : '?'}/${cap})`);
    return { ok: true, msg: parts.join(', '), done: dn2 != null && dn2 >= cap };
  }
  // [LITE v10.9] Phúc Duyên (sau Dã Tẩu + Phó Bản, cùng lượt nhận thưởng): đóng hết Phúc Duyên chờ thành bình → dùng hết 3 loại bình
  // → mở Rương Phúc Duyên bằng toàn bộ Phúc Duyên (10 / rương). Chỉ qua lệnh ẩn của game, không mở bảng.
  async function phucDuyen() {
    let I = await vlmApi('info', {}, 8000); if (!I.ok) return '';
    const out = [];
    if (I.pdl && ((I.pdl.cho | 0) >= 10 || (I.pdl.l || []).some(n => n > 0))) {
      const r = await vlmApi('pdl', {}, 45000);
      if (r.ok && (r.dong || r.fd)) out.push(`bình Phúc Duyên: ${r.dong ? 'đóng hết, ' : ''}dùng hết (+${r.fd | 0} Phúc Duyên)`);
      else if (!r.ok) out.push('bình Phúc Duyên: ' + (r.why || 'lỗi'));
      const I2 = await vlmApi('info', {}, 8000); if (I2.ok) I = I2;
    }
    let mo = 0;
    for (let i = 0; i < 200 && (I.fd | 0) >= 10; i++) {   // [V11] mở hết (lệnh ẩn = nút 'Mở hết' của game, 10 rương/lần)
      const r = await vlmApi('ruong', { n: Math.min(10, Math.floor((I.fd | 0) / 10)) }, 45000); if (!r.ok || !r.n) { if (!r.ok) out.push('Rương Phúc Duyên: ' + (r.why || 'lỗi')); break; }
      mo += r.n; await sleep(800);
      const I2 = await vlmApi('info', {}, 8000); if (!I2.ok) break; I = I2;
    }
    if (mo) out.push(`mở ${mo} Rương Phúc Duyên`);
    return out.join(', ');
  }
  // [V11] Cống hiến bang theo số đặt từng acc (LCFG.me.gopV vạn, gopK KNB mỗi ngày). Bấm đúng ô/nút của game (#bhGopV/#bhGopVb, #bhGopK/#bhGopKb) + hộp xác nhận.
  const dayKey = k => 'lite_' + k + '_' + gameDay();
  const dayGet = k => { try { return +localStorage.getItem(dayKey(k)) || 0; } catch { return 0; } };
  const dayAdd = (k, n) => { try { localStorage.setItem(dayKey(k), String(dayGet(k) + n)); } catch {} };
  async function gopBang() {
    const me = LCFG.me || {}, wantV = Math.max(0, (me.gopV | 0) - dayGet('gopV')), wantK = Math.max(0, (me.gopK | 0) - dayGet('gopK'));
    if (!wantV && !wantK) return '';
    if (modalOpen()) { q('#mClose')?.click(); await sleep(400); }
    if (!q('#bhGopV')) { const b = q('#u20menu .u20mi[data-u="bang"]'); if (!b) return 'cống hiến bang: không thấy nút Bang'; b.click(); await sleep(1800); const t = q('[data-bht="gop"]'); if (t) { t.click(); await sleep(1500); } }
    if (!q('#bhGopV')) { if (modalOpen()) q('#mClose')?.click(); return 'cống hiến bang: chưa vào bang hoặc không mở được mục Cống hiến'; }
    const out = [];
    for (const [inp, btn, want, k, unit] of [['#bhGopV', '#bhGopVb', wantV, 'gopV', 'vạn'], ['#bhGopK', '#bhGopKb', wantK, 'gopK', 'KNB']]) {
      if (!want) continue;
      const el = q(inp), b = q(btn); if (!el || !b || b.disabled) { dayAdd(k + 'Het', 1); out.push(`${unit}: hết lượt bang hôm nay`); continue; }
      const n = Math.min(want, Math.max(0, +el.max || want)); if (!n) { dayAdd(k + 'Het', 1); out.push(`${unit}: hết lượt bang hôm nay`); continue; }
      el.value = String(n); el.dispatchEvent(new Event('input', { bubbles: true })); b.click(); await sleep(700);
      const box = q('#askBox'), yes = box && box.querySelector('[data-a="1"]');
      if (!yes || !/Góp/.test(box.innerText || '')) { if (box) box.querySelector('[data-a="0"]')?.click(); out.push(`${unit}: không thấy hộp xác nhận`); continue; }
      yes.click(); await sleep(2500); dayAdd(k, n); try { ipcRenderer.send('lab:spend', k, n); } catch {}
      out.push(`góp ${n.toLocaleString('vi-VN')} ${unit}`);
      if (!q(inp)) { const t = q('[data-bht="gop"]'); if (t) { t.click(); await sleep(1200); } }
    }
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); } else if (document.body.classList.contains('u20win')) q('#u20wx')?.click();
    return out.length ? 'cống hiến bang: ' + out.join(', ') : '';
  }
  // [V11] Lệnh Bài Sát Thủ: mua LCFG.me.st cái/ngày (100 KNB/cái, game cho tối đa 100/ngày) bằng lệnh ẩn muaLb của game (≤10/lần)
  async function muaSatThu() {
    let want = Math.max(0, ((LCFG.me || {}).st | 0) - dayGet('st')); if (!want) return '';
    let got = 0, why = '';
    for (let i = 0; i < 12 && want > 0; i++) { const r = await vlmApi('muaLb', { n: Math.min(10, want) }, 15000); const n = r && r.ok !== false ? (r.n | 0) : 0; if (!n) { why = (r && r.why) || ''; break; } got += n; want -= n; dayAdd('st', n); await sleep(600); }
    if (got) try { ipcRenderer.send('lab:spend', 'st', got); } catch {}
    return got ? `mua ${got} Lệnh Bài Sát Thủ` : (why ? 'Lệnh Bài Sát Thủ: ' + why : '');
  }
  async function daily(arg) {
    if (Date.now() - lastUser < 60000) return { ok: false, busy: true };
    const on = b => b && !b.disabled;
    const tab = async g => { const t = q(`#mBody #giftTabs button[data-g="${g}"]`); if (!t) return false; if (!t.classList.contains('on')) { t.click(); await sleep(1000); } return true; };
    const got = []; let hbPending = false, knbDone = !!(arg && arg.knbDone), triDone = !!(arg && arg.triDone);
    if (!quaOn('knb')) knbDone = true;   // [V11] tick quà
    if (autoOffMe()) return { ok: false, off: true };
    if (!knbDone) { const k = await buyKnb(); if (k.ok) { knbDone = true; if (k.bought) got.push(`đổi ${k.bought} KNB (hôm nay ${k.total})`); } else got.push('KNB: ' + (k.err || 'lỗi')); }
    if (modalOpen()) { q('#mClose')?.click(); await sleep(400); }
    const open = q('#u20gift'); if (!open) return { ok: false, err: 'không thấy nút Phần thưởng' };
    open.click(); await sleep(1500);
    if (!modalOpen() || !q('#giftTabs')) return { ok: false, err: 'không mở được bảng Phần thưởng' };
    // [LITE v10.9] Điểm danh + Mốc cấp bằng lệnh ẩn của game; game cũ → bấm bảng như trước
    const qa = quaOn('dd') ? await vlmApi('qua') : { ok: true };
    if (qa.ok) { if (qa.login) got.push('điểm danh'); if (qa.lv) got.push(`${qa.lv} mốc cấp`); }
    else if (quaOn('dd') && await tab('login')) { const b = q('#gLogin'); if (on(b)) { b.click(); await sleep(1500); got.push('điểm danh'); } }
    if (!qa.ok && quaOn('dd') && await tab('lvms')) {
      let n = 0; const all = q('#gLvAll');
      if (on(all)) { all.click(); await sleep(1500); n = -1; }
      else for (let i = 0; i < 20; i++) { const b = q('#mBody [data-lv]:not([disabled])'); if (!b) break; b.click(); n++; await sleep(900); }
      if (n) got.push(n < 0 ? 'mốc cấp (tất cả)' : `${n} mốc cấp`);
    }
    if (await tab('ng')) {
      const find = dai => [...document.querySelectorAll('#mBody button')].find(b => {
        if ((b.innerText || '').trim() !== 'Đổi') return false;
        const row = b.closest('.qrow') || b.parentElement; const t = row ? row.innerText || '' : '';
        return dai ? /Đại Hồng Bao/.test(t) : /Hồng Bao/.test(t) && !/Đại Hồng Bao/.test(t);
      });
      // [LITE v9.8] máy chủ (bản 1007) chỉ cho đổi khi hôm nay đã hạ đủ 1.000 quái — nút vẫn sáng nhưng đổi không được.
      // Đếm "x/y hôm nay" trước/sau mỗi lần bấm; không tăng = máy chủ từ chối → để lần sau thử lại.
      const cnt = dai => { const b = find(dai); const row = b && (b.closest('.qrow') || b.parentElement); const m = row && /(\d+)\s*\/\s*(\d+)\s*hôm nay/.exec(row.innerText || ''); return m ? [+m[1], +m[2]] : null; };
      for (const [dai, label] of [[true, 'Đại Hồng Bao'], [false, 'Hồng Bao']]) {
        if (!quaOn(dai ? 'dhb' : 'hb')) continue;   // [V11]
        let n = 0, refused = '';
        for (let i = 0; i < 3; i++) {
          const b = find(dai); const c0 = cnt(dai);
          if (!on(b) || (c0 && c0[0] >= c0[1])) break;
          const t0 = (q('#toast')?.innerText || '');
          b.click(); await sleep(3000);
          const c1 = cnt(dai);
          if (c0 && c1 && c1[0] > c0[0]) n++;
          else { refused = ((q('#toast')?.innerText || '') !== t0 ? (q('#toast')?.innerText || '') : '') || 'máy chủ chưa cho đổi'; break; }
        }
        if (n) got.push(`đổi ${n} ${label}`);
        const c = cnt(dai), b = find(dai);
        if (b && on(b) && !(c && c[0] >= c[1])) { hbPending = true; if (refused) got.push(`${label}: ${refused.trim().slice(0, 60)} → thử lại sau`); }
      }
      // [LITE v10.2] đổi luôn các món còn lại ở "Đổi nguyên liệu thừa" tới hết lượt hôm nay (Tiên Thảo Lộ Đặc Biệt → Tiên Thảo Lộ → Quế Hoa Tửu…)
      if (quaOn('doi')) {
        const rows = () => [...document.querySelectorAll('#mBody [data-ng^="doi:"]')].map(b => { const row = b.closest('.qrow') || b.parentElement, t = row?.innerText || ''; const m = /(\d+)\s*\/\s*(\d+)\s*hôm nay/.exec(t); return { b, k: b.dataset.ng, name: (t.split('\n')[0] || '').replace(/^\W*\d+\s*/, '').trim(), c: m ? [+m[1], +m[2]] : null }; });
        const order = r => /Đặc Biệt/.test(r.name) ? 0 : /Tiên Thảo/.test(r.name) ? 1 : 2;
        for (const r0 of rows().filter(r => !/Hồng Bao/.test(r.name)).sort((x, y) => order(x) - order(y))) {
          let n = 0;
          for (let i = 0; i < 40; i++) {
            const r = rows().find(x => x.k === r0.k); if (!r || !on(r.b) || (r.c && r.c[0] >= r.c[1])) break;
            r.b.click(); await sleep(450);
            const r2 = rows().find(x => x.k === r0.k); if (r.c && r2?.c && r2.c[0] <= r.c[0]) break;   // không tăng: thiếu nguyên liệu / hành trang đầy
            n++;
          }
          if (n) got.push(`đổi ${n} ${r0.name}`);
        }
      }
      if (!quaOn('tri')) triDone = true;
      if (!triDone) { const t = await triAn(); if (t.ok) { triDone = true; if (t.msg && !/đã đủ/.test(t.msg)) got.push(t.msg); } else got.push('Tri Ân: ' + (t.err || 'lỗi')); }
    } else triDone = true;   // hết sự kiện
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    if (quaOn('pd')) try { const pd = await phucDuyen(); if (pd) got.push(pd); } catch {}   // [LITE v10.9]
    try { const g = await gopBang(); if (g) got.push(g); } catch (e) { got.push('cống hiến bang lỗi: ' + (e && e.message)); }   // [V11]
    try { const t = await muaSatThu(); if (t) got.push(t); } catch (e) { got.push('Lệnh Bài Sát Thủ lỗi: ' + (e && e.message)); }
    const onlyRef = got.length && got.every(x => /thử lại sau/.test(x));
    if (!(onlyRef && window.__labHbRef)) try { ipcRenderer.send('lab:auto:log', 'quà hằng ngày: ' + (got.join(', ') || 'không có gì để nhận')); } catch {}
    if (onlyRef) window.__labHbRef = 1;   // chỉ báo 1 lần, các lần thử lại sau không ghi lặp
    return { ok: true, got, hbPending, knbDone, triDone };
  }
  // [LITE v10.4] Trước khi ủy thác: game không cho ủy thác khi đang ở Tháp / phó bản → chuyển Luyện Công, chờ ra bãi (tối đa 30 giây), đưa về Mạc Bắc
  async function prepExit() {
    const noi = () => portFresh() ? port.st.noi : null;
    const m0 = domMode(), n0 = noi();
    if (m0 === 'farm' && (n0 === 'bai' || n0 === 'thanh' || n0 == null)) return { ok: true, noi: n0, moved: false };
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    if (m0 !== 'farm') await tasks.setMode('farm');
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && noi() != null && noi() !== 'bai' && noi() !== 'thanh') await sleep(1000);
    if (labToMacBac && (noi() === 'bai' || noi() === 'thanh' || noi() == null)) { try { await labToMacBac(); } catch {} await sleep(1500); }
    return { ok: noi() == null || noi() === 'bai' || noi() === 'thanh', noi: noi(), moved: true, from: m0 };
  }
  // [LITE v10.5] đổi bộ Trang bị 1 / 2 bằng nút của game (màn hình Nhân vật)
  async function gear(n) {
    const want = n === 2 ? 1 : 0, D = readSave();
    if (D && D.eqs && D.eqs.a === want) return { ok: true, changed: false };
    if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
    const wasOpen = document.body.classList.contains('u20win'), prevU = q('#u20menu .u20mi.on:not([data-u=ride])')?.dataset.u || null;
    if (!q(`[data-eqt="${want}"]`)) { (q('#u20menu .u20mi[data-u="char"]') || q('#tabs [data-t="char"]'))?.click(); await sleep(1000); }
    const b = q(`[data-eqt="${want}"]`); if (!b) return { ok: false, err: 'không thấy nút Trang bị' };
    if (!b.classList.contains('on')) { b.click(); await sleep(900); }
    const ok = !!q(`[data-eqt="${want}"].on`);
    if (!wasOpen && document.body.classList.contains('u20win')) q('#u20wx')?.click();
    else if (prevU && prevU !== 'char') q(`#u20menu .u20mi[data-u="${prevU}"]`)?.click();
    return { ok, changed: true };
  }
  // [V11.14] quét bù 30 phút: việc nào trong ngày chưa xong (chỉ đọc bộ đếm trong ngày + bản lưu)
  const pending = async () => { const me = LCFG.me || {}, sv = readSave(), lb = sv && sv.rw && sv.rw.ldtBuy;
    return { ok: true, gop: (Math.max(0, (me.gopV | 0) - dayGet('gopV')) > 0 && !dayGet('gopVHet')) || (Math.max(0, (me.gopK | 0) - dayGet('gopK')) > 0 && !dayGet('gopKHet')),
      st: Math.max(0, (me.st | 0) - dayGet('st')) > 0, ldt: lb && lb.d === gameDay() ? (lb.n | 0) : 0 }; };
  const cmds = { gear, prepExit, info: async a => info(a), pref, mode: async m => ({ ok: await tasks.setMode(m) }), collect, buyLdt, daily, pending,
    gop: async () => { if (Date.now() - lastUser < 60000) return { ok: false, busy: true }; if (autoOffMe()) return { ok: false, off: true }; return { ok: true, msg: await gopBang() }; },
    satthu: async () => { if (autoOffMe()) return { ok: false, off: true }; return { ok: true, msg: await muaSatThu() }; },
    hbNow: async () => LENH.hb ? await LENH.hb() : { ok: false, why: 'chưa sẵn sàng' },   // [LITE v10.45]
    hbAll: async () => LENH.hbAll ? await LENH.hbAll() : { ok: false, why: 'chưa sẵn sàng' },
    hoso: async () => { try {   // [V11] mã hồ sơ cho Thiên Cơ Toán — chỉ đọc (H5.G 1 tham số), sao chép JSON
      const G = window.H5 && window.H5.G, S0 = G && G('S'); if (!S0 || !S0.fac) return { ok: false, why: 'chưa vào game' };
      const S = JSON.parse(JSON.stringify({ name: S0.name, fac: S0.fac, sex: S0.sex, lvl: S0.lvl, main: S0.main, sk: S0.sk, eq: S0.eq, attr: S0.attr, rw: { title: S0.rw && S0.rw.title, pet: S0.rw && S0.rw.pet, petDex: S0.rw && S0.rw.petDex, stat: S0.rw && S0.rw.stat } }));
      const st = window.H5.st, c = st && st.char, w = (S.eq || {}).weapon;
      const hs = { vll: 1, at: Date.now(), name: (c && c.name) || S.name || '', fac: S.fac, sex: S.sex | 0, lvl: S.lvl | 0, reborn: (c && c.reborn) | 0 || ((S.rw.stat || {}).reborn | 0), mainId: +S.main || 0,
        petDexN: S.rw.petDex ? Object.keys(S.rw.petDex).length : 0, sk: S.sk || {}, buffs: [], curses: [], weapon: w ? { n: w.n || '', enh: (w.enh != null ? w.enh : w.e) | 0 } : null,
        eq: S.eq || {}, attr: S.attr || {}, title: S.rw.title || '', pet: S.rw.pet || null };
      return { ok: true, hs };
    } catch (e) { return { ok: false, why: String(e && e.message) }; } },
    prefsNow: async () => LENH.prefs ? await LENH.prefs() : { ok: false, why: 'chưa sẵn sàng' },
    gioihan: async () => { try {   // [V11.7] CHỈ ĐỌC (H5.G 1 tham số): giới hạn acc/IP, theo máy, sự kiện Tri Ân
      const G = window.H5 && window.H5.G; if (!G) return { ok: false, why: 'chưa có H5' };
      const rd = k => { try { return G(k); } catch { return undefined; } };
      const I = rd('IPL') || {}, N = rd('NET') || {}, T = rd('TAB') || {}, NG = rd('NG') || {}, me = NG.me || {};
      const t = v => v ? new Date(+v).toLocaleString('vi-VN') : null;
      return { ok: true,
        ip: { dangChoi: I.n | 0, toiDa: I.max | 0, chan: !!I.chan, tat: !!I.off, lanHoi: t(I.t) },
        theoMay: { chan: !!N.tb4, daHien: !!N.tb4Shown },
        tab: { khoa: !!T.blocked, why: T.why || '' },
        triAn: { bat: !!NG.bat, tu: t(NG.tu), den: t(NG.den), giaLangMay: NG.gia != null ? +NG.gia : null, x2: !!NG.n20, lmMua: me.lm_mua | 0, langDung: me.lang_dung | 0 } };
    } catch (e) { return { ok: false, why: String(e && e.message) }; } },
    snap: async () => { try {
      const G = window.H5 && window.H5.G, S = G && G('S'), R = G && G('R'), st = window.H5 && window.H5.st, a = (st && st.amat) || {}, w = (st && st.wallet) || {}, p = portFresh(8000) ? port.st : {};
      return { ok: true, lvl: S && S.lvl, mode: S && S.mode, noi: p.noi, tang: R && R.tower ? R.tower.floor : null, best: TW && TW.f, knb: w.knb != null ? w.knb : S && S.knb, knbk: S && S.knbk, vanLuong: S ? Math.floor((+S.gold || 0) / 1e4) : null,
        hb: a.hb | 0, dhb: a.dhb | 0, dt: p.dt, gb: p.gb, gucNay: !!(R && R.deadT > 0), dgPhut: Math.round(((DGT && DGT.ms) || 0) / 60e3) };
    } catch (e) { return { ok: false, why: String(e && e.message) }; } } };
  ipcRenderer.on('lab:sched:cmd', async (_e, rid, cmd, arg) => {
    let r; try { r = await cmds[cmd](arg); } catch (e) { r = { ok: false, err: String(e) }; }
    ipcRenderer.send('lab:sched:reply', rid, r);
  });
})();

// [LITE v9.3] Game báo "đang mở ở tab khác" ngay trong ô của client (thường sau khi game tự tải bản mới,
// tab cũ chưa kịp nhả) -> sau 90 giây vẫn còn thì bấm nút "Chơi ở tab này" của game.
(() => {
  let seen = 0;
  setInterval(() => {
    const box = document.getElementById('tabLockBox'), go = document.getElementById('tabGo');
    if (box && go && !go.disabled && /tab khác/i.test(box.innerText || '')) {
      if (!seen) seen = Date.now();
      else if (Date.now() - seen > 90000) { seen = 0; go.click(); ipcRenderer.send('lab:auto:log', 'game báo "đang mở ở tab khác" → bấm Chơi ở tab này'); }
    } else seen = 0;
  }, 30000);
})();

// [LITE v10] Kết nối máy chủ — lấy từ cổng trạng thái của game (không đọc file lưu). Gửi Manager khi đổi, nhắc lại 5 phút/lần.
//  noi = đang nối máy chủ thưởng · giu = đang nối lại · mat = mất (kèm thời điểm) · khong = chơi không mạng
//  Game chưa có cổng (bản cũ): báo unknown.
(() => {
  let last = '', lastAt = 0;
  function check() {
    const out = { st: 'unknown', why: '', at: Date.now() };
    const lock = document.getElementById('tabLockBox'), s = portFresh(15000) ? port.st : null;
    if (lock) { out.st = 'blocked'; out.why = (lock.querySelector('h3')?.innerText || 'Game đang tạm dừng').trim().slice(0, 90); }
    else if (s && s.phien === 'da') { out.st = 'kicked'; out.why = 'đang mở ở nơi khác'; }
    else if (s && s.o === 'uythac') { out.st = 'gate'; out.why = 'đang ủy thác'; }
    else if (s && s.o === 'game') {
      out.mode = q0('#mswMenu [data-msw].on')?.dataset.msw || '';
      const m = Math.round((Date.now() - (s.ltT || Date.now())) / 60000);
      if (s.lt === 'mat') { out.st = 'noloot'; out.why = `mất máy chủ phần thưởng ${m} phút`; out.lostAt = s.ltT; }
      else if (s.lt === 'giu') { out.st = 'checking'; out.why = 'đang nối lại máy chủ phần thưởng'; }
      else { out.st = 'ok'; out.why = s.lt === 'khong' ? 'chơi không mạng' : ''; }
      out.luu = s.luu || 0;
    } else if (s) { out.st = 'gate'; out.why = s.o === 'menu' ? 'màn chào / chọn nhân vật' : s.o === 'dangnhap' ? 'màn đăng nhập' : s.o; }
    const sig = out.st + '|' + (out.st === 'noloot' ? Math.floor((Date.now() - (out.lostAt || 0)) / 300000) : '');
    if (sig !== last || Date.now() - lastAt > 300000) { last = sig; lastAt = Date.now(); ipcRenderer.send('lab:conn', out); }
  }
  const q0 = s => document.querySelector(s);
  setTimeout(() => { check(); setInterval(check, 20000); }, 30000);
  ipcRenderer.on('lab:conn:check', () => { last = ''; check(); });
})();

// [LITE v5] Tự động (bật/tắt ở bảng bên trái Manager). Quét ngẫu nhiên 3–5 phút/lần.
// 1) Đang ở chế độ Nhiệm Vụ mà đã hết lượt Dã Tẩu trong ngày -> chuyển Luyện Công.
// 2) Tiên Thảo Lộ / Tiên Thảo Lộ Đặc Biệt sắp hết (< 5 phút) hoặc đã hết -> dùng 1 bình trong Hành trang.
// Chỉ bấm các nút có sẵn của game (menu Chế độ, ô vật phẩm, nút "Dùng 1"); bỏ qua lượt nếu người dùng vừa thao tác.
(() => {
  const { activeSlot } = require('./game-progress');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s);
  const modalOpen = () => { const m = q('#modal'); return !!m && !m.classList.contains('hidden'); };
  const log = m => ipcRenderer.send('lab:auto:log', m);
  let acfg = { farm: false, tt: false }, lastUser = 0, running = false;
  ipcRenderer.on('lab:auto:cfg', (_e, c) => { acfg = { ...acfg, ...(c || {}) }; });
  for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, e => { if (userEv(e)) lastUser = Date.now(); }, true);
  const readSave = () => gameSave();   // [LITE v10.12] dữ liệu máy chủ mới (H5)
  // [LITE v10] Hết Dã Tẩu (chế độ Nhiệm Vụ) → Phó Bản nếu còn lượt, không thì Luyện Công.
  //            Hết phó bản (chế độ Phó Bản, không đang trong phó bản) → Luyện Công.
  //            Mỗi lần vào Luyện Công → đưa tới Mạc Bắc Thảo Nguyên (sau đó bạn tự đổi bản đồ thì giữ nguyên).
  async function autoFarm(D) {
    const mode = domMode(); if (!q('#mswBtn')) return;
    if (mode === 'quest') {
      const dt = D.dt || {}, today = dt.day === gameDay() ? (dt.today | 0) : 0;
      const cap = (dt.du && dt.du === dt.day ? Math.min(200, dt.today | 0) : Math.min(200, 40 + (dt.extra | 0))), ldt = (D.mats && D.mats.misc && D.mats.misc.ldt) | 0;
      if (today < cap || (cap < 200 && ldt > 0 && D.autoLdt !== false)) return;
      try { if (localStorage.getItem('lite_ldtPend_' + gameDay()) && new Date(Date.now() + 7 * 3600e3).getUTCHours() < 2) return; } catch {}   // [V11] chờ mua xong Lệnh Bài rồi mới rời Dã Tẩu
      const left = dgLeft(D);
      if (left > 0 && LCFG.pb !== false) { const ok = await tasks.setMode('dg'); log(ok ? `Dã Tẩu ${today}/${cap} xong → Phó Bản (còn ${left} lượt)` : 'Dã Tẩu xong nhưng chuyển Phó Bản chưa được'); }
      else { const ok = await tasks.setMode('farm'); log(ok ? `Dã Tẩu ${today}/${cap} xong → Luyện Công` : 'Dã Tẩu xong nhưng chuyển Luyện Công chưa được'); }
    } else if (mode === 'dg') {
      if (dgCut()) { if (!DGT.moved) { DGT.moved = 1; dgtSave(); const ok = await tasks.setMode('farm'); log(ok ? `Phó Bản quá ${DG_MAX_MS / 60e3} phút hôm nay → bỏ các lượt còn lại, về Luyện Công / Tháp` : 'Phó Bản quá giờ nhưng chuyển chế độ chưa được'); if (!ok) DGT.moved = 0; } return; }
      if (portFresh() && port.st.noi === 'phoban') return;   // đang trong phó bản
      const left = dgLeft(D); if (left > 0) return;
      const ok = await tasks.setMode('farm'); log(ok ? 'hết lượt phó bản → Luyện Công' : 'hết phó bản nhưng chuyển Luyện Công chưa được');
    }
  }
  const domMode = () => q('#mswMenu [data-msw].on')?.dataset.msw || null;
  let prevMode = null;
  setTimeout(() => { labToMacBac = toMacBac; }, 0);
  async function toMacBac() {
    const j = window.JW; if (!j || !Array.isArray(j.zones)) return false;
    let idx = -1, alt = 0;
    const want = String(LCFG.farmMap || 'Mạc Bắc Thảo Nguyên').toLowerCase(), isW = n => !!n && String(n).toLowerCase() === want;   // [V11] chọn bản đồ Luyện Công
    j.zones.forEach((m, i) => { if (idx < 0 && m && isW(m.n)) { idx = i; alt = 0; } (j.zalt?.[i] || []).forEach((z, k) => { if (idx < 0 && z && isW(z.n)) { idx = i; alt = k + 1; } }); });
    const mapN = LCFG.farmMap || 'Mạc Bắc Thảo Nguyên';
    if (idx < 0) { log('không tìm thấy bản đồ ' + mapN); return false; }
    const ok = await tasks.farmOnce(idx, alt);
    log(ok ? 'Luyện Công → ' + mapN : 'chưa chuyển được tới ' + mapN);
    return ok;
  }
  async function useItem(uid) {
    const before = { win: document.body.classList.contains('u20win'), u: q('#u20menu .u20mi.on:not([data-u=ride])')?.dataset.u || null, bag: document.body.classList.contains('u2bagon') };
    const find = () => q(`#t-inv .it[data-uid="${uid}"]`) || q(`.it[data-uid="${uid}"]`);   // [LITE v10.3] cả giao diện túi mới
    const bagShown = () => document.body.classList.contains('u2bagon') || (document.body.classList.contains('u20win') && !!q('#u20menu .u20mi.on[data-u="inv"]'));
    if (!bagShown()) { const b = q('#u20menu .u20mi[data-u="inv"]') || q('#tabs [data-t="inv"]'); if (b) b.click(); await sleep(900); }
    let ok = false;
    const el = find();
    if (el) {
      el.click(); await sleep(600);
      const use = q('#kiUse');
      if (use && modalOpen()) { use.click(); ok = true; await sleep(700); }
      if (modalOpen()) { q('#mClose')?.click(); await sleep(250); }
    }
    try {
      if (!before.bag && document.body.classList.contains('u2bagon')) (q('#u2bwx') || q('#u20menu .u20mi[data-u="inv"]'))?.click();
      if (!before.win && document.body.classList.contains('u20win')) q('#u20wx')?.click();
      else if (before.win && before.u && !q(`#u20menu .u20mi.on[data-u="${before.u}"]`)) q(`#u20menu .u20mi[data-u="${before.u}"]`)?.click();
    } catch {}
    return ok;
  }
  async function autoTT(D) {
    const now = Date.now(), inv = Array.isArray(D.inv) ? D.inv : [];
    for (const [buf, key, label] of [['tt', 'tt', 'Tiên Thảo Lộ'], ['tt2', 'ttsp', 'Tiên Thảo Lộ Đặc Biệt'], ['luck', 'qht', 'Quế Hoa Tửu'], ['luck2', 'tsbl', 'Thiên Sơn Bảo Lộ']]) {   // [LITE v10.5] + 2 bình may mắn
      if (!thuocOn(key)) continue;   // [V11] tick từng loại thuốc
      const until = +(D.buf && D.buf[buf] && D.buf[buf].until) || 0;
      if (until - now > 5 * 60e3) continue;
      const it = inv.find(x => x && x.ktc && x.ktc.k === key && (x.ktc.c | 0) > 0);
      if (!it) continue;
      // [LITE v10.8] game 1041: bấm túi đồ không dùng được nữa → Tiên Thảo Lộ / TTL Đặc Biệt dùng qua lệnh ẩn của game (không mở túi)
      let ok = false;
      if (key === 'tt' || key === 'ttsp') { const r = await vlmApi('dungTui', { k: key }); ok = !!(r.ok && r.n > 0); if (!r.ok && /lệnh lạ/.test(r.why || '')) ok = await useItem(it.uid); }
      else ok = await useItem(it.uid);
      if (ok) { ttFail = 0; log(`dùng 1 ${label} (còn ${Math.max(0, (it.ktc.c | 0) - 1)} trong hành trang)`); }
      else { if (!ttFail) log(`không dùng được ${label} — 30 phút sau thử lại`); ttFail = Date.now(); }   // [LITE v10.3] trước đây thử lại mỗi phút, mở/đóng túi liên tục
      await sleep(1000);
    }
  }
  // [LITE v6.1] Siêu nhẹ: quét cố định 5 phút/lần và chỉ đọc file save khi thật sự cần.
  // - Dã Tẩu: xem chế độ hiện tại trên giao diện (không đọc save); chỉ đọc save khi đang ở Nhiệm Vụ.
  // - Tiên Thảo Lộ: sau mỗi lần đọc, nhớ thời điểm buff sắp hết; trước thời điểm đó không đọc lại.
  let nextTT = 0, ttFail = 0, khanNext = Date.now() + 90e3, khanLogAt = 0;
  function planTT(D) {
    const now = Date.now(), inv = Array.isArray(D.inv) ? D.inv : [];
    let due = Infinity;
    for (const [buf, key] of [['tt', 'tt'], ['tt2', 'ttsp'], ['luck', 'qht'], ['luck2', 'tsbl']]) {
      if (!thuocOn(key)) continue;
      if (!inv.some(x => x && x.ktc && x.ktc.k === key && (x.ktc.c | 0) > 0)) continue;   // không có bình -> không cần canh
      const until = +(D.buf && D.buf[buf] && D.buf[buf].until) || 0;
      due = Math.min(due, until - 5 * 60e3);
    }
    // không có bình nào: 30 phút sau xem lại (phòng khi mới nhặt/mua)
    nextTT = due === Infinity ? now + 30 * 60e3 : Math.max(now, due);
    if (ttFail && now - ttFail < 30 * 60e3) nextTT = Math.max(nextTT, ttFail + 30 * 60e3);
  }
  async function tick() {
    try {
      if (running) return;
      if (autoOffMe()) return;   // [V11] 🤖 tắt riêng acc này
      const mode = domMode();
      // vừa chuyển sang Luyện Công (do game, do lịch hay do bạn) → Mạc Bắc
      // [LITE v10.3] ô đang xem (không màn hình đen) mà bạn vừa thao tác trong 3 phút → không bấm gì vào game (tránh giật chuột / mở túi khi bạn đang điều khiển)
      const userNear = Date.now() - lastUser < (port.want === false ? 180000 : 20000);
      if (userNear) return;
      if (mode === 'farm' && prevMode && prevMode !== 'farm' && acfg.farm && !(portFresh() && port.st.noi !== 'bai' && port.st.noi !== 'thanh')) {
        prevMode = mode; running = true; try { await toMacBac(); } finally { running = false; } return;
      }
      prevMode = mode;
      // [LITE v10.9] Khấn tượng mỗi ngày (+20% kinh nghiệm 8 giờ): lệnh ẩn của game tự dịch chuyển tới tượng, khấn rồi quay về.
      // Chỉ khi bật "Nhận thưởng", đang Luyện Công, không ở Phó Bản/Tháp/Truy sát/chết; giờ Boss game tự từ chối → 10 phút sau thử lại.
      if (acfg.daily !== false && mode === 'farm' && Date.now() >= khanNext && !modalOpen() && !(gbLive() || {}).on) {   // [LITE v10.23] không khấn khi còn Boss HK
        khanNext = Date.now() + 10 * 60e3;
        const I = await vlmApi('info', {}, 8000);
        if (I.ok && I.khan) khanNext = Date.now() + 60 * 60e3;
        else if (I.ok && !I.dg && !I.tower && !I.sat && !I.dead) {
          running = true;
          try {
            const r = await vlmApi('khan', {}, 60000);
            if (r.ok && (r.xong || r.da)) { khanNext = Date.now() + 60 * 60e3; if (r.xong) log('khấn tượng: +20% kinh nghiệm 8 giờ'); }
            else if (Date.now() - khanLogAt > 60 * 60e3) { khanLogAt = Date.now(); log('khấn tượng chưa được (' + (r.why || 'game chưa cho, có thể đang giờ Boss') + ') — 10 phút sau thử lại'); }
          } finally { running = false; }
          return;
        }
      }
      if (!(acfg.farm || acfg.tt)) return;
      if (modalOpen()) return;   // đang có bảng mở -> để lượt sau
      const needFarm = acfg.farm && (mode === 'quest' || mode === 'dg');
      const needTT = acfg.tt && Date.now() >= nextTT;
      if (!needFarm && !needTT) return;                           // phần lớn các lượt dừng ở đây, không đọc save
      const D = readSave(); if (!D || !D.fac) return;
      running = true;
      if (needFarm) await autoFarm(D);
      if (needTT) { await autoTT(D); await sleep(12000); planTT(readSave() || D); }
    } catch (e) { console.warn('[LITE] tự động lỗi', e); }
    finally { running = false; }
  }
  ipcRenderer.on('lab:farm:macbac', () => { if (!running) { running = true; toMacBac().finally(() => { running = false; }); } });
  ipcRenderer.on('lab:auto:cfg', () => { nextTT = 0; });          // bật lại ô tick -> kiểm tra ngay lượt sau
  const loop = () => setTimeout(async () => { await tick(); loop(); }, 60000);   // [LITE v10] 1 phút/lần (phần lớn lượt chỉ xem chế độ trên giao diện)
  setTimeout(() => { tick(); loop(); }, 60000);
})();

// [LITE v4.1] Chụp nhân vật: Manager điều khiển từng bước (mở màn hình Nhân vật, mở/đóng cửa sổ xem từng món).
// Chỉ mở/đóng cửa sổ xem của game, không bấm nút thao tác nào khác.
(() => {
  const { activeSlot } = require('./game-progress');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s);
  const charBtn = () => q('#u20menu .u20mi[data-u="char"]') || q('#tabs [data-t="char"]');
  const charOpen = () => !!q('#u20menu .u20mi.on[data-u="char"]') && document.body.classList.contains('u20win');
  const modalOpen = () => { const m = q('#modal'); return !!m && !m.classList.contains('hidden'); };
  const charText = () => (q('#t-char')?.innerText || '').trim();
  const rectOf = el => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 20 ? { x: Math.max(0, Math.floor(r.left)), y: Math.max(0, Math.floor(r.top)), width: Math.ceil(r.width), height: Math.ceil(r.height) } : null; };
  let prev = null;
  async function ensureChar() {
    for (let i = 0; i < 3 && !(charOpen() && charText().length > 80); i++) {
      if (!charOpen()) charBtn()?.click();
      await sleep(i ? 1200 : 800);
    }
    return charText().length > 80;
  }
  const cmds = {
    async open() {
      const on = q('#u20menu .u20mi.on:not([data-u=ride])');
      prev = { winOpen: document.body.classList.contains('u20win'), u: on ? on.dataset.u : null };
      if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
      let name = '';
      try { const raw = localStorage.getItem(activeSlot()); name = raw ? String(JSON.parse(JSON.parse(raw).d).name || '') : ''; } catch {}
      const ok = await ensureChar();
      const panel = q('#panel') || q('#t-char');
      return { ok, name, text: charText(), slots: [...document.querySelectorAll('#t-char .slot[data-slot], #t-char .eqsap[data-slot]')].filter(s => s.querySelector('.it')).map(s => s.dataset.slot).filter(Boolean),   // [V11.11] có cả Ngựa, Chiến Ấn; ô trống bỏ qua
        rect: rectOf(panel), diag: ok ? '' : `u20menu=${!!q('#u20menu')} body=${document.body.className}` };
    },
    async item(slot) {
      if (!(await ensureChar())) return { ok: false };
      const it = q(`#t-char [data-slot="${slot}"] .it`); if (!it) return { ok: false };
      it.scrollIntoView({ block: 'center' }); it.click(); await sleep(500);
      if (slot === 'horse') { const hi = q('#mBody #hpInfo'); if (hi) { hi.click(); await sleep(500); } }   // [V11.13] Ngựa: bảng Chọn ngựa → Chi tiết
      if (!modalOpen()) return { ok: false };
      const body = q('#mBody');
      return { ok: true, text: (body?.innerText || '').trim(), rect: rectOf(body?.parentElement || body) };
    },
    async closeItem() { if (modalOpen()) { q('#mClose')?.click(); await sleep(250); } return { ok: true }; },
    // [V11.11] mở thêm bảng để chụp: Võ công, Chiêu chính (tooltip), Đồng hành / Thú điển / Trang bị đồng hành, Danh hiệu đang đeo. Chỉ mở/xem, không bấm nút thao tác.
    async panel(kind) {
      if (modalOpen() && !/^pet:/.test(kind)) { q('#mClose')?.click(); await sleep(300); }
      const txt = el => (el?.innerText || '').trim();
      const mrect = () => rectOf(q('#mBody')?.parentElement || q('#mBody'));
      const openSkill = async () => { if (!q('#u20menu .u20mi.on[data-u="skill"]')) (q('#u20menu .u20mi[data-u="skill"]') || q('#tabs [data-t="skill"]'))?.click(); await sleep(900); return txt(q('#t-skill')).length > 20; };
      if (kind === 'skill') { const ok = await openSkill(); return { ok, text: txt(q('#t-skill')), rect: rectOf(q('#t-skill')) }; }
      if (kind === 'main') {
        if (!(await openSkill())) return { ok: false, err: 'không mở được bảng Võ công' };
        let R = null; try { R = window.H5.G('R'); } catch {}
        const m = R && R.P && R.P.main, isBasic = !m || (R.P.basic && R.P.basic === m);
        const el = isBasic ? q('#u2basic') : q(`#t-skill .u2k[data-id="${m.id}"]`);
        if (!el) return { ok: false, err: 'không thấy ô chiêu chính' };
        el.scrollIntoView({ block: 'center' }); await sleep(200);
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y })); await sleep(400);
        const tip = q('#skTip'); const ok = !!tip && !tip.hidden && txt(tip).length > 5;   // [V11.13] #skTip position:fixed → offsetParent luôn null
        return { ok, text: (m ? 'Chiêu chính: ' + (m.n || '') + '\n' : '') + txt(tip), rect: rectOf(tip), el: 1 };
      }
      if (/^pet:/.test(kind)) {
        const tab = kind.slice(4);
        if (!q('#mBody .ptabs')) {
          if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
          const b = q('#u20pet'); if (!b || b.style.display === 'none') return { ok: false, err: 'chưa mở khóa Đồng hành' };
          b.click(); await sleep(1000);
        }
        const t = q(`#mBody [data-ptab="${tab}"]`); if (!t) return { ok: false, err: 'không thấy tab ' + tab };
        if (!t.classList.contains('on')) { t.click(); await sleep(900); }
        q('#mBody')?.scrollTo?.(0, 0);
        return { ok: modalOpen(), text: txt(q('#mBody')), rect: mrect() };
      }
      if (kind === 'title') {
        if (!(await ensureChar())) return { ok: false, err: 'không mở được Nhân vật' };
        const b = q('#bTitle'); if (!b) return { ok: false, err: 'không thấy nút Danh hiệu' };
        b.click(); await sleep(900);
        if (!modalOpen()) return { ok: false, err: 'không mở được bảng Danh hiệu' };
        const on = q('#mBody [data-tt].on'); const row = on && on.closest('.qrow');
        if (!row) return { ok: true, text: 'Chưa đeo danh hiệu.', rect: rectOf(q('#mBody .ttcur')) || mrect() };
        row.scrollIntoView({ block: 'center' }); await sleep(300);
        return { ok: true, text: txt(row).replace(/\s*Tháo\s*$/, ''), rect: rectOf(row) };
      }
      return { ok: false };
    },
    async closePanel() {
      const tip = q('#skTip'); if (tip && !tip.hidden) { document.querySelectorAll('#t-skill .u2k[data-id], #u2basic').forEach(e => e.dispatchEvent(new MouseEvent('mouseleave'))); }
      if (modalOpen()) { q('#mClose')?.click(); await sleep(300); }
      await ensureChar();
      return { ok: true };
    },
    async finish() {
      try {
        if (modalOpen()) q('#mClose')?.click();
        if (!prev || !prev.winOpen) { if (document.body.classList.contains('u20win')) q('#u20wx')?.click(); }
        else if (prev.u && prev.u !== 'char') q(`#u20menu .u20mi[data-u="${prev.u}"]`)?.click();
      } catch {}
      return { ok: true };
    }
  };
  ipcRenderer.on('lab:snap:cmd', async (_e, rid, cmd, arg) => {
    let r; try { r = await cmds[cmd](arg); } catch (e) { r = { ok: false, err: String(e) }; }
    ipcRenderer.send('lab:snap:reply', rid, r);
  });
})();

// Keep Firefox collection and EXP/loot calculation code unchanged; swap only browser.* bridge.
// [LITE] Tắt module thống kê
// try { require('./extension-game'); } catch (error) { console.error('Extension game bridge failed:', error); }

// [LITE v9.5] bảng THÔNG BÁO luật máy chủ ("…BẠN CÓ ĐỒNG TÌNH KHÔNG?") → bấm nút "TÔI ĐỒNG TÌNH" ngay
(() => {
  const RX = /(t[ôo]i\s*)?[đd][ồo]ng\s*t[ìi]nh/i;
  let last = 0;
  setInterval(() => {
    if (Date.now() - last < 4000) return;
    for (const b of document.querySelectorAll('button, .btn, [role="button"], a')) {   // [LITE v10.24] textContent (không ép tính layout) thay innerText
      const t = (b.textContent || '').trim();
      if (!t || t.length > 40 || !RX.test(t) || /kh[ôo]ng/i.test(t)) continue;
      if (!b.offsetParent && getComputedStyle(b).position !== 'fixed') continue;   // chỉ nút đang hiện
      let p = b.parentElement, ok = false;   // phải nằm trong bảng có câu hỏi "…đồng tình không" (tránh bấm nhầm tên người chơi "TOI DONG TINH" ở Chợ)
      for (let i = 0; p && i < 6; i++, p = p.parentElement) if (/[đd][ồo]ng\s*t[ìi]nh\s*kh[ôo]ng/i.test(p.textContent || '')) { ok = true; break; }
      if (!ok) continue;
      last = Date.now(); b.click();
      try { ipcRenderer.send('lab:auto:log', 'bảng Thông báo luật máy chủ → bấm "' + t.slice(0, 30) + '"'); } catch {}
      break;
    }
  }, 2000);
})();

// [LITE v9.5.1] bảng "Ủy thác hoàn tất" (thưởng đã cộng sẵn, nút Nhận chỉ đóng bảng) → bấm Nhận ngay.
// Bảng này che màn hình nên client chưa coi acc là "đã vào game" → lịch đổi ca bị kẹt tới khi có người bấm.
(() => {
  setInterval(() => {
    const m = document.getElementById('modal'), b = document.getElementById('offOk');
    if (!b || !m || m.classList.contains('hidden')) return;
    b.click();
    try { ipcRenderer.send('lab:auto:log', 'bấm Nhận ở bảng "Ủy thác hoàn tất"'); } catch {}
  }, 2000);
})();

// [LITE v10.8→v10.15] 🏃 Chạy né quái (hit-and-run). Game vẫn ở chế độ Tự động: bấm chuột lên sân = game tạm cho đi tới điểm đó
// rồi tự quay về Tự động, nhân vật vẫn đánh quái trong tầm. Game không cho đọc vị trí quái nên chạy theo nhịp: chạy run ms, đứng stop ms.
// Thông số: riêng từng nhân vật (bảng bên trái) hoặc mặc định theo CHIÊU CHÍNH: tầm thật của chiêu so với mẫu Âm Phong Thực Cốt (480).
// Chiêu cận chiến (tầm < 150) không có mặc định. Chiêu không đánh trên ngựa: đang cưỡi thì xuống ngựa (không mở bảng Tùy chọn nữa).
(() => {
  const BASE_RAD = 480, BASE = { run: 700, stop: 1300, r: 0.2 };
  const NO_HORSE = new Set([10,11,271,318,319,29,30,31,35,41,324,323,325,347,303,47,50,54,343,345,349,249,341,339,342,351,68,71,353,85,82,385,88,91,328,380,102,105,113,108,111,336,337,122,125,128,357,359,145,138,148,362,155,158,164,165,267,365,368,179,172,176,182,372,375]);   // HORSE_LIM của game (bản 1041)
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const log = m => ipcRenderer.send('lab:auto:log', m);
  let recv = 0, sent = 0, diag = false, blockedSince = 0, blockLogAt = 0;
  document.addEventListener('pointerdown', e => { if (e.isTrusted && Date.now() - kiteSynthAt < 500 && e.target && e.target.id === 'arena') recv++; }, true);
  let mode = 'mouse', noYield = false, keep = 0, style = 'circle';   // [LITE v10.17] cách chạy: chuột (giữ Tự động) / phím (Tự điều khiển); không nhường khi bạn thao tác
  let on = false, custom = null, towerOnly = true, def = null, ep = null, sk = null, skAt = 0, skKey = '', ang = Math.random() * 6.28, dir = 1, phase = 'stop', phaseAt = 0, me = 0, clicks = 0, logAt = Date.now(), dismountAt = 0;
  ipcRenderer.on('lab:kite', (_e, c) => {
    const was = on; on = !!(c && c.on); custom = c && c.p && c.p.run ? c.p : null; towerOnly = !(c && c.towerOnly === false); skKey = ''; skAt = 0;
    try { diagStart = 0; diagPos = null; } catch {}
    const m0 = mode; mode = c && c.mode === 'key' ? 'key' : 'mouse'; noYield = !!(c && c.noYield); keep = +(c && c.keep) || 0; style = (c && c.style) || 'circle'; trig = (c && c.trig) || 'dist'; if (m0 !== mode) release();
    if (on !== was) log(on ? `chạy né quái: BẬT${towerOnly ? ' (chỉ trong Tháp)' : ' (mọi nơi)'}` : 'chạy né quái: TẮT');
  });
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, e => { if (userEv(e)) me = Date.now(); }, true);
  function skRange(k) {   // tầm thật như tooltip "Phạm vi tấn công": SK_RAD_VNG → SK_STD → skill_attackradius theo cấp → radius
    let lv = 20; try { const c = window.H5 && window.H5.st && window.H5.st.char, m = c && (c.sk || c.skl); if (m && +m[k.id] > 0) lv = +m[k.id]; } catch {}
    lv = Math.max(1, Math.min(30, lv | 0));
    let a = (window.SK_STD && window.SK_STD[k.id] && window.SK_STD[k.id].a && window.SK_STD[k.id].a.skill_attackradius) || (k.attr && k.attr.skill_attackradius);
    const V = window.SK_RAD_VNG; if (V && k.id in V) a = V[k.id] ? V[k.id].map(e => [e, 0, 0]) : null;
    const row = Array.isArray(a) ? (a[lv - 1] || a[a.length - 1]) : null;
    return +(row ? (Array.isArray(row) ? row[0] : row) : 0) || +k.radius || 60;
  }
  function mainSkill() {
    const t = String(document.getElementById('bMain')?.title || '').replace(/^Chiêu chính:\s*/, '').trim();
    if (!t || t === '—') return null;
    if (t === 'Đánh thường') return { id: 0, n: t, rad: 60 };
    const all = window.JX && window.JX.skills ? Object.values(window.JX.skills) : [];
    const k = all.find(x => x && x.n === t && x.enemy) || all.find(x => x && x.n === t);
    return k ? { id: k.id, n: k.n, rad: skRange(k) } : { id: -1, n: t, rad: BASE_RAD };
  }
  function profile() {
    if (Date.now() - skAt < 20000 && skKey) return; skAt = Date.now();
    sk = mainSkill(); if (!sk) return;
    const f = sk.rad / BASE_RAD, melee = sk.rad < 150;
    def = melee ? null : { run: Math.round(cl(BASE.run * f, 300, 1200)), stop: Math.round(cl(BASE.stop * f, 500, 1800)), r: +cl(BASE.r * f, 0.08, 0.3).toFixed(2), keep: Math.round(sk.rad * 0.85) };
    ep = custom ? { ...custom } : def;
    const key = sk.n + sk.rad + JSON.stringify(ep) + on; if (key === skKey) return; skKey = key;
    ipcRenderer.send('lab:kite:info', { n: sk.n, rad: sk.rad, melee, noHorse: NO_HORSE.has(sk.id), def });
    if (on) log(ep ? `chạy né quái: chiêu chính ${sk.n} (tầm ${sk.rad}) → chạy ${ep.run} ms / đứng ${ep.stop} ms / xa ${ep.r}${custom ? ' (thông số riêng)' : ''}`
                   : `chạy né quái: chiêu chính ${sk.n} là cận chiến (tầm ${sk.rad}) → không chạy (đặt thông số riêng nếu vẫn muốn chạy)`);
  }
  // bảng của game đang che sân: tìm nút đóng của chính bảng đó (id + "x", vd #u2rw → #u2rwx), hoặc cửa sổ hệ thống / hộp thoại
  function closeBlocker(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) { if (n.id) { const x = document.getElementById(n.id + 'x'); if (x) { x.click(); return n.id; } } }
    if (document.querySelector('#modal:not(.hidden)')) { document.getElementById('mClose')?.click(); return 'modal'; }
    return '';
  }
  // [LITE v10.16] Chạy bằng PHÍM MŨI TÊN ở chế độ "Tự điều khiển" (game: nhân vật tự đánh quái trong tầm, phím mũi tên để đi).
  // Không bấm chuột lên sân nữa → không vướng bảng che sân, đồ rơi dưới đất (bấm trúng = đi nhặt), màn hình đen.
  // Bắt đầu chạy: chuyển Tự điều khiển (nút Auto của game); dừng / ra khỏi Tháp: nhả phím, trả lại Tự động nếu client đã đổi.
  const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  let held = new Set(), switched = false, lastAutoCheck = 0;
  const key = (type, k) => { try { window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, bubbles: true })); } catch {} };
  const setKeys = want => { for (const k of ARROWS) { const w = want.has(k); if (w && !held.has(k)) key('keydown', k); if (!w && held.has(k)) key('keyup', k); } held = new Set(want); };
  const ctrlBtn = () => document.getElementById('ctrlBtn');
  const isAuto = () => { const b = ctrlBtn(); return !b || b.classList.contains('on'); };
  function release() {
    if (held.size) setKeys(new Set());
    if (switched && !isAuto()) { ctrlBtn()?.click(); }
    switched = false;
  }
  function mouseStep(now) {   // cách CHUỘT (v10.15): game giữ Tự động, bấm điểm trên vòng tròn quanh tâm sân
    const ar = document.getElementById('arena'); if (!ar) return;
    const r = ar.getBoundingClientRect(); if (r.width < 60 || r.height < 60) return;
    ang += 0.35 * dir;
    const z = (webFrame && webFrame.getZoomFactor && webFrame.getZoomFactor()) || 1, R = Math.min(r.width, r.height) * (ep.r || 0.2);
    let cx = 0, cy = 0, hit = null;
    for (let i = 0; i < 8; i++) { const a2 = ang + i * Math.PI / 4; cx = r.left + r.width / 2 + Math.cos(a2) * R; cy = r.top + r.height / 2 + Math.sin(a2) * R; hit = document.elementFromPoint(cx, cy); if (hit === ar) { ang = a2; break; } }
    if (hit !== ar) {
      if (!blockedSince) blockedSince = now;
      if (now - blockedSince > 6000) { blockedSince = now; const who = closeBlocker(hit); if (now - blockLogAt > 5 * 60e3) { blockLogAt = now; log(`chạy né quái: bảng ${who || (hit && (hit.id || hit.className)) || '?'} đang che sân → ${who ? 'đã đóng' : 'không đóng được, bạn đóng giúp'}`); } }
      return;
    }
    blockedSince = 0; kiteSynthAt = Date.now(); clicks++; sent++;
    ipcRenderer.send('lab:kite:click', cx * z, cy * z);
    if (!diag && sent >= 20) { diag = true; log(`chạy né quái (chuột): đã gửi ${sent} cú bấm, trúng sân ${recv}`); }
  }
  function keyStep(now) {   // cách PHÍM (v10.16): Tự điều khiển + giữ phím mũi tên
    ang += 0.35 * dir;
    const dx = Math.cos(ang), dy = Math.sin(ang), want = new Set();
    if (dx > 0.38) want.add('ArrowRight'); else if (dx < -0.38) want.add('ArrowLeft');
    if (dy > 0.38) want.add('ArrowDown'); else if (dy < -0.38) want.add('ArrowUp');
    setKeys(want); clicks++; sent++;
    if (!diag && sent >= 20) { diag = true; log(`chạy né quái (phím): đang chạy bằng phím mũi tên (${ep.run} ms chạy / ${ep.stop} ms đứng)`); }
  }
  // [LITE v10.18] GIỮ KHOẢNG CÁCH THẬT: game để sẵn hàm đọc dữ liệu cho máy chủ mới (window.H5.G — chỉ ĐỌC R, H, CAM).
  // Đo khoảng cách như game (jxd: trục dọc ×2, chia JX_K), giữ quái gần nhất ở "khoảng cách giữ" (mặc định 85% tầm chiêu):
  //   gần hơn → lùi + chạy vòng / qua lại quanh mục tiêu; xa hơn tầm chiêu → tiến lại; trong khoảng → vòng tròn / qua lại / đứng (theo Kiểu).
  const GG = k => { try { const g = window.H5 && window.H5.G; return typeof g === 'function' ? g(k) : undefined; } catch { return undefined; } };
  let side = 1, sideAt = 0, lastPos = null, lastPosAt = 0, smartLog = 0, lastClickAt = 0;
  let diagStart = 0, diagAt = 0, diagPos = null, escapeUntil = 0, cancelLogAt = 0;
  function smartStep(now) {
    const Rr = GG('R'), Hh = GG('H'); if (!Rr || !Hh || !Array.isArray(Rr.enemies)) return false;
    const K = +GG('JX_K') || 0.81, range = +(Rr.P && Rr.P.main && Rr.P.main.rad) || (sk && sk.rad) || 400;
    const D = keep > 0 ? keep : Math.round(range * 0.85), band = Math.max(25, range * 0.08);
    const foes = Rr.enemies.filter(e => e && !e.dead && e.hp > 0).map(e => { const ux = e.x - Hh.x, uy = (e.y - Hh.y) * 2, d = Math.hypot(ux, uy) / K; return { e, ux, uy, d }; }).sort((a, b) => a.d - b.d);
    const ground = Array.isArray(Rr.ground) ? Rr.ground : [];
    const lootNear = (x, y) => ground.some(g => g && Math.hypot(g.x - x, g.y - (y + 6)) < 44);   // game groundAt: bán kính 30 quanh (x, y+6) — chừa 14 px   // bấm trúng đồ rơi = game hiểu là đi nhặt
    const CAMv = GG('CAM'), usv = GG('uiScale'), scv = typeof usv === 'function' ? +usv() || 1 : 1, arv = document.getElementById('arena');
    const toScreen = (x, y) => { const r = arv.getBoundingClientRect(); return [(x - CAMv.x) * scv + r.left, (y - CAMv.y) * scv + r.top]; };
    const zf = (webFrame && webFrame.getZoomFactor && webFrame.getZoomFactor()) || 1;
    // [LITE v10.19] cách PHÍM = Tự điều khiển: game CHỈ đánh khi có mục tiêu bấm chọn (R.manTgt) → tự bấm chọn quái gần nhất trong tầm
    if (mode === 'key' && !isAuto() && arv && CAMv && foes.length && now - lastClickAt > 500) {
      const mt = Rr.manTgt, n0 = foes[0];
      if ((!mt || mt.dead || !(mt.hp > 0)) && n0.d <= range) {
        const ex = n0.e.x, ey = n0.e.y - 20;
        if (!lootNear(ex, ey)) { const [cx, cy] = toScreen(ex, ey); if (document.elementFromPoint(cx, cy) === arv) { lastClickAt = now; kiteSynthAt = now; ipcRenderer.send('lab:kite:click', cx * zf, cy * zf); } }
      }
    }
    if (mode !== 'key') return hitRun(now, { Rr, Hh, K, range, D, band, foes, lootNear, toScreen, arv, CAMv, zf });
    let vx = 0, vy = 0;
    if (foes.length) {
      const n = foes[0], len = Math.hypot(n.ux, n.uy) || 1, ox = n.ux / len, oy = n.uy / len;   // hướng tới quái gần nhất (không gian khoảng cách của game)
      if (style === 'zigzag' && now - sideAt > 1600) { side = -side; sideAt = now; }
      const tx = -oy * side, ty = ox * side;   // hướng vòng quanh mục tiêu
      let rx = 0, ry = 0; for (const f of foes) if (f.d < D) { const l = Math.hypot(f.ux, f.uy) || 1, w = (D - f.d) / D; rx -= f.ux / l * w; ry -= f.uy / l * w; }   // đẩy ra khỏi mọi quái quá gần
      if (n.d > range * 0.97) { vx = ox; vy = oy; }                                              // xa quá tầm → tiến lại
      else if (n.d < D - band) { const k = cl((D - n.d) / band, 0.5, 2); vx = rx * k * 1.5 + tx * 0.8; vy = ry * k * 1.5 + ty * 0.8; }   // gần quá → lùi + vòng
      else if (style !== 'stand') { const c = (n.d - D) / band * 0.4; vx = tx + ox * c; vy = ty + oy * c; }                              // trong khoảng → vòng / qua lại, chỉnh nhẹ khoảng cách
      // [LITE v10.21] quái còn xa hơn khoảng cách giữ mà gần có đồ rơi → đứng yên cho game (Tự động) tự nhặt đồ
      if (mode !== 'key' && n.d >= D && ground.some(g => g && Math.hypot(g.x - Hh.x, g.y - Hh.y) < 200)) { vx = 0; vy = 0; }
      // [LITE v10.21] kẹt (đứng yên > 1,2 giây khi đang muốn đi, thường do tường / góc sân) → 0,9 giây chỉ chạy vòng (bỏ phần lùi), đổi chiều
      if (now < escapeUntil) { vx = tx; vy = ty; }
    }
    const wy0 = vy / 2, wl = Math.hypot(vx, wy0);   // đổi về toạ độ thế giới (trục dọc /2)
    if (wl < 0.2) { if (held.size) setKeys(new Set()); return true; }
    const wx = vx / wl, wy = wy0 / wl;
    if (lastPos && now - lastPosAt > 1200) { if (Math.hypot(Hh.x - lastPos.x, Hh.y - lastPos.y) < 4) { side = -side; sideAt = now; escapeUntil = now + 900; } lastPos = null; }   // kẹt tường → đổi chiều, chạy vòng thuần
    if (!lastPos) { lastPos = { x: Hh.x, y: Hh.y }; lastPosAt = now; }
    if (mode === 'key') {
      const want = new Set(); if (wx > 0.38) want.add('ArrowRight'); else if (wx < -0.38) want.add('ArrowLeft'); if (wy > 0.38) want.add('ArrowDown'); else if (wy < -0.38) want.add('ArrowUp');
      setKeys(want);
    } else if (now - lastClickAt > 280) {
      if (!arv || !CAMv) return true;
      // [LITE v10.19] tránh điểm có đồ rơi (bấm trúng = đi nhặt, nhân vật giậm chân) và điểm bị bảng che: thử lệch ±30°/±60°
      // [LITE v10.21] game kẹt "đang giữ chuột" (nhả chuột bị lạc → mọi cú bấm sau bị bỏ qua) → gửi pointercancel đúng con trỏ đó để game nhả
      const IN = GG('INPUT');
      if (IN && IN.active && now - lastClickAt > 400) { try { arv.dispatchEvent(new PointerEvent('pointercancel', { pointerId: IN.id == null ? 1 : IN.id, bubbles: true })); } catch {} if (now - cancelLogAt > 10 * 60e3) { cancelLogAt = now; log('chạy né quái: game kẹt "đang giữ chuột" → đã nhả'); } }
      const a0 = Math.atan2(wy, wx), ignoreLoot = false;   // [V11.9f] KHÔNG bao giờ bấm trúng đồ: game coi là 'Đi nhặt' tay → nhặt mọi món (kể cả trắng) và bỏ qua 'Bán ngay khi nhặt'
      let done = false;
      for (const dist of [90, 150]) { for (const da of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
        const tx = Hh.x + Math.cos(a0 + da) * dist, ty = Hh.y + Math.sin(a0 + da) * dist; if (!ignoreLoot && lootNear(tx, ty)) continue;
        const [cx, cy] = toScreen(tx, ty); if (document.elementFromPoint(cx, cy) !== arv) continue;
        lastClickAt = now; kiteSynthAt = now; clicks++; ipcRenderer.send('lab:kite:click', cx * zf, cy * zf); done = true; break;
      } if (done) break; }
    }
    // [LITE v10.20] chẩn đoán: 3 phút đầu sau khi bật, 20 giây ghi 1 dòng trạng thái để so giữa các nhân vật
    if (!diagStart) diagStart = now;
    if (now - diagStart < 180000 && now - diagAt > 20000) {
      diagAt = now; const P = Rr.P || {}, mt = Rr.manTgt;
      const moved = diagPos ? Math.round(Math.hypot(Hh.x - diagPos.x, Hh.y - diagPos.y)) : 0; diagPos = { x: Hh.x, y: Hh.y };
      log(`chẩn đoán chạy: cách ${mode === 'key' ? 'phím' : 'chuột'} · ${isAuto() ? 'Tự động' : 'Tự điều khiển'} · đi được ${moved} trong 20 giây · quái gần nhất ${foes.length ? Math.round(foes[0].d) : '-'} (${foes.length} con) · giữ ${D} · tốc độ ${(+(Rr.mounted ? P.speed : (P.speedFoot || P.speed)) || 0).toFixed(2)}${Rr.mounted ? ' · ĐANG CƯỠI' : ''}${Rr.stunT > 0 ? ' · choáng' : ''}${Rr.dash ? ' · lướt' : ''}${Rr.deadT > 0 ? ' · gục' : ''} · phím ${[...held].map(k => k.replace('Arrow', '')).join('+') || '-'} · bấm ${clicks} · mục tiêu ${mt && !mt.dead ? 'có' : 'không'} · INPUT ${(() => { const I = GG('INPUT'); return I ? (I.active ? 'giữ' : '') + (I.tmp ? 'tạm' : '') + (I.target ? 'đích' : '') || 'trống' : '?'; })()}`);
    }
    if (now - smartLog > 10 * 60e3 && foes.length) { smartLog = now; log(`chạy né quái: giữ khoảng cách ${D} (tầm chiêu ${Math.round(range)}) · quái gần nhất ${Math.round(foes[0].d)} · kiểu ${style === 'zigzag' ? 'qua lại' : style === 'stand' ? 'đứng khi đủ xa' : 'vòng tròn'}`); }
    return true;
  }
  // [LITE v10.39] ĐÁNH RỒI CHẠY. Game 11/11: đang đi theo cú bấm sân (INPUT.tmp) thì KHÔNG ra đòn (khung nào còn di chuyển: R.atkT=0),
  // dừng lại là đánh ngay → bấm liên tục = chỉ chạy. Mới: quái trong khoảng cách giữ → không bấm (đứng đánh); quái lấn vào quá gần → bấm 1 lần
  // ra điểm xa mọi quái nhất (thử 16 hướng, chấm điểm theo quái gần nhất tại điểm đến), quãng = tốc chạy × "Chạy (ms)"; tới nơi/hết giờ →
  // đứng đánh ít nhất "Đứng đánh (ms)" rồi mới xét chạy tiếp. Không bấm trúng quái (bản mới: bấm quái = chọn mục tiêu, không đi) / đồ rơi.
  let hrPre = 0, hrDiagPre = 0, hrLow = false, hrLowRuns = 0, hrGapRuns = 0, hrDiagLow = 0, hrDiagGap = 0, hrBackLog = 0, hrHitEv = 0, hrHitTr = 0, hrDiagHitEv = 0, hrDiagHitTr = 0, hrWall = [], hrTrail = [], hrHurtRuns = 0, hrOrbit = 0, hrBack = 0, hrDiagHurt = 0, hrDiagOrbit = 0, hrDiagBack = 0, hrDiagCorner = 0, hrCorners = 0;   // [V11.7]
  let hrCastSeen = new Map(), hrCastAt = 0, hrCasts = 0, hrHolds = 0, hrDiagCasts = 0, hrDiagHolds = 0;   // [V11.6]
  let trig = 'dist', hrLife = null, hrHitAt = 0, hrStuck = 0, hrStart = null, hrCornerLog = 0;   // [V11] chạy khi mất máu + thoát góc kẹt
  let hrPhase = 'stand', hrUntil = 0, hrRunAt = 0, hrAtk = 0, hrAtkPrev = 0, hrAtkStand = 0, hrRuns = 0, hrPos = null, hrDiagAt = 0, hrDiagStart = 0, hrDiagAtk = 0, hrDiagRuns = 0, hrBad = [];
  function hitRun(now, c) {
    const { Rr, Hh, K, range, D, band, foes, lootNear, toScreen, arv, CAMv, zf } = c;
    const at = +Rr.atkT || 0; if (at > hrAtkPrev + 0.02) hrAtk++; hrAtkPrev = at;   // R.atkT nhảy lên = vừa ra đòn (chỉ đọc)
    const runMs = cl(+(ep && ep.run) || 700, 200, 2000), standMs = cl(+(ep && ep.stop) || 1300, 200, 4000);
    const P = Rr.P || {}, spd = 150 * (+(Rr.mounted ? P.speed : (P.speedFoot || P.speed)) || 1.5);
    const moved = hrPos ? Math.hypot(Hh.x - hrPos.x, Hh.y - hrPos.y) : 0; hrPos = { x: Hh.x, y: Hh.y };
    if (!hrDiagStart) hrDiagStart = now;
    if (now - hrDiagAt > 20000 && (now - hrDiagStart < 180000 || now - hrDiagAt > 10 * 60e3)) {
      if (hrDiagAt) log(`đánh-chạy: ${hrRuns - hrDiagRuns} lần chạy (vòng ${hrOrbit - hrDiagOrbit}, lùi ${hrBack - hrDiagBack}, bị đánh ${hrHitEv - hrDiagHitEv} lần/trúng ${hrHitTr - hrDiagHitTr}, chạy chỉ vì bị đánh ${hrHurtRuns - hrDiagHurt}, kẹt góc ${hrCorners - hrDiagCorner}, máu thấp ${hrLowRuns - hrDiagLow}, né nhịp tinh anh ${hrPre - hrDiagPre}, ra khe ${hrGapRuns - hrDiagGap}, né chiêu ${hrCasts - hrDiagCasts}, nhịp đứng đánh ${hrHolds - hrDiagHolds}, quái có chiêu ${foes.filter(f => f.e.jx).length}/${foes.length}) · ≥${hrAtk - hrDiagAtk} đòn trong ${Math.round((now - hrDiagAt) / 1000)} giây · quái gần nhất ${foes.length ? Math.round(foes[0].d) : '-'} (${foes.length} con) · giữ ${D} · chạy ${runMs} ms / đứng ${standMs} ms`);
      hrDiagAt = now; hrDiagAtk = hrAtk; hrDiagRuns = hrRuns; hrDiagCasts = hrCasts; hrDiagHolds = hrHolds; hrDiagOrbit = hrOrbit; hrDiagBack = hrBack; hrDiagHurt = hrHurtRuns; hrDiagHitEv = hrHitEv; hrDiagHitTr = hrHitTr; hrDiagLow = hrLowRuns; hrDiagPre = hrPre; hrDiagGap = hrGapRuns; hrDiagCorner = hrCorners;
    }
    const IN = GG('INPUT');
    if (hrPhase === 'run') {
      const el = now - hrRunAt;
      if (el < runMs + 500 && !(el > 250 && moved < 2)) return true;   // đang chạy tới điểm đã bấm
      if (el > 250 && moved < 2 && el < runMs * 0.5 && hrLastA != null) hrBad.push({ a: hrLastA, until: now + 3000 });   // đứng sớm = vướng tường
      { const disp = hrStart ? Math.hypot(Hh.x - hrStart.x, (Hh.y - hrStart.y) * 2) : 999; if (disp < (hrStart && hrStart.d || 100) * 0.35) { hrStuck++; if (hrLastA != null) { hrBad.push({ a: hrLastA, until: now + 5000 }); hrWall.push({ x: Hh.x + Math.cos(hrLastA) * 40 * K, y: Hh.y + Math.sin(hrLastA) * 20 * K, until: now + 90000 }); } } else hrStuck = 0; }   // [V11.7] nhớ chỗ tường 90 s   // [V11] chạy không xa = kẹt góc/tường
      hrPhase = 'stand'; hrUntil = now + standMs; hrAtkStand = hrAtk;
    }
    if (!foes.length || !arv || !CAMv) return true;
    // [V11.6] Hệ số theo tầm chiêu chính R (đọc sống R.P.main.rad — đúng "Phạm vi tấn công" của game) → hợp mọi chiêu đánh xa 9x (≈240–600):
    //  vòng đứng = R − 8 quanh mục tiêu (luôn còn trong tầm đánh) · đệm an toàn = max(20, 5% R) · quãng chạy tối đa = tốc × "Chạy mỗi lần" × 1,6 (80 … 60% R)
    //  quái "thoát được" = tầm quái + đệm < R − 8 (quái đánh xa hơn thì đứng đánh, không chạy vô ích) · cận chiến (R ≤ 150): không chạy theo khoảng cách
    const RR = range - 8, pad = Math.max(20, range * 0.05), maxTr = cl(spd * runMs / 1000 * 1.6, 80, range * 0.6);
    const monR = e => e.ranged ? (+e.reach || 200) : Math.max(((+e.r || 20) + 24) / K, Math.min(+e.reach || 0, 90));   // = tầm đánh quái trong code game
    const jd = (ax, ay, bx, by) => Math.hypot(ax - bx, (ay - by) * 2) / K;
    const esc = foes.filter(f => f.d < range * 1.6 && monR(f.e) + pad < RR);
    // quái vừa tung chiêu (jx.busy nhảy lên / jx.last đổi) mà mình nằm trong tầm chiêu → né khỏi tâm chiêu, hướng vuông góc
    let cast = null;
    for (const f of foes) { const j = f.e.jx; if (!j) continue; const bz = +j.busy || 0, pv = hrCastSeen.get(f.e); hrCastSeen.set(f.e, { bz, last: j.last });
      if (pv && j.last && (bz > pv.bz + 0.5 || j.last !== pv.last) && f.d <= (+(j.last.hit && j.last.hit.rad) || monR(f.e)) + 4 && (!cast || f.d < cast.f.d)) cast = { f, x: Hh.x, y: Hh.y, r: Math.max(60, Math.min(160, (+(j.last.hit && j.last.hit.rad) || 120) * 0.35)) }; }
    if (hrCastSeen.size > 300) hrCastSeen.clear();
    if (cast && now - hrCastAt < 1200) cast = null; if (cast) { hrCastAt = now; hrCasts++; }
    const n0 = foes[0];
    // [V11.9b] "bị đánh" = game vừa trừ máu mình (R.hurtT > 0, game đặt 0,25 s mỗi đòn trúng) HOẶC quái đang ra đòn (act 'at', actT < 0,35 s) mà mình trong tầm nó — kể cả đòn bị Né/Hóa giải
    { const ht = +Rr.hurtT || 0, atk = foes.find(f => f.e.act === 'at' && (+f.e.actT || 0) < 0.35 && f.d <= monR(f.e) + 8); if (ht > 0 || atk) { if (now - hrHitAt > 300) { hrHitEv++; if (ht > 0) hrHitTr++; } hrHitAt = now; }
      const lf = +Rr.life, mx = +((Rr.P || {}).life) || 0; if (Number.isFinite(lf)) { if (hrLife != null && lf < hrLife - Math.max(1, mx * 0.003) && !((Rr.P || {}).main || {}).costLife) hrHitAt = now; hrLife = lf; } }
    const hurtNow = trig !== 'dist' && now - hrHitAt < 600;
    // [V11.11] tinh anh/boss: ngưỡng máu thấp sớm hơn (70% → 85%), giữ thêm 1 đệm, và né theo nhịp đòn (atkCd < 0,3 s) nếu tầm nó ngắn hơn tầm mình
    const isEl = e => e.cls === 'elite' || e.cls === 'boss', elR = e => monR(e) + (isEl(e) ? pad : 0);
    const elNear = foes.some(f => isEl(f.e) && f.d < monR(f.e) + pad * 3);
    { const lfr = (+Rr.life || 0) / Math.max(1, +((Rr.P || {}).life) || 1), lin = elNear ? 0.70 : 0.45, lout = elNear ? 0.85 : 0.70; if (lfr < lin) hrLow = true; else if (lfr > lout) hrLow = false; }   // [V11.10] máu thấp → chỉ chạy xa
    const preHit = foes.some(f => isEl(f.e) && (+f.e.atkCd || 0) < 0.3 && f.d < monR(f.e) + pad * 1.5 && monR(f.e) + pad * 2 < RR);
    if (preHit) hrPre++;   // [V11.10] máu < 45% → chỉ chạy xa, không đứng đánh, tới khi > 70%
    if (now < hrUntil && !cast && !hurtNow && !hrLow && !preHit) {   // đang đứng đánh; chạy sớm khi bị đánh, hoặc đã ra đòn mà quái "thoát được" áp sát
      if (!(hrAtk > hrAtkStand && esc.length && esc[0].d < Math.max(monR(esc[0].e) + pad, D * 0.35))) return true;
    }
    const melee = range <= 150;
    const nearT = !melee && esc.some(f => f.d < Math.max(D - band, monR(f.e) + pad)), hurt = trig !== 'dist' && now - hrHitAt < 800;
    const threatLow = hrLow && foes.some(f => f.d < monR(f.e) + pad * 3);
    if (!cast && !threatLow && !preHit && !(trig === 'hp' ? hurt : trig === 'both' ? (nearT || hurt) : nearT)) return true;
    if (threatLow) hrLowRuns++;
    if (hurt && !nearT) hrHurtRuns++;   // chạy theo: khoảng cách | mất máu | cả hai, và luôn né chiêu
    if (IN && IN.active) { try { arv.dispatchEvent(new PointerEvent('pointercancel', { pointerId: IN.id == null ? 1 : IN.id, bubbles: true })); } catch {} }
    hrBad = hrBad.filter(b => b.until > now);
    const corner = hrStuck >= 2 || hrWall.filter(w => w.until > now && Math.hypot(w.x - Hh.x, (w.y - Hh.y) * 2) / K < 90).length >= 2;   // [V11.7] 1 lần hụt hoặc 2 điểm tường sát bên = góc
    hrWall = hrWall.filter(w => w.until > now); hrTrail.push({ x: Hh.x, y: Hh.y, t: now }); hrTrail = hrTrail.filter(p => now - p.t < 60000); if (hrTrail.length > 400) hrTrail.splice(0, hrTrail.length - 400);
    const cen = hrTrail.reduce((o, p) => (o.x += p.x / hrTrail.length, o.y += p.y / hrTrail.length, o), { x: 0, y: 0 });
    if (corner) hrCorners++;
    let escA = null; if (corner && hrBad.length) { let sx = 0, sy = 0; for (const b of hrBad) { sx += Math.cos(b.a); sy += Math.sin(b.a); } escA = Math.atan2(-sy, -sx); }
    if (corner && now - hrCornerLog > 60000) { hrCornerLog = now; log('đánh-chạy: kẹt góc → chạy xa ra phía thoáng'); }
    // mục tiêu game đang khóa (R.tgt) — điểm đến nằm trên vòng R − 8 quanh nó để chạy xong đánh được ngay
    const T = (Rr.tgt && !Rr.tgt.dead && Rr.tgt.hp > 0 && foes.find(f => f.e === Rr.tgt)) || n0;
    // [V11.10] bị vây (≥ 4 quái trong 1,3 R): chạy ra giữa khe rộng nhất giữa các quái thay vì chạy vòng/lùi thẳng
    let gapA = null; { const cr = foes.filter(f => f.d < range * 1.3); if (cr.length >= 4) { const an = cr.map(f => Math.atan2(f.uy, f.ux)).sort((a, b) => a - b); let best = 0; for (let i = 0; i < an.length; i++) { const a1 = an[i], a2 = i + 1 < an.length ? an[i + 1] : an[0] + Math.PI * 2, g = a2 - a1; if (g > best) { best = g; gapA = a1 + g / 2; } } if (best < 0.6) gapA = null; } }
    const mset = hrLow ? foes : esc.concat(foes.filter(f => isEl(f.e) && !esc.includes(f) && monR(f.e) + pad * 2 < RR));   // máu thấp: tránh cả quái đánh xa
    const margin = (x, y) => { let m = Infinity; for (const f of mset) { const d = jd(x, y, f.e.x, f.e.y) - elR(f.e); if (d < m) m = d; } return m; };
    const curM = margin(Hh.x, Hh.y);
    const perp = cast ? Math.atan2((Hh.y - cast.f.e.y) * 2, Hh.x - cast.f.e.x) : 0;
    let thx = 0, thy = 0; for (const f of (esc.length ? esc : foes).slice(0, 4)) { const w = 1 / Math.max(30, f.d); thx += f.ux * w; thy += f.uy * w; }
    const thA = Math.atan2(thy, thx);   // hướng tới đám quái (không gian khoảng cách game)
    const cand = [];
    const Lmax = maxTr * (corner ? 1.3 : hrLow ? 1.5 : 1), RRc = corner ? RR + range * 0.3 : hrLow ? Infinity : RR;   // [V11.9d] thoát góc vẫn trong vòng tầm nới (không chạy xa hẳn)
    for (let i = 0; i < 24; i++) {
      const da = i / 24 * Math.PI * 2;
      // đi theo hướng da tối đa Lmax; nếu ra ngoài vòng R − 8 quanh mục tiêu thì rút lại cho vừa trong vòng (luôn còn trong tầm đánh)
      const pt = L => [Hh.x + Math.cos(da) * L * K, Hh.y + Math.sin(da) * L * K / 2];
      let L = Lmax, [tx, ty] = pt(L);
      if (jd(tx, ty, T.e.x, T.e.y) > RRc) { let lo = 0, hi = Lmax; for (let k = 0; k < 12; k++) { const md = (lo + hi) / 2, [x, y] = pt(md); if (jd(x, y, T.e.x, T.e.y) > RRc) hi = md; else lo = md; } L = lo; [tx, ty] = pt(L); }
      const tr = L; if (tr < 25) continue;
      if (hrBad.some(b => Math.abs(Math.atan2(Math.sin(da - b.a), Math.cos(da - b.a))) < 0.4)) continue;
      const mg = margin(tx, ty);
      let sc = hrLow ? Math.min(mg, range) * 2 - tr * 0.05 : Math.min(mg, pad * 2) * 2 - tr * 0.1;   // [V11.7] đủ an toàn thì xa hơn không cộng thêm; máu thấp: càng xa càng tốt
      const tang = Math.sin(da - thA), back = -Math.cos(da - thA);
      if (gapA != null) sc += Math.cos(da - gapA) * range * 0.6;   // [V11.10] bị vây: ra khe
      else if (!hrLow) { sc += Math.abs(tang) * range * 0.3 + (Math.sign(tang) === side ? range * 0.08 : 0);   // ưu tiên chạy VÒNG quanh đám quái, giữ 1 chiều
        if (back > 0.9) sc -= range * 0.06; }   // hạn chế lùi thẳng
      if (hrTrail.length > 20) { const dc = jd(tx, ty, cen.x, cen.y) - jd(Hh.x, Hh.y, cen.x, cen.y); if (dc > 0) sc -= dc * 0.5; }   // kéo về phía giữa khu đã đi (xa tường)
      for (const w of hrWall) { const dw = jd(tx, ty, w.x, w.y); if (dw < 110) sc -= (110 - dw) * 1.5; }   // né chỗ tường đã biết
      if (cast) { const out = jd(tx, ty, cast.x, cast.y) - cast.r; sc += out > 0 ? 60 : out * 2; sc += Math.abs(Math.sin(da - perp)) * 40; }   // ra khỏi tâm chiêu, ưu tiên vuông góc
      if (escA != null) sc += Math.cos(da - escA) * range * 0.35;   // [V11.9d] cũ ×1 lấn át chạy vòng → chạy thẳng ra xa
      cand.push({ a: da, tx, ty, sc, m: mg, tg: tang, bk: back });
    }
    cand.sort((x, y) => y.sc - x.sc);
    // không có chỗ nào an toàn hơn đáng kể (và không phải né chiêu) → đứng đánh (hold)
    if (!cast && !hurt && !hrLow && !preHit && (!cand.length || cand[0].m < Math.min(curM + pad, pad))) { hrHolds++; hrUntil = now + Math.min(standMs, 600); return true; }
    const ignoreLoot = false;   // [V11.9f] như trên (trước: sau 4 s không chạy thì bấm cả chỗ có đồ → túi đầy đồ trắng/xanh)
    let hrSkipUi = 0, hrSkipOther = 0;
    for (const k0 of cand) {
      // [V11.9d] điểm đến bị bảng/khung game che, trúng quái hoặc đồ rơi → thử rút ngắn cùng hướng (70%, 50%) trước khi bỏ hướng đó (trước đây bỏ luôn → rơi xuống hướng lùi thẳng)
      let k = null;
      for (const f of [1, 0.7, 0.5]) {
        const tx = Hh.x + (k0.tx - Hh.x) * f, ty = Hh.y + (k0.ty - Hh.y) * f;
        if (f < 1 && jd(tx, ty, Hh.x, Hh.y) < 25) break;
        if ((!ignoreLoot && lootNear(tx, ty)) || foes.some(fo => Math.hypot(fo.e.x - tx, fo.e.y - ty + 20) < 50)) { hrSkipOther++; continue; }   // trúng quái = chọn mục tiêu, không đi
        const [sx, sy] = toScreen(tx, ty); if (document.elementFromPoint(sx, sy) !== arv) { hrSkipUi++; continue; }
        k = { ...k0, tx, ty }; break;
      }
      if (!k) continue;
      const [cx, cy] = toScreen(k.tx, k.ty);
      if (gapA != null) hrGapRuns++; if (Math.abs(k.tg) > 0.6) hrOrbit++; else if (k.bk > 0.8 && gapA == null && !hrLow) { hrBack++; if (now - hrBackLog > 30000) { hrBackLog = now; log(`đánh-chạy: lùi thẳng vì ${cast ? 'né chiêu' : corner ? 'kẹt góc' : hurt && !nearT ? 'bị đánh' : 'quái gần'} · quái gần ${Math.round(n0.d)} · ${esc.length}/${foes.length} quái thoát được · ứng viên vòng tốt nhất ${(cand.find(c => Math.abs(c.tg) > 0.6) || {}).sc | 0} vs chọn ${k.sc | 0} · bỏ vì bị bảng che ${hrSkipUi}, trúng quái/đồ ${hrSkipOther}`); } } if (Math.abs(k.tg) > 0.6 && Math.sign(k.tg) !== side) side = -side;
      hrLastA = k.a; hrStart = { x: Hh.x, y: Hh.y, d: jd(k.tx, k.ty, Hh.x, Hh.y) * K }; if (corner) hrStuck = 0; hrPhase = 'run'; hrRunAt = now; hrRuns++; clicks++; lastClickAt = now; kiteSynthAt = now;
      if (style === 'zigzag' && Math.random() < 0.5) side = -side;
      ipcRenderer.send('lab:kite:click', cx * zf, cy * zf); return true;
    }
    return true;
  }
  let hrLastA = null, uiHold = false, uiHoldAt = 0, uiUntil = 0;
  // [V11.10] GHI NGUYÊN NHÂN CHẾT trong Tháp: 6 giây cuối (4 lần/giây, chỉ đọc R/H): máu, đòn trúng, quái quanh, ai đang đánh, khống chế, độc, chạy/đứng
  let dsBuf = [], dsDead = false;
  setInterval(() => { try {
    const Rr = GG('R'), Hh = GG('H'); if (!Rr || !Hh) return;
    const now = Date.now(), dead = (+Rr.deadT || 0) > 0;
    if (!dead && Rr.tower && Array.isArray(Rr.enemies)) {
      const K = +GG('JX_K') || 0.81, mx = +((Rr.P || {}).life) || 1; let near = 0, el = 0; const atk = [];
      for (const e of Rr.enemies) { if (!e || e.dead || !(e.hp > 0)) continue; const d = Math.hypot(e.x - Hh.x, (e.y - Hh.y) * 2) / K; if (d < 600) { near++; if (e.cls === 'elite' || e.cls === 'boss') el++; }
        const reach = e.ranged ? (+e.reach || 200) : Math.max(((+e.r || 20) + 24) / K, Math.min(+e.reach || 0, 90)); if (e.act === 'at' && (+e.actT || 0) < 0.35 && d <= reach + 8) atk.push((e.n || '?') + (e.ranged ? '·xa' : '') + (e.cls === 'elite' ? '·TA' : e.cls === 'boss' ? '·boss' : '')); }
      dsBuf.push({ t: now, f: Rr.tower.floor, hp: (+Rr.life || 0) / mx, hit: (+Rr.hurtT || 0) > 0, near, el, atk, stun: (+Rr.stunT || 0) > 0, slow: (+Rr.slowT || 0) > 0, dot: (+Rr.hpDotT || 0) > 0, ph: hrPhase, cor: hrStuck >= 2, low: hrLow, on: on && !!ep });
      while (dsBuf.length && now - dsBuf[0].t > 6000) dsBuf.shift();
    }
    if (dead && !dsDead && dsBuf.length && now - dsBuf[dsBuf.length - 1].t < 1500) {
      const B = dsBuf, at = s => { let x = B[0]; for (const b of B) if (b.t <= now - s * 1000) x = b; return x; }, pc = v => Math.round(v * 100) + '%';
      let hits = 0; for (let i = 1; i < B.length; i++) if (B[i].hit && !B[i - 1].hit) hits++;
      const who = {}; for (const b of B) for (const a of b.atk) who[a] = (who[a] || 0) + 1; const top = Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const nearMax = Math.max(...B.map(b => b.near)), elMax = Math.max(...B.map(b => b.el)), last2 = B.filter(b => now - b.t < 2500);
      const stun = last2.some(b => b.stun), slow = last2.some(b => b.slow), dot = B.some(b => b.dot), cor = B.some(b => b.cor), low = B.some(b => b.low);
      const runP = B.filter(b => b.ph === 'run').length / B.length, ranged = top.length && top.every(([n]) => n.includes('·xa'));
      const why = [];
      if (stun) why.push('bị choáng/khống chế'); if (nearMax >= 4) why.push('bị vây ' + nearMax + ' quái'); if (elMax) why.push('tinh anh/boss'); if (ranged) why.push('quái đánh xa');
      if (dot && hits <= 1) why.push('độc/đốt'); if (cor) why.push('kẹt góc'); if (runP < 0.25 && hits >= 2) why.push('đứng đánh ăn đòn'); if (hits >= 1 && at(2).hp - (B[B.length - 1].hp) > 0.6) why.push('1–2 đòn cực mạnh'); if (!B[B.length - 1].on) why.push('chạy né đang tắt');
      log(`chết Tháp tầng ${B[B.length - 1].f}: ${why.join(', ') || 'chưa rõ'} · máu 5s ${pc(at(5).hp)} → 2s ${pc(at(2).hp)} → ${pc(B[B.length - 1].hp)} · trúng ${hits} đòn · quanh ${nearMax} quái (TA/boss ${elMax}) · đánh: ${top.map(([n, c]) => n + '×' + c).join(', ') || '-'}${slow ? ' · bị làm chậm' : ''}${dot ? ' · độc/đốt' : ''} · chạy ${pc(runP)}${low ? ' · đã vào chế độ máu thấp' : ''}`);
      dsBuf = [];
    }
    dsDead = dead;
  } catch {} }, 250);
  // [V11.9e] cú bấm giả luôn trúng #arena → mọi pointerdown thật NGOÀI #arena là của bạn (không lọc theo thời gian như userEv: bấm sát cú giả bị bỏ sót)
  document.addEventListener('pointerdown', e => { if (e.isTrusted && !(e.target && e.target.id === 'arena')) { uiHold = true; uiHoldAt = Date.now(); uiUntil = Date.now() + 1500; } }, true);
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => { if (uiHold && e.isTrusted) { uiHold = false; uiUntil = Date.now() + 800; } }, true);
  // game u20Drag (kéo bảng) chỉ thôi kéo khi nhận pointerup trên thanh tên; nếu mất capture (cú bấm giả chen vào) thì cờ kéo kẹt → rê chuột qua thanh tên là bảng nhảy.
  // → khi thanh tên mất capture, gửi pointerup cho chính nó để game tắt cờ kéo.
  document.addEventListener('lostpointercapture', e => { const t = e.target; if (t && t.id !== 'arena' && t.dispatchEvent) { try { t.dispatchEvent(new PointerEvent('pointerup', { pointerId: e.pointerId })); } catch {} } }, true);
  setInterval(() => {
    const s = portFresh(8000) ? port.st : null;
    if (!(on && s && s.o === 'game' && (!towerOnly || s.noi === 'thap')) || !ep) return;
    if (uiHold && Date.now() - uiHoldAt < 20000 || Date.now() < uiUntil) return;   // [V11.9d] bạn đang giữ/kéo bảng: cú bấm giả (mouseMove/Down/Up) kéo bảng đi → luôn chờ
    if (!noYield && Date.now() - me < 5000) return;
    if (mode === 'key' && isAuto()) return;
    smartStep(Date.now());
  }, 150);
  setInterval(() => {
    profile();   // luôn báo thông số mặc định cho bảng bên trái
    const s = portFresh(8000) ? port.st : null;
    const active = on && s && s.o === 'game' && (!towerOnly || s.noi === 'thap');
    if (!active || !ep) { phase = 'stop'; release(); return; }
    if (!noYield && Date.now() - me < 5000) { phase = 'stop'; if (held.size) setKeys(new Set()); return; }   // bạn vừa thao tác → nhường 5 giây (trừ khi chọn "không nhường")
    if (sk && NO_HORSE.has(sk.id)) { const rb = document.getElementById('rideBtn'); if (rb && rb.classList.contains('on') && Date.now() - dismountAt > 4000) { dismountAt = Date.now(); rb.click(); } }
    if (mode === 'mouse' && !isAuto() && Date.now() - lastAutoCheck > 3000) {   // [LITE v10.19] cách chuột cần Tự động; còn kẹt Tự điều khiển (vd lần trước dùng phím) → bật lại
      lastAutoCheck = Date.now(); ctrlBtn()?.click(); log('chạy né quái: game đang "Tự điều khiển" → bật lại Tự động (cách chạy Chuột)');
      return;
    }
    if (mode === 'key' && isAuto() && Date.now() - lastAutoCheck > 3000) {
      lastAutoCheck = Date.now(); ctrlBtn()?.click(); switched = true; log('chạy né quái: chuyển "Tự điều khiển" (vẫn tự đánh quái trong tầm), đi bằng phím mũi tên');
      return;
    }
    const now = Date.now();
    if (GG('R') && GG('H')) return;   // [LITE v10.18] đọc được vị trí → vòng giữ khoảng cách (ở trên) lo
    if (phase === 'stop') { if (now - phaseAt < ep.stop) { if (held.size) setKeys(new Set()); return; } phase = 'run'; phaseAt = now; if (Math.random() < 0.15) dir = -dir; }
    if (now - phaseAt > ep.run) { phase = 'stop'; phaseAt = now; if (held.size) setKeys(new Set()); return; }
    if (mode === 'key') keyStep(now); else mouseStep(now);
    if (now - logAt > 15 * 60e3) { logAt = now; log(`chạy né quái: ${clicks} nhịp chạy trong 15 phút`); clicks = 0; }
  }, 300);
  window.addEventListener('blur', () => { if (held.size) setKeys(new Set()); });
})();

// [LITE v10.10→v10.22] Gục ở Tháp → vào lại Tháp nhanh nhất. Game: gục trong Tháp → R.tower = null, S.mode = 'farm', đếm hồi phục R.deadT.
// Client đọc trạng thái trận (window.H5.G, chỉ đọc) mỗi 0,5 giây: thấy vừa rời Tháp mà đang trọng thương → đổi lại Leo Tháp ngay;
// game tự vào lại Tháp đúng lúc hết hồi phục (vòng kiểm 4 giây của game). Rời Tháp không phải do gục (bạn tự đổi) → không làm gì.
(() => {
  const GG = k => { try { const g = window.H5 && window.H5.G; return typeof g === 'function' ? g(k) : undefined; } catch { return undefined; } };
  let wasTower = false, lastIn = 0, busy = false;
  setInterval(async () => {
    if (busy) return;
    const R = GG('R'), S = GG('S');
    let inT, dead = false, mode = '';
    if (R && S) { inT = !!R.tower; dead = R.deadT > 0; mode = S.mode || ''; }
    else { if (!portFresh(8000) || port.st.o !== 'game') return; inT = port.st.noi === 'thap'; }
    if (inT) { wasTower = true; lastIn = Date.now(); return; }
    if (!wasTower) return;
    if (R && S) {
      if (!dead && Date.now() - lastIn < 1500) return;          // chờ thêm 1 nhịp cho game ghi trạng thái gục
      wasTower = false;
      if (!dead || mode !== 'farm' || Date.now() - tasks.modeSetAt() < 30000) return;   // không phải gục / client vừa tự đổi chế độ
      { const g = gbLive(); if (g && g.on) return; }   // [LITE v10.23] Boss HK còn sống → để game đi Boss (xong game tự vào lại Tháp)
    } else {
      wasTower = false;
      if (Date.now() - lastIn > 20000 || Date.now() - tasks.modeSetAt() < 30000) return;
    }
    busy = true;
    try {
      if (!R) { const I = await vlmApi('info', {}, 8000); if (!I.ok || I.mode !== 'farm' || I.tower || I.dg) return; }
      const ok = await tasks.setMode('tower');
      ipcRenderer.send('lab:auto:log', ok ? `gục ở Tháp → đặt lại Leo Tháp ngay${dead ? ` (game vào lại khi hết hồi phục ~${Math.ceil(R.deadT)} giây)` : ''}` : 'gục ở Tháp nhưng chưa đổi lại Leo Tháp được');
    } catch {} finally { busy = false; }
  }, 500);
})();

// [LITE v10.25] Dã Tẩu kẹt ở bản đồ không lên được (sau chuyển sinh): còn Lệnh Bài → bấm "Đổi (1 Lệnh Bài)" của game (giữ chuỗi);
// hết Lệnh Bài → KHÔNG hủy (mất chuỗi), chuyển Luyện Công + báo; lịch coi như xong Dã Tẩu hôm nay để làm Phó Bản / nhận thưởng.
(() => {
  const q = s => document.querySelector(s), sleep = ms => new Promise(r => setTimeout(r, ms));
  let seen = 0, busy = false, day = '', swaps = 0, warned = '';
  setInterval(async () => {
    if (busy) return;
    const G = window.H5 && window.H5.G; const S = typeof G === 'function' ? (() => { try { return G('S'); } catch { return null; } })() : null;
    if (!S || S.mode !== 'quest') { seen = 0; return; }
    const u = dtUnreach(); if (!u) { seen = 0; dtStuckNoLdt = false; return; }
    if (!seen) { seen = Date.now(); return; }
    if (Date.now() - seen < 45000) return;            // kẹt liên tục 45 giây mới xử lý
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); if (day !== today) { day = today; swaps = 0; }
    const D = gameSave(), ldt = (D && D.mats && D.mats.misc && D.mats.misc.ldt) | 0;
    busy = true;
    try {
      if (ldt >= 1 && swaps < 5) {
        const wasOpen = document.body.classList.contains('u20win');
        if (!q('#dtCancel')) {
          const b = q('#u20menu .u20mi[data-u="quest"]') || q('#tabs [data-t="quest"]'); if (b) b.click(); await sleep(900);
          const tab = q('#t-quest [data-qt="dt"]'); if (tab && !tab.classList.contains('on')) { tab.click(); await sleep(600); }
        }
        const btn = q('#dtCancel');
        if (btn && !btn.disabled && /L[ệe]nh B[àa]i/i.test(btn.textContent || '')) {
          btn.click(); await sleep(600);
          const box = q('#askBox'), yes = box && box.querySelector('[data-a="1"]');
          if (yes && /L[ệe]nh B[àa]i/i.test(box.textContent || '') && !/m[ấa]t chu[ỗo]i/i.test(box.textContent || '')) {
            yes.click(); swaps++; seen = 0;
            ipcRenderer.send('lab:auto:log', `Dã Tẩu kẹt: nhiệm vụ ở ${u.zn} cần cấp ${u.need}, nhân vật cấp ${u.lvl} → đổi nhiệm vụ bằng 1 Lệnh Bài (giữ chuỗi)`);
          } else { box && box.querySelector('[data-a="0"]')?.click(); ipcRenderer.send('lab:auto:log', 'Dã Tẩu kẹt: bảng xác nhận lạ → không bấm'); }
        } else ipcRenderer.send('lab:auto:log', 'Dã Tẩu kẹt: chưa thấy nút "Đổi (1 Lệnh Bài)"');
        await sleep(500);
        if (!wasOpen && document.body.classList.contains('u20win')) q('#u20wx')?.click();
      } else {
        dtStuckNoLdt = true;
        if (warned !== today) { warned = today; ipcRenderer.send('lab:auto:log', `⚠ Dã Tẩu kẹt: nhiệm vụ ở ${u.zn} cần cấp ${u.need} (nhân vật cấp ${u.lvl}), ${ldt ? 'đã đổi 5 lần hôm nay' : 'hết Lệnh Bài'} → không hủy (mất chuỗi), chuyển Luyện Công`); }
        await tasks.setMode('farm'); seen = 0;
      }
    } catch {} finally { busy = false; }
  }, 15000);
})();

// [LITE v10.27] đếm khung hình (requestAnimationFrame) mỗi 30 giây → Manager biết game có đang chạy không
(() => {
  let n = 0; const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f);
  setInterval(() => { try { ipcRenderer.send('lab:raf', { fps: Math.round(n / 30), hidden: document.hidden }); } catch {} n = 0; }, 30000);
})();

// [LITE v10.40] ÁP SETTINGS CHUẨN của Hùng cho mọi acc, mỗi lần mở client (1 lần / phiên ô game; tải lại trang không áp lại).
// Chỉ BẤM giao diện có sẵn của game: mở Trợ Thủ (#u20tt) → 3 thẻ Chiến đấu / Hồi phục / Nhặt đồ, rồi Menu Hệ Thống › Tùy Chọn;
// ô nào khác mong muốn mới bấm / chọn; xong đóng bảng (#u20wx). Bỏ qua giờ Boss, khi bạn đang thao tác, khi bảng đang mở sẵn.
// Điều kiện "Giữ đồ khi…" (các hàng lọc) và chiêu Xoay chiêu theo từng nhân vật: KHÔNG áp (chỉ ghi nhật ký nếu khác).
(() => {
  const WANT = {
    fight: [['seg', 'data-pri', 'elite', 'Ưu tiên đánh: Tinh anh'],   // [V11.11] hạ tinh anh trước (máu 2,5×, sát thương 1,3×) ['cb', 'tClose', false, 'Đánh tiếp cận'], ['cb', 'tRide', true, 'Tự lên ngựa'],
            ['cb', 'xcOn', false, 'Luân phiên chiêu'], ['cb', 'tDt', true, 'Dã Tẩu tự trả/nhận'], ['cb', 'tLdt', true, 'Tự dùng Lệnh Bài'],
            ['cb', 'tSt', false, 'Tự gọi Sát Thủ'], ['gb', 'tGb', true, 'Tự đi Boss HK']],
    pot: [['cb', 'tPot', true, 'Tự dùng thuốc'], ['sel', '[data-pk="potHp"]', '85', 'Sinh lực dưới 85%'], ['sel', '[data-pk="potMp"]', '70', 'Nội lực dưới 70%'],
          ['sel', '[data-pk="potUrg"]', '80', 'Nguy kịch 80%'], ['cb', 'tBuy', true, 'Tự mua thuốc']],
    loot: [['seg', 'data-pick', 'all', 'Nhặt: Tất cả'], ['cb', 'fNoUnwear', false, 'Không nhặt đồ không mặc được'], ['cb', 'fAuto', true, 'Tự đi nhặt khi hết quái'],
           ['cb', 'tRWear', false, 'Chỉ đồ mặc được'], ['cb', 'tRFacW', false, 'Vũ khí đúng loại phái'], ['cb', 'fKUp', false, 'Đồ mạnh hơn đồ đang mặc'],
           ['cb', 'fHkBc', true, 'HK Bộ chung'], ['cb', 'fHkMine', true, 'HKMP phái mình'], ['cb', 'fHkOth', true, 'HKMP phái khác'], ['num', '#tkLvl', '', 'Cấp đồ ≥: tắt'], ['pre', 'Kỹ năng vốn có', '', 'Giữ đồ có Kỹ năng vốn có'],   // [V11.9g] bán mọi đồ trắng/xanh trừ dòng Kỹ năng vốn có
           ['seg', 'data-sat', 'pick', 'Bán: Ngay khi nhặt'], ['seg', 'data-full', 'sell', 'Xử lý: Bán lấy tiền'], ['cb', 'eWhite', false, 'Ép Tím: Đồ trắng'],
           ['cb', 'eJew', false, 'Ép Tím: Trang sức thừa'], ['cb', 'eBlue', false, 'Ép Tím: Đồ xanh'], ['sel', '#eDest', 'box', 'Cất vào Kho Rèn']],
    sys: [['cb', 'cLowFx', true, 'Giảm hiệu ứng'], ['cb', 'sOn', true, 'Âm thanh'], ['rng', '#sVol', '0.2', 'Âm lượng 20%'], ['cb', 'mOn', true, 'Nhạc nền'], ['rng', '#mVol', '0.2', 'Nhạc 20%']],
  };
  const log = m => { try { ipcRenderer.send('lab:auto:log', m); } catch {} };
  const q = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const GG = k => { try { const g = window.H5 && window.H5.G; return typeof g === 'function' ? g(k) : undefined; } catch { return undefined; } };
  let busy = false, tries = 0, lastUser = 0;
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, e => { if (e.isTrusted) lastUser = Date.now(); }, true);
  async function one(kind, key, val) {   // trả về: 0 đúng sẵn, 1 đã đổi, -1 không thấy ô
    if (kind === 'pre') { if (!q('#tRowAdd')) return -1; const b = [...document.querySelectorAll('#t-more [data-pre]')].find(x => x.textContent.includes(key)); if (!b) return 0; b.click(); await wait(300); return 1; }   // nút ＋ preset chỉ hiện khi chưa có dòng đó
    if (kind === 'seg') { const b = q(`#t-more [${key}="${val}"]`); if (!b) return -1; if (b.classList.contains('on')) return 0; b.click(); await wait(250); return 1; }
    if (kind === 'cb' || kind === 'gb') {
      const el = document.getElementById(key); if (!el) return -1;
      if (kind === 'gb' && el.checked) { let a; try { a = GG('S').autoGb; } catch {} if (a === true) return 0; el.click(); await wait(300); const e2 = document.getElementById(key); if (e2 && !e2.checked) { e2.click(); await wait(300); } return 1; }   // ô hiện "đã tích" nhưng chưa lưu thật (BAI-HOC 08/11)
      if (el.checked === val) return 0; el.click(); await wait(250); return 1;
    }
    const el = q(key); if (!el) return -1;
    if (kind === 'rng') { if (Math.abs(+el.value - +val) < 0.03) return 0; el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await wait(200); return 1; }
    if (String(el.value) === String(val)) return 0;
    el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); return 1;
  }
  async function group(name, items, done, miss) { for (const [k, key, val, lb] of items) { const r = await one(k, key, val); if (r === 1) done.push(lb); else if (r < 0) miss.push(lb); } }
  async function apply() {
    const done = [], miss = [];
    // [LITE v10.41] Menu Hệ Thống TRƯỚC, Trợ Thủ SAU: bảng Hệ thống để lại .escm trong #t-more → luật CSS của máy chủ mới
    // '#panel:has(.escm:not(.off)){width:236px}' làm MỌI bảng mở sau đó hẹp, không cuộn ngang được. Mở Trợ Thủ sau cùng thay #t-more.
    const more = q('#u20menu .u20mi[data-u="more"]');
    if (more) {
      more.click(); await wait(500); q('[data-sysp="opt"]')?.click(); await wait(500);
      await group('sys', WANT.sys, done, miss);
      q('#u20wx')?.click(); await wait(300);
    } else miss.push('Menu Hệ Thống');
    const tt = q('#u20tt'); if (!tt) { log('áp settings: không thấy nút Trợ Thủ (#u20tt) — bỏ qua'); return true; }
    tt.click(); await wait(600);
    for (const tab of ['fight', 'pot', 'loot']) {
      const tb = q(`#t-more [data-tt="${tab}"]`); if (!tb) { miss.push('thẻ ' + tab); continue; }
      if (!tb.classList.contains('on')) { tb.click(); await wait(500); }
      if (tab === 'fight') await wait(400);   // phần Xoay chiêu do máy chủ mới chèn sau
      await group(tab, WANT[tab], done, miss);
    }
    q('#u20wx')?.click(); await wait(400);
    if (document.body.classList.contains('u20win')) q('#u20wx')?.click();
    log(`áp settings chuẩn: ${done.length ? 'đã đổi ' + done.join(', ') : 'đã đúng sẵn'}${miss.length ? ' · không thấy: ' + miss.join(', ') : ''}`);
    return true;
  }
  LENH.prefs = async () => { if (busy) return { ok: false, why: 'đang áp' }; busy = true; try { await apply(); return { ok: true }; } catch (e) { return { ok: false, why: String(e && e.message) }; } finally { busy = false; } };
  setInterval(async () => {
    if (busy || tries >= 3) return;
    try { if (sessionStorage.getItem('lite_prefs_v1111') === '1') return; } catch {}
    const s = portFresh(8000) ? port.st : null; if (!s || s.o !== 'game') return;
    if (!port.inAt) port.inAt = Date.now(); if (Date.now() - port.inAt < 15000) return;   // [V11.9g] vào game ≥ 15 giây (cũ 1 phút)
    const g = gbLive(); if (g && g.on) return;   // giờ Boss: để yên
    if (Date.now() - lastUser < 20000 || document.body.classList.contains('u20win') || !q('#modal.hidden') && q('#modal')) return;
    busy = true; tries++;
    try { if (await apply()) sessionStorage.setItem('lite_prefs_v1111', '1'); } catch (e) { log('áp settings lỗi: ' + (e && e.message)); try { q('#u20wx')?.click(); } catch {} }
    busy = false;
  }, 5000);
  // [V11.9g] 10 phút / lần: mở Trợ Thủ › Nhặt đồ, bấm nút có sẵn "Bán N món không giữ" (#tSellNo, game sellByFilter) nếu N > 0 — dọn món lỡ nhặt tay.
  let sellAt = Date.now();
  setInterval(async () => {
    if (busy || Date.now() - sellAt < 10 * 60e3) return;
    const s = portFresh(8000) ? port.st : null; if (!s || s.o !== 'game') return;
    const g = gbLive(); if (g && g.on) return;
    if (Date.now() - lastUser < 20000 || document.body.classList.contains('u20win') || !q('#modal.hidden') && q('#modal')) return;
    const tt = q('#u20tt'); if (!tt) return;
    busy = true; sellAt = Date.now();
    try {
      tt.click(); await wait(600);
      const tb = q('#t-more [data-tt="loot"]'); if (tb && !tb.classList.contains('on')) { tb.click(); await wait(500); }
      const b = q('#tSellNo'), n = b ? +((b.textContent.match(/(\d+)/) || [])[1] || 0) : -1;
      if (n > 0) { b.click(); await wait(400); log(`bán đồ thừa: ${n} món không giữ (Trợ Thủ › Bán)`); }
      else if (n < 0) log('bán đồ thừa: không thấy nút #tSellNo');
      q('#u20wx')?.click(); await wait(300); if (document.body.classList.contains('u20win')) q('#u20wx')?.click();
    } catch (e) { try { q('#u20wx')?.click(); } catch {} }
    busy = false;
  }, 30000);
})();


// [LITE v10.42] Theo dõi thời gian Phó Bản trong ngày + ghi số lượt còn lại khi đổi (để biết lượt thắng/thua).
(() => {
  const log = m => { try { ipcRenderer.send('lab:auto:log', m); } catch {} };
  let lastLeft = null, lastAt = 0;
  setInterval(() => {
    try {
      const day = gameDay(); if (DGT.day !== day) { for (const k of Object.keys(DGT)) delete DGT[k]; DGT.day = day; dgtSave(); }
      const s = portFresh(8000) ? port.st : null; if (!s || s.o !== 'game') return;
      const inDg = s.noi === 'phoban';
      if (inDg) { if (!DGT.start) { DGT.start = Date.now(); DGT.ms = DGT.ms || 0; } DGT.ms = (DGT.ms || 0) + Math.min(30000, Date.now() - (DGT.tick || Date.now())); }
      DGT.tick = Date.now();
      if (inDg && DG_MAX_MS > 0 && !DGT.cut && DGT.ms > DG_MAX_MS) { DGT.cut = 1; log(`Phó Bản: đã ${Math.round(DGT.ms / 60e3)} phút hôm nay — vượt giới hạn ${DG_MAX_MS / 60e3} phút, xong lượt đang đánh sẽ về Tháp`); }
      dgtSave();
      const D = gameSave(); if (!D) return;
      const left = (() => { const c = DGT.cut; DGT.cut = 0; const v = dgLeft(D); DGT.cut = c; return v; })();
      if (lastLeft != null && left !== lastLeft && Date.now() - lastAt < 4 * 3600e3) log(`Phó Bản: còn ${left} lượt (sau ${Math.round((DGT.ms || 0) / 60e3)} phút trong Phó Bản hôm nay)`);
      lastLeft = left; lastAt = Date.now();
    } catch {}
  }, 30000);
})();

// [LITE v10.42] MỞ ĐẠI HỒNG BAO (100–1.000 KNB thường, gửi được) bằng nút có sẵn của game: Hành trang → bấm hộp → "Mở ×N" (#kiUse10).
// Hồng Bao (lượng) chỉ mở khi acc thiếu lượng để đổi KNB (< 2.000 vạn). Ghi số KNB nhận được vào nhật ký (đo trung bình mỗi hộp).
(() => {
  const log = m => { try { ipcRenderer.send('lab:auto:log', m); } catch {} };
  const q = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
  const GG = k => { try { const g = window.H5 && window.H5.G; return typeof g === 'function' ? g(k) : undefined; } catch { return undefined; } };
  const modalOpen = () => !!q('#modal') && !q('#modal').classList.contains('hidden');
  let busy = false, lastTry = 0, lastUser = 0, tot = { n: 0, knb: 0 };
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, e => { if (e.isTrusted) lastUser = Date.now(); }, true);
  // Máy chủ mới (H5): số Hồng Bao / Đại Hồng Bao ở H5.st.amat (dùng chung tài khoản), mở bằng bảng 🧧 (hbModal → nút [data-hbo]) → RPC hb.mo
  const amat = k => { try { const t = window.H5 && window.H5.st; return t && t.amat ? (t.amat[k] | 0) : 0; } catch { return 0; } };
  const knbNow = () => { try { const w = window.H5 && window.H5.st && window.H5.st.wallet; if (w && w.knb != null) return w.knb | 0; } catch {} const S = GG('S'); return S ? S.knb | 0 : 0; };
  const goldNow = () => { const S = GG('S'); return S ? +S.gold || 0 : 0; };
  const bagOn = () => document.body.classList.contains('u2bagon') || (document.body.classList.contains('u20win') && !!q('#u20menu .u20mi.on[data-u="inv"]'));
  async function openHbModal(k) {
    if (q(`#mBody [data-hbo="${k}"]`)) return true;
    if (!bagOn()) { (q('#u20menu .u20mi[data-u="inv"]') || q('#tabs [data-t="inv"]'))?.click(); await wait(900); }
    const el = q(`#u2bagw .it[data-mi="${k}"]`) || q(`#t-inv .it[data-mi="${k}"]`) || q(`.it[data-mi="${k}"]`); if (!el) return false;
    el.click(); await wait(700);
    if (!q(`#mBody [data-hbo="${k}"]`)) { const u = q('#miUse:not([disabled])'); if (u) { u.click(); await wait(900); } }
    return !!q(`#mBody [data-hbo="${k}"]`);
  }
  async function openKind(k, label) {
    const n0 = amat(k); if (!n0) return;
    const knb0 = knbNow(), gold0 = goldNow(), bagWas = bagOn();
    if (!await openHbModal(k)) { log(`mở ${label}: không mở được bảng Hồng Bao (có ${n0} hộp)`); if (modalOpen()) q('#mClose')?.click(); return; }
    for (let i = 0; i < 60 && amat(k) > 0; i++) {
      const b = q(`#mBody [data-hbo="${k}"].on:not([disabled])`) || q(`#mBody [data-hbo="${k}"]:not([disabled])`); if (!b) break;
      b.click(); await wait(2200);
      if (!q(`#mBody [data-hbo="${k}"]`)) { if (!await openHbModal(k)) break; }
    }
    if (modalOpen()) { (q('#hbClose') || q('#mClose'))?.click(); await wait(300); }
    if (!bagWas) { if (document.body.classList.contains('u2bagon')) (q('#u2bwx') || q('#u20menu .u20mi[data-u="inv"]'))?.click(); else if (document.body.classList.contains('u20win')) q('#u20wx')?.click(); }
    await wait(1500);
    const opened = n0 - amat(k);
    if (k === 'dhb') { const got = knbNow() - knb0; if (opened > 0) { tot.n += opened; tot.knb += got; } log(`mở ${opened}/${n0} ${label}: +${got} KNB thường (trung bình ${opened ? Math.round(got / opened) : 0}/hộp · cộng dồn phiên này ${tot.n} hộp = ${tot.knb} KNB)`); }
    else log(`mở ${opened}/${n0} ${label}: +${Math.round((goldNow() - gold0) / 1e4)} vạn lượng`);
  }
  // [V11] dùng Võ Lâm Mật Tịch / Tẩy Tủy Kinh tới đủ (tick ở Thuốc tự dùng), bấm túi → Dùng như người chơi
  async function useBooks() {
    const S = GG('S'); if (!S || ((S.lvl | 0) < 80 && !bookReb())) return;
    for (const [t, label] of [['vlmt', 'Võ Lâm Mật Tịch'], ['ttk', 'Tẩy Tủy Kinh']]) {
      if (!thuocOn(t)) continue;
      let n = Math.min(bookMax(t) - bookUsed(t), bookHave(t)), used = 0;
      for (let i = 0; i < n && i < 40; i++) {
        const u0 = bookUsed(t), h0 = bookHave(t);
        if (!bagOn()) { (q('#u20menu .u20mi[data-u="inv"]') || q('#tabs [data-t="inv"]'))?.click(); await wait(900); }
        const el = q(`#u2bagw .it[data-mi="${t}"]`) || q(`#t-inv .it[data-mi="${t}"]`) || q(`.it[data-mi="${t}"]`); if (!el) break;
        el.click(); await wait(700);
        const b = q('#miUse:not([disabled])'); if (!b) { if (modalOpen()) q('#mClose')?.click(); break; }
        b.click(); await wait(1500); if (modalOpen()) { q('#mClose')?.click(); await wait(300); }
        if (bookUsed(t) <= u0 && bookHave(t) >= h0) break; used++;
      }
      if (used) log(`dùng ${used} ${label} (đã dùng ${bookUsed(t)}/${bookMax(t)})`);
    }
    if (document.body.classList.contains('u2bagon')) (q('#u2bwx') || q('#u20menu .u20mi[data-u="inv"]'))?.click(); else if (document.body.classList.contains('u20win')) q('#u20wx')?.click();
  }
  let booksAt = 0;
  LENH.hb = async () => {
    if (busy) return { ok: false, why: 'đang mở' }; if (!window.H5 || !window.H5.st) return { ok: false, why: 'chưa vào game' };
    busy = true; lastTry = Date.now(); const h0 = amat('hb'), d0 = amat('dhb'), k0 = knbNow();
    try { await openKind('dhb', 'Đại Hồng Bao'); if (Math.floor(goldNow() / 1e4) < 2000) await openKind('hb', 'Hồng Bao'); } catch (e) { busy = false; return { ok: false, why: String(e && e.message) }; }
    busy = false; return { ok: true, dhbTruoc: d0, dhbSau: amat('dhb'), hbTruoc: h0, hbSau: amat('hb'), knbThem: knbNow() - k0 };
  };
  LENH.hbAll = async () => {
    if (busy) return { ok: false, why: 'đang mở' };
    if (!window.H5 || !window.H5.st) return { ok: false, why: 'chưa vào game' };
    busy = true; lastTry = Date.now(); const h0 = amat('hb'), d0 = amat('dhb');
    try { await openKind('dhb', 'Đại Hồng Bao'); await openKind('hb', 'Hồng Bao'); }
    catch (e) { busy = false; return { ok: false, why: String(e && e.message) }; }
    busy = false;
    return { ok: (h0 === 0 || amat('hb') < h0) && (d0 === 0 || amat('dhb') < d0), hbBefore: h0, hbAfter: amat('hb'), dhbBefore: d0, dhbAfter: amat('dhb') };
  };
  setInterval(async () => {
    if (busy || Date.now() - lastTry < 20 * 60e3) return;
    const s = portFresh(8000) ? port.st : null; if (!s || s.o !== 'game') return;
    const g = gbLive(); if (g && g.on) return;
    if (Date.now() - lastUser < 30000 || modalOpen()) return;
    if (!window.H5 || !window.H5.st) return;
    if (autoOffMe()) return;   // [V11]
    if (Date.now() - booksAt > 20 * 60e3 && (thuocOn('vlmt') || thuocOn('ttk'))) { booksAt = Date.now(); const need = ['vlmt', 'ttk'].some(t => thuocOn(t) && bookHave(t) > 0 && bookUsed(t) < bookMax(t)); if (need) { busy = true; try { await useBooks(); } catch (e) { log('dùng sách lỗi: ' + (e && e.message)); } busy = false; return; } }
    if (!tot.logged) { tot.logged = 1; log(`Hồng Bao (dùng chung tài khoản): có ${amat('hb')} Hồng Bao, ${amat('dhb')} Đại Hồng Bao · KNB thường ${knbNow()}`); }
    const needHb = quaOn('mohbn') && Math.floor(goldNow() / 1e4) < 2000, doDhb = quaOn('mohb');
    if (!(doDhb && amat('dhb')) && !(needHb && amat('hb'))) return;
    busy = true; lastTry = Date.now();
    try { if (doDhb) await openKind('dhb', 'Đại Hồng Bao'); if (needHb) await openKind('hb', 'Hồng Bao'); } catch (e) { log('mở Hồng Bao lỗi: ' + (e && e.message)); }
    busy = false;
  }, 60000);
})();

// [V11] Canh "đứng im": không có hoạt động mới (kinh nghiệm, vàng, KNB, đồ nhặt, tầng Tháp, Dã Tẩu) → báo; kẹt trong Phó Bản 8 phút → bỏ Phó Bản, sang bước kế (Luyện Công)
(function () {
  let sig = '', since = Date.now(), warnAt = 0, pbAt = 0;
  setInterval(async () => {
    try {
      const G = window.H5 && window.H5.G; if (!G) return;
      const s = portFresh(8000) ? port.st : null; if (!s || s.o !== 'game') { since = Date.now(); sig = ''; return; }
      const S = G('S'), R = G('R'); if (!S) return;
      const st = window.H5.st || {}, w = st.wallet || {}, c = st.char || {};
      const now = JSON.stringify([S.exp, S.lvl, S.gold, c.gold, c.exp, w.knb, w.knbk, R && R.tower && R.tower.floor, S.dt && S.dt.today, st.items && st.items.size, (S.inv || []).length]);
      if (now !== sig) { sig = now; since = Date.now(); return; }
      const min = Math.floor((Date.now() - since) / 60e3);
      if (s.noi === 'phoban' && min >= 8 && !autoOffMe() && Date.now() - pbAt > 10 * 60e3) {
        pbAt = Date.now(); const ok = await tasks.setMode('farm');
        try { ipcRenderer.send('lab:stall', { min, noi: 'Phó Bản', act: ok ? 'bỏ Phó Bản, sang Luyện Công' : 'chuyển Luyện Công chưa được' }); } catch {}
        try { ipcRenderer.send('lab:auto:log', `Phó Bản: ${min} phút không có hoạt động mới (có thể kẹt góc) → ${ok ? 'bỏ Phó Bản, sang Luyện Công' : 'chuyển Luyện Công chưa được'}`); } catch {}
        since = Date.now(); return;
      }
      if (min >= 5 && Date.now() - warnAt > 30 * 60e3) { warnAt = Date.now(); try { ipcRenderer.send('lab:stall', { min, noi: s.noi }); } catch {} }
    } catch {}
  }, 30000);
})();

// [V11.18] KHUNG MODULE: nạp phần-trong-game của các module đang bật (danh sách hỏi main 1 lần lúc mở ô)
try { for (const p of (ipcRenderer.sendSync('lab:mod:preloads') || [])) { try { require(p)({ ipcRenderer, h5Save, gameSave }); (window.__vlmPre = window.__vlmPre || []).push(p.replace(/^.*[\\/]modules[\\/]/, '')); } catch (e) { console.warn('[LITE] module lỗi', p, e); } } } catch (e) { console.warn('[LITE] khung module', e); }

};
try { __req('./game-preload'); } catch (e) { __vllSend('lab:auto:log', '[Android] lỗi phần chạy trong game: ' + (e && e.message)); console.error(e); }
// ---- addon 10-dangky-taonv.js ----
try { (function (require) {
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

})(__req); } catch (e) { __vllSend('lab:auto:log', '[Android] lỗi 10-dangky-taonv.js: ' + (e && e.message)); }
// ---- addon 20-the-giao-dich-knb.js ----
try { (function (require) {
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

})(__req); } catch (e) { __vllSend('lab:auto:log', '[Android] lỗi 20-the-giao-dich-knb.js: ' + (e && e.message)); }
// ---- addon 30-phai-tiemnang-kynang.js ----
try { (function (require) {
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

})(__req); } catch (e) { __vllSend('lab:auto:log', '[Android] lỗi 30-phai-tiemnang-kynang.js: ' + (e && e.message)); }
// ---- addon 40-to-doi-thu-giangsinh.js ----
try { (function (require) {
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
  const P = PT(), mem = new Set((P.mem || []).map(m => norm(m.name)));
  const realLead = !!(P.me && P.me.leader);
  if (inP() ? !realLead : (!lead || lead !== my)) return out({ ok: true, skip: inP() ? `đã trong tổ (${mem.size} người)` : lead ? `chờ trưởng tổ ${a.leader} mời` : 'chờ biết tên trưởng tổ' });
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

})(__req); } catch (e) { __vllSend('lab:auto:log', '[Android] lỗi 40-to-doi-thu-giangsinh.js: ' + (e && e.message)); }
})();
