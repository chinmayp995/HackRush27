// The list of problem statements, and one statement with its submission, grievance and leaderboard views.
import { html, $, $$, put, on, md, maths, link, when, toast, field, values, store, uuid, size, ask } from '../lib.js';
import { S, rows, from, rpc, pub, loadProblems, loadUpdates, loadMe, runs, uploadWork, openFile, ACCEPT, ready, maxMembers, needsTeamName, myTeamFor, myPendingInvites, resolveStatementImages, canSeeLeaderboard } from '../api.js';
import { ticker, tabs, chip, statusChip, updateList, submission, grievanceBox, boardTable, inviteInbox } from '../parts.js';

const picked = id => myTeamFor(id);

export async function list() {
  await loadProblems();
  const tracks = [...new Set(S.problems.map(p => p.track))];
  const row = p => html`<li data-track="${p.track}" data-text="${(p.title + p.domain + p.tagline).toLowerCase()}"><a href="#/p/${p.slug}"><span class="name">${p.title}</span><span class="tag">${p.title !== p.domain && html`<b>${p.domain}.</b> `}${p.tagline}</span>
    <span class="state">${picked(p.id) && chip('Your pick', 'wait')}${!p.is_listed && chip('Hidden')}${p.is_released ? chip('Statement out', 'good') : chip('Coming soon')}</span></a></li>`;
  return {
    title: 'Problem statements',
    view: html`<div class="wrap"><h1>Problem statements</h1>
      <div class="filters"><input type="search" placeholder="Search by name or topic" aria-label="Search problem statements"><div class="seg" role="group" aria-label="Track"><button aria-pressed="true" data-t="">All ${S.problems.length}</button>${tracks.map(t => html`<button aria-pressed="false" data-t="${t}">${t}</button>`)}</div></div>
      <ul class="plist">${S.problems.map(row)}</ul><p class="quiet none" hidden>Nothing matches that search. Try a shorter word.</p></div>`,
    start(root) {
      let t = '';
      const apply = () => { const q = $('[type=search]', root).value.trim().toLowerCase(); let n = 0; $$('.plist li', root).forEach(l => { l.hidden = !((!t || l.dataset.track === t) && l.dataset.text.includes(q)); n += !l.hidden; }); $('.none', root).hidden = n > 0; };
      $('[type=search]', root).addEventListener('input', apply);
      on(root, 'click', '[data-t]', b => { t = b.dataset.t; $$('[data-t]', root).forEach(x => x.setAttribute('aria-pressed', x === b)); apply(); });
    },
  };
}

