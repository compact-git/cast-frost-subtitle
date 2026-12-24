/* 🎛 Deck モード:Electron の窓・やりとり(本体の main.js から呼ぶ)
 * 窓は「押しても手前にならない」(focusable: false)。編集する時だけ入力できるようにする
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { Deck } = require('./core');

function init(E) {
  const { app, BrowserWindow, ipcMain, dialog, screen, nativeImage } = E;
  const file = path.join(app.getPath('userData'), 'deck.json');
  let win = null, editing = false, normal = null, rz = null;
  const send = (t, data) => { if (win && !win.isDestroyed()) win.webContents.send('deck:' + t, data); };
  const deck = new Deck({
    file, picturesDir: app.getPath('pictures'),
    notify: send,
    cf: (op, data) => E.toApps({ app: E.EXE_ID, type: 'deck', op, ...data }) > 0,
  });

  function bounds() {
    const b = deck.d.win;
    const all = screen.getAllDisplays();
    if (b && all.some(d => b.x < d.bounds.x + d.bounds.width - 40 && b.x + b.width > d.bounds.x + 40 && b.y >= d.bounds.y - 10 && b.y < d.bounds.y + d.bounds.height - 40)) return b;
    const wa = screen.getPrimaryDisplay().workArea;
    const w = 560, h = 400;
    return { x: wa.x + wa.width - w - 24, y: wa.y + wa.height - h - 24, width: w, height: h };
  }
  function open() {
    if (win && !win.isDestroyed()) { win.showInactive(); return; }
    const b = bounds();
    win = new BrowserWindow({
      x: b.x, y: b.y, width: b.width, height: b.height, minWidth: 160, minHeight: 120,
      frame: false, resizable: true, focusable: false, alwaysOnTop: deck.d.onTop !== false, skipTaskbar: false, show: false,
      title: '🎛 Cast Frost Deck', backgroundColor: '#0b1020', icon: path.join(__dirname, '..', 'build', 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    if (deck.d.onTop !== false) win.setAlwaysOnTop(true, 'floating');
    win.loadFile(path.join(__dirname, 'deck.html'));
    win.once('ready-to-show', () => win.showInactive());
    const remember = () => { if (!win || win.isDestroyed() || editing) return; deck.d.win = win.getBounds(); clearTimeout(remember.t); remember.t = setTimeout(() => deck.save(), 500); };
    win.on('moved', remember); win.on('resized', remember);
    win.on('closed', () => { win = null; editing = false; E.onChange(); });
    E.onChange();
  }
  function close() { if (win && !win.isDestroyed()) win.close(); }
  function setEdit(on) {
    editing = !!on;
    if (!win) return;
    if (editing) {
      normal = win.getBounds(); deck.d.win = normal; deck.save();
      win.setFocusable(true); win.setAlwaysOnTop(false);
      const wa = screen.getDisplayMatching(win.getBounds()).workArea;
      const w = Math.min(wa.width, Math.max(1100, normal.width + 520)), h = Math.min(wa.height, Math.max(720, normal.height + 200));
      win.setBounds({ x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + Math.round((wa.height - h) / 2), width: w, height: h });
      win.show(); win.focus();
    } else {
      win.setFocusable(false);
      const b = normal || deck.d.win;   // 編集の前の大きさに戻す
      if (b) { win.setBounds(b); deck.d.win = b; deck.save(); }
      normal = null;
      if (deck.d.onTop !== false) win.setAlwaysOnTop(true, 'floating');
      win.showInactive();
    }
    send('edit', { on: editing, normal: editing ? normal : null });
  }

  ipcMain.handle('deck:get', () => ({ deck: deck.d, vals: deck.snapshot(), obs: { state: deck.obs.state, error: deck.obs.error }, cf: { ready: deck.cf.ready, buttons: deck.cf.buttons }, version: app.getVersion(), editing, normal: editing ? normal : null }));
  ipcMain.on('deck:press', (_e, id, kind) => deck.press(String(id), kind));
  ipcMain.on('deck:slide', (_e, id, v) => deck.slide(String(id), v));
  ipcMain.on('deck:save', (_e, d) => { deck.setDeck(d); if (win) { win.setAlwaysOnTop(!editing && deck.d.onTop !== false, 'floating'); } });
  ipcMain.handle('deck:lists', (_e, what, arg) => deck.lists(what, arg).catch(e => ({ error: String(e.message || e) })));
  ipcMain.on('deck:edit', (_e, on) => setEdit(on));
  ipcMain.on('deck:close', () => close());
  // 窓の端・角をつかんで大きさを変える(枠の無い窓は、Windows の端の当たり判定が細いので自前で)
  ipcMain.on('deck:resize', (_e, edge, dx, dy, phase) => {
    if (!win || editing) return;
    if (phase === 'start' || !rz) rz = { b: win.getBounds() };
    const b = rz.b, minW = 160, minH = 120;
    let { x, y, width, height } = b;
    if (/r/.test(edge)) width = Math.max(minW, b.width + dx);
    if (/b/.test(edge)) height = Math.max(minH, b.height + dy);
    if (/l/.test(edge)) { width = Math.max(minW, b.width - dx); x = b.x + b.width - width; }
    win.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
    if (phase === 'end') { rz = null; deck.d.win = win.getBounds(); deck.save(); }
  });
  ipcMain.on('deck:min', () => { if (win) win.minimize(); });
  ipcMain.handle('deck:image', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'アイコンの画像', filters: [{ name: '画像', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const p = r.filePaths[0], buf = fs.readFileSync(p);
    if (buf.length > 1024 * 1024) return { error: '画像は 1MB までです' };
    const ext = path.extname(p).slice(1).toLowerCase();
    const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[ext] || 'image/' + ext;
    return { url: `data:${mime};base64,${buf.toString('base64')}` };
  });
  ipcMain.handle('deck:export', async () => {
    const r = await dialog.showSaveDialog(win, { title: 'Deck を書き出す', defaultPath: 'cast-frost-deck.json', filters: [{ name: 'Cast Frost Deck', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return false;
    const d = JSON.parse(JSON.stringify(deck.d)); delete d.win; if (d.obs) d.obs.pw = '';
    fs.writeFileSync(r.filePath, JSON.stringify({ app: 'cast-frost-deck', v: 1, deck: d }, null, 1)); return true;
  });
  ipcMain.handle('deck:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Deck を読み込む', filters: [{ name: 'Cast Frost Deck', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    try { const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); if (!j || j.app !== 'cast-frost-deck' || !j.deck) return { error: 'Cast Frost Deck のファイルではありません' }; return { deck: j.deck }; }
    catch (e) { return { error: '読めませんでした' }; }
  });

  return {
    deck, open, close, setEdit,
    get isOpen() { return !!(win && !win.isDestroyed()); },
    onAppMessage(d) { if (d.type === 'deck-info') deck.onCastInfo(d); },
    onAppDown() { deck.onCastDown(); },
    dispose() { deck.dispose(); },
  };
}
module.exports = { init };
