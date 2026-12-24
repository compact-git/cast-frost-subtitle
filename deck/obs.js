/* 🎛 Deck:OBS WebSocket(v5)の小さなクライアント(補助exe から OBS に直接つなぐ)
 * OBS 側では、もう開いている WebSocket サーバーを使うだけ(プラグイン・スクリプトは要らない)
 */
'use strict';
const crypto = require('crypto');
const WebSocket = require('ws');
const { EventEmitter } = require('events');

// General 1 / Scenes 4 / Inputs 8 / Filters 32 / Outputs 64 / SceneItems 128
const EVENTS = 1 | 4 | 8 | 32 | 64 | 128;

class Obs extends EventEmitter {
  constructor() { super(); this.ws = null; this.ready = false; this.seq = 0; this.pending = new Map(); this.conf = null; this.timer = 0; this.state = 'off'; this.error = ''; }
  /** つなぐ先を決める(変わった時だけつなぎ直す) */
  configure(c) {
    const n = { host: String((c && c.host) || '127.0.0.1').trim() || '127.0.0.1', port: Number(c && c.port) || 4455, pw: String((c && c.pw) || '') };
    if (this.conf && n.host === this.conf.host && n.port === this.conf.port && n.pw === this.conf.pw && (this.ws || this.timer)) return;
    this.conf = n; this.close(); this.connect();
  }
  setState(s, err) { this.state = s; this.error = err || ''; this.emit('state', s, this.error); }
  connect() {
    clearTimeout(this.timer); this.timer = 0;
    if (!this.conf) return;
    const host = /:/.test(this.conf.host) && !/^\[/.test(this.conf.host) ? `[${this.conf.host}]` : this.conf.host;
    let ws;
    try { ws = new WebSocket(`ws://${host}:${this.conf.port}`, 'obswebsocket.json', { handshakeTimeout: 4000 }); } catch (e) { this.setState('err', e.message); this.retry(); return; }
    this.ws = ws; this.setState('connecting');
    ws.on('message', raw => this.onMessage(raw));
    ws.on('error', e => { this.error = e.message; });
    ws.on('close', (code, reason) => {
      if (this.ws !== ws) return;
      const was = this.ready;
      this.ws = null; this.ready = false;
      for (const [, p] of this.pending) { clearTimeout(p.t); p.rej(new Error('OBS との接続が切れました')); }
      this.pending.clear();
      this.setState('err', code === 4009 ? 'パスワードが違います' : (String(reason || '') || this.error || 'OBS が起動していません'));
      if (was) this.emit('down');
      this.retry(code === 4009 ? 30000 : 5000);
    });
  }
  retry(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.connect(), ms || 5000); }
  close() { clearTimeout(this.timer); this.timer = 0; const w = this.ws; this.ws = null; this.ready = false; if (w) try { w.close(); } catch (e) {} }
  onMessage(raw) {
    let m; try { m = JSON.parse(String(raw)); } catch (e) { return; }
    if (m.op === 0) {   // Hello
      const d = { rpcVersion: 1, eventSubscriptions: EVENTS };
      const a = m.d && m.d.authentication;
      if (a) {
        const secret = crypto.createHash('sha256').update(this.conf.pw + a.salt).digest('base64');
        d.authentication = crypto.createHash('sha256').update(secret + a.challenge).digest('base64');
      }
      this.ws.send(JSON.stringify({ op: 1, d }));
    } else if (m.op === 2) { this.ready = true; this.setState('on'); this.emit('ready'); }
    else if (m.op === 5) this.emit('event', m.d.eventType, m.d.eventData || {});
    else if (m.op === 7) {
      const p = this.pending.get(m.d.requestId); if (!p) return;
      this.pending.delete(m.d.requestId); clearTimeout(p.t);
      const st = m.d.requestStatus || {};
      if (st.result) p.res(m.d.responseData || {}); else p.rej(Object.assign(new Error(st.comment || `OBS がことわりました(${st.code})`), { code: st.code }));
    }
  }
  request(type, data) {
    if (!this.ready || !this.ws) return Promise.reject(Object.assign(new Error('OBS につながっていません'), { code: 'noobs' }));
    const id = 'd' + (++this.seq);
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error('OBS から返事がありません')); }, 8000);
      this.pending.set(id, { res, rej, t });
      try { this.ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data || {} } })); }
      catch (e) { clearTimeout(t); this.pending.delete(id); rej(e); }
    });
  }
}
module.exports = { Obs };
