/* 🎛 Deck の中身(Electron に頼らない部分):保存の形・状態の連動・マクロを動かす
 * 状態は部品が自分で覚えるのではなく、「つないだ相手」(OBS・Cast Frost)の今の値を聞いて出す(仕様 §4)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { Obs } = require('./obs');

const V = 1;
/** 見本の版。保存ファイルの sampleV がこれより古い時は、見本で上書きする(v0.5.2:まだ誰も使っていないので、v0.5.0 の古い見本を新しい見本に入れ替える。ユーザーの指示 2026-12-24) */
const SAMPLE_V = 3;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 保存の形 ----------
/** 見本のページ(デモ):いろいろな部品・やることを並べておく。要らなければ消してもらう */
function samplePages() {
  const k = (o) => Object.assign({ id: uid(), title: '', icon: '', color: '', actions: {} }, o);
  const red = '#dc2626', green = '#16a34a', dark = '#0f172a', gray = '#334155';
  const main = { id: uid(), name: 'メイン', cols: 0, rows: 0, keys: {} };
  const tools = { id: uid(), name: 'ツール', cols: 0, rows: 0, keys: {} };
  const se = { id: uid(), name: 'リアクション', folder: true, cols: 0, rows: 0, keys: {} };
  const cf = name => ({ t: 'cf.press', name });
  const fx = name => ({ t: 'cf.fx', name });
  // Cast Frost Web に最初からある ⚡ 発動・🎆 演出の名前(名前を変えた・消した時は見つからないと出るだけ。見本なので気にしない:ユーザー 2026-12-24)
  const AWAY = '🌙 ただいま離席中です';
  // ---- メイン ----
  main.keys['0,0'] = k({ type: 'toggle', title: '配信', icon: '📡', bind: { kind: 'obs-stream' }, states: { on: { title: '配信中', color: red }, off: { title: '配信', color: gray } } });
  main.keys['0,1'] = k({ type: 'toggle', title: '録画', icon: '⏺', bind: { kind: 'obs-record' }, states: { on: { title: '録画中', color: red }, off: { title: '録画', color: gray } } });
  main.keys['0,2'] = k({ type: 'toggle', title: 'マイク', icon: '🎤', bind: { kind: 'obs-mute', input: 'マイク' }, states: { on: { title: 'マイク', color: green }, off: { title: 'ミュート中', icon: '🔇', color: red } } });
  main.keys['0,3'] = k({ type: 'slider', title: 'デスクトップ音声', bind: { kind: 'obs-volume', input: 'デスクトップ音声' }, orient: 'h' });
  main.keys['0,4'] = k({ type: 'display', title: '', display: { kind: 'clock' }, color: dark });
  main.keys['1,0'] = k({ type: 'button', title: '離席', icon: '🌙', color: '#4338ca', onBusy: 'ignore', actions: { press: [{ t: 'obs.mute', input: 'マイク', op: 'mute' }, { t: 'wait', s: 0.3 }, { t: 'cf.set', name: AWAY, op: 'on' }] } });
  main.keys['1,1'] = k({ type: 'button', title: 'ただいま', icon: '☀', color: '#b45309', actions: { press: [{ t: 'cf.set', name: AWAY, op: 'off' }, { t: 'obs.mute', input: 'マイク', op: 'unmute' }, fx('拍手(ボタン用)')] } });
  main.keys['1,2'] = k({ type: 'folder', title: 'リアクション', icon: '⚡', folder: se.id });
  main.keys['1,3'] = k({ type: 'button', title: 'ランダム', icon: '🎲', color: '#7c3aed', actions: { press: [{ t: 'random', items: [cf('草'), cf('拍手'), cf('ビックリ!')] }] } });
  main.keys['1,4'] = k({ type: 'display', title: '配信', display: { kind: 'obs-elapsed' }, color: dark });
  main.keys['2,0'] = k({ type: 'button', title: '全部止める', icon: '⏹', color: '#475569', actions: { press: [{ t: 'cf.stop' }] } });
  main.keys['2,1'] = k({ type: 'button', title: '名場面を保存', icon: '⏪', actions: { press: [{ t: 'obs.replay', op: 'save' }] } });
  main.keys['2,2'] = k({ type: 'button', title: 'スクショ', icon: '📸', actions: { press: [{ t: 'obs.shot' }] } });
  main.keys['2,3'] = k({ type: 'display', title: 'CPU', display: { kind: 'cpu' }, color: dark });
  // ---- リアクション(フォルダー:Cast Frost の ⚡ 発動。左上は ↩ 戻る) ----
  // 1 行目:⚡ 発動(押すたびに1回)
  [['0,1', '草', '🌱'], ['0,2', '拍手', '👏'], ['0,3', 'ブーイング', '👎'], ['0,4', 'ビックリ!', '😲']].forEach(([slot, name, icon]) => { se.keys[slot] = k({ type: 'button', title: name, icon, actions: { press: [cf(name)] } }); });
  // 2 行目:⚡ 発動(出しっぱなし。状態をトグルで見せる)
  se.keys['1,0'] = k({ type: 'toggle', title: '離席中', icon: '🌙', bind: { kind: 'cf-on', name: AWAY }, states: { on: { color: '#0d9488', title: '離席中' }, off: { color: '#334155' } } });
  se.keys['1,1'] = k({ type: 'button', title: 'ランダム', icon: '🎲', color: '#7c3aed', actions: { press: [{ t: 'random', items: [cf('草'), cf('拍手'), cf('ブーイング'), cf('ビックリ!')] }] } });
  // 3 行目:🎆 演出(見本の名前・金額で出す。テストと同じ)
  [['2,0', 'フォローありがとう', '💜', 'フォロー'], ['2,1', 'レイド歓迎', '🎉', 'レイド'], ['2,2', 'どね・スパチャ・ビッツ お礼', '💸', 'お礼'], ['2,3', 'ハイプトレイン', '🚂', 'ハイプ'], ['2,4', 'チャンネルポイント', '🎁', 'ポイント']].forEach(([slot, name, icon, title]) => { se.keys[slot] = k({ type: 'button', title, icon, color: '#1e3a8a', actions: { press: [fx(name)] } }); });
  se.keys['1,4'] = k({ type: 'button', title: '全部止める', icon: '⏹', color: '#475569', actions: { press: [{ t: 'cf.stop' }] } });
  // ---- ツール ----
  tools.keys['0,0'] = k({ type: 'display', title: 'カウンター', display: { kind: 'counter', name: 'デス' }, color: dark, actions: { press: [{ t: 'deck.counter', key: 'デス', op: 'inc' }], long: [{ t: 'deck.counter', key: 'デス', op: 'reset' }] } });
  tools.keys['0,1'] = k({ type: 'button', title: '+1', icon: '➕', actions: { press: [{ t: 'deck.counter', key: 'デス', op: 'inc' }] } });
  tools.keys['0,2'] = k({ type: 'button', title: '-1', icon: '➖', actions: { press: [{ t: 'deck.counter', key: 'デス', op: 'dec' }] } });
  tools.keys['0,3'] = k({ type: 'display', title: 'タイマー', display: { kind: 'timer', name: 'タイマー' }, color: dark, actions: { press: [{ t: 'deck.timer', key: 'タイマー', op: 'toggle' }], dbl: [{ t: 'deck.timer', key: 'タイマー', op: 'reset' }] } });
  tools.keys['0,4'] = k({ type: 'display', title: '録画', display: { kind: 'rec-elapsed' }, color: dark });
  tools.keys['1,0'] = k({ type: 'toggle', title: '仮想カメラ', icon: '📷', bind: { kind: 'obs-vcam' }, states: { on: { color: green }, off: { color: gray } } });
  tools.keys['1,1'] = k({ type: 'toggle', title: 'リプレイ', icon: '⏪', bind: { kind: 'obs-replay' }, states: { on: { title: 'リプレイ中', color: green }, off: { color: gray } } });
  tools.keys['1,2'] = k({ type: 'toggle', title: 'スタジオ', icon: '🎞', bind: { kind: 'obs-studio' }, states: { on: { color: green }, off: { color: gray } } });
  tools.keys['1,3'] = k({ type: 'button', title: '録画を一時停止', icon: '⏸', actions: { press: [{ t: 'obs.record', op: 'pausetoggle' }] } });
  tools.keys['1,4'] = k({ type: 'display', title: '日付', display: { kind: 'date' }, color: dark });
  tools.keys['2,0'] = k({ type: 'pagenav', nav: 'prev', title: '前のページ' });
  return { pages: [main, tools], folders: [se], pinned: { '2,4': k({ type: 'pagenav', nav: 'next', title: '次のページ' }) } };
}
function sampleDeck() {
  const p = samplePages();
  return { v: V, sampleV: SAMPLE_V, cols: 5, rows: 3, onTop: true, theme: 'dark', obs: { useCast: true, host: '127.0.0.1', port: 4455, pw: '' }, pages: p.pages, folders: p.folders, pinned: p.pinned, local: {}, counters: {} };
}
function normalize(d) {
  const s = sampleDeck();
  if (!d || typeof d !== 'object' || !Array.isArray(d.pages) || !d.pages.length) return s;
  d.v = V;
  d.cols = clamp(Number(d.cols) || 5, 1, 12); d.rows = clamp(Number(d.rows) || 3, 1, 8);
  if (!Array.isArray(d.folders)) d.folders = [];
  if (!d.pinned || typeof d.pinned !== 'object') d.pinned = {};
  if (!d.local || typeof d.local !== 'object') d.local = {};
  if (!d.counters || typeof d.counters !== 'object') d.counters = {};
  if (!d.obs || typeof d.obs !== 'object') d.obs = s.obs;
  [...d.pages, ...d.folders].forEach(p => {
    if (!p.id) p.id = uid();
    if (!p.keys || typeof p.keys !== 'object') p.keys = {};
    p.cols = p.cols ? clamp(Number(p.cols) || d.cols, 1, 12) : 0; p.rows = p.rows ? clamp(Number(p.rows) || d.rows, 1, 8) : 0;
    Object.values(p.keys).forEach(k => { if (!k.id) k.id = uid(); if (!k.actions) k.actions = {}; });
  });
  Object.values(d.pinned).forEach(k => { if (!k.id) k.id = uid(); if (!k.actions) k.actions = {}; });
  return d;
}
function allKeys(d) {
  const out = [];
  [...d.pages, ...d.folders].forEach(p => Object.values(p.keys).forEach(k => out.push(k)));
  Object.values(d.pinned).forEach(k => out.push(k));
  return out;
}

