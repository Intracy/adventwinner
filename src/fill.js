// Läuft im Browser (in jeder Seite und jedem iframe).
// Füllt leere Formularfelder mit den Daten aus config.yaml.
// Setzt KEINE Häkchen, löst keine CAPTCHAs und schickt NICHTS ab.
(function (P) {
  if (window.__adventsbot) return;
  window.__adventsbot = true;

  const done = new WeakSet();
  let count = 0;

  const norm = (s) => (s || '').toString().toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

  function labelText(el) {
    let t = '';
    if (el.id) {
      try {
        const l = el.ownerDocument.querySelector('label[for="' + CSS.escape(el.id) + '"]');
        if (l) t += ' ' + l.innerText;
      } catch (e) {}
    }
    const wrap = el.closest('label');
    if (wrap) t += ' ' + wrap.innerText;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) lb.split(/\s+/).forEach((id) => {
      const n = el.ownerDocument.getElementById(id);
      if (n) t += ' ' + n.innerText;
    });
    // Text direkt davor (häufig bei schlecht gebauten Formularen)
    const prev = el.previousElementSibling;
    if (prev && prev.innerText && prev.innerText.length < 60) t += ' ' + prev.innerText;
    return t;
  }

  function desc(el) {
    const d = norm([el.name, el.id, el.placeholder, el.getAttribute('aria-label'),
      el.getAttribute('autocomplete'), el.getAttribute('data-name'), labelText(el)].join(' '));
    // zusätzlich eine Variante mit Leerzeichen statt _ [ ] - . (für birth_day, user[zip] usw.)
    return d + ' ' + d.replace(/[_\[\]\-.]/g, ' ');
  }

  function visible(el) {
    const r = el.getBoundingClientRect();
    const st = el.ownerDocument.defaultView.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
  }

  function setVal(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    el.focus();
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    el.style.outline = '2px solid #2e9e5b';
    el.style.outlineOffset = '1px';
    done.add(el);
    count++;
  }

  function pickOption(sel, candidates) {
    const opts = [...sel.options];
    for (const c of candidates) {
      const cn = norm(c);
      const o = opts.find((o) => norm(o.value) === cn || norm(o.text).trim() === cn)
        || opts.find((o) => norm(o.text).includes(cn) && cn.length > 1);
      if (o) return o.value;
    }
    return null;
  }

  const gb = P.geburtsdatum ? P.geburtsdatum.split('.') : null; // TT.MM.JJJJ
  const anredeWords = norm(P.anrede) === 'frau' ? ['Frau', 'Mrs', 'Ms', 'weiblich', 'w', 'f']
    : norm(P.anrede) === 'divers' ? ['Divers', 'd'] : ['Herr', 'Mr', 'männlich', 'maennlich', 'm'];

  const HNR = /hausnummer|hausnr|haus nr|house ?(no|num)|street ?number/;
  const STR = /strasse|street|address line1|adresse|anschrift/;
  const PLZ = /\bplz\b|postleitzahl|\bzip|postal|postcode|post code/;
  const ORT = /\bort\b|wohnort|stadt|city|locality|address level2/;
  const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  // Bei geteilten Geburtsdatum-Feldern: 0 = Tag, 1 = Monat, 2 = Jahr, null = ganzes Datum
  function datePart(d) {
    const r = d.replace(/geburtstag|geburtsdatum|birthday|birthdate|date of birth|geburt/g, ' ');
    if (/\b(tag|day|dd)\b|_d\b|\[d\]/.test(r)) return 0;
    if (/\b(monat|month|mm)\b|_m\b|\[m\]/.test(r)) return 1;
    if (/\b(jahr|year|yyyy|jjjj)\b|_y\b|\[y\]/.test(r)) return 2;
    return null;
  }

  // Reihenfolge ist wichtig: spezifische Muster zuerst.
  const SKIP = /captcha|recaptcha|hcaptcha|turnstile|loesung|antwort|answer|quiz|code|gutschein|passwor|password|search|suche|kommentar|nachricht|message|iban|bic|konto|kreditkarte|card/;

  function valueFor(el, d, ctx) {
    const type = (el.type || '').toLowerCase();
    if (type === 'email' || /e-?mail|\bmail\b/.test(d)) return P.email;
    if (/vorname|first.?name|given.?name|\bfname\b|forename/.test(d)) return P.vorname;
    if (/nachname|last.?name|surname|family.?name|\blname\b|zuname/.test(d)) return P.nachname;
    if (/geburt|birth|bday|\bdob\b/.test(d) && gb) {
      if (type === 'date') return `${gb[2]}-${gb[1]}-${gb[0]}`;
      const part = datePart(d);
      return part === null ? P.geburtsdatum : gb[part];
    }
    const isNr = HNR.test(d), isStr = STR.test(d), isPlz = PLZ.test(d), isOrt = ORT.test(d);
    if (isStr && isNr) return `${P.strasse} ${P.hausnummer}`;          // "Straße und Hausnummer"
    if (isNr) return P.hausnummer;
    if (isStr) return ctx.hasHausnr ? P.strasse : `${P.strasse} ${P.hausnummer}`;
    if (isPlz && isOrt) return `${P.plz} ${P.ort}`;                    // "PLZ / Ort"
    if (isPlz) return ctx.hasOrt ? P.plz : `${P.plz} ${P.ort}`;
    if (isOrt) return P.ort;
    if (/\bland\b|country/.test(d)) return P.land || 'Deutschland';
    if (/telefon|phone|\btel\b|mobil|handy/.test(d)) return P.telefon || null;
    if (/(^|\s)name(\s|$)|ihr name|vollstaendiger name|full.?name|dein name/.test(d)) return `${P.vorname} ${P.nachname}`;
    return null;
  }

  // Kontext pro Formular: gibt es ein eigenes Hausnummer-/Ort-Feld?
  function ctxFor(el, descs) {
    const root = el.form || el.closest('form') || el.ownerDocument;
    const ds = [...descs].filter(([f]) => (f.form || f.closest('form') || f.ownerDocument) === root && f !== el).map(([, d]) => d);
    return {
      hasHausnr: ds.some((d) => HNR.test(d) && !STR.test(d)),
      hasOrt: ds.some((d) => ORT.test(d) && !PLZ.test(d)),
    };
  }

  function fillRoot(doc) {
    const fields = [...doc.querySelectorAll('input, select, textarea')];
    const descs = new Map(fields.map((f) => [f, desc(f)]));
    for (const el of fields) {
      if (done.has(el) || el.disabled || el.readOnly || !visible(el)) continue;
      const type = (el.type || '').toLowerCase();
      const d = descs.get(el);
      if (SKIP.test(d.replace(/(post|zip|postal)[\s_-]?code/g, ' '))) continue;

      // Anrede als Radio-Buttons
      if (type === 'radio') {
        if (/anrede|salutation|gender|geschlecht|title|titel/.test(d)) {
          const v = norm(el.value + ' ' + labelText(el)).trim();
          if (anredeWords.some((w) => v === norm(w) || v.split(/\s+/).includes(norm(w)))) {
            const group = doc.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`);
            if (![...group].some((r) => r.checked)) { el.click(); done.add(el); count++; }
          }
        }
        continue;
      }
      if (['hidden', 'password', 'checkbox', 'submit', 'button', 'file', 'image', 'reset', 'range', 'color'].includes(type)) continue;

      if (el.tagName === 'SELECT') {
        if (el.selectedIndex > 0) continue;
        let v = null;
        if (/anrede|salutation|gender|geschlecht|title|titel/.test(d)) v = pickOption(el, anredeWords);
        else if (/\bland\b|country/.test(d)) v = pickOption(el, [P.land || 'Deutschland', 'Germany', 'DE']);
        else if (gb && /geburt|birth|bday|\bdob\b/.test(d)) {
          const part = datePart(d);
          if (part === 0) v = pickOption(el, [gb[0], String(+gb[0])]);
          else if (part === 1) v = pickOption(el, [gb[1], String(+gb[1]), MONATE[+gb[1] - 1]]);
          else if (part === 2) v = pickOption(el, [gb[2]]);
        }
        if (v != null) setVal(el, v);
        continue;
      }

      if (el.value && el.value.trim() !== '') continue;
      const v = valueFor(el, d, ctxFor(el, descs));
      if (v) setVal(el, v);
    }
  }

  function badge() {
    if (window.top !== window || !count) return;
    let b = document.getElementById('__adventsbot_badge');
    if (!b) {
      b = document.createElement('div');
      b.id = '__adventsbot_badge';
      b.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;background:#1f6f43;color:#fff;font:600 13px system-ui;padding:10px 14px;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:320px;pointer-events:none';
      document.documentElement.appendChild(b);
    }
    b.textContent = `Adventsbot: ${count} Felder ausgefüllt (grün markiert). Bitte prüfen, Häkchen setzen und selbst absenden.`;
  }

  let t = null;
  function run() {
    clearTimeout(t);
    t = setTimeout(() => {
      try { fillRoot(document); } catch (e) { console.warn('[adventsbot]', e); }
      badge();
    }, 400);
  }

  window.__adventsbotRun = run;
  const start = () => {
    run();
    new MutationObserver(run).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(__PERSON__);
