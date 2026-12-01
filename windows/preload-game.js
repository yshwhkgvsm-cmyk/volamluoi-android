// Ô game: gắn cầu nối window.VLLAndroid rồi chạy phần chạy trong game (game/vll-game.js — chung với bản Android) ngay khi trang bắt đầu.
'use strict';
const { ipcRenderer } = require('electron');
const fs = require('fs'), path = require('path');
let GAME_ORIGIN = 'https://volamidle.pages.dev';
try { const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'game.json'), 'utf8')); if (g.url) GAME_ORIGIN = g.url.replace(/\/+$/, ''); } catch {}
if (window.top === window && location.origin === GAME_ORIGIN) {
  window.VLLAndroid = {
    send: j => ipcRenderer.send('vll:game', String(j)),
    creds: () => ipcRenderer.sendSync('vll:creds'),
    sync: () => 'null'
  };
  try { (0, eval)(fs.readFileSync(path.join(__dirname, 'game', 'vll-game.js'), 'utf8')); }
  catch (e) { console.error('[VLL] lỗi nạp phần chạy trong game', e); }
}
