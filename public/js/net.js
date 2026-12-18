// WebSocket client. If no Shape server is reachable the game still runs in Solo.
export class Net extends EventTarget {
  constructor() { super(); this.online = false; this.ws = null; this.profile = null; }

  connect(profile) {
    this.profile = profile;
    return new Promise((resolve) => {
      if (!/^https?:$/.test(location.protocol) || !location.host) return resolve(false);
      if (window.Capacitor) return resolve(false); // the Android app has no Shape server: play solo
      if (/\.github\.io$/.test(location.hostname)) return resolve(false); // static hosting: no Shape server, play solo
      let ws;
      try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); }
      catch { return resolve(false); }
      const timer = setTimeout(() => { try { ws.close(); } catch {} resolve(false); }, 4000);
      ws.onopen = () => {
        clearTimeout(timer);
        this.ws = ws; this.online = true;
        this.send('hello', { profile: this.profile });
        resolve(true);
      };
      ws.onerror = () => { clearTimeout(timer); resolve(false); };
      ws.onclose = () => {
        const was = this.online;
        this.online = false; this.ws = null;
        if (was) { this.emit('offline', {}); setTimeout(() => this.reconnect(), 3000); }
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m && typeof m.t === 'string') this.emit(m.t, m);
      };
    });
  }

  async reconnect() {
    if (this.online) return;
    if (await this.connect(this.profile)) this.emit('reconnected', {});
    else setTimeout(() => this.reconnect(), 5000);
  }

  send(t, data = {}) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t, ...data }));
  }

  on(t, fn) { this.addEventListener(t, (e) => fn(e.detail)); }
  emit(t, d) { this.dispatchEvent(new CustomEvent(t, { detail: d })); }
}
