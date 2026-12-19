// Online play. Two ways to reach the other players:
//  - our own Shape server (server.js), over a WebSocket, when the page comes from it;
//  - anywhere else (the website on static hosting, the Android app): peer to peer. Players meet on
//    a public PeerJS broker. The first player in a public server becomes its host: their browser
//    runs the hub (hub.js) and everyone else connects to them directly. If the host leaves, the
//    next player to reconnect takes over.
// If neither works the game still runs in Solo.
const PEER_JS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'shapetown-v1-pub-';   // public server n is the peer with this id + n
const SERVERS = 4;                     // try this many public servers before giving up (each holds 16)
const HOST_MAX = 16;
const QUIET = 9000;                    // no word from the other side for this long: the link is dead

let peerLib = null;
function loadPeerJs() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLib) return peerLib;
  peerLib = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEER_JS; s.async = true;
    s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('no peerjs')));
    s.onerror = () => { peerLib = null; reject(new Error('peerjs did not load')); };
    document.head.appendChild(s);
  });
  return peerLib;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Net extends EventTarget {
  constructor() {
    super();
    this.online = false; this.ws = null; this.profile = null;
    this.mode = null;      // 'ws' | 'peer' | 'host'
    this.server = 0;       // which public server (peer modes)
    this.connecting = null;
  }

  // this player's friend code, made once and kept on the device
  get fid() {
    let f = null; try { f = localStorage.getItem('shape.fid'); } catch {}
    if (!/^[A-Z0-9]{6}$/.test(f || '')) {
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      f = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      try { localStorage.setItem('shape.fid', f); } catch {}
    }
    return f;
  }
  // the profile as others see it: plus the friend code and what you wear (main.js sets net.look)
  full(p) { return { ...p, fid: this.fid, look: this.look || null }; }
  // the player can switch online play off in Settings (peer to peer shares your connection with other players)
  get allowed() { try { return localStorage.getItem('shape.online') !== 'off'; } catch { return true; } }
  // the page comes from our own server: use its WebSocket
  get ownServer() {
    let force = null; try { force = localStorage.getItem('shape.net'); } catch {}
    if (force === 'p2p') return false;
    return /^https?:$/.test(location.protocol) && !!location.host && !window.Capacitor && !/\.github\.io$/.test(location.hostname);
  }

  connect(profile) {
    this.profile = profile;
    if (this.online) return Promise.resolve(true);
    if (!this.allowed) return Promise.resolve(false);
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      let ok = false;
      if (this.ownServer) ok = await this.connectWs();
      if (!ok) ok = await this.connectPeer().catch(() => false); // no Shape server here: peer to peer
      this.connecting = null;
      return ok;
    })();
    return this.connecting;
  }

  // ---------- our own server ----------
  connectWs() {
    return new Promise((resolve) => {
      let ws;
      try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); }
      catch { return resolve(false); }
      const timer = setTimeout(() => { try { ws.close(); } catch {} resolve(false); }, 9000);
      ws.onopen = () => {
        clearTimeout(timer);
        this.ws = ws; this.online = true; this.mode = 'ws';
        this.send('hello', { profile: this.profile });
        resolve(true);
      };
      ws.onerror = () => { clearTimeout(timer); resolve(false); };
      ws.onclose = () => { if (this.ws === ws) this.lost(); };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        this.receive(m);
      };
    });
  }

  // ---------- peer to peer ----------
  peerOpts() {
    let o = null; try { o = JSON.parse(localStorage.getItem('shape.peer') || 'null'); } catch {}
    return { debug: 0, ...(o || {}) };
  }
  newPeer(id) {
    const Peer = window.Peer;
    return new Promise((resolve, reject) => {
      const p = id ? new Peer(id, this.peerOpts()) : new Peer(this.peerOpts());
      const t = setTimeout(() => { p.destroy(); reject(new Error('broker timeout')); }, 8000);
      p.on('open', () => { clearTimeout(t); resolve(p); });
      p.on('error', (e) => { clearTimeout(t); p.destroy(); reject(e); });
    });
  }
  async connectPeer() {
    await loadPeerJs();
    for (let n = 1; n <= SERVERS; n++) {
      // join the host of public server n; nobody hosting it yet: become its host
      const r = await this.joinPeer(n);
      if (r === 'ok') return true;
      if (r === 'full') continue;
      if (r === 'none') {
        const h = await this.hostPeer(n);
        if (h === 'ok') return true;
        // someone else just became the host (or the old host's name is not free yet): join them, or try again soon.
        // Only a full server sends players on to the next one, so a hand-off never splits the players up.
        if (h === 'taken') { await wait(400 + Math.random() * 600); return (await this.joinPeer(n)) === 'ok'; }
        if (h === 'broker') return false;
      }
      if (r === 'broker') return false;
    }
    return false;
  }
  async joinPeer(n) {
    let me;
    try { me = this.me && !this.me.destroyed && !this.me.disconnected ? this.me : await this.newPeer(); }
    catch { return 'broker'; }
    this.me = me;
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; me.off('error', onErr); resolve(v); };
      const onErr = (e) => { if (e?.type === 'peer-unavailable') { try { conn.close(); } catch {} finish('none'); } };
      me.on('error', onErr);
      const conn = me.connect(PREFIX + n, { reliable: true, serialization: 'json' });
      const t = setTimeout(() => { try { conn.close(); } catch {} finish('none'); }, 9000);
      conn.on('open', () => {
        clearTimeout(t);
        let welcomed = false;
        const firstMsg = (m) => {
          if (welcomed) return;
          if (m?.t === 'full') { welcomed = true; try { conn.close(); } catch {} finish('full'); }
          else if (m?.t === 'welcome') {
            welcomed = true;
            this.conn = conn; this.online = true; this.mode = 'peer'; this.server = n;
            this.watch();
            finish('ok');
          }
        };
        conn.on('data', (m) => { this.heard = Date.now(); firstMsg(m); this.receive(m); });
        conn.on('close', () => { if (this.conn === conn) this.lost(); else finish('none'); });
        conn.send({ t: 'hello', profile: this.full(this.profile) });
        setTimeout(() => { if (!welcomed) { try { conn.close(); } catch {} finish('none'); } }, 6000);
      });
    });
  }
  async hostPeer(n) {
    let hp;
    try { hp = await this.newPeer(PREFIX + n); }
    catch (e) { return e?.type === 'unavailable-id' ? 'taken' : 'broker'; }
    const { Hub } = await import('./hub.js');
    const hub = new Hub({ max: HOST_MAX });
    this.hostState = { hp, hub, links: new Set() };
    hp.on('connection', (conn) => {
      conn.on('open', () => {
        const link = { conn, heard: Date.now() };
        link.c = hub.open((m) => { if (conn.open) conn.send(m); });
        this.hostState?.links.add(link);
        conn.on('data', (m) => {
          link.heard = Date.now();
          if (!m || typeof m.t !== 'string' || JSON.stringify(m).length > 8192) return;
          if (m.t !== 'hb') hub.message(link.c, m);
        });
        const bye = () => { hub.close(link.c); this.hostState?.links.delete(link); };
        conn.on('close', bye);
        conn.on('error', bye);
      });
    });
    // the broker dropped us (a network blip): get back on it so new players can still find this host
    hp.on('disconnected', () => { if (this.hostState?.hp === hp) setTimeout(() => { try { hp.reconnect(); } catch {} }, 1500); });
    // the host plays too: its own connection goes straight into the hub
    this.local = hub.open((m) => queueMicrotask(() => this.receive(m)));
    this.online = true; this.mode = 'host'; this.server = n;
    this.watch();
    hub.message(this.local, { t: 'hello', profile: this.full(this.profile) });
    return 'ok';
  }
  // heartbeats both ways, so a player (or host) who vanished is noticed quickly
  watch() {
    clearInterval(this.hbTimer);
    this.heard = Date.now();
    this.hbTimer = setInterval(() => {
      if (this.mode === 'peer') {
        if (this.conn?.open) this.conn.send({ t: 'hb' });
        if (Date.now() - this.heard > QUIET) this.lost();
      } else if (this.mode === 'host' && this.hostState) {
        for (const l of [...this.hostState.links]) {
          if (Date.now() - l.heard > QUIET) { try { l.conn.close(); } catch {} this.hostState.hub.close(l.c); this.hostState.links.delete(l); }
          else if (l.conn.open) l.conn.send({ t: 'hb' });
        }
      }
    }, 2500);
  }

  // ---------- both ----------
  receive(m) {
    if (m && typeof m.t === 'string' && m.t !== 'hb') this.emit(m.t, m);
  }
  lost() {
    const was = this.online;
    this.shutdown();
    if (was) { this.emit('offline', {}); setTimeout(() => this.reconnect(), 1500 + Math.random() * 2000); }
  }
  shutdown() {
    clearInterval(this.hbTimer);
    this.online = false;
    const ws = this.ws; this.ws = null; try { ws?.close(); } catch {}
    const conn = this.conn; this.conn = null; try { conn?.close(); } catch {}
    if (this.hostState) { this.hostState.hub.stop(); try { this.hostState.hp.destroy(); } catch {} this.hostState = null; }
    this.local = null; this.mode = null;
  }
  // Settings switched online play off
  disconnect() { this.shutdown(); this.emit('offline', { quiet: true }); }

  async reconnect() {
    if (this.online || !this.allowed) return;
    if (await this.connect(this.profile)) this.emit('reconnected', {});
    else setTimeout(() => this.reconnect(), 6000);
  }

  send(t, data = {}) {
    const m = { t, ...data };
    if (m.profile) m.profile = this.full(m.profile);
    if (this.mode === 'ws') { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
    else if (this.mode === 'peer') { if (this.conn?.open) this.conn.send(m); }
    else if (this.mode === 'host' && this.local) this.hostState?.hub.message(this.local, JSON.parse(JSON.stringify(m)));
  }

  on(t, fn) { this.addEventListener(t, (e) => fn(e.detail)); }
  emit(t, d) { this.dispatchEvent(new CustomEvent(t, { detail: d })); }
}
