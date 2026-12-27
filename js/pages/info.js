import { html, $, on, md, link, url } from '../lib.js';
import { S, list, loadProblems, rpc, isAdmin, ready, canSeeLeaderboard } from '../api.js';
import { boardTable, grievanceBox } from '../parts.js';

export async function leaderboards() {
  await loadProblems();
  const live = ready ? S.problems.filter(p => p.leaderboard_on) : [];
  const boards = await Promise.all(live.map(p => canSeeLeaderboard(p) ? rpc('leaderboard', { p_problem: p.id }, true).catch(() => ({ rows: [], out_of: 0 })) : null));
  return { title: 'Leaderboards', view: html`<div class="wrap"><h1>Leaderboards</h1>${live.length ? html`<p>Top ten for each problem statement that has its board turned on.</p><div class="boards">${live.map((p, i) => html`<section><h2><a href="#/p/${p.slug}/leaderboard">${p.title}</a></h2>${boards[i] ? boardTable(boards[i], 10, p.leaderboard_show_members) : html`<p class="quiet"><a href="#/signin">Sign in</a> to view rankings for this problem statement.</p>`}</section>`)}</div>`
    : html`<div class="blank"><h2>No boards are live</h2><p>Each problem statement has its own. It shows up here when the stakeholder or an admin turns it on.</p></div>`}</div>` };
}

const SECTIONS = [['organiser', 'Organisers'], ['member', 'Team members'], ['stakeholder', 'Problem statement stakeholders']];
export async function people() {
  const all = await list('people'), initials = n => n.split(/\s+/).slice(0, 2).map(w => w[0]).join('');
  return { title: 'Team', view: html`<div class="wrap"><h1>Team</h1><p>The people to look for when something breaks, including you.</p>${isAdmin() && html`<p><a href="#/admin/content">Edit this page</a></p>`}
    ${SECTIONS.map(([k, t]) => { const ps = all.filter(p => p.section === k); return ps.length ? html`<section class="people"><h2>${t}</h2><ul>${ps.map(p => html`<li>${p.photo_url ? html`<img src="${url(p.photo_url)}" alt="${p.name}" loading="lazy" width="96" height="96">` : html`<span class="noface" aria-hidden="true">${initials(p.name)}</span>`}<div><b>${p.name}</b><span>${p.title}</span>${p.phone && link('tel:' + p.phone.replace(/[^+\d]/g, ''), p.phone)}${p.email && link('mailto:' + p.email, p.email)}${p.link && link(p.link, 'LinkedIn')}</div></li>`)}</ul></section>` : ''; })}</div>` };
}

export async function faq() {
  const all = await list('faqs'), box = S.me?.role === 'student' ? await grievanceBox(null, { canRaise: true }) : null;
  return { title: 'FAQ', view: html`<div class="wrap reading"><h1>Questions people ask</h1>${all.map((f, i) => html`<details class="faq" ${i === 0 ? html`open` : ''}><summary>${f.question}</summary><div class="prose">${md(f.answer)}</div></details>`)}
    ${S.event.faq_url && html`<p>${link(S.event.faq_url, 'Read the full FAQ document')}</p>`}${box && html`<h2 class="gap">Something else?</h2><p>For food, rooms, teams or accounts, write to the admins here. For a problem statement, use the Grievances tab on its page.</p>${box.view}`}</div>`, start: root => box?.start(root) };
}
