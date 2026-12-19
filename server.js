// Shape game server: serves the web client and runs rooms, races and chat over WebSockets.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from './public/js/hub.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

// ---------- static files ----------
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- the hub: rooms, races, chat, the shared world (public/js/hub.js) ----------
const hub = new Hub();

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });
wss.on('connection', (ws) => {
  const c = hub.open((msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); });
  let alive = true;
  ws.on('pong', () => { alive = true; });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    hub.message(c, m);
  });
  ws.on('close', () => hub.close(c));
  // drop dead connections
  const ping = setInterval(() => {
    if (!alive) { clearInterval(ping); return ws.terminate(); }
    alive = false;
    ws.ping();
  }, 20_000);
  ws.on('close', () => clearInterval(ping));
});

server.listen(PORT, () => console.log(`Shapetown running at http://localhost:${PORT}`));