const VIEWS = { statement, submission: submissionView, team: teamView, grievances, leaderboard };
export async function one(slug, tab = 'statement') {
  // Forms and team invites can change at any moment, so interactive views refresh current state.
  if (tab === 'submission' || tab === 'team') await Promise.all([loadProblems(), S.me && loadMe()]);
  else if (!S.problems.some(p => p.slug === slug)) await loadProblems();
  const p = S.problems.find(x => x.slug === slug);
  if (!p) return { title: 'Not found', view: html`<div class="wrap"><h1>No problem statement here</h1><p>It may have been renamed. <a href="#/problems">See the full list</a></p></div>` };
  if (!VIEWS[tab]) tab = 'statement';
  const [updates, view] = await Promise.all([loadUpdates(p.id), VIEWS[tab](p)]);
  const mine = picked(p.id), max = maxMembers(p), myInv = myPendingInvites().filter(i => i.problem_id === p.id);
  const items = [['statement', 'Problem statement']];
  if (max > 1 || mine) items.push(['team', 'Team', myInv.length]);
  items.push(['submission', 'Submission'], ['grievances', 'Grievances']);
  if (p.leaderboard_on || runs(p.id)) items.push(['leaderboard', 'Leaderboard']);
  const student = !S.me || S.me.role === 'student';
  const pickLabel = max === 1 ? 'Register (solo)' : 'Pick this for my team';
  return {
    title: p.title,
    view: html`${ticker(updates)}<div class="phead"><div class="wrap"><p><a href="#/problems">All problem statements</a></p><h1>${p.title}</h1><p class="lead">${p.tagline}</p>
      <div class="row">${chip(max === 1 ? 'Solo (1 person)' : `Up to ${max} per team`)}${mine ? chip(max === 1 ? 'You are registered' : `In team: ${mine.team_name}`, 'good') : student && p.registrations_open ? html`<button class="main" data-pick>${pickLabel}</button>` : student ? html`<span class="quiet">Registration for this one is ${p.is_released ? 'closed' : 'not open yet'}.</span>` : ''}
        ${mine && html`<button class="ghost" data-drop>${max === 1 ? 'Withdraw' : 'Leave / Withdraw'}</button>`}${runs(p.id) && html`<a class="button second" href="#/desk/${p.slug}">Manage</a>`}</div></div>
      ${tabs('/p/' + slug, items, tab)}</div><div class="wrap">${tab !== 'team' && myInv.length ? inviteInbox(myInv, 'You were invited to a team for this problem') : ''}${view.view}</div>`,
    start(root) {
      on(root, 'click', '[data-inv-accept]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invAccept, p_accept: true }); await loadMe(); toast('Joined the team!'); dispatchEvent(new Event('hashchange')); });
      on(root, 'click', '[data-inv-decline]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invDecline, p_accept: false }); await loadMe(); toast('Invite declined.'); dispatchEvent(new Event('hashchange')); });
      on(root, 'click', '[data-pick]', async () => {
        if (!S.me) { store.set('next', '/p/' + slug); location.hash = '/signin'; return; }
        const register = async (teamName = '') => {
          try {
            await rpc('register_for_problem', { p_problem: p.id, p_team_name: teamName });
          } catch (err) {
            if (!/Could not find the function|register_for_problem/i.test(err.message)) throw err;
            if (!S.me.team) { toast('Create or join a team first, then pick a problem statement.'); location.hash = '/me'; return; }
            await rpc('register_problem', { p_problem: p.id });
          }
          await loadMe();
          toast(max === 1 ? 'You are registered.' : 'Team registered! Invite your teammates from the Team tab.');
          location.hash = max > 1 ? `/p/${slug}/team` : `/p/${slug}/submission`;
        };
        if (max === 1) return register('');
        const needName = needsTeamName(p);
        return ask({
          title: `Register for ${p.title}`,
          text: needName
            ? `This problem allows up to ${max} members per team. Choose a team name, then invite your teammates.`
            : `This problem allows pairs (up to 2 people). You can add a team name or leave it blank.`,
          fields: [['name', needName ? 'Team name' : 'Team name (optional)', 'text', { required: needName, max: 40, placeholder: needName ? 'e.g. Binary Bandits' : 'Defaults to member names' }]],
          button: 'Register',
          save: v => register(v.name),
        });
      });
      on(root, 'click', '[data-drop]', () => ask({
        title: mine?.legacy ? `Withdraw from ${p.title}?` : max === 1 ? `Withdraw from ${p.title}?` : `Leave your team for ${p.title}?`,
        text: mine?.legacy ? 'Your whole team leaves this problem statement. You can pick it again while registration is open.' : 'You will leave this problem statement team. If you are the last member, the registration is removed.',
        button: max === 1 ? 'Withdraw' : 'Leave team',
        danger: 1,
        save: async () => {
          if (mine?.legacy) await rpc('withdraw_problem', { p_problem: p.id });
          else await rpc('leave_ps_team', { p_problem: p.id, p_user: S.me.id });
          await loadMe(); toast('Done.'); dispatchEvent(new Event('hashchange'));
        },
      }));
      on(root, 'click', '[data-file]', b => openFile(b.dataset.file, b.dataset.name));
      return view.start?.(root);
    },
  };
}

async function statement(p) {
  const [content, criteria, updates] = await Promise.all([
    p.is_released || runs(p.id) ? pub('body.' + p.id, () => from('problem_content').select('*').eq('problem_id', p.id)) : [],
    p.criteria_visible ? pub('criteria.' + p.id, () => from('criteria').select('*').eq('problem_id', p.id).is('deleted_at', null).order('position')) : [], loadUpdates(p.id)]);
  const c = content[0];
  const bodyHtml = c?.body_md ? md(await resolveStatementImages(c.body_md)) : null;
  return {
    view: html`<div class="split"><article class="prose">${!p.is_released && runs(p.id) && html`<p class="note">Only you and other organisers can see this. Release it from Manage when it is ready.</p>`}
      ${bodyHtml ?? html`<h2>The statement is not out yet</h2><p>It will appear here as soon as it is released. Meanwhile, find teammates and read up on ${p.domain.toLowerCase()}.</p>`}</article>
      <aside>${c?.resources?.length ? html`<h2>Resources</h2><ul class="links">${c.resources.map(r => html`<li>${link(r.url, r.label)}</li>`)}</ul>` : ''}
      ${criteria.length ? html`<h2>How it is marked</h2><ul class="crit">${criteria.map(x => html`<li><b>${x.name}</b><span>${x.max_marks}</span>${x.description && html`<small>${x.description}</small>`}</li>`)}</ul>` : ''}
      ${(p.midcheck_deadline || p.final_deadline) && html`<h2>Deadlines</h2><ul class="crit">${p.midcheck_deadline && html`<li><b>Mid-check</b><span>${when(p.midcheck_deadline)}</span></li>`}${p.final_deadline && html`<li><b>Final</b><span>${when(p.final_deadline)}</span></li>`}</ul>`}
      <h2>Updates</h2>${updateList(updates)}</aside></div>`,
    start: root => {
      const prose = $('.prose', root);
      $$('img, video', prose).forEach(el => {
        const src = el.getAttribute('src') || '';
        if (!src.startsWith('images/statements/')) return;
        const markMissing = () => {
          const box = document.createElement('p');
          box.className = 'missing-media';
          box.textContent = `Missing file: ${src} — add it to images/statements/ in the GitHub repo and push (or re-paste the image in Manage → Statement to embed it directly).`;
          el.replaceWith(box);
        };
        el.addEventListener('error', markMissing, { once: true });
        if (el.tagName === 'IMG' && el.complete && el.naturalWidth === 0) markMissing();
      });
      maths(prose);
    },
  };
}

const NAMES = { midcheck: 'Mid-check', final: 'Final submission' };
async function submissionView(p) {
  const note = (h, t) => ({ view: html`<div class="blank"><h2>${h}</h2><p>${t}</p></div>` });
  if (!S.me) return note('Sign in to submit', html`Submissions belong to your team. <a href="#/signin">Sign in</a>`);
  if (S.me.role !== 'student') return note('This is where teams submit', runs(p.id) ? html`Review what they sent in <a href="#/desk/${p.slug}/submissions">Manage</a>.` : 'Only teams can submit work.');
  const mine = picked(p.id);
  if (!mine) return note(maxMembers(p) === 1 ? 'You have not registered for this problem statement' : 'Your team has not picked this problem statement', p.registrations_open ? 'Use the button above to register.' : 'Registration for it is closed right now.');

  const all = await rows(() => from('submissions').select('*, submission_files(*)').eq('problem_id', p.id).eq('team_id', mine.team_id).order('created_at', { ascending: false }));
  const cur = k => all.find(s => s.kind === k && s.is_current), mid = cur('midcheck'), fin = cur('final'), extra = mine.extra_until && new Date(mine.extra_until) > new Date();
  const isOpen = k => extra || (p[k + '_open'] && !(p[k + '_deadline'] && new Date(p[k + '_deadline']) < new Date()));
  const why = k => k === 'midcheck' ? (mid?.status === 'approved' ? 'done' : isOpen(k) ? '' : p.midcheck_open ? 'The deadline has passed.' : 'The form is not open yet. It appears here as soon as your stakeholder opens it.')
    : !isOpen(k) ? (p.final_open ? 'The deadline has passed.' : 'The form is not open yet. It appears here as soon as your stakeholder opens it.') : p.final_needs_midcheck && mid?.status !== 'approved' ? 'Open, but your mid-check has to be approved first.' : '';
  const key = k => `draft.${mine.team_id}.${p.id}.${k}`;
  const form = k => {
    const last = cur(k) ?? (k === 'final' ? mid : null), d = store.get(key(k)), links = d?.links ?? last?.links ?? [];
    const L = ['Code repository', 'Demo or video', 'Report or slides'], extraLinks = links.filter(l => !L.includes(l.label));
    return html`<form class="panel" data-submit="${k}" ${d ? html`data-dirty` : ''}>${p[k + '_note'] && html`<p class="note pre">${p[k + '_note']}</p>`}
      ${k === 'final' && !cur(k) && mid && !d && html`<p class="note">We started this with your approved mid-check. Update anything that has changed.</p>`}
      ${d && html`<p class="note">You have an unsent draft from this device. <button type="button" class="linkish" data-discard="${k}">Discard it</button></p>`}
      ${field(['title', 'Project title', 'text', { required: 1, max: 140 }], d ?? last ?? {})}
      ${field(['summary', k === 'midcheck' ? 'What have you done so far, and what is left?' : 'What did you build, and how does it work?', 'textarea', { required: 1, rows: 7, max: 6000 }], d ?? last ?? {})}
      <fieldset><legend>Links</legend><small>Make sure anyone with the link can open it.</small>${L.map(l => html`<label class="linkrow"><span>${l}</span><input type="url" data-label="${l}" value="${links.find(x => x.label === l)?.url ?? ''}" placeholder="https://"></label>`)}<label class="linkrow"><span>Anything else</span><input type="url" data-label="Other link" value="${extraLinks[0]?.url ?? ''}" placeholder="https://"></label></fieldset>
      <fieldset><legend>Files</legend><small>Up to 5 files, 10 MB each. PDF, Office, images, text or ZIP.</small><ul class="files"></ul><input type="file" multiple accept="${ACCEPT}" aria-label="Attach files"></fieldset>
      <button class="main">${cur(k) ? 'Submit new version' : k === 'midcheck' ? 'Submit mid-check' : 'Submit final work'}</button></form>`;
  };
  const step = (k, n) => {
    const s = cur(k), w = why(k), old = all.filter(x => x.kind === k && !x.is_current);
    return html`<section class="step ${w === 'done' || (k === 'final' && s) ? 'done' : !w ? 'now' : ''}"><h2><i>${n}</i>${NAMES[k]}</h2>
      <p class="quiet">${extra ? `Your team has extra time until ${when(mine.extra_until)}.` : p[k + '_deadline'] ? `Due ${when(p[k + '_deadline'])}.` : ''}</p>
      ${s && submission(s, s.submission_files, null)}${w === 'done' ? html`<p>Approved. ${!fin && 'The final submission is next.'}</p>` : w ? html`<p class="quiet">${w}</p>` : s ? html`<details class="resend" ${s.status === 'disapproved' || store.get(key(k)) ? html`open` : ''}><summary>Send a new version</summary>${form(k)}</details>` : form(k)}
      ${old.length ? html`<details><summary>Earlier versions (${old.length})</summary>${old.map(x => submission(x, x.submission_files))}</details>` : ''}</section>`;
  };
  return {
    view: html`<div class="steps">${step('midcheck', 1)}${step('final', 2)}</div>`,
    start(root) {
      $$('[data-submit]', root).forEach(f => {
        const k = f.dataset.submit, d = store.get(key(k)); let files = d?.files ?? [], token = d?.token ?? uuid();
        const links = () => $$('[data-label]', f).map(i => ({ label: i.dataset.label, url: i.value.trim() })).filter(l => l.url);
        const save = () => { f.dataset.dirty = 1; store.set(key(k), { title: f.elements.title.value, summary: f.summary.value, links: links(), files, token }); };
        const draw = () => put($('.files', f), files.map((x, i) => html`<li>${x.name} <span class="quiet">${size(x.size)}</span> <button type="button" class="linkish" data-rm="${i}">Remove</button></li>`));
        draw(); f.addEventListener('input', e => { if (e.target.type !== 'file') save(); });
        on(f, 'click', '[data-rm]', b => { files.splice(+b.dataset.rm, 1); draw(); save(); });
        on(f, 'change', '[type=file]', async inp => {
          const chosen = [...inp.files]; inp.value = '';
          if (files.length + chosen.length > 5) throw new Error('You can attach up to 5 files.');
          for (const x of chosen) { const li = document.createElement('li'); li.textContent = `Uploading ${x.name}`; $('.files', f).append(li); try { files.push(await uploadWork(x, p.id, mine.team_id, k)); save(); } finally { draw(); } }
        });
        f.addEventListener('submit', async e => {
          e.preventDefault(); const b = $('button.main', f); if (b.disabled) return;
          if (!links().length && !files.length) return toast('Add at least one link or file.', true);
          b.disabled = true; b.classList.add('working');
          try {
            await rpc('submit_work', { p_problem: p.id, p_kind: k, p_title: f.elements.title.value, p_summary: f.summary.value, p_links: links(), p_files: files, p_token: token }, true);
            store.set(key(k), null); toast(`${NAMES[k]} sent.`); dispatchEvent(new Event('hashchange'));
          } catch (err) { save(); toast(err.message, true); } finally { b.disabled = false; b.classList.remove('working'); }
        });
      });
      on(root, 'click', '[data-discard]', b => { store.set(key(b.dataset.discard), null); dispatchEvent(new Event('hashchange')); });
    },
  };
}

async function teamView(p) {
  const max = maxMembers(p);
  if (!S.me) return { view: html`<div class="blank"><h2>Sign in to manage your team</h2><p><a href="#/signin">Sign in with your IITGN Google account</a> to register, send team requests, or accept invites.</p></div>` };
  if (S.me.role !== 'student') return { view: html`<div class="blank"><h2>Teams for ${p.title}</h2><p>${runs(p.id) ? html`View registered teams in <a href="#/desk/${p.slug}/teams">Manage</a>.` : 'Only students can form teams.'}</p></div>` };
  const mine = picked(p.id);
  const myInv = myPendingInvites().filter(i => i.problem_id === p.id);
  if (!mine) {
    return {
      view: html`${inviteInbox(myInv, 'Pending invites for you')}
        <div class="blank"><h2>${max === 1 ? 'Solo problem statement' : `Form a team (up to ${max} people)`}</h2>
        <p>${p.registrations_open ? 'Click the button above to start your entry, or ask a teammate who already registered to send you an invite.' : 'Registration is currently closed for this problem statement.'}</p></div>`,
    };
  }
  const lead = mine.leader_id === S.me.id;
  const full = mine.members.length >= max;
  const out = mine.pending_outgoing ?? [];
  return {
    view: html`<div class="split">
      <section>
        <h2>${max === 1 ? 'Solo entry' : mine.team_name} ${chip(`${mine.members.length} of ${max}`)}</h2>
        ${!mine.legacy && lead && max > 1 && html`<p><button class="plain" data-rename>Rename team</button></p>`}
        <ul class="team-members">${mine.members.map(m => html`<li><div><b>${m.name || m.email}</b>${m.id === mine.leader_id && chip('Leader')}<small>${m.email}</small></div>
          ${!mine.legacy && m.id !== S.me.id && lead && html`<button class="linkish" data-remove="${m.id}" data-name="${m.name || m.email}">Remove</button>`}</li>`)}</ul>
        ${!mine.legacy && html`<p class="row"><button class="linkish" data-remove="${S.me.id}">${max === 1 ? 'Withdraw' : 'Leave this team'}</button></p>`}
      </section>
      <aside class="team">
        ${mine.legacy ? html`<h2>Team invites</h2><p class="quiet">This team uses the shared team dashboard. <a href="#/me">Open Dashboard</a> to manage members.</p>`
        : max === 1 ? html`<h2>Solo entry</h2><p class="quiet">This problem statement allows only 1 person per entry.</p>`
        : full ? html`<h2>Team is full</h2><p class="quiet">You have all ${max} members for ${p.title}.</p>`
        : html`<h2>Invite a teammate</h2><p class="quiet">They will get a notification and must accept. Once in a team for ${p.title}, a person cannot join another team for this same problem.</p>
          <form data-invite>${field(['identifier', 'IITGN email or username', 'text', { required: 1, placeholder: 'name@iitgn.ac.in or username' }])}<button class="main">Send invite</button></form>`}
        ${out.length ? html`<h3>Pending invites sent</h3><ul class="mini-list">${out.map(i => html`<li><span><b>${i.to_name || i.to_email}</b><small>${i.to_email}</small></span><button class="linkish" data-inv-cancel="${i.id}">Cancel</button></li>`)}</ul>` : ''}
        <p style="margin-top:1rem"><button type="button" class="plain" data-team-refresh>Refresh team &amp; invites</button></p>
      </aside>
    </div>`,
    start(root) {
      const again = async m => { await loadMe(); toast(m); dispatchEvent(new Event('hashchange')); };
      on(root, 'click', '[data-team-refresh]', () => again('Refreshed.'));
      on(root, 'submit', '[data-invite]', async f => {
        await rpc('invite_to_ps_team', { p_problem: p.id, p_identifier: f.identifier.value.trim() });
        await again('Invite sent! They will see it on their dashboard.');
      });
      on(root, 'click', '[data-inv-cancel]', async b => {
        await rpc('cancel_team_invite', { p_invite: b.dataset.invCancel });
        await again('Invite cancelled.');
      });
      on(root, 'click', '[data-rename]', () => ask({
        title: 'Rename team',
        fields: [['name', 'Team name', 'text', { required: needsTeamName(p), max: 40 }]],
        value: { name: mine.team_name },
        save: async v => { await rpc('rename_ps_team', { p_problem: p.id, p_name: v.name }); await again('Team name updated.'); },
      }));
      on(root, 'click', '[data-remove]', b => {
        const me = b.dataset.remove === S.me.id;
        return ask({
          title: me ? 'Leave this team?' : `Remove ${b.dataset.name}?`,
          text: me ? `You can join another team for ${p.title} if you accept an invite or register again.` : `They will be removed from this team for ${p.title}.`,
          button: me ? 'Leave team' : 'Remove',
          danger: 1,
          save: async () => { await rpc('leave_ps_team', { p_problem: p.id, p_user: b.dataset.remove }); await again('Done.'); },
        });
      });
    },
  };
}

async function grievances(p) {
  if (!S.me) return { view: html`<div class="blank"><h2>Sign in to raise a grievance</h2><p><a href="#/signin">Sign in</a> and your stakeholder will be able to reply to you here.</p></div>` };
  if (S.me.role !== 'student') return { view: html`<div class="blank"><h2>Grievances from teams</h2><p>${runs(p.id) ? html`Answer them in <a href="#/desk/${p.slug}/grievances">Manage</a>.` : 'Only this statement\'s stakeholder can read them.'}</p></div>` };
  return grievanceBox(p.id, { canRaise: p.is_released || picked(p.id) });
}

async function leaderboard(p) {
  if (!p.leaderboard_on && !runs(p.id)) return { view: html`<div class="blank"><h2>The leaderboard is off</h2><p>It appears here when your stakeholder turns it on.</p></div>` };
  if (!canSeeLeaderboard(p)) return { view: html`<div class="blank"><h2>Sign in to view this leaderboard</h2><p>Only signed-in participants can view rankings for ${p.title}. <a href="#/signin">Sign in</a></p></div>` };
  const b = await rpc('leaderboard', { p_problem: p.id }, true);
  return { view: html`${!p.leaderboard_on && html`<p class="note">Teams cannot see this. Turn it on from Manage.</p>`}${p.leaderboard_on && !p.leaderboard_public && runs(p.id) && html`<p class="note">Visible to signed-in members only. An admin can make it public in Admin → Problem statements or Switches.</p>`}${boardTable(b, 500, p.leaderboard_show_members)}` };
}
