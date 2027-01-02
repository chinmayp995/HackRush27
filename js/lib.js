// Small helpers used by every page.

// ── Safe HTML ── Everything put into html`...` is escaped unless it is itself html`...`.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(String(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = v => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(show).join('') : v instanceof Safe ? v.s : esc(v);
export const html = (parts, ...vals) => new Safe(parts.reduce((out, p, i) => out + p + (i < vals.length ? show(vals[i]) : ''), ''));
export const url = u => /^(https?:\/\/|mailto:|tel:|#|assets\/|images\/)/i.test(u || '') ? u : '#';
export const link = (u, text, cls = '') => html`<a class="${cls}" href="${url(u)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const put = (el, content) => { el.innerHTML = show(content); return el; };

// ── Markdown (statements, FAQs) ── cleaned before it reaches the page
export function md(text) {
  const box = document.createElement('div');
  box.innerHTML = DOMPurify.sanitize(marked.parse(text || '', { gfm: true, breaks: true }), {
    ADD_TAGS: ['video', 'source'],
    ADD_ATTR: ['controls', 'playsinline', 'preload', 'loop', 'muted', 'poster', 'type', 'src'],
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'],
    FORBID_ATTR: ['style', 'id', 'class'],
  });
  $$('a', box).forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  $$('img', box).forEach(i => { i.loading = 'lazy'; });
  $$('video', box).forEach(v => { v.controls = true; v.playsInline = true; v.preload = 'metadata'; });
  return raw(box.innerHTML);
}
// Maths between $...$ or $$...$$ loads KaTeX only when a statement uses it.
export async function maths(root) {
  if (!root || !/\$[^$]+\$|\\\(/.test(root.textContent)) return;
  if (!window.renderMathInElement) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vendor/katex/katex.min.css' }));
    for (const f of ['katex.min.js', 'auto-render.min.js']) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'vendor/katex/' + f, onload: ok, onerror: no })));
  }
  renderMathInElement(root, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false }], throwOnError: false });
}

// ── Dates ── always shown in Indian time
const fmt = o => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...o });
const long = fmt({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const when = t => t ? long.format(new Date(t)) : '';
export const ago = t => {
  const s = (Date.now() - new Date(t)) / 1000;
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : when(t);
};
const pad = n => String(n).padStart(2, '0');
export const toInput = t => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const size = b => b > 1e6 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ── Feedback ──
export function toast(text, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = text;
  $('#toasts').append(t); setTimeout(() => t.remove(), bad ? 8000 : 4000);
}
export const store = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem('hr27.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('hr27.' + k) : localStorage.setItem('hr27.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
export const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));

// ── Events ──
// on(root, 'click', '[data-x]', (el, event) => ...) keeps the control disabled while the work runs and shows any error.
export function on(root, type, sel, fn) {
  root.addEventListener(type, async e => {
    const el = e.target.closest(sel);
    if (!el || !root.contains(el)) return;
    if (type === 'submit') e.preventDefault();
    if (el.dataset.busy) return;
    const btn = type === 'submit' ? (e.submitter || $('button:not([type=button])', el)) : el.matches('button') ? el : null;
    el.dataset.busy = 1; const slow = setTimeout(() => btn?.classList.add('working'), 150);
    try { await fn(el, e); } catch (err) { console.warn(err); toast(err.message || 'Something went wrong. Try again.', true); }
    finally { delete el.dataset.busy; clearTimeout(slow); btn?.classList.remove('working'); }
  });
}

// ── Forms ── fields: [name, label, type, extra]. Used on pages and inside dialogs.
export const field = ([name, label, type = 'text', x = {}], v = {}) => {
  const val = v[name] ?? x.value ?? '', req = x.required && 'required', a = raw(req ? 'required' : '');
  const hint = x.hint && html`<small>${x.hint}</small>`;
  if (type === 'checkbox') return html`<label class="check"><input type="checkbox" name="${name}" ${raw(val ? 'checked' : '')}> <span>${label}${hint}</span></label>`;
  if (type === 'checks') return html`<fieldset><legend>${label}</legend>${hint}<div class="checks">${x.options.map(([k, t]) => html`<label class="check"><input type="checkbox" name="${name}" value="${k}" ${raw((val || []).includes(k) ? 'checked' : '')}> <span>${t}</span></label>`)}</div></fieldset>`;
  const id = 'f-' + name + '-' + Math.random().toString(36).slice(2, 7);
  let c;
  if (type === 'textarea') c = html`<textarea id="${id}" name="${name}" rows="${x.rows || 4}" ${x.max === 0 || x.max === null ? '' : html`maxlength="${x.max || 6000}"`} placeholder="${x.placeholder || ''}" ${a}>${val}</textarea>`;
  else if (type === 'select') c = html`<select id="${id}" name="${name}">${x.options.map(([k, t]) => html`<option value="${k}" ${raw(String(k) === String(val) ? 'selected' : '')}>${t}</option>`)}</select>`;
  else if (type === 'image') c = html`<input id="${id}" type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-image="${name}"><input type="text" name="${name}" value="${val}" placeholder="images/team/name.jpg or https://..." aria-label="${label} location">`;
  else c = html`<input id="${id}" name="${name}" type="${type}" value="${type === 'datetime-local' ? toInput(val) : val}" maxlength="${x.max || 500}" placeholder="${x.placeholder || ''}" autocomplete="${x.auto || 'off'}" ${raw(type === 'number' ? `step="${x.step || 1}" min="${x.min ?? 0}"` : '')} ${a}>`;
  return html`<div class="field"><label for="${id}">${label}</label>${c}${hint}</div>`;
};
export function values(form, fields) {
  const fd = new FormData(form), out = {};
  for (const [name, , type] of fields) out[name] = type === 'checkbox' ? fd.has(name) : type === 'checks' ? fd.getAll(name)
    : type === 'number' ? (fd.get(name) === '' ? null : Number(fd.get(name))) : type === 'datetime-local' ? (fd.get(name) ? new Date(fd.get(name)).toISOString() : null) : String(fd.get(name) ?? '').trim();
  return out;
}
let uploader; export const setUploader = f => { uploader = f; };
// Opens a form in a dialog. save(values) runs on submit; the dialog stays open if it fails, so nothing typed is lost.
export function ask({ title, text, fields = [], value = {}, button = 'Save', danger, save }) {
  return new Promise(done => {
    const d = document.createElement('dialog'); let saved = false;
    put(d, html`<form><h2>${title}</h2>${text && html`<p>${text}</p>`}${fields.map(f => field(f, value))}
      <p class="error" role="alert" hidden></p><div class="row end"><button type="button" class="plain" data-close>Cancel</button><button class="${danger ? 'danger' : 'main'}">${button}</button></div></form>`);
    document.body.append(d);
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); done(saved); });
    on(d, 'submit', 'form', async form => {
      const err = $('.error', form); err.hidden = true;
      try {
        for (const inp of $$('[data-image]', form)) if (inp.files[0]) form.elements[inp.dataset.image].value = await uploader(inp.files[0]);
        await save?.(values(form, fields)); saved = true; d.close();
      } catch (e) { err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); }
    });
    d.showModal();
  });
}

export function download(name, text, type = 'application/json') {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function csv(name, head, rows) {
  // A leading = + - @ (even after spaces/newlines) would run as a formula in Excel, so those cells get a quote mark in front.
  const cell = v => { let s = String(v ?? ''); if (/^[\s]*[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s.trim())) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  download(name, '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
}
