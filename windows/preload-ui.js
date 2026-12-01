// Bảng điều khiển (ui/index.html, nav.html): gắn window.VLLHost giống cầu nối Java của bản Android.
'use strict';
const { ipcRenderer } = require('electron');
const NAMES = ['open', 'reload', 'close', 'toGame', 'show', 'next', 'enc', 'dec', 'multiProfile', 'platform', 'dropProfile', 'toast', 'keepScreen', 'keepAlive', 'share',
  'setProxy', 'checkProxy', 'vpnInfo', 'vpnList', 'vpnImport', 'vpnSet', 'gateInfo', 'soi', 'brand', 'gameUrl', 'kind'];
const host = {};
for (const n of NAMES) host[n] = (...a) => ipcRenderer.sendSync('vll:host', n, a);
window.VLLHost = host;
