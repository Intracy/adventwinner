// Holt Bestätigungsmails (Double-Opt-in) aus dem AgentMail-Postfach.
// Es wird NICHTS automatisch angeklickt – das Panel zeigt die Links nur an.
const API = process.env.AGENTMAIL_API_URL || 'https://api.agentmail.to/v0';
const KEY = process.env.AGENTMAIL_API_KEY || '';
const INBOX = process.env.AGENTMAIL_INBOX || '';

const CONFIRM = /best(ae|ä)tig|confirm|verif|aktivier|activate|opt-?in|doi|freischalt|teilnahme/i;
const NOISE = /unsubscribe|abmeld|abbestell|datenschutz|privacy|impressum|imprint|agb|facebook|instagram|twitter|youtube|tiktok|linkedin|mailto:/i;

async function api(p) {
  const r = await fetch(API + p, { headers: { Authorization: 'Bearer ' + KEY } });
  if (!r.ok) throw new Error(`AgentMail ${r.status} ${r.statusText}`);
  return r.json();
}

function extractLinks(html, text) {
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html || ''))) {
    const url = m[1].replace(/&amp;/g, '&');
    const label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/^https?:/i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, label });
  }
  for (const url of (text || '').match(/https?:\/\/[^\s<>"')]+/g) || []) {
    if (!seen.has(url)) { seen.add(url); out.push({ url, label: '' }); }
  }
  return out
    .filter((l) => !NOISE.test(l.url + ' ' + l.label))
    .map((l) => ({ ...l, score: (CONFIRM.test(l.label) ? 2 : 0) + (CONFIRM.test(l.url) ? 1 : 0) }))
    .filter((l) => l.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

async function confirmations() {
  if (!KEY || !INBOX) return { enabled: false, items: [] };
  const list = await api(`/inboxes/${encodeURIComponent(INBOX)}/messages?limit=40`);
  const msgs = list.messages || list.data || [];
  const items = [];
  for (const m of msgs) {
    const id = m.message_id || m.messageId || m.id;
    const subject = m.subject || '';
    const from = m.from || m.from_ || '';
    const preview = m.preview || '';
    if (!CONFIRM.test(subject + ' ' + preview)) continue;
    let full = m;
    try { full = await api(`/inboxes/${encodeURIComponent(INBOX)}/messages/${encodeURIComponent(id)}`); } catch (e) {}
    const links = extractLinks(full.html, full.text || full.extracted_text);
    items.push({ id, subject, from: Array.isArray(from) ? from.join(', ') : from,
      date: m.timestamp || m.created_at || m.createdAt || '', links });
  }
  return { enabled: true, inbox: INBOX, items };
}

module.exports = { confirmations, extractLinks };
