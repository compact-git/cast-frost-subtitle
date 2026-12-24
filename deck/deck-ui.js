/* 🎛 Cast Frost Deck の画面(押す・編集する) */
'use strict';
(() => {
  const API = window.deckAPI;
  const $ = s => document.querySelector(s);
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); if (props) for (const [k, v] of Object.entries(props)) { if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v); else if (k === 'dataset') Object.assign(e.dataset, v); else if (v !== undefined && v !== null) e[k] = v; } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); return e; };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  const clone = o => JSON.parse(JSON.stringify(o));

  let NORMAL = null;   // 編集の前の窓の大きさ(編集中も、ボタンをその大きさ・縦横比で出す)
  let D = null, VALS = {}, OBS = { state: 'off' }, CF = { ready: false, buttons: [] }, EDIT = false;
  let cur = null;          // 今出しているページ(またはフォルダー)の id
  let stack = [];          // フォルダーを開いた時の戻り先
  let sel = null;          // 編集で選んでいるマス { slot }
  let evTab = 'press';

  // ---------- 相手(状態)の名前:core.js の bkey と同じ ----------
  function bkey(b) {
    if (!b || !b.kind) return '';
    switch (b.kind) {
      case 'obs-mute': case 'obs-volume': return `${b.kind}|${b.input || ''}`;
      case 'obs-scene': return `obs-scene|${b.scene || ''}`;
      case 'obs-visible': return `obs-visible|${b.scene || ''}|${b.source || ''}`;
      case 'obs-filter': return `obs-filter|${b.source || ''}|${b.filter || ''}`;
      case 'cf-on': return `cf-on|${b.id || ''}`;
      default: return b.kind;
    }
  }
  const isCf = b => b && b.kind && b.kind.startsWith('cf-');
  const connected = b => !b || !b.kind ? true : (isCf(b) ? !!VALS['cf-connected'] : !!VALS['obs-connected']);

  // ---------- ページ ----------
  const pageOf = id => D.pages.find(p => p.id === id) || D.folders.find(p => p.id === id);
  const curPage = () => pageOf(cur) || D.pages[0];
  const dims = p => ({ cols: p.cols || D.cols, rows: p.rows || D.rows });
  /** そのマスの部品(どのページにも出すもの・フォルダーの「戻る」を含む) */
  function keyAt(p, slot) {
    if (p.folder && slot === '0,0') return { id: '__back', type: 'back', icon: '↩', title: '戻る' };
    if (!p.folder && D.pinned[slot]) return Object.assign({ _pinned: true }, D.pinned[slot]);
    return p.keys[slot] || null;
  }
  function goPage(id) { cur = id; stack = []; sel = null; render(); }
  function openFolder(fid) { const f = pageOf(fid); if (!f) return toast('フォルダーが見つかりません'); stack.push(cur); cur = fid; sel = null; render(); }
  function back() { if (stack.length) cur = stack.pop(); else cur = D.pages[0].id; sel = null; render(); }
  function pageStep(n) {
    const p = curPage(); if (p.folder) return;
    const i = D.pages.findIndex(x => x.id === p.id);
    goPage(D.pages[(i + n + D.pages.length) % D.pages.length].id);
  }

  // ---------- 表示 ----------
  const fmtMs = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  function displayText(k) {
    const d = k.display || {};
    switch (d.kind) {
      case 'clock': { const t = new Date(); return t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0'); }
      case 'date': { const t = new Date(); return `${t.getMonth() + 1}/${t.getDate()}`; }
      case 'obs-elapsed': return VALS['obs-stream'] ? fmtMs(VALS.streamMs || 0) : '—';
      case 'rec-elapsed': return VALS['obs-record'] ? fmtMs(VALS.recMs || 0) : '—';
      case 'cpu': return VALS.cpu == null ? '—' : VALS.cpu + '%';
      case 'counter': return String((VALS.counters || {})[d.name || ''] || 0);
      case 'timer': { const t = (VALS.timers || {})[d.name || '']; return fmtMs(t ? t.ms : 0); }
      default: return '';
    }
  }
  function look(k) {
    let o = { icon: k.icon, title: k.title, color: k.color };
    if (k.type === 'toggle') {
      const b = bkey(k.bind), on = b ? !!VALS[b] : !!(VALS.local || {})[k.id];
      const s = (k.states && k.states[on ? 'on' : 'off']) || {};
      o = { icon: s.icon || k.icon, title: s.title != null && s.title !== '' ? s.title : k.title, color: s.color || k.color, on };
    }
    return o;
  }
  function iconNode(ic) {
    if (!ic) return null;
    if (/^data:image\//.test(ic)) return el('span', { className: 'ic' }, el('img', { src: ic, alt: '' }));
    return el('span', { className: 'ic', textContent: ic });
  }
  function keyNode(p, slot) {
    const k = keyAt(p, slot);
    if (!k) { const n = el('div', { className: 'key empty' }); n.dataset.slot = slot; return n; }
    const L = look(k);
    const n = el('div', { className: 'key' + (L.color ? ' colored' : '') });
    n.dataset.slot = slot; n.dataset.id = k.id;
    if (L.color) n.style.background = L.color;
    if (k.type === 'slider') {
      n.classList.add('slider'); if (k.orient === 'v') n.classList.add('vert');
      const v = Number(VALS[bkey(k.bind)]) || 0;
      const r = el('input', { type: 'range', min: 0, max: 100, value: v, disabled: EDIT });
      let t = 0;
      r.addEventListener('input', () => { val.textContent = r.value + '%'; clearTimeout(t); t = setTimeout(() => API.slide(k.id, Number(r.value)), 40); n.dataset.drag = '1'; });
      r.addEventListener('change', () => { API.slide(k.id, Number(r.value)); delete n.dataset.drag; });
      const val = el('span', { className: 'val', textContent: v + '%' });
      n.append(el('span', { className: 'tt', textContent: L.title || '' }), r, val);
    } else if (k.type === 'display') {
      n.append(el('span', { className: 'big', textContent: displayText(k) }));
      if (L.title) n.append(el('span', { className: 'tt', textContent: L.title }));
    } else {
      const ic = iconNode(L.icon || (k.type === 'folder' ? '📁' : k.type === 'pagenav' ? (k.nav === 'prev' ? '◀' : '▶') : ''));
      if (ic) n.append(ic);
      if (L.title) n.append(el('span', { className: 'tt', textContent: L.title }));
    }
    if (k.bind && k.bind.kind && !connected(k.bind)) { n.classList.add('off'); n.append(el('span', { className: 'na', textContent: isCf(k.bind) ? 'Cast Frost 未接続' : 'OBS 未接続' })); }
    if ((VALS.running || []).includes(k.id)) n.append(el('span', { className: 'badge', textContent: '⏳' }));
    if (k._pinned) n.append(el('span', { className: 'pin', textContent: '📌' }));
    if (EDIT && sel && sel.slot === slot) n.classList.add('sel');
    return n;
  }
  function render() {
    if (!D) return;
    document.body.dataset.theme = D.theme || 'dark';
    document.body.classList.toggle('editing', EDIT);
    const p = curPage(); cur = p.id;
    const { cols, rows } = dims(p);
    const g = $('#grid');
    g.style.gridTemplateColumns = `repeat(${cols},1fr)`; g.style.gridTemplateRows = `repeat(${rows},1fr)`;
    g.innerHTML = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.append(keyNode(p, `${r},${c}`));
    $('#pname').textContent = (p.folder ? '📁 ' : '') + (p.name || '');
    $('#back').hidden = !p.folder;
    const pi = D.pages.findIndex(x => x.id === p.id);
    $('#pager').hidden = p.folder || D.pages.length < 2;
    $('#pNum').textContent = pi >= 0 ? `${pi + 1} / ${D.pages.length}` : '';
    $('#dObs').className = 'dot' + (OBS.state === 'on' ? ' on' : OBS.state === 'err' ? ' err' : '');
    $('#dObs').title = 'OBS:' + (OBS.state === 'on' ? 'つながっています' : OBS.error || 'つながっていません');
    $('#dCf').className = 'dot' + (VALS['cf-connected'] ? ' on' : '');
    $('#dCf').title = 'Cast Frost Web:' + (VALS['cf-connected'] ? 'つながっています' : 'つながっていません(アプリを開くとつながります)');
    fitGrid();
    if (EDIT) renderEditor();
  }
  /** 編集中は、編集の前と同じボタンの大きさ・縦横比で並べる。入りきらない時だけ、同じ縦横比のまま縮める */
  function fitGrid() {
    const g = $('#grid'), st = $('#stage');
    if (!EDIT || !NORMAL) { g.style.flex = ''; g.style.width = ''; g.style.height = ''; g.style.margin = ''; return; }
    const pagerH = $('#pager').hidden ? 0 : 24;
    const gw = NORMAL.width - 12, gh = NORMAL.height - 28 - 12 - pagerH;
    const aw = st.clientWidth - 12, ah = st.clientHeight - 12 - pagerH;
    const k = Math.min(1, aw / gw, ah / gh);
    g.style.flex = 'none'; g.style.width = Math.floor(gw * k) + 'px'; g.style.height = Math.floor(gh * k) + 'px'; g.style.margin = '0 auto';
  }
  /** 値だけ変わった時(表示の部品・状態):編集の欄は作り直さない */
  function refresh() {
    if (!D) return;
    const p = curPage();
    document.querySelectorAll('#grid .key').forEach(n => {
      if (n.dataset.drag) return;
      const fresh = keyNode(p, n.dataset.slot);
      if (n.querySelector('input[type=range]') && document.activeElement === n.querySelector('input[type=range]')) return;
      if (n.outerHTML !== fresh.outerHTML) n.replaceWith(fresh);
    });
    $('#dObs').className = 'dot' + (OBS.state === 'on' ? ' on' : OBS.state === 'err' ? ' err' : '');
    $('#dCf').className = 'dot' + (VALS['cf-connected'] ? ' on' : '');
  }
  function toast(t) { const n = $('#toast'); n.textContent = t; n.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { n.hidden = true; }, 3500); }

  // ---------- 押す(短く・長押し・2回) ----------
  let downAt = 0, longT = 0, longFired = false, lastUp = { id: '', at: 0, t: 0 };
  const grid = $('#grid');
  grid.addEventListener('pointerdown', ev => {
    const n = ev.target.closest('.key'); if (!n || !n.dataset.id) return;
    if (EDIT) return;
    if (ev.target.closest('input')) return;
    const k = keyAt(curPage(), n.dataset.slot); if (!k || k.type === 'slider' || k.type === 'display' && !hasAct(k, 'press')) { if (k && k.type === 'display') n.classList.add('down'); }
    n.classList.add('down'); downAt = Date.now(); longFired = false;
    clearTimeout(longT);
    if (k && hasAct(k, 'long')) longT = setTimeout(() => { longFired = true; n.classList.remove('down'); fire(k, 'long'); }, Math.max(300, Number(k.longMs) || 600));
  });
  const up = ev => {
    clearTimeout(longT);
    document.querySelectorAll('.key.down').forEach(x => x.classList.remove('down'));
    if (EDIT) return;
    const n = ev.target.closest && ev.target.closest('.key'); if (!n || !n.dataset.id || ev.type !== 'pointerup') return;
    if (ev.target.closest('input')) return;
    if (longFired) return;
    const k = keyAt(curPage(), n.dataset.slot); if (!k || k.type === 'slider') return;
    if (hasAct(k, 'dbl')) {
      if (lastUp.id === k.id && Date.now() - lastUp.at < 300) { clearTimeout(lastUp.t); lastUp = { id: '', at: 0 }; fire(k, 'dbl'); return; }
      clearTimeout(lastUp.t);
      lastUp = { id: k.id, at: Date.now(), t: setTimeout(() => { lastUp = { id: '', at: 0 }; fire(k, 'press'); }, 300) };
      return;
    }
    fire(k, 'press');
  };
  grid.addEventListener('pointerup', up);
  grid.addEventListener('pointerleave', () => { clearTimeout(longT); document.querySelectorAll('.key.down').forEach(x => x.classList.remove('down')); });
  const hasAct = (k, kind) => !!(k.actions && k.actions[kind] && k.actions[kind].length);
  function fire(k, kind) {
    if (k.type === 'back') return back();
    if (k.type === 'folder') { openFolder(k.folder); if (hasAct(k, 'press')) API.press(k.id, 'press'); return; }
    if (k.type === 'pagenav') return pageStep(k.nav === 'prev' ? -1 : 1);
    if (k.type === 'display' && !hasAct(k, kind)) return;
    API.press(k.id, kind);
  }
  document.querySelectorAll('.rz').forEach(h => {
    h.addEventListener('pointerdown', ev => {
      if (EDIT) return; ev.preventDefault(); h.setPointerCapture(ev.pointerId);
      const sx = ev.screenX, sy = ev.screenY, edge = h.dataset.edge; let raf = 0, last = null;
      API.resize(edge, 0, 0, 'start');
      const mv = e => { last = [e.screenX - sx, e.screenY - sy]; if (!raf) raf = requestAnimationFrame(() => { raf = 0; API.resize(edge, last[0], last[1], 'move'); }); };
      const upH = e => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', upH); h.removeEventListener('pointercancel', upH); cancelAnimationFrame(raf); API.resize(edge, e.screenX - sx, e.screenY - sy, 'end'); };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', upH); h.addEventListener('pointercancel', upH);
    });
  });
  $('#back').onclick = back;
  $('#pPrev').onclick = () => pageStep(-1);
  $('#pNext').onclick = () => pageStep(1);
  $('#bEdit').onclick = () => API.edit(!EDIT);
  $('#bMin').onclick = () => API.min();
  $('#bClose').onclick = () => API.close();

  // ---------- 編集 ----------
  let saveT = 0;
  const commit = (rerender) => { clearTimeout(saveT); saveT = setTimeout(() => API.save(clone(D)), 300); if (rerender !== false) render(); };

  // マスを選ぶ・ドラッグで動かす
  grid.addEventListener('click', ev => {
    if (!EDIT) return;
    const n = ev.target.closest('.key'); if (!n) return;
    sel = { slot: n.dataset.slot }; render();
  });
  grid.addEventListener('dragstart', ev => { const n = ev.target.closest('.key'); if (!EDIT || !n || !n.dataset.id || n.dataset.id === '__back') return ev.preventDefault(); ev.dataTransfer.setData('text/slot', n.dataset.slot); });
  grid.addEventListener('dragover', ev => { if (!EDIT) return; const n = ev.target.closest('.key'); if (!n) return; ev.preventDefault(); document.querySelectorAll('.key.drop').forEach(x => x.classList.remove('drop')); n.classList.add('drop'); });
  grid.addEventListener('drop', ev => {
    if (!EDIT) return; ev.preventDefault();
    const n = ev.target.closest('.key'); document.querySelectorAll('.key.drop').forEach(x => x.classList.remove('drop'));
    const from = ev.dataTransfer.getData('text/slot'); if (!n || !from || from === n.dataset.slot) return;
    const to = n.dataset.slot, p = curPage();
    if (p.folder && to === '0,0') return toast('フォルダーの左上は「戻る」の場所です');
    const pinFrom = !p.folder && D.pinned[from] && !p.keys[from];
    if (pinFrom) { const a = D.pinned[from]; delete D.pinned[from]; if (D.pinned[to]) D.pinned[from] = D.pinned[to]; D.pinned[to] = a; }
    else { const a = p.keys[from], b = p.keys[to]; if (a) p.keys[to] = a; else delete p.keys[to]; if (b) p.keys[from] = b; else delete p.keys[from]; }
    sel = { slot: to }; commit();
  });
  function makeDraggable() { if (EDIT) document.querySelectorAll('#grid .key[data-id]').forEach(n => { n.draggable = true; }); }

  const KEY_TYPES = [['button', '🔘 ボタン(押すとマクロ)'], ['toggle', '🔀 トグルスイッチ(オン/オフ)'], ['slider', '🎚 スライドバー(音量など)'], ['display', '📊 表示(時計・経過時間など)'], ['folder', '📁 フォルダー'], ['pagenav', '◀▶ ページ送り']];
  const BINDS_TOGGLE = [['', '(つながない:押すたびにオン/オフ)'], ['obs-mute', 'OBS:音声がオン(ミュートしていない)'], ['obs-stream', 'OBS:配信中'], ['obs-record', 'OBS:録画中'], ['obs-replay', 'OBS:リプレイバッファ'], ['obs-vcam', 'OBS:仮想カメラ'], ['obs-studio', 'OBS:スタジオモード'], ['obs-scene', 'OBS:このシーンを出している'], ['obs-visible', 'OBS:ソースを表示している'], ['obs-filter', 'OBS:フィルターがオン'], ['cf-on', 'Cast Frost:⚡ 発動(出しっぱなし)を出している']];
  const DISPLAYS = [['clock', '🕐 時計'], ['date', '📅 日付'], ['obs-elapsed', '📡 配信の経過時間(OBS)'], ['rec-elapsed', '⏺ 録画の経過時間(OBS)'], ['cpu', '🧮 CPU 使用率(OBS)'], ['counter', '🔢 カウンター'], ['timer', '⏱ タイマー・ストップウォッチ']];
  const ACTS = [
    ['OBS', [['obs.scene', '🎬 シーンの切り替え'], ['obs.stream', '📡 配信'], ['obs.record', '⏺ 録画'], ['obs.mute', '🎤 音声のミュート'], ['obs.volume', '🔊 音声の音量'], ['obs.visible', '👁 ソースの表示'], ['obs.filter', '✨ フィルター'], ['obs.replay', '⏪ リプレイバッファ'], ['obs.vcam', '🎥 仮想カメラ'], ['obs.preview', '🎞 プレビューのシーン(スタジオモード)'], ['obs.transition', '🔁 スタジオモードの切り替え'], ['obs.shot', '📸 スクリーンショット']]],
    ['Cast Frost', [['cf.press', '⚡ 発動のボタンを押す'], ['cf.set', '⚡ 出しっぱなしを出す/消す'], ['cf.stop', '⏹ 演出・発動を全部止める'], ['cf.fx', '🎆 演出を出す(見本の名前・金額で)']]],
    ['Deck', [['wait', '⏱ 待つ'], ['seq', '⬇ 順番に(グループ)'], ['par', '⇉ 同時に(グループ)'], ['random', '🎲 ランダム(グループから1つ)'], ['deck.page', '📄 ページへ'], ['deck.folder', '📁 フォルダーを開く'], ['deck.back', '↩ 戻る'], ['deck.counter', '🔢 カウンター'], ['deck.timer', '⏱ タイマー']]],
  ];
  const ACT_LABEL = Object.fromEntries(ACTS.flatMap(g => g[1]));
  const LISTS = {};
  async function list(what, arg) {
    const k = what + '|' + (arg || '');
    if (LISTS[k] && Date.now() - LISTS[k].at < 15000) return LISTS[k].v;
    const r = await API.lists(what, arg);
    const v = Array.isArray(r) ? r : [];
    LISTS[k] = { at: Date.now(), v }; return v;
  }
  /** 一覧から選ぶ欄(OBS のシーンなど)。一覧が取れない時は文字で入れる */
  function pick(obj, field, what, arg, ph, onChange) {
    const box = el('span');
    const inp = el('input', { type: 'text', value: obj[field] || '', placeholder: ph || '', size: 14, oninput: () => { obj[field] = inp.value; commit(false); } });
    box.append(inp);
    list(what, arg).then(v => {
      if (!v.length) return;
      const s = el('select', { onchange: () => { obj[field] = s.value; commit(false); if (onChange) onChange(); } }, el('option', { value: '', textContent: '(選ぶ)' }));
      v.forEach(x => { const id = typeof x === 'string' ? x : x.id; const name = typeof x === 'string' ? x : `${x.icon || ''} ${x.name}${x.enabled ? '' : '(オフ)'}`; s.append(el('option', { value: id, textContent: name })); });
      if (obj[field] && !v.some(x => (typeof x === 'string' ? x : x.id) === obj[field])) s.append(el('option', { value: obj[field], textContent: '⚠ ' + obj[field] + '(見つかりません)' }));
      s.value = obj[field] || '';
      box.innerHTML = ''; box.append(s);
    });
    return box;
  }
  /** ⚡ 発動のボタンを選ぶ。見本など名前だけの時は、その名前で探す */
  function cfPick(a, what) {
    const b = pick(a, 'id', what || 'cf', '', what === 'cffx' ? '演出' : 'ボタン');
    if (a.id || !a.name) return b;
    return el('span', {}, el('span', { className: 'hint', textContent: `「${a.name}」(名前で探す)→ ` }), b);
  }
  const opSel = (a, opts, def) => { if (!a.op) a.op = def; const s = el('select', { onchange: () => { a.op = s.value; commit(false); } }); opts.forEach(([v, t]) => s.append(el('option', { value: v, textContent: t }))); s.value = a.op; return s; };
  const num = (a, f, min, max, step, unit) => el('label', {}, el('input', { type: 'number', min, max, step, value: a[f] != null ? a[f] : '', oninput: ev => { a[f] = Number(ev.target.value); commit(false); } }), unit || '');
  function actParams(a) {
    const S3 = [['toggle', '切り替え'], ['start', '始める'], ['stop', '止める']];
    switch (a.t) {
      case 'obs.scene': case 'obs.preview': return [pick(a, 'scene', 'scenes', '', 'シーン名')];
      case 'obs.stream': case 'obs.vcam': return [opSel(a, S3, 'toggle')];
      case 'obs.record': return [opSel(a, [...S3, ['pausetoggle', '一時停止を切り替え'], ['pause', '一時停止'], ['resume', '再開']], 'toggle')];
      case 'obs.replay': return [opSel(a, [['save', '今のを保存'], ...S3], 'save')];
      case 'obs.mute': return [pick(a, 'input', 'inputs', '', '音声ソース名'), opSel(a, [['toggle', '切り替え'], ['mute', 'ミュートする'], ['unmute', 'ミュートをやめる']], 'toggle')];
      case 'obs.volume': return [pick(a, 'input', 'inputs', '', '音声ソース名'), num(a, 'pct', 0, 100, 1, '%')];
      case 'obs.visible': return [pick(a, 'scene', 'scenes', '', 'シーン名', render), a.scene ? pick(a, 'source', 'items', a.scene, 'ソース名') : el('span', { className: 'hint', textContent: '(シーンを選ぶとソースが出ます)' }), opSel(a, [['toggle', '切り替え'], ['show', '出す'], ['hide', '隠す']], 'toggle')];
      case 'obs.filter': return [pick(a, 'source', 'sources', '', 'ソース名', render), a.source ? pick(a, 'filter', 'filters', a.source, 'フィルター名') : el('span', { className: 'hint', textContent: '(ソースを選ぶとフィルターが出ます)' }), opSel(a, [['toggle', '切り替え'], ['on', 'オン'], ['off', 'オフ']], 'toggle'), el('span', { className: 'hint', textContent: '戻すまで' }), num(a, 'secs', 0, 3600, 0.5, '秒(0=戻さない)')];
      case 'obs.shot': return [el('span', { className: 'hint', textContent: '今の配信画面を「ピクチャ\\Cast Frost Deck」に保存' })];
      case 'cf.fx': return [cfPick(a, 'cffx')];
      case 'cf.press': return [cfPick(a)];
      case 'cf.set': return [cfPick(a), opSel(a, [['on', '出す'], ['off', '消す']], 'on')];
      case 'wait': return [num(a, 's', 0, 3600, 0.1, '秒')];
      case 'deck.page': { const s = el('select', { onchange: () => { a.to = s.value; commit(false); } }, el('option', { value: 'next', textContent: '次のページ' }), el('option', { value: 'prev', textContent: '前のページ' }), ...D.pages.map(p => el('option', { value: p.id, textContent: '📄 ' + p.name }))); s.value = a.to || 'next'; if (!a.to) a.to = 'next'; return [s]; }
      case 'deck.folder': { const s = el('select', { onchange: () => { a.id = s.value; commit(false); } }, el('option', { value: '', textContent: '(選ぶ)' }), ...D.folders.map(p => el('option', { value: p.id, textContent: '📁 ' + p.name }))); s.value = a.id || ''; return [s]; }
      case 'deck.counter': return [el('input', { type: 'text', value: a.key || '', placeholder: 'カウンターの名前', size: 10, oninput: ev => { a.key = ev.target.value; commit(false); } }), opSel(a, [['inc', '+1'], ['dec', '-1'], ['reset', '0 に戻す']], 'inc')];
      case 'deck.timer': return [el('input', { type: 'text', value: a.key || '', placeholder: 'タイマーの名前', size: 10, oninput: ev => { a.key = ev.target.value; commit(false); } }), opSel(a, [['toggle', '始める/止める'], ['start', '始める'], ['stop', '止める'], ['reset', '0 に戻す']], 'toggle')];
      default: return [];
    }
  }
  const newAct = t => (['seq', 'par', 'random'].includes(t) ? { t, items: [] } : { t });
  function actList(arr) {
    const box = el('div', { className: 'alist' });
    if (!arr.length) box.append(el('div', { className: 'empty-note', textContent: '下の「やること」を押すか、ここへドラッグして足します' }));
    arr.forEach((a, i) => {
      const grp = ['seq', 'par', 'random'].includes(a.t);
      const row = el('div', { className: 'act' + (grp ? ' group' : '') });
      row.append(el('div', { className: 'ah' }, el('span', { className: 'an', textContent: ACT_LABEL[a.t] || a.t }), ...actParams(a),
        el('span', { className: 'grow' }),
        el('button', { type: 'button', className: 'btn sm', textContent: '↑', disabled: i === 0, onclick: () => { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); commit(); } }),
        el('button', { type: 'button', className: 'btn sm', textContent: '↓', disabled: i === arr.length - 1, onclick: () => { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); commit(); } }),
        el('button', { type: 'button', className: 'btn sm', textContent: '⧉', title: '複製', onclick: () => { arr.splice(i + 1, 0, clone(a)); commit(); } }),
        el('button', { type: 'button', className: 'btn sm ng', textContent: '🗑', onclick: () => { arr.splice(i, 1); commit(); } })));
      if (grp) { if (!a.items) a.items = []; row.append(el('div', { className: 'grp' }, actList(a.items))); }
      box.append(row);
    });
    box.addEventListener('dragover', ev => { if (ev.dataTransfer.types.includes('text/act')) { ev.preventDefault(); ev.stopPropagation(); box.classList.add('dragover'); } });
    box.addEventListener('dragleave', () => box.classList.remove('dragover'));
    box.addEventListener('drop', ev => { const t = ev.dataTransfer.getData('text/act'); box.classList.remove('dragover'); if (!t) return; ev.preventDefault(); ev.stopPropagation(); arr.push(newAct(t)); commit(); });
    box._arr = arr;
    return box;
  }
  function palette(target) {
    const box = el('div');
    ACTS.forEach(([g, items]) => {
      const p = el('div', { className: 'palette' }, el('div', { className: 'pg', textContent: g }));
      items.forEach(([t, name]) => {
        const it = el('span', { className: 'pi', textContent: name, draggable: true, title: '押すと最後に足します。上の一覧(グループの中も)へドラッグもできます', onclick: () => { target.push(newAct(t)); commit(); } });
        it.addEventListener('dragstart', ev => ev.dataTransfer.setData('text/act', t));
        p.append(it);
      });
      box.append(p);
    });
    return box;
  }
  function field(label, node) { return el('label', {}, label, node); }
  function textIn(o, f, ph, size) { return el('input', { type: 'text', value: o[f] || '', placeholder: ph || '', size: size || 12, oninput: ev => { o[f] = ev.target.value; commit(false); refreshSoon(); } }); }
  let rs = 0; const refreshSoon = () => { clearTimeout(rs); rs = setTimeout(refresh, 150); };
  function colorIn(o, f) {
    const c = el('input', { type: 'color', value: o[f] || '#1c2547', oninput: ev => { o[f] = ev.target.value; commit(false); refreshSoon(); } });
    return el('span', {}, c, el('button', { type: 'button', className: 'btn sm', textContent: 'なし', onclick: () => { delete o[f]; commit(); } }));
  }
  function iconIn(o, f) {
    return el('span', { className: 'row' }, el('input', { type: 'text', value: /^data:/.test(o[f] || '') ? '' : (o[f] || ''), placeholder: '絵文字', size: 5, oninput: ev => { o[f] = ev.target.value; commit(false); refreshSoon(); } }),
      el('button', { type: 'button', className: 'btn sm', textContent: '🖼 画像', onclick: async () => { const r = await API.image(); if (!r) return; if (r.error) return toast(r.error); o[f] = r.url; commit(); } }),
      /^data:/.test(o[f] || '') ? el('img', { src: o[f], style: { width: '26px', height: '26px', objectFit: 'contain' } }) : null,
      o[f] ? el('button', { type: 'button', className: 'btn sm', textContent: 'なし', onclick: () => { delete o[f]; commit(); } }) : null);
  }
  function bindForm(k, kinds) {
    if (!k.bind) k.bind = { kind: '' };
    const b = k.bind;
    const s = el('select', { onchange: () => { k.bind = { kind: s.value }; commit(); } });
    kinds.forEach(([v, t]) => s.append(el('option', { value: v, textContent: t })));
    s.value = b.kind || '';
    const out = [field('つなぐ相手 ', s)];
    if (b.kind === 'obs-mute' || b.kind === 'obs-volume') out.push(field('音声ソース ', pick(b, 'input', 'inputs', '', '音声ソース名', () => commit())));
    if (b.kind === 'obs-scene') out.push(field('シーン ', pick(b, 'scene', 'scenes', '', 'シーン名', () => commit())));
    if (b.kind === 'obs-visible') { out.push(field('シーン ', pick(b, 'scene', 'scenes', '', 'シーン名', () => commit()))); if (b.scene) out.push(field('ソース ', pick(b, 'source', 'items', b.scene, 'ソース名', () => commit()))); }
    if (b.kind === 'obs-filter') { out.push(field('ソース ', pick(b, 'source', 'sources', '', 'ソース名', () => commit()))); if (b.source) out.push(field('フィルター ', pick(b, 'filter', 'filters', b.source, 'フィルター名', () => commit()))); }
    if (b.kind === 'cf-on') out.push(field('ボタン ', pick(b, 'id', 'cf', '', 'ボタン', () => commit())));
    return el('div', { className: 'row' }, ...out);
  }

  function renderEditor() {
    const E0 = $('#editor'); E0.hidden = false;
    const old = E0.querySelector('.escroll'), top0 = old ? old.scrollTop : 0, selKey = sel ? (cur + '|' + sel.slot) : '';
    E0.innerHTML = '';
    const E = el('div', { className: 'escroll' });
    const foot = el('div', { className: 'efoot' },
      el('button', { type: 'button', className: 'btn pri', textContent: '✓ 保存して編集を終わる', onclick: () => { API.save(clone(D)); API.edit(false); } }),
      el('span', { className: 'hint', textContent: '変えたところは、そのつど自動で保存しています' }));
    E0.append(E, foot);
    const done = () => { if (selKey && selKey !== renderEditor.lastSel) { const k = E.querySelector('.ksec'); if (k) { E.scrollTop = top0; k.scrollIntoView({ block: 'start', behavior: 'smooth' }); } } else E.scrollTop = top0; renderEditor.lastSel = selKey; };
    makeDraggable();
    const p = curPage();
    // ---- 全体・ページ ----
    const psel = el('select', { onchange: () => { if (psel.value === '__newp') { const np = { id: uid(), name: 'ページ ' + (D.pages.length + 1), cols: 0, rows: 0, keys: {} }; D.pages.push(np); cur = np.id; } else if (psel.value === '__newf') { const nf = { id: uid(), name: 'フォルダー ' + (D.folders.length + 1), folder: true, cols: 0, rows: 0, keys: {} }; D.folders.push(nf); cur = nf.id; } else cur = psel.value; stack = []; sel = null; commit(); } },
      el('optgroup', { label: 'ページ' }, ...D.pages.map(x => el('option', { value: x.id, textContent: '📄 ' + x.name }))),
      el('optgroup', { label: 'フォルダー' }, ...D.folders.map(x => el('option', { value: x.id, textContent: '📁 ' + x.name }))),
      el('option', { value: '__newp', textContent: '＋ 新しいページ' }), el('option', { value: '__newf', textContent: '＋ 新しいフォルダー' }));
    psel.value = p.id;
    const isPage = !p.folder, idx = isPage ? D.pages.indexOf(p) : D.folders.indexOf(p);
    E.append(el('div', { className: 'ebar' },
      el('b', { textContent: '✏ 編集中' }), psel,
      el('input', { type: 'text', value: p.name, size: 10, title: '名前', oninput: ev => { p.name = ev.target.value; commit(false); $('#pname').textContent = (p.folder ? '📁 ' : '') + p.name; } }),
      isPage ? el('button', { type: 'button', className: 'btn sm', textContent: '←', title: 'ページの順番を前へ', disabled: idx === 0, onclick: () => { D.pages.splice(idx - 1, 0, D.pages.splice(idx, 1)[0]); commit(); } }) : null,
      isPage ? el('button', { type: 'button', className: 'btn sm', textContent: '→', title: 'ページの順番を後ろへ', disabled: idx === D.pages.length - 1, onclick: () => { D.pages.splice(idx + 1, 0, D.pages.splice(idx, 1)[0]); commit(); } }) : null,
      el('button', { type: 'button', className: 'btn sm', textContent: '⧉', title: '複製', onclick: () => { const c = clone(p); c.id = uid(); c.name += 'のコピー'; Object.values(c.keys).forEach(k => { k.id = uid(); }); (isPage ? D.pages : D.folders).splice(idx + 1, 0, c); cur = c.id; commit(); } }),
      el('button', { type: 'button', className: 'btn sm ng', textContent: '🗑', title: '消す', onclick: () => { if (isPage && D.pages.length < 2) return toast('ページは1枚は要ります'); if (!confirm(`「${p.name}」を消しますか?`)) return; (isPage ? D.pages : D.folders).splice(idx, 1); cur = D.pages[0].id; stack = []; sel = null; commit(); } }),
      el('span', { className: 'grow' })));
    const dd = dims(p);
    E.append(el('div', { className: 'row' },
      field('このページの列×行 ', el('span', {}, el('input', { type: 'number', min: 1, max: 12, value: p.cols || '', placeholder: String(D.cols), oninput: ev => { p.cols = Number(ev.target.value) || 0; commit(); } }), '×', el('input', { type: 'number', min: 1, max: 8, value: p.rows || '', placeholder: String(D.rows), oninput: ev => { p.rows = Number(ev.target.value) || 0; commit(); } }))),
      el('span', { className: 'hint', textContent: `空なら全体の ${D.cols}×${D.rows}(今 ${dd.cols}×${dd.rows})` })));
    E.append(globalForm());
    const K = el('div', { className: 'ksec' }); E.append(K);

    // ---- 部品 ----
    if (!sel) {
      K.append(el('h3', { textContent: '🔘 部品の設定' }), el('p', { className: 'hint', textContent: '左のマスを押すと、ここにその部品の設定が出ます。部品はドラッグで動かせます。' }));
      done();
      return;
    }
    const slot = sel.slot;
    if (p.folder && slot === '0,0') { K.append(el('p', { className: 'hint', textContent: 'フォルダーの左上は「↩ 戻る」の場所です(変えられません)。' })); done(); return; }
    const pinned = !p.folder && !!D.pinned[slot];
    let k = pinned ? D.pinned[slot] : p.keys[slot];
    if (!k) {
      K.append(el('h3', { textContent: `マス ${slot.split(',').map(n => Number(n) + 1).join('行')}列 :空き` }));
      K.append(el('div', { className: 'row' }, ...KEY_TYPES.map(([t, name]) => el('button', { type: 'button', className: 'btn', textContent: name, onclick: () => {
        const nk = { id: uid(), type: t, title: '', icon: '', actions: {} };
        if (t === 'display') nk.display = { kind: 'clock' };
        if (t === 'slider') { nk.bind = { kind: 'obs-volume' }; nk.title = '音量'; }
        if (t === 'toggle') nk.states = { on: { color: '#16a34a' }, off: { color: '#dc2626' } };
        if (t === 'folder') { const nf = { id: uid(), name: 'フォルダー ' + (D.folders.length + 1), folder: true, cols: 0, rows: 0, keys: {} }; D.folders.push(nf); nk.folder = nf.id; nk.title = nf.name; }
        if (t === 'pagenav') nk.nav = 'next';
        p.keys[slot] = nk; evTab = t === 'toggle' ? 'on' : 'press'; commit();
      } }))));
      done();
      return;
    }
    K.append(el('h3', { textContent: (KEY_TYPES.find(x => x[0] === k.type) || ['', k.type])[1] }));
    K.append(el('div', { className: 'row' },
      field('名前 ', textIn(k, 'title', '', 10)), field('アイコン ', iconIn(k, 'icon')), field('色 ', colorIn(k, 'color'))));
    if (!p.folder) K.append(el('div', { className: 'row' }, el('label', {}, el('input', { type: 'checkbox', checked: pinned, onchange: ev => { if (ev.target.checked) { if (D.pinned[slot]) return toast('このマスにはもう「どのページにも出す」部品があります'); D.pinned[slot] = k; delete p.keys[slot]; } else { delete D.pinned[slot]; p.keys[slot] = k; } commit(); } }), '📌 どのページにも出す(同じ場所)')));
    if (k.type === 'toggle') {
      K.append(bindForm(k, BINDS_TOGGLE));
      if (!k.states) k.states = { on: {}, off: {} };
      ['on', 'off'].forEach(s => { const o = k.states[s] || (k.states[s] = {}); K.append(el('div', { className: 'row' }, el('b', { textContent: s === 'on' ? '🟢 オンの時' : '⚪ オフの時' }), field('名前 ', textIn(o, 'title', '(同じ)', 8)), field('アイコン ', iconIn(o, 'icon')), field('色 ', colorIn(o, 'color')))); });
      K.append(el('p', { className: 'hint', textContent: '状態は「つなぐ相手」の今の状態に合わせます。マクロや OBS の画面など、ほかのやり方で変えても、同じ相手につないだ部品は全部いっしょに変わります。押すと相手をひっくり返し、そのあと下のマクロ(オンにした時/オフにした時)を動かします。' }));
    }
    if (k.type === 'slider') {
      K.append(bindForm(k, [['obs-volume', 'OBS:音声ソースの音量']]));
      K.append(el('div', { className: 'row' }, field('向き ', (() => { const s = el('select', { onchange: () => { k.orient = s.value; commit(); } }, el('option', { value: 'h', textContent: '横' }), el('option', { value: 'v', textContent: '縦' })); s.value = k.orient || 'h'; return s; })())));
      K.append(el('p', { className: 'hint', textContent: 'Windows の音量・アプリごとの音量・Cast Frost の読み上げ・効果音は、次の段階で足します。' }));
    }
    if (k.type === 'display') {
      if (!k.display) k.display = { kind: 'clock' };
      const s = el('select', { onchange: () => { k.display.kind = s.value; commit(); } }); DISPLAYS.forEach(([v, t]) => s.append(el('option', { value: v, textContent: t }))); s.value = k.display.kind;
      K.append(el('div', { className: 'row' }, field('出すもの ', s), ['counter', 'timer'].includes(k.display.kind) ? field('名前 ', textIn(k.display, 'name', 'マクロの「カウンター」「タイマー」と同じ名前', 14)) : null));
    }
    if (k.type === 'folder') {
      const s = el('select', { onchange: () => { k.folder = s.value; commit(); } }, ...D.folders.map(f => el('option', { value: f.id, textContent: '📁 ' + f.name }))); s.value = k.folder || '';
      K.append(el('div', { className: 'row' }, field('開くフォルダー ', s), el('button', { type: 'button', className: 'btn sm', textContent: '開いて中を編集', onclick: () => openFolder(k.folder) })));
    }
    if (k.type === 'pagenav') {
      const s = el('select', { onchange: () => { k.nav = s.value; commit(); } }, el('option', { value: 'prev', textContent: '◀ 前のページ' }), el('option', { value: 'next', textContent: '▶ 次のページ' })); s.value = k.nav || 'next';
      K.append(el('div', { className: 'row' }, field('行き先 ', s)));
    }
    // ---- マクロ ----
    if (k.type !== 'slider' && k.type !== 'pagenav') {
      const tabs = k.type === 'toggle' ? [['on', '🟢 オンにした時'], ['off', '⚪ オフにした時']] : [['press', '👆 短く押す'], ['long', '✋ 長押し'], ['dbl', '✌ 2回押す']];
      if (!tabs.some(t => t[0] === evTab)) evTab = tabs[0][0];
      K.append(el('div', { className: 'tabs' }, ...tabs.map(([v, t]) => el('button', { type: 'button', className: 'btn' + (evTab === v ? ' on' : ''), textContent: t + ((k.actions[v] || []).length ? ` (${k.actions[v].length})` : ''), onclick: () => { evTab = v; render(); } }))));
      if (!k.actions[evTab]) k.actions[evTab] = [];
      const arr = k.actions[evTab];
      K.append(actList(arr));
      if (evTab === 'long') K.append(el('div', { className: 'row' }, field('長押しの長さ ', num(k, 'longMs', 300, 3000, 50, 'ミリ秒(初期値 600)'))));
      K.append(el('h4', { textContent: 'やること' }), palette(arr));
      const busy = el('select', { onchange: () => { k.onBusy = busy.value; commit(false); } }, el('option', { value: 'ignore', textContent: '何もしない' }), el('option', { value: 'restart', textContent: '最初からやり直す' }), el('option', { value: 'stop', textContent: '止める' })); busy.value = k.onBusy || 'ignore';
      const err = el('select', { onchange: () => { k.onError = err.value; commit(false); } }, el('option', { value: 'continue', textContent: '残りを続ける' }), el('option', { value: 'stop', textContent: '残りを止める' })); err.value = k.onError || 'continue';
      K.append(el('div', { className: 'row' }, field('動いている時にもう一度押したら ', busy), field('失敗した時 ', err)));
    }
    K.append(el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn', textContent: '⧉ 部品を複製(空いたマスへ)', onclick: () => { const { cols, rows } = dims(p); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const s = `${r},${c}`; if (!keyAt(p, s)) { const nk = clone(k); nk.id = uid(); p.keys[s] = nk; sel = { slot: s }; return commit(); } } toast('空いたマスがありません'); } }),
      el('button', { type: 'button', className: 'btn ng', textContent: '🗑 部品を消す', onclick: () => { if (pinned) delete D.pinned[slot]; else delete p.keys[slot]; commit(); } })));
    done();
  }
  function globalForm() {
    const box = el('div');
    box.append(el('h3', { textContent: '⚙ 全体の設定' }));
    box.append(el('div', { className: 'row' },
      field('列×行(初期値) ', el('span', {}, el('input', { type: 'number', min: 1, max: 12, value: D.cols, oninput: ev => { D.cols = Math.max(1, Math.min(12, Number(ev.target.value) || 5)); commit(); } }), '×', el('input', { type: 'number', min: 1, max: 8, value: D.rows, oninput: ev => { D.rows = Math.max(1, Math.min(8, Number(ev.target.value) || 3)); commit(); } }))),
      el('label', {}, el('input', { type: 'checkbox', checked: D.onTop !== false, onchange: ev => { D.onTop = ev.target.checked; commit(false); } }), '📌 常に手前に出す'),
      field('見た目 ', (() => { const s = el('select', { onchange: () => { D.theme = s.value; commit(); } }, el('option', { value: 'dark', textContent: 'ダーク' }), el('option', { value: 'light', textContent: 'ライト' }), el('option', { value: 'pop', textContent: 'ポップ' })); s.value = D.theme || 'dark'; return s; })())));
    box.append(el('p', { className: 'hint', textContent: '窓の大きさは、編集を終えたあとに窓の端をドラッグして変えます(ボタンの大きさは窓に合わせて決まります)。' }));
    const o = D.obs || (D.obs = { useCast: true });
    box.append(el('h4', { textContent: 'OBS の接続先' }));
    box.append(el('div', { className: 'row' },
      el('label', {}, el('input', { type: 'checkbox', checked: o.useCast !== false, onchange: ev => { o.useCast = ev.target.checked; commit(); } }), 'Cast Frost Web と同じ(おすすめ)'),
      o.useCast === false ? field('アドレス ', textIn(o, 'host', '127.0.0.1', 12)) : null,
      o.useCast === false ? field('ポート ', num(o, 'port', 1, 65535, 1, '')) : null,
      o.useCast === false ? field('パスワード ', el('input', { type: 'password', value: o.pw || '', size: 12, oninput: ev => { o.pw = ev.target.value; commit(false); } })) : null,
      el('span', { className: 'hint', textContent: 'OBS:' + (OBS.state === 'on' ? '🟢 つながっています' : '⚪ ' + (OBS.error || 'つながっていません')) })));
    box.append(el('h4', { textContent: '保存' }));
    box.append(el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn', textContent: '💾 書き出す', onclick: async () => { if (await API.exportDeck()) toast('書き出しました(OBS のパスワードは入れていません)'); } }),
      el('button', { type: 'button', className: 'btn', textContent: '📂 読み込む', onclick: async () => {
        const r = await API.importDeck(); if (!r) return; if (r.error) return toast(r.error);
        const add = confirm('今の Deck にページを足しますか?\n[OK] ページを足す / [キャンセル] 全部入れ替える');
        if (add) { const n = r.deck; (n.pages || []).forEach(x => D.pages.push(x)); (n.folders || []).forEach(x => D.folders.push(x)); }
        else { const keepObs = D.obs; D = r.deck; D.obs = Object.assign({}, D.obs || {}, { pw: keepObs.pw }); cur = null; }
        sel = null; commit(); toast('読み込みました');
      } })));
    return box;
  }

  // ---------- 受け取り ----------
  API.on('vals', v => { VALS = v; refresh(); });
  API.on('obs', o => { OBS = o; refresh(); });
  API.on('cf', c => { CF = c; Object.keys(LISTS).filter(k => k.startsWith('cf|')).forEach(k => delete LISTS[k]); });
  API.on('deck', d => { if (!EDIT) { D = d; render(); } });
  API.on('edit', e => { const on = e && typeof e === 'object' ? e.on : e; EDIT = !!on; NORMAL = on && e && e.normal ? e.normal : null; sel = null; if (!EDIT) $('#editor').hidden = true; render(); });
  window.addEventListener('resize', () => fitGrid());
  API.on('nav', a => { if (a.t === 'deck.page') { if (a.to === 'next') pageStep(1); else if (a.to === 'prev') pageStep(-1); else goPage(a.to); } else if (a.t === 'deck.folder') openFolder(a.id); else if (a.t === 'deck.back') back(); });
  API.on('fail', f => { const n = document.querySelector(`.key[data-id="${f.id}"]`); if (n) { n.classList.remove('fail'); void n.offsetWidth; n.classList.add('fail'); } toast('⚠ ' + f.message); });
  API.get().then(s => { D = s.deck; VALS = s.vals; OBS = s.obs; CF = s.cf; EDIT = !!s.editing; NORMAL = s.normal || null; cur = D.pages[0].id; render(); });
  window.__deck = { get D() { return D; }, render };
})();
