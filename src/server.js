// Adventsbot – Panel + API
const http = require('http');
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const browser = require('./browser');
const mail = require('./mail');

const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const PORT = +(process.env.PORT || 8080);
const START_HOUR = +(process.env.START_HOUR || 10);
const NTFY = process.env.NTFY_URL || ''; // z. B. https://ntfy.sh/mein-geheimes-topic
const PROFILE = path.join(DATA, 'browser-profil');
const STATE = path.join(DATA, 'status.json');

function loadYaml(f) { return YAML.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); }
function person() {
  const c = loadYaml('config.yaml');
  return c.person || c;
}
function calendars() { return (loadYaml('kalender.yaml').kalender || []).filter((k) => k.aktiv !== false); }

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: process.env.TZ || 'Europe/Berlin' }).format(new Date());
}
function hourNow() {
  return +new Intl.DateTimeFormat('de-DE', { hour: '2-digit', hour12: false, timeZone: process.env.TZ || 'Europe/Berlin' }).format(new Date());
}
function readState() {
  let s;
  try { s = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { s = {}; }
  return { tage: {}, ziel: {}, ausgeschlossen: {}, ...s };
}
function writeState(s) { fs.writeFileSync(STATE, JSON.stringify(s, null, 2)); }

function view() {
  const s = readState();
  const day = s.tage[today()] || {};
  const items = calendars().map((k) => ({ id: k.id, name: k.name, url: k.url, status: day[k.id] || 'offen', ziel: s.ziel[k.id] || '',
    ausgeschlossen: !!s.ausgeschlossen[k.id] }));
  // Duplikate zur Laufzeit erkennen: gleiche Ziel-Domain+Pfad wie ein anderer Eintrag
  const seen = new Map();
  for (const it of items) {
    if (!it.ziel) continue;
    try {
      const u = new URL(it.ziel); const key = u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '');
      if (seen.has(key)) it.duplikat = seen.get(key); else seen.set(key, it.name);
    } catch {}
  }
  return { datum: today(), startStunde: START_HOUR, vorStart: hourNow() < START_HOUR, items,
    offen: items.filter((i) => i.status === 'offen' && !i.duplikat && !i.ausgeschlossen).length,
    ausgeschlossen: items.filter((i) => i.ausgeschlossen).length };
}

function setStatus(id, status) {
  const s = readState();
  (s.tage[today()] ||= {})[id] = status;
  writeState(s);
}

let busy = false;
async function openCal(id) {
  const k = calendars().find((c) => c.id === id);
  if (!k) throw new Error('Unbekannter Kalender');
  if (busy) throw new Error('Browser lädt gerade noch');
  busy = true;
  try {
    const r = await browser.open(k.url, person(), PROFILE);
    const s = readState();
    if (r.finalUrl && r.finalUrl !== 'about:blank') { s.ziel[id] = r.finalUrl; writeState(s); }
    const cur = (readState().tage[today()] || {})[id];
    if (!cur || cur === 'offen') setStatus(id, 'geoeffnet');
    return r;
  } finally { busy = false; }
}

function body(req) {
  return new Promise((res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { res(JSON.parse(b || '{}')); } catch { res({}); } }); });
}
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html')));
    }
    if (req.method === 'GET' && u.pathname === '/api/state') return json(res, 200, view());
    if (req.method === 'POST' && u.pathname === '/api/open') {
      const { id } = await body(req);
      return json(res, 200, await openCal(id));
    }
    if (req.method === 'POST' && u.pathname === '/api/next') {
      const next = view().items.find((i) => i.status === 'offen' && !i.duplikat && !i.ausgeschlossen);
      if (!next) return json(res, 200, { fertig: true });
      return json(res, 200, { id: next.id, ...(await openCal(next.id)) });
    }
    if (req.method === 'POST' && u.pathname === '/api/status') {
      const { id, status } = await body(req);
      if (!['offen', 'geoeffnet', 'erledigt', 'uebersprungen'].includes(status)) return json(res, 400, { error: 'status' });
      setStatus(id, status);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && u.pathname === '/api/exclude') {
      // Kalender dauerhaft ausblenden (aus: true) oder wieder einblenden (aus: false)
      const { id, aus } = await body(req);
      if (!calendars().some((k) => k.id === id)) return json(res, 404, { error: 'Unbekannter Kalender' });
      const s = readState();
      if (aus) s.ausgeschlossen[id] = new Date().toISOString(); else delete s.ausgeschlossen[id];
      writeState(s);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && u.pathname === '/api/refill') return json(res, 200, { frames: await browser.refill() });
    if (req.method === 'GET' && u.pathname === '/api/mail') return json(res, 200, await mail.confirmations());
    if (req.method === 'POST' && u.pathname === '/api/mail/open') {
      // Öffnet einen Bestätigungslink sichtbar im Browser – erst auf ausdrücklichen Klick im Panel.
      const { url } = await body(req);
      if (!/^https?:\/\//i.test(url || '')) return json(res, 400, { error: 'url' });
      return json(res, 200, await browser.open(url, person(), PROFILE));
    }
    json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, 500, { error: e.message });
  }
});

// Tägliche Erinnerung um START_HOUR (optional per ntfy)
let lastPing = '';
setInterval(async () => {
  const d = today();
  if (hourNow() >= START_HOUR && lastPing !== d) {
    lastPing = d;
    if (NTFY) {
      try {
        await fetch(NTFY, { method: 'POST', body: `${view().offen} Adventskalender sind heute offen.`,
          headers: { Title: 'Adventsbot', Tags: 'christmas_tree', Click: process.env.PANEL_URL || '' } });
      } catch (e) { console.warn('ntfy:', e.message); }
    }
  }
}, 60 * 1000);

// Beim ersten Start Vorlagen in den Datenordner kopieren (bestehende Dateien bleiben unangetastet).
fs.mkdirSync(DATA, { recursive: true });
for (const [src, dst] of [['kalender.yaml', 'kalender.yaml'], ['config.example.yaml', 'config.yaml']]) {
  const from = path.join(__dirname, '..', 'defaults', src);
  const to = path.join(DATA, dst);
  if (!fs.existsSync(to) && fs.existsSync(from)) { fs.copyFileSync(from, to); console.log(`${dst} angelegt – bitte prüfen.`); }
}
server.listen(PORT, () => console.log(`Adventsbot-Panel auf Port ${PORT}`));
