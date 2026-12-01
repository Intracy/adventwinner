// Steuert einen sichtbaren Chromium im virtuellen Bildschirm (per noVNC im Panel zu sehen).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

let ctx = null;
let page = null;
let fillScript = '';

async function start(person, profileDir) {
  fillScript = fs.readFileSync(path.join(__dirname, 'fill.js'), 'utf8')
    .replace('__PERSON__', JSON.stringify(person));
  ctx = await chromium.launchPersistentContext(profileDir, {
    headless: process.env.HEADLESS === '1',
    executablePath: process.env.CHROME_PATH || undefined,
    viewport: null,
    locale: 'de-DE',
    timezoneId: process.env.TZ || 'Europe/Berlin',
    args: ['--start-maximized', '--window-position=0,0', '--no-first-run', '--disable-dev-shm-usage'],
  });
  // Gilt für jede Seite und jedes iframe – auch nach Navigation.
  await ctx.addInitScript({ content: fillScript });
  ctx.on('close', () => { ctx = null; page = null; });
  page = ctx.pages()[0] || await ctx.newPage();
  await page.goto('about:blank');
}

async function ensurePage(person, profileDir) {
  if (!ctx) await start(person, profileDir);
  if (!page || page.isClosed()) page = ctx.pages().find((p) => !p.isClosed()) || await ctx.newPage();
  return page;
}

// Öffnet eine URL. Gibt die End-URL nach allen Weiterleitungen zurück.
async function open(url, person, profileDir) {
  const p = await ensurePage(person, profileDir);
  // Pop-ups/neue Tabs schließen wir nicht – der Nutzer entscheidet selbst.
  await p.bringToFront();
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  } catch (e) {
    return { ok: false, error: e.message.split('\n')[0], finalUrl: p.url() };
  }
  return { ok: true, finalUrl: p.url() };
}

// Füllung manuell erneut anstoßen (z. B. nachdem ein Formular nachgeladen wurde).
async function refill() {
  if (!ctx) return 0;
  let n = 0;
  for (const pg of ctx.pages()) {
    for (const f of pg.frames()) {
      try { await f.evaluate(() => window.__adventsbotRun && window.__adventsbotRun()); n++; } catch (e) {}
    }
  }
  return n;
}

module.exports = { open, refill };
