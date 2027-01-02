// Pieces shared by several pages.
import { html, $, put, link, when, ago, on, toast, field, values, plural } from './lib.js';
import { rpc, rows, from, S, runs, isAdmin } from './api.js';

export const chip = (text, kind = '') => html`<span class="chip ${kind}">${text}</span>`;
export const STATUS = { waiting: ['Waiting for review', 'wait'], approved: ['Approved', 'good'], disapproved: ['Needs changes', 'bad'] };
export const statusChip = s => s ? chip(...STATUS[s]) : chip('Not submitted');
export const tabs = (base, items, now) => html`<nav class="tabs" aria-label="Sections">${items.map(([k, t, n]) => html`<a href="#${base}/${k}" ${k === now ? html`aria-current="page"` : ''}>${t}${n ? html` <b>${n}</b>` : ''}</a>`)}</nav>`;

// The moving updates bar. It stops while you point at it, and has a pause button.
export function ticker(updates) {
  if (!updates.length) return '';
  const line = hide => html`<span class="line" ${hide ? html`aria-hidden="true"` : ''}>${updates.map(u => html`<span class="item">${u.is_pinned ? html`<b>Pinned</b> ` : ''}${u.link ? (hide ? u.body : link(u.link, u.body)) : u.body} <time>${ago(u.created_at)}</time></span>`)}</span>`;
  const secs = Math.max(22, updates.reduce((n, u) => n + u.body.length, 0) * .16);
  return html`<section class="ticker" aria-label="Updates"><strong>Updates</strong><div class="belt"><div class="run" style="animation-duration:${secs}s">${line()}${line(1)}</div></div><button class="ghost" data-pause aria-pressed="false">Pause</button></section>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pause]'); if (!b) return;
  const stop = b.closest('.ticker').classList.toggle('stopped'); b.textContent = stop ? 'Play' : 'Pause'; b.setAttribute('aria-pressed', stop);
});
export const updateList = updates => updates.length ? html`<ul class="updates">${updates.map(u => html`<li>${u.is_pinned && chip('Pinned', 'wait')} ${u.link ? link(u.link, u.body) : u.body}<time>${when(u.created_at)}</time></li>`)}</ul>` : html`<p class="quiet">No updates yet.</p>`;

// One version of a submission, for teams and organisers alike.
export const submission = (s, files, extra) => html`<article class="sub">
  <header><h3>${s.title}</h3>${s.kind === 'midcheck' ? statusChip(s.status) : chip('Received', 'good')}<span class="quiet">Version ${s.version}, ${when(s.created_at)}</span></header>
  <p class="pre">${s.summary}</p>
  ${(s.links.length || files.length) ? html`<ul class="links">${s.links.map(l => html`<li><b>${l.label}</b> ${link(l.url, l.url.replace(/^https?:\/\//, ''))}</li>`)}${files.map(f => html`<li><b>File</b> <button class="linkish" data-file="${f.path}" data-name="${f.name}">${f.name}</button></li>`)}</ul>` : ''}
  ${s.feedback && html`<div class="feedback"><b>Feedback</b><p class="pre">${s.feedback}</p></div>`}${extra}</article>`;

// Grievance threads. scope: a problem id, or null for general ones.
export async function grievanceBox(scope, { staff, canRaise }) {
  const F = [['subject', 'Subject', 'text', { required: 1, max: 160 }], ['body', 'What is wrong?', 'textarea', { required: 1, max: 4000, hint: 'Include what you tried and any links. Your team and the organisers can read this.' }]];
  const load = async () => {
    const q = () => { const x = from('grievances').select('*, grievance_replies(*)').order('created_at', { ascending: false }).order('id', { referencedTable: 'grievance_replies' }).limit(200); return scope ? x.eq('problem_id', scope) : x.is('problem_id', null); };
    const all = S.me ? await rows(q) : [], rank = { open: 0, 'in progress': 1, resolved: 2 };
    if (staff) all.sort((a, b) => rank[a.status] - rank[b.status]);
    return all.length ? all.map(g => html`<details class="griev" ${staff && g.status === 'open' ? html`open` : ''}><summary><span>${g.subject}</span>${chip(g.status[0].toUpperCase() + g.status.slice(1), { open: 'bad', 'in progress': 'wait', resolved: 'good' }[g.status])}<time>${ago(g.created_at)}</time></summary>
      <p class="pre">${g.body}</p>${g.grievance_replies.map(r => html`<div class="reply ${r.from_staff ? 'staff' : ''}"><b>${r.author_name}${r.from_staff && ' (organiser)'}</b> <time>${ago(r.created_at)}</time><p class="pre">${r.body}</p></div>`)}
      <form data-reply="${g.id}"><label>Reply<textarea name="body" rows="2" maxlength="4000"></textarea></label><div class="row">
        <button class="main">Send reply</button>${staff ? html`<label class="inline">Status <select name="status">${['open', 'in progress', 'resolved'].map(x => html`<option ${x === g.status ? html`selected` : ''}>${x}</option>`)}</select></label>` : g.status !== 'resolved' ? html`<button class="plain" name="status" value="resolved">Mark as resolved</button>` : ''}</div></form></details>`)
      : html`<p class="quiet">${staff ? 'No grievances. A quiet inbox is a good sign.' : 'You have not raised any grievances here.'}</p>`;
  };
  return {
    view: html`${canRaise && html`<form class="panel narrow" data-raise><h2>Raise a grievance</h2>${F.map(f => field(f))}<button class="main">Send grievance</button></form>`}<div data-threads>${await load()}</div>`,
    start(root) {
      const again = async () => put($('[data-threads]', root), await load());
      on(root, 'submit', '[data-raise]', async f => { const v = values(f, F); await rpc('raise_grievance', { p_problem: scope, p_subject: v.subject, p_body: v.body }); f.reset(); toast('Grievance sent.'); await again(); });
      on(root, 'submit', '[data-reply]', async (f, e) => {
        const status = e.submitter?.name === 'status' ? e.submitter.value : f.elements.status?.tagName === 'SELECT' ? f.elements.status.value : null, body = f.body.value.trim();
        if (!body && !status) throw new Error('Write a reply first.');
        await rpc('answer_grievance', { p_id: f.dataset.reply, p_body: body, p_status: status }); toast('Saved.'); await again();
      });
      if (staff) on(root, 'change', 'select[name=status]', async s => { await rpc('answer_grievance', { p_id: s.form.dataset.reply, p_body: '', p_status: s.value }); toast(`Marked as ${s.value}.`); await again(); });
    },
  };
}

export function boardTable(b, limit = 500, showMembers = false) {
  if (!b.rows.length) return html`<p class="quiet">No marks have been entered yet.</p>`;
  const show = Boolean(showMembers || b.show_members);
  return html`<table class="board"><thead><tr><th>Rank</th><th>Team</th><th class="num">Marks out of ${b.out_of}</th></tr></thead><tbody>${b.rows.slice(0, limit).map(r => html`<tr class="${r.mine ? 'mine' : ''}"><td>${r.rank}</td><td>${r.team}${r.mine && ' (you)'}${show && r.members?.length ? html`<small class="quiet">${r.members.join(', ')}</small>` : ''}<span class="meter" style="--w:${b.out_of ? r.total / b.out_of * 100 : 0}%"></span></td><td class="num">${r.total}</td></tr>`)}</tbody></table>`;
}

export function inviteInbox(invites, heading = 'Team invites') {
  if (!invites?.length) return '';
  return html`<section class="panel invites" aria-label="${heading}"><h2>${heading}</h2><ul class="invite-list">${invites.map(i => html`<li><div><b>${i.team_name}</b> <span class="quiet">for <a href="#/p/${i.problem_slug}">${i.problem_title}</a></span><small>Invited by ${i.from_name || i.from_email} · ${ago(i.created_at)}</small></div><div class="row"><button class="main" data-inv-accept="${i.id}">Accept</button><button class="plain" data-inv-decline="${i.id}">Decline</button></div></li>`)}</ul></section>`;
}