// ---------- つなぐ相手(状態) ----------
/** 部品の bind から、値を覚えておく名前を作る */
function bkey(b) {
  if (!b || !b.kind) return '';
  switch (b.kind) {
    case 'obs-mute': case 'obs-volume': return `${b.kind}|${b.input || ''}`;
    case 'obs-scene': return `obs-scene|${b.scene || ''}`;
    case 'obs-visible': return `obs-visible|${b.scene || ''}|${b.source || ''}`;
    case 'obs-filter': return `obs-filter|${b.source || ''}|${b.filter || ''}`;
    case 'cf-on': return `cf-on|${b.id || ''}`;
    default: return b.kind;   // obs-stream / obs-record / obs-replay / obs-vcam / obs-studio
  }
}
const pctFromDb = db => (db <= -60 ? 0 : clamp(Math.round((db + 60) / 60 * 100), 0, 100));
const dbFromPct = p => (p <= 0 ? -100 : (p / 100) * 60 - 60);

class Deck {
  /**
   * @param {object} o  file: 保存先、notify(type, data): 画面へ、cf(op, data): Cast Frost Web へ、picturesDir
   */
  constructor(o) {
    this.o = o; this.file = o.file; this.d = this.load();
    this.vals = new Map();           // bkey → 値
    this.cf = { ready: false, buttons: [], on: [], fx: [] };
    this.running = new Map();        // 部品の id → { cancel }
    this.timers = {};                // 表示のタイマー・ストップウォッチ { start, acc, run }
    this.items = new Map();          // `${scene}|${source}` → sceneItemId
    this.stats = { cpu: null, streamMs: 0, recMs: 0, streamAt: 0, recAt: 0 };
    this.obs = new Obs();
    this.obs.on('state', (s, err) => { this.setVal('obs-connected', s === 'on'); this.notify('obs', { state: s, error: err }); });
    this.obs.on('ready', () => this.refreshAll());
    this.obs.on('down', () => { [...this.vals.keys()].filter(k => k.startsWith('obs-') && k !== 'obs-connected').forEach(k => this.vals.delete(k)); this.items.clear(); this.pushVals(); });
    this.obs.on('event', (t, e) => this.onObsEvent(t, e));
    this.tick = setInterval(() => this.onTick(), 1000);
    if (this._replaced) this.save();
    if (!this.d.obs.useCast) this.obs.configure(this.d.obs);
  }
  notify(t, data) { try { this.o.notify(t, data); } catch (e) {} }
  // ---- 保存 ----
  load() {
    let raw = null;
    try { raw = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { return sampleDeck(); }
    if (!raw || !(Number(raw.sampleV) >= SAMPLE_V)) {   // 古い見本のまま:新しい見本にする(窓の位置・OBS の接続先は残す)
      const d = sampleDeck();
      if (raw && raw.win) d.win = raw.win;
      if (raw && raw.obs && typeof raw.obs === 'object') d.obs = Object.assign(d.obs, raw.obs);
      this._replaced = true;
      return d;
    }
    return normalize(raw);
  }
  save() {
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.d, null, 1)); fs.renameSync(tmp, this.file); } catch (e) { console.warn('deck save', e); }
  }
  /** 画面で編集した Deck をまるごと受け取る */
  setDeck(d) {
    const keepLocal = this.d.local, keepCounters = this.d.counters, keepWin = this.d.win;
    this.d = normalize(d);
    this.d.win = keepWin;   // 窓の位置・大きさは exe が持つ(画面から届いた古い値で上書きしない)
    this.d.sampleV = SAMPLE_V;   // 読み込んだファイルなども、次の起動で見本に戻さない
    if (!d.local) this.d.local = keepLocal;
    if (!d.counters) this.d.counters = keepCounters;
    this.save();
    if (!this.d.obs.useCast) this.obs.configure(this.d.obs); else if (this.castObs) this.obs.configure(this.castObs);
    this.refreshAll();
    this.notify('deck', this.d);
  }
  // ---- 値 ----
  setVal(k, v) { if (this.vals.get(k) === v) return; this.vals.set(k, v); this.pushVals(); }
  pushVals() { clearTimeout(this._pv); this._pv = setTimeout(() => this.notify('vals', this.snapshot()), 30); }
  snapshot() {
    const o = Object.fromEntries(this.vals);
    o['cf-connected'] = this.cf.ready;
    o.local = this.d.local; o.counters = this.d.counters;
    o.timers = Object.fromEntries(Object.entries(this.timers).map(([k, t]) => [k, { run: t.run, ms: t.acc + (t.run ? Date.now() - t.start : 0) }]));
    o.cpu = this.stats.cpu;
    o.streamMs = this.vals.get('obs-stream') ? this.stats.streamMs + (Date.now() - this.stats.streamAt) : 0;
    o.recMs = this.vals.get('obs-record') ? this.stats.recMs + (Date.now() - this.stats.recAt) : 0;
    o.running = [...this.running.keys()];
    return o;
  }
  // ---- Cast Frost Web から ----
  onCastInfo(d) {
    this.cf.ready = true;
    this.cf.buttons = Array.isArray(d.buttons) ? d.buttons.slice(0, 500) : [];
    this.cf.on = Array.isArray(d.on) ? d.on : [];
    this.cf.fx = Array.isArray(d.fx) ? d.fx.slice(0, 500) : [];
    let changed = false;   // 見本の「名前だけ」のつなぎ先を、ボタンの id に直す
    allKeys(this.d).forEach(k => { if (k.bind && k.bind.kind === 'cf-on' && !k.bind.id && k.bind.name) { const b = this.cf.buttons.find(x => x.name === k.bind.name); if (b) { k.bind.id = b.id; changed = true; } } });
    if (changed) { this.save(); this.notify('deck', this.d); }
    const onSet = new Set(this.cf.on);
    allKeys(this.d).forEach(k => { if (k.bind && k.bind.kind === 'cf-on') this.vals.set(bkey(k.bind), onSet.has(k.bind.id)); });
    if (d.obs && typeof d.obs === 'object') { this.castObs = d.obs; if (this.d.obs.useCast) this.obs.configure(d.obs); }
    this.notify('cf', { ready: true, buttons: this.cf.buttons });
    this.pushVals();
  }
  onCastDown() { this.cf.ready = false; this.notify('cf', { ready: false, buttons: this.cf.buttons }); this.pushVals(); }
  // ---- OBS の状態を集める ----
  async refreshAll() {
    if (!this.obs.ready) return;
    const want = new Set(['obs-stream', 'obs-record']);
    allKeys(this.d).forEach(k => { const b = bkey(k.bind); if (b && b.startsWith('obs-')) want.add(b); });
    for (const b of want) await this.fetch(b).catch(() => {});
    this.pushVals();
  }
  async sceneItemId(scene, source) {
    const k = `${scene}|${source}`;
    if (this.items.has(k)) return this.items.get(k);
    const r = await this.obs.request('GetSceneItemId', { sceneName: scene, sourceName: source });
    this.items.set(k, r.sceneItemId); return r.sceneItemId;
  }
  async fetch(b) {
    const [kind, a, c] = b.split('|');
    const R = (t, d) => this.obs.request(t, d);
    if (kind === 'obs-mute') { const r = await R('GetInputMute', { inputName: a }); this.vals.set(b, !r.inputMuted); }
    else if (kind === 'obs-volume') { const r = await R('GetInputVolume', { inputName: a }); this.vals.set(b, pctFromDb(r.inputVolumeDb)); }
    else if (kind === 'obs-stream') { const r = await R('GetStreamStatus'); this.vals.set(b, !!r.outputActive); this.stats.streamMs = r.outputDuration || 0; this.stats.streamAt = Date.now(); }
    else if (kind === 'obs-record') { const r = await R('GetRecordStatus'); this.vals.set(b, !!r.outputActive); this.vals.set('obs-record-paused', !!r.outputPaused); this.stats.recMs = r.outputDuration || 0; this.stats.recAt = Date.now(); }
    else if (kind === 'obs-replay') { const r = await R('GetReplayBufferStatus'); this.vals.set(b, !!r.outputActive); }
    else if (kind === 'obs-vcam') { const r = await R('GetVirtualCamStatus'); this.vals.set(b, !!r.outputActive); }
    else if (kind === 'obs-studio') { const r = await R('GetStudioModeEnabled'); this.vals.set(b, !!r.studioModeEnabled); }
    else if (kind === 'obs-scene') { const r = await R('GetCurrentProgramScene'); this.curScene = r.currentProgramSceneName || r.sceneName; this.vals.set(b, this.curScene === a); }
    else if (kind === 'obs-visible') { const id = await this.sceneItemId(a, c); const r = await R('GetSceneItemEnabled', { sceneName: a, sceneItemId: id }); this.vals.set(b, !!r.sceneItemEnabled); }
    else if (kind === 'obs-filter') { const r = await R('GetSourceFilter', { sourceName: a, filterName: c }); this.vals.set(b, !!r.filterEnabled); }
  }
  onObsEvent(t, e) {
    const set = (k, v) => { if (this.vals.has(k) || allKeys(this.d).some(x => bkey(x.bind) === k)) this.setVal(k, v); };
    switch (t) {
      case 'InputMuteStateChanged': set(`obs-mute|${e.inputName}`, !e.inputMuted); break;
      case 'InputVolumeChanged': set(`obs-volume|${e.inputName}`, pctFromDb(e.inputVolumeDb)); break;
      case 'CurrentProgramSceneChanged': this.curScene = e.sceneName; [...this.vals.keys()].filter(k => k.startsWith('obs-scene|')).forEach(k => this.vals.set(k, k === `obs-scene|${e.sceneName}`)); allKeys(this.d).forEach(x => { const b = bkey(x.bind); if (b.startsWith('obs-scene|')) this.vals.set(b, b === `obs-scene|${e.sceneName}`); }); this.pushVals(); break;
      case 'StreamStateChanged': if (/STARTED|STOPPED/.test(e.outputState || '')) { this.stats.streamMs = 0; this.stats.streamAt = Date.now(); } this.setVal('obs-stream', !!e.outputActive); break;
      case 'RecordStateChanged': if (/STARTED|STOPPED/.test(e.outputState || '')) { this.stats.recMs = 0; this.stats.recAt = Date.now(); } this.setVal('obs-record', !!e.outputActive); this.setVal('obs-record-paused', /PAUSED/.test(e.outputState || '')); break;
      case 'ReplayBufferStateChanged': this.setVal('obs-replay', !!e.outputActive); break;
      case 'VirtualcamStateChanged': this.setVal('obs-vcam', !!e.outputActive); break;
      case 'StudioModeStateChanged': this.setVal('obs-studio', !!e.studioModeEnabled); break;
      case 'SceneItemEnableStateChanged': for (const [k, id] of this.items) if (id === e.sceneItemId && k.startsWith(e.sceneName + '|')) set(`obs-visible|${k}`, !!e.sceneItemEnabled); break;
      case 'SourceFilterEnableStateChanged': set(`obs-filter|${e.sourceName}|${e.filterName}`, !!e.filterEnabled); break;
      case 'InputNameChanged': case 'SceneNameChanged': case 'SceneItemCreated': case 'SceneItemRemoved': this.items.clear(); this.refreshAll(); break;
      default: break;
    }
  }
  async onTick() {
    const keys = allKeys(this.d);
    const need = new Set(keys.filter(k => k.type === 'display').map(k => k.display && k.display.kind));
    if (need.has('cpu') && this.obs.ready && (this._n = (this._n || 0) + 1) % 2 === 0) {
      try { const r = await this.obs.request('GetStats'); this.stats.cpu = Math.round((r.cpuUsage || 0) * 10) / 10; } catch (e) {}
    }
    if (keys.some(k => k.type === 'display')) this.notify('vals', this.snapshot());
  }
  // ---- 編集の画面のための一覧 ----
  async lists(what, arg) {
    const R = (t, d) => this.obs.request(t, d);
    if (what === 'scenes') { const r = await R('GetSceneList'); return (r.scenes || []).map(s => s.sceneName).reverse(); }
    if (what === 'inputs') { const r = await R('GetInputList'); return (r.inputs || []).map(i => i.inputName); }
    if (what === 'items') { const r = await R('GetSceneItemList', { sceneName: arg }); return (r.sceneItems || []).map(i => i.sourceName); }
    if (what === 'filters') { const r = await R('GetSourceFilterList', { sourceName: arg }); return (r.filters || []).map(f => f.filterName); }
    if (what === 'sources') { const a = await R('GetSceneList'); const b = await R('GetInputList'); return [...(a.scenes || []).map(s => s.sceneName), ...(b.inputs || []).map(i => i.inputName)]; }
    if (what === 'cf') return this.cf.buttons;
    if (what === 'cffx') return this.cf.fx;
    return [];
  }
  // ---- 押された ----
  findKey(id) { return allKeys(this.d).find(k => k.id === id); }
  /** 部品が押された(kind: press / long / dbl)。画面・ホットキーから */
  press(id, kind) {
    const k = this.findKey(id); if (!k) return;
    if (k.type === 'toggle') return this.toggle(k);
    const list = (k.actions && k.actions[kind || 'press']) || [];
    if (!list.length) return;
    this.runKey(k, list);
  }
  runKey(k, list) {
    const cur = this.running.get(k.id);
    const busy = k.onBusy || 'ignore';
    if (cur) {
      if (busy === 'ignore') return;
      cur.cancel = true; this.running.delete(k.id);
      if (busy === 'stop') { this.pushVals(); return; }
    }
    const tok = { cancel: false };
    this.running.set(k.id, tok); this.pushVals();
    this.runList(list, tok, k).catch(e => { this.notify('fail', { id: k.id, message: String(e && e.message || e) }); })
      .finally(() => { if (this.running.get(k.id) === tok) this.running.delete(k.id); this.pushVals(); });
  }
  /** トグルスイッチ:つないだ相手をひっくり返し、オン用/オフ用のマクロを動かす */
  async toggle(k) {
    const b = bkey(k.bind);
    const was = b ? !!this.vals.get(b) : !!this.d.local[k.id];
    const next = !was;
    try {
      if (b) await this.setBound(k.bind, next);
      else { this.d.local[k.id] = next; this.save(); this.pushVals(); }
    } catch (e) { this.notify('fail', { id: k.id, message: String(e.message || e) }); return; }
    const list = (k.actions && k.actions[next ? 'on' : 'off']) || [];
    if (list.length) this.runKey(k, list);
  }
  async setBound(bind, on) {
    const R = (t, d) => this.obs.request(t, d);
    switch (bind.kind) {
      case 'obs-mute': return R('SetInputMute', { inputName: bind.input, inputMuted: !on });
      case 'obs-stream': return R(on ? 'StartStream' : 'StopStream');
      case 'obs-record': return R(on ? 'StartRecord' : 'StopRecord');
      case 'obs-replay': return R(on ? 'StartReplayBuffer' : 'StopReplayBuffer');
      case 'obs-vcam': return R(on ? 'StartVirtualCam' : 'StopVirtualCam');
      case 'obs-studio': return R('SetStudioModeEnabled', { studioModeEnabled: on });
      case 'obs-scene': if (on) return R('SetCurrentProgramScene', { sceneName: bind.scene }); return;
      case 'obs-visible': { const id = await this.sceneItemId(bind.scene, bind.source); return R('SetSceneItemEnabled', { sceneName: bind.scene, sceneItemId: id, sceneItemEnabled: on }); }
      case 'obs-filter': return R('SetSourceFilterEnabled', { sourceName: bind.source, filterName: bind.filter, filterEnabled: on });
      case 'cf-on': return this.cfSend('set', { id: bind.id, on });
      default: throw new Error('この相手はオン/オフにできません');
    }
  }
  /** スライドバーが動いた */
  async slide(id, pct) {
    const k = this.findKey(id); if (!k || !k.bind) return;
    pct = clamp(Number(pct) || 0, 0, 100);
    try {
      if (k.bind.kind === 'obs-volume') { this.vals.set(bkey(k.bind), pct); await this.obs.request('SetInputVolume', { inputName: k.bind.input, inputVolumeDb: dbFromPct(pct) }); }
    } catch (e) { this.notify('fail', { id, message: String(e.message || e) }); }
  }
  /** ⚡ 発動のボタン:id が無い時(見本など)は名前で探す */
  cfId(a) {
    if (a.id && (!this.cf.buttons.length || this.cf.buttons.some(b => b.id === a.id))) return a.id;
    const b = a.name && this.cf.buttons.find(x => x.name === a.name);
    if (b) return b.id;
    throw new Error(`⚡ 発動のボタン「${a.name || a.id || ''}」が見つかりません`);
  }
  cfSend(op, data) {
    if (!this.cf.ready) throw new Error('Cast Frost Web につながっていません');
    if (!this.o.cf(op, data)) throw new Error('Cast Frost Web に送れませんでした');
  }
  // ---- マクロ ----
  async runList(list, tok, k) {
    for (const a of list) { if (tok.cancel) return; await this.runOne(a, tok, k); }
  }
  async runOne(a, tok, k) {
    if (!a || tok.cancel) return;
    try {
      switch (a.t) {
        case 'seq': return await this.runList(a.items || [], tok, k);
        case 'par': await Promise.all((a.items || []).map(x => this.runOne(x, tok, k))); return;
        case 'random': { const it = (a.items || []).filter(Boolean); if (it.length) await this.runOne(it[Math.floor(Math.random() * it.length)], tok, k); return; }
        case 'wait': return await new Promise(res => { const ms = clamp(Number(a.s) || 0, 0, 3600) * 1000, end = Date.now() + ms; const iv = setInterval(() => { if (tok.cancel || Date.now() >= end) { clearInterval(iv); res(); } }, 50); });
        default: return await this.act(a);
      }
    } catch (e) {
      this.notify('fail', { id: k && k.id, message: `${ACT_NAME[a.t] || a.t}:${String(e && e.message || e)}` });
      if (k && k.onError === 'stop') { tok.cancel = true; }
    }
  }
  async act(a) {
    const R = (t, d) => this.obs.request(t, d);
    const tog = async (get, start, stop, toggle) => { if (a.op === 'start') return R(start); if (a.op === 'stop') return R(stop); return R(toggle); };
    switch (a.t) {
      case 'obs.scene': return R('SetCurrentProgramScene', { sceneName: a.scene });
      case 'obs.preview': return R('SetCurrentPreviewScene', { sceneName: a.scene });
      case 'obs.transition': return R('TriggerStudioModeTransition');
      case 'obs.stream': return tog(null, 'StartStream', 'StopStream', 'ToggleStream');
      case 'obs.record':
        if (a.op === 'pause') return R('PauseRecord'); if (a.op === 'resume') return R('ResumeRecord'); if (a.op === 'pausetoggle') return R('ToggleRecordPause');
        return tog(null, 'StartRecord', 'StopRecord', 'ToggleRecord');
      case 'obs.replay': if (a.op === 'save') return R('SaveReplayBuffer'); return tog(null, 'StartReplayBuffer', 'StopReplayBuffer', 'ToggleReplayBuffer');
      case 'obs.vcam': return tog(null, 'StartVirtualCam', 'StopVirtualCam', 'ToggleVirtualCam');
      case 'obs.mute':
        if (a.op === 'toggle') return R('ToggleInputMute', { inputName: a.input });
        return R('SetInputMute', { inputName: a.input, inputMuted: a.op === 'mute' });
      case 'obs.volume': return R('SetInputVolume', { inputName: a.input, inputVolumeDb: dbFromPct(clamp(Number(a.pct) || 0, 0, 100)) });
      case 'obs.visible': {
        const id = await this.sceneItemId(a.scene, a.source);
        let on = a.op === 'show';
        if (a.op === 'toggle') { const r = await R('GetSceneItemEnabled', { sceneName: a.scene, sceneItemId: id }); on = !r.sceneItemEnabled; }
        return R('SetSceneItemEnabled', { sceneName: a.scene, sceneItemId: id, sceneItemEnabled: on });
      }
      case 'obs.filter': {
        let on = a.op === 'on';
        if (a.op === 'toggle') { const r = await R('GetSourceFilter', { sourceName: a.source, filterName: a.filter }); on = !r.filterEnabled; }
        await R('SetSourceFilterEnabled', { sourceName: a.source, filterName: a.filter, filterEnabled: on });
        const secs = clamp(Number(a.secs) || 0, 0, 3600);
        if (secs > 0) setTimeout(() => R('SetSourceFilterEnabled', { sourceName: a.source, filterName: a.filter, filterEnabled: !on }).catch(() => {}), secs * 1000);
        return;
      }
      case 'obs.shot': {
        const sc = a.source || (await R('GetCurrentProgramScene')).currentProgramSceneName;
        const dir = path.join(this.o.picturesDir || '.', 'Cast Frost Deck');
        fs.mkdirSync(dir, { recursive: true });
        const t = new Date(), p2 = n => String(n).padStart(2, '0');
        const name = `${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}_${p2(t.getHours())}${p2(t.getMinutes())}${p2(t.getSeconds())}.png`;
        return R('SaveSourceScreenshot', { sourceName: sc, imageFormat: 'png', imageFilePath: path.join(dir, name) });
      }
      case 'cf.press': return this.cfSend('press', { id: this.cfId(a) });
      case 'cf.set': return this.cfSend('set', { id: this.cfId(a), on: a.op !== 'off' });
      case 'cf.stop': return this.cfSend('stop', {});
      case 'cf.fx': {
        const e = (a.id && this.cf.fx.find(x => x.id === a.id)) || (a.name && this.cf.fx.find(x => x.name === a.name));
        if (!e && this.cf.fx.length) throw new Error(`🎆 演出「${a.name || a.id || ''}」が見つかりません`);
        return this.cfSend('fx', { id: e ? e.id : a.id, name: a.name });
      }
      case 'deck.page': case 'deck.folder': case 'deck.back': this.notify('nav', a); return;
      case 'deck.counter': { const c = this.d.counters; const id = a.key || ''; c[id] = a.op === 'reset' ? 0 : (Number(c[id]) || 0) + (a.op === 'dec' ? -1 : 1); this.save(); this.pushVals(); return; }
      case 'deck.timer': {
        const id = a.key || ''; const t = this.timers[id] || (this.timers[id] = { start: 0, acc: 0, run: false });
        const op = a.op === 'toggle' ? (t.run ? 'stop' : 'start') : a.op;
        if (op === 'start' && !t.run) { t.start = Date.now(); t.run = true; }
        else if (op === 'stop' && t.run) { t.acc += Date.now() - t.start; t.run = false; }
        else if (op === 'reset') { t.acc = 0; t.start = Date.now(); }
        this.pushVals(); return;
      }
      default: throw new Error('知らないやることです');
    }
  }
  dispose() { clearInterval(this.tick); this.obs.close(); }
}
const ACT_NAME = {
  'obs.scene': 'シーンの切り替え', 'obs.preview': 'プレビューのシーン', 'obs.transition': 'スタジオモードの切り替え', 'obs.stream': '配信', 'obs.record': '録画', 'obs.replay': 'リプレイバッファ', 'obs.vcam': '仮想カメラ',
  'obs.mute': '音声のミュート', 'obs.volume': '音声の音量', 'obs.visible': 'ソースの表示', 'obs.filter': 'フィルター', 'obs.shot': 'スクリーンショット',
  'cf.press': 'Cast Frost の ⚡ 発動', 'cf.set': 'Cast Frost の ⚡ 発動(出しっぱなし)', 'cf.stop': 'Cast Frost の ⏹', 'cf.fx': 'Cast Frost の 🎆 演出', 'wait': '待つ',
  'deck.page': 'ページ', 'deck.folder': 'フォルダー', 'deck.back': '戻る', 'deck.counter': 'カウンター', 'deck.timer': 'タイマー',
};
module.exports = { Deck, sampleDeck, samplePages, normalize, bkey, pctFromDb, dbFromPct, ACT_NAME };
