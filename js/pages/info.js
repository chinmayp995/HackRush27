import { html, raw, $, on, md, link, url } from '../lib.js';
import { S, list, loadProblems, rpc, isAdmin, ready, canSeeLeaderboard } from '../api.js';
import { boardTable, grievanceBox } from '../parts.js';

export async function leaderboards() {
  await loadProblems();
  const live = ready ? S.problems.filter(p => p.leaderboard_on) : [];
  const boards = await Promise.all(live.map(p => canSeeLeaderboard(p) ? rpc('leaderboard', { p_problem: p.id }, true).catch(() => ({ rows: [], out_of: 0 })) : null));
  return { title: 'Leaderboards', view: html`<div class="wrap"><h1>Leaderboards</h1>${live.length ? html`<p>Top ten for each problem statement that has its board turned on.</p><div class="boards">${live.map((p, i) => html`<section><h2><a href="#/p/${p.slug}/leaderboard">${p.title}</a></h2>${boards[i] ? boardTable(boards[i], 10, p.leaderboard_show_members) : html`<p class="quiet"><a href="#/signin">Sign in</a> to view rankings for this problem statement.</p>`}</section>`)}</div>`
    : html`<div class="blank"><h2>No boards are live</h2><p>Each problem statement has its own. It shows up here when the stakeholder or an admin turns it on.</p></div>`}</div>` };
}

const ICON_PHONE = raw('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>');
const ICON_MAIL = raw('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>');
const ICON_LINKEDIN = raw('<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>');
const iconBtn = (href, icon, label, cls = '') => html`<a class="icon-btn ${cls}" href="${url(href)}" target="${href.startsWith('http') ? '_blank' : '_self'}" ${href.startsWith('http') ? html`rel="noopener noreferrer"` : ''} aria-label="${label}" title="${label}">${icon}</a>`;

const SECTIONS = [
  ['organiser', 'Organisers', 'Leading the 10th edition from zero to demo day.'],
  ['member', 'Team members', 'The builders, planners and problem-solvers keeping everything running.'],
  ['stakeholder', 'Problem statement stakeholders', 'Mentors and authors guiding each challenge domain.'],
];
export async function people() {
  const all = await list('people');
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  return {
    title: 'Team',
    view: html`
      <section class="team-hero">
        <div class="wrap">
          <span class="team-eyebrow">HackRush ’27 · 10th Edition</span>
          <h1>The Crew</h1>
          <p class="team-sub">The people to look for when you have a question, a wild idea, or a bug at 3 AM.</p>
          <div class="team-meta">
            <span><b>${all.length}</b> ${all.length === 1 ? 'person' : 'people'}</span>
            ${isAdmin() && html`<a class="button second" href="#/admin/content">Edit team page</a>`}
          </div>
        </div>
      </section>
      <div class="wrap team-wrap">
        ${SECTIONS.map(([k, t, desc]) => {
          const ps = all.filter(p => p.section === k);
          if (!ps.length) return '';
          return html`<section class="album-sec">
            <header class="album-head">
              <div>
                <h2>${t}</h2>
                <p>${desc}</p>
              </div>
              <span class="album-count">${String(ps.length).padStart(2, '0')}</span>
            </header>
            <ul class="team-album">${ps.map((p, idx) => html`
              <li class="album-card">
                <div class="album-photo">
                  ${p.photo_url
                    ? html`<img src="${url(p.photo_url)}" alt="${p.name}" loading="lazy" width="600" height="600">`
                    : html`<div class="album-monogram" aria-hidden="true"><span>${initials(p.name)}</span></div>`}
                  <span class="album-num" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
                </div>
                <div class="album-stripe" aria-hidden="true"></div>
                <div class="album-body">
                  <h3>${p.name}</h3>
                  ${p.title && html`<p class="album-role">${p.title}</p>`}
                  ${(p.phone || p.email || p.link) ? html`<div class="album-dock">
                    ${p.phone && p.phone.replace(/[^+\d]/g, '').length >= 7 && iconBtn('tel:' + p.phone.replace(/[^+\d]/g, ''), ICON_PHONE, `Call ${p.phone}`)}
                    ${p.email && iconBtn('mailto:' + p.email, ICON_MAIL, `Email ${p.email}`)}
                    ${p.link && iconBtn(p.link, ICON_LINKEDIN, `${p.name} on LinkedIn`, 'linkedin')}
                  </div>` : ''}
                </div>
              </li>`)}
            </ul>
          </section>`;
        })}
        ${!all.length ? html`<div class="blank"><h2>Team directory is coming soon</h2><p>Check back shortly.</p></div>` : ''}
      </div>`,
  };
}

export async function faq() {
  const all = await list('faqs'), box = S.me?.role === 'student' ? await grievanceBox(null, { canRaise: true }) : null;
  return { title: 'FAQ', view: html`<div class="wrap reading"><h1>Questions people ask</h1>${all.map((f, i) => html`<details class="faq" ${i === 0 ? html`open` : ''}><summary>${f.question}</summary><div class="prose">${md(f.answer)}</div></details>`)}
    ${S.event.faq_url && html`<p>${link(S.event.faq_url, 'Read the full FAQ document')}</p>`}${box && html`<h2 class="gap">Something else?</h2><p>For food, rooms, teams or accounts, write to the admins here. For a problem statement, use the Grievances tab on its page.</p>${box.view}`}</div>`, start: root => box?.start(root) };
}
