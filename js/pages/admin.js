// Admin pages.
import { html, $, $$, put, on, toast, field, values, ask, csv, download, when, ago, link, size, plural } from '../lib.js';
import { S, rpc, rows, from, loadProblems, loadEvent, loadMe } from '../api.js';
import { tabs, chip, grievanceBox } from '../parts.js';
import { overviewTable, updatesBox, SWITCHES } from './desk.js';
import { render } from '../app.js';

const TABS = [['overview', 'Overview'], ['problems', 'Problem statements'], ['accounts', 'Accounts'], ['teams', 'Teams'], ['updates', 'Main page updates'], ['content', 'Site content'], ['grievances', 'General grievances'], ['activity', 'Activity'], ['safety', 'Backup and restore']];
const V = { overview, problems, accounts, teams, updates: () => updatesBox(null), content, grievances: () => grievanceBox(null, { staff: true }), activity, safety };
export default async function (tab = 'overview') {
  await loadProblems(); if (!V[tab]) tab = 'overview';
  const v = await V[tab]();
  return { title: 'Admin', view: html`<div class="phead work-head"><div class="wrap wide"><h1>Admin</h1></div>${tabs('/admin', TABS, tab)}</div><div class="wrap wide">${v.view}</div>`, start: v.start };
}
const redo = m => { if (m) toast(m); return render({ quiet: true }); };
const psOptions = () => S.problems.map(p => [p.id, p.title]);

async function overview() {
  const [c, data] = await Promise.all([rpc('admin_counts', {}, true), rpc('staff_overview', {}, true)]), sum = k => data.reduce((n, d) => n + d[k], 0);
  return {
    view: html`<dl class="facts-row"><div><dt>Students</dt><dd>${c.students}</dd></div><div><dt>In a team</dt><dd>${c.in_team}</dd></div><div><dt>Teams</dt><dd>${c.teams}</dd></div><div><dt>Active in the last 10 min</dt><dd>${c.online}</dd></div><div><dt>Mid-checks to review</dt><dd>${sum('mid_waiting')}</dd></div><div><dt>Finals received</dt><dd>${sum('finals')}</dd></div><div><dt>Open grievances</dt><dd>${sum('grievances') + c.general_grievances}</dd></div></dl>
      <p class="quiet">Database ${size(c.db_bytes)}, files ${size(c.file_bytes)}. Supabase's free plan allows 500 MB and 1 GB.</p>${overviewTable(data)}
      <h2>Switch something for every problem statement</h2><div class="row bulk">${SWITCHES.filter(s => s[0] !== 'final_needs_midcheck').map(([k, t]) => html`<div><b>${t}</b><button class="plain" data-all="${k}" data-v="true">On</button><button class="plain" data-all="${k}" data-v="false">Off</button></div>`)}</div>`,
    start(root) { on(root, 'click', '[data-all]', b => { const t = SWITCHES.find(s => s[0] === b.dataset.all)[1], v = b.dataset.v === 'true'; return ask({ title: `${t}: ${v ? 'on' : 'off'} everywhere?`, text: `This changes all ${S.problems.length} problem statements at once.`, button: v ? 'Turn on for all' : 'Turn off for all', save: async () => { await rpc('set_switches', { p_problem: null, p: { [b.dataset.all]: v } }); await redo('Done.'); } }); }); },
  };
}

async function problems() {
  const F = [['title', 'Title', 'text', { required: 1, max: 160 }], ['domain', 'Domain', 'text', { required: 1, max: 80 }], ['slug', 'Web address', 'text', { required: 1, max: 60, hint: 'Small letters, numbers and hyphens, like web-development' }], ['track', 'Track', 'text', { required: 1, max: 60, hint: 'Statements with the same track are grouped on the home page.' }], ['position', 'Order in the list', 'number'],
    ['max_members', 'Maximum people per team', 'number', { min: 1, hint: '1 = solo, 2 = pair (team name optional), 3+ = team name required.' }],
    ['max_teams', 'Maximum teams (empty for no limit)', 'number', { min: 1 }],
    ['leaderboard_public', 'Allow viewing leaderboard without signing in', 'checkbox', { hint: 'Only applies when the live leaderboard switch is on.' }],
    ['is_listed', 'Show it on the site', 'checkbox']];
  const send = (id, v, x = {}) => rpc('admin_save_problem', { p_id: id, p: { ...v, max_teams: v.max_teams ?? '', max_members: v.max_members || 4, ...x } });
  return {
    view: html`<div class="row end"><button class="main" data-new>Add a problem statement</button></div><div class="scroll"><table><thead><tr><th class="num">Order</th><th>Title</th><th>Track</th><th>Address</th><th class="num">Team size</th><th>Limit</th><th></th></tr></thead><tbody>${S.problems.map((p, i) => html`<tr><td class="num">${p.position}</td><td><a href="#/desk/${p.slug}">${p.title}</a> ${!p.is_listed && chip('Hidden')}</td><td>${p.track}</td><td>${p.slug}</td><td class="num">${p.max_members ?? (S.event.team_max || 4)}</td><td>${p.max_teams ?? 'None'}</td><td class="acts"><a href="#/desk/${p.slug}/statement">Write</a><button class="linkish" data-edit="${i}">Edit</button><button class="linkish" data-del="${i}">Delete</button></td></tr>`)}</tbody></table></div>`,
    start(root) {
      on(root, 'click', '[data-new]', () => ask({ title: 'Add a problem statement', fields: F, value: { track: 'Software and AI', position: S.problems.length + 1, max_members: S.event.team_max || 4, is_listed: true }, button: 'Add', save: async v => { await send(null, v); await redo('Added. Assign a stakeholder from Accounts.'); } }));
      on(root, 'click', '[data-edit]', b => { const p = S.problems[+b.dataset.edit]; return ask({ title: 'Edit ' + p.title, fields: F, value: { ...p, max_members: p.max_members ?? (S.event.team_max || 4) }, save: async v => { await send(p.id, v); await redo('Saved.'); } }); });
      on(root, 'click', '[data-del]', b => { const p = S.problems[+b.dataset.del]; return ask({ title: `Delete ${p.title}?`, text: 'It disappears from the site. Its teams, submissions and marks are kept, and you can restore it from Backup and restore.', button: 'Delete', danger: 1, save: async () => { await rpc('admin_save_problem', { p_id: p.id, p: { delete: true } }); await redo('Deleted.'); } }); });
    },
  };
}

const easyPassword = () => { const w = 'chai lab mango river kite piano tiger lotus copper monsoon cricket banyan comet saffron violet canyon'.split(' '), r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n; return [w[r(16)], w[r(16)], w[r(16)], 100 + r(900)].join('-'); };
async function accounts() {
  let search = '', role = '', at = 0, data;
  const ps = Object.fromEntries(psOptions()), RUNS = ['problems', 'Problem statements they look after', 'checks', { options: psOptions() }];
  const table = () => html`<p class="quiet">${plural(data.total, 'account')}</p><div class="scroll"><table><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Team or statements</th><th>Last seen</th><th></th></tr></thead><tbody>${data.rows.map((u, i) => html`<tr><td><b>${u.full_name || 'No name yet'}</b><small>${u.email.endsWith('.local') ? '' : u.email}</small></td><td>${u.username || '-'}</td><td>${chip(u.role[0].toUpperCase() + u.role.slice(1), u.role === 'admin' ? 'bad' : u.role === 'stakeholder' ? 'wait' : '')}${!u.is_active && chip('Blocked', 'bad')}</td><td>${u.role === 'stakeholder' ? u.runs.map(r => ps[r]).filter(Boolean).join(', ') || 'None assigned' : u.team || '-'}</td><td>${u.last_seen_at ? ago(u.last_seen_at) : 'Never'}</td><td class="acts"><button class="linkish" data-edit="${i}">Edit</button><button class="linkish" data-pw="${i}">Reset password</button><a href="#/admin/activity?u=${u.id}">Activity</a></td></tr>`)}</tbody></table></div>
    <div class="row">${at > 0 && html`<button class="plain" data-page="-50">Previous</button>`}${at + 50 < data.total && html`<button class="plain" data-page="50">Next</button>`}</div>`;
  const get = async () => { data = await rpc('admin_users', { p_search: search, p_role: role, p_offset: at }, true); }; await get();
  return {
    view: html`<div class="filters"><input type="search" placeholder="Name, email, roll number, team" aria-label="Search accounts"><select aria-label="Role"><option value="">Everyone</option><option value="student">Students</option><option value="stakeholder">Stakeholders</option><option value="admin">Admins</option></select><button class="main" data-add>Add a stakeholder or admin</button><button class="plain" data-csv>Download all as CSV</button></div><div data-table>${table()}</div>`,
    start(root) {
      const again = async () => { await get(); put($('[data-table]', root), table()); }; let t;
      $('[type=search]', root).addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { search = e.target.value; at = 0; again().catch(x => toast(x.message, true)); }, 300); });
      on(root, 'change', '.filters select', async s => { role = s.value; at = 0; await again(); });
      on(root, 'click', '[data-page]', async b => { at += +b.dataset.page; await again(); });
      on(root, 'click', '[data-add]', () => { const pw = easyPassword(); return ask({ title: 'Add a stakeholder or admin', text: 'Give them the username and password. They can change the password from Account.', button: 'Create account', value: { role: 'stakeholder', password: pw },
        fields: [['full_name', 'Full name', 'text', { required: 1 }], ['username', 'Username', 'text', { required: 1, max: 24 }], ['password', 'Starting password', 'text', { required: 1, max: 72, hint: 'Copy this now. It cannot be shown again.' }], ['email', 'IITGN email (optional)', 'email', { hint: 'With this they can also sign in through Google.' }], ['role', 'Role', 'select', { options: [['stakeholder', 'Stakeholder'], ['admin', 'Admin']] }], RUNS],
        save: async v => { await rpc('admin_create_user', { p_username: v.username, p_password: v.password, p_full_name: v.full_name, p_role: v.role, p_email: v.email, p_problems: v.problems }); toast(`Account created for ${v.username}.`); await again(); } }); });
      on(root, 'click', '[data-edit]', b => { const u = data.rows[+b.dataset.edit]; return ask({ title: u.full_name || u.email, text: 'Unticking "Can sign in" blocks this person at once, on every device.', value: { ...u, problems: u.runs }, fields: [['full_name', 'Full name', 'text', { required: 1 }], ['username', 'Username', 'text', { max: 24 }], ['role', 'Role', 'select', { options: [['student', 'Student'], ['stakeholder', 'Stakeholder'], ['admin', 'Admin']] }], ['is_active', 'Can sign in', 'checkbox'], RUNS],
        save: async v => { await rpc('admin_update_user', { p_id: u.id, p_full_name: v.full_name, p_username: v.username, p_role: v.role, p_active: v.is_active, p_problems: v.problems }); toast('Saved.'); await again(); } }); });
      on(root, 'click', '[data-pw]', b => { const u = data.rows[+b.dataset.pw]; return ask({ title: `New password for ${u.full_name || u.email}`, text: 'They are signed out everywhere and have to use the new one.', button: 'Reset password', value: { p: easyPassword() }, fields: [['p', 'New password', 'text', { required: 1, max: 72, hint: 'Copy this now. It cannot be shown again.' }]], save: async v => { await rpc('admin_set_password', { p_id: u.id, p_password: v.p }); toast('Password reset.'); } }); });
      on(root, 'click', '[data-csv]', async () => { const all = []; for (let i = 0; ; i += 50) { const d = await rpc('admin_users', { p_search: search, p_role: role, p_offset: i }, true); all.push(...d.rows); if (all.length >= d.total || !d.rows.length) break; } csv('hackrush-accounts.csv', ['Name', 'Username', 'Email', 'Role', 'Roll number', 'Programme', 'Phone', 'Team', 'Last seen'], all.map(u => [u.full_name, u.username, u.email, u.role, u.roll_no, u.programme, u.phone, u.team, u.last_seen_at ? when(u.last_seen_at) : ''])); });
    },
  };
}

async function teams() {
  const all = await rpc('admin_teams', {}, true), ps = Object.fromEntries(psOptions());
  return {
    view: html`<div class="filters"><input type="search" placeholder="Team or member" aria-label="Search teams"><button class="plain" data-csv>Download as CSV</button></div><div class="scroll"><table><thead><tr><th>Team</th><th>Members</th><th>Problem statement</th><th>Join code</th><th></th></tr></thead><tbody>${all.map((t, i) => html`<tr data-text="${(t.name + t.members.map(m => m.name + m.email).join('')).toLowerCase()}"><td><b>${t.name}</b></td><td>${t.members.map(m => html`<div>${m.name || m.email}${m.id === t.leader_id && ' (leader)'}</div>`)}</td><td>${t.problems.map(x => ps[x]).filter(Boolean).join(', ') || 'None'}</td><td>${t.join_code}</td><td class="acts"><button class="linkish" data-edit="${i}">Edit</button><button class="linkish" data-del="${i}">Delete</button></td></tr>`)}</tbody></table></div>${!all.length ? html`<p class="quiet">No teams yet. Students create them from their dashboard.</p>` : ''}`,
    start(root) {
      const send = (t, x) => rpc('admin_edit_team', { p_team: t.id, p_name: null, p_add_email: null, p_remove: null, p_problems: null, p_delete: false, ...x });
      $('[type=search]', root).addEventListener('input', e => $$('tr[data-text]', root).forEach(r => { r.hidden = !r.dataset.text.includes(e.target.value.toLowerCase()); }));
      on(root, 'click', '[data-edit]', b => { const t = all[+b.dataset.edit]; return ask({ title: 'Edit ' + t.name, value: t, fields: [['name', 'Team name', 'text', { required: 1, max: 40 }], ['add', 'Add a student (email or username)', 'text'], ['remove', 'Remove a member', 'select', { options: [['', 'Nobody'], ...t.members.map(m => [m.id, m.name || m.email])] }], ['problems', 'Problem statements', 'checks', { options: psOptions() }]], save: async v => { await send(t, { p_name: v.name, p_add_email: v.add, p_remove: v.remove || null, p_problems: v.problems }); await redo('Saved.'); } }); });
      on(root, 'click', '[data-del]', b => { const t = all[+b.dataset.del]; return ask({ title: `Delete ${t.name}?`, text: 'Its submissions and marks are kept, and you can restore it from Backup and restore.', button: 'Delete', danger: 1, save: async () => { await send(t, { p_delete: true }); await redo('Deleted.'); } }); });
      on(root, 'click', '[data-csv]', () => csv('hackrush-teams.csv', ['Team', 'Name', 'Email', 'Leader', 'Problem statements'], all.flatMap(t => t.members.map(m => [t.name, m.name, m.email, m.id === t.leader_id ? 'yes' : '', t.problems.map(x => ps[x]).join(', ')]))));
    },
  };
}

// ── Site content ── one small editor for every list on the site
const LISTS = {
  people: ['Team page', 'person', p => p.name, [['section', 'Section', 'select', { options: [['organiser', 'Organisers'], ['member', 'Team members'], ['stakeholder', 'Stakeholders']] }], ['name', 'Name', 'text', { required: 1, max: 100 }], ['title', 'Role', 'text', { max: 120 }], ['photo_url', 'Image location', 'image'], ['phone', 'Phone No', 'tel', { max: 30, hint: 'Anyone on the internet can see this.' }], ['email', 'Email Id', 'email', { max: 120 }], ['link', 'LinkedIn', 'url', { placeholder: 'https://www.linkedin.com/in/...' }], ['position', 'Order', 'number']]],
  schedule: ['Schedule', 'schedule entry', s => `${s.day}: ${s.title}`, [['day', 'Day', 'text', { required: 1, max: 60 }], ['time', 'Time', 'text', { max: 40 }], ['title', 'What happens', 'text', { required: 1, max: 160 }], ['detail', 'Detail', 'text', { max: 400 }], ['position', 'Order', 'number']]],
  faqs: ['FAQ', 'question', f => f.question, [['question', 'Question', 'text', { required: 1, max: 240 }], ['answer', 'Answer', 'textarea', { required: 1, max: null }], ['position', 'Order', 'number']]],
  memes: ['Break room pictures', 'picture', m => m.caption || 'No caption', [['image_url', 'Picture', 'image'], ['caption', 'Caption', 'text', { max: 200 }], ['credit', 'Credit', 'text', { max: 160, hint: 'Name the source and licence if you did not make it.' }], ['position', 'Order', 'number']]],
};
async function content() {
  const EV = [['date_text', 'Dates, as shown', 'text'], ['start_at', 'Exact start', 'datetime-local', { hint: 'Fill this in to get a live countdown.' }], ['end_at', 'Exact end', 'datetime-local'], ['venue', 'Venue', 'text'], ['duration', 'Duration', 'text'], ['register_url', 'Registration link', 'url'], ['faq_url', 'Full FAQ link', 'url'], ['contact_email', 'Contact email', 'email'], ['team_min', 'Smallest team', 'number', { min: 1 }], ['team_max', 'Largest team', 'number', { min: 1 }], ['problems_per_team', 'Problem statements per team', 'number', { min: 1 }], ['teams_open', 'Students can create, join and leave teams', 'checkbox']];
  const data = Object.fromEntries(await Promise.all(Object.keys(LISTS).map(async t => [t, await rows(() => from(t).select('*').is('deleted_at', null).order('position'))])));
  return {
    view: html`<div class="two"><form class="panel" data-event><h2>Event details</h2>${EV.map(f => field(f, S.event))}<button class="main">Save event details</button></form><div>${Object.entries(LISTS).map(([t, [name, one, label]]) => html`<section class="mini"><h2>${name}</h2><ul>${data[t].map((x, i) => html`<li><span>${label(x)}</span><button class="linkish" data-t="${t}" data-i="${i}">Edit</button><button class="linkish" data-del="${t}" data-i="${i}">Delete</button></li>`)}</ul><button class="plain" data-t="${t}">Add a ${one}</button></section>`)}</div></div>`,
    start(root) {
      const ok = r => { if (r.error) throw new Error(/check constraint/.test(r.error.message) ? 'One of the fields is not filled in correctly.' : r.error.message); if (r.data && !r.data.length) throw new Error('Nothing was saved. Sign in again.'); };
      on(root, 'submit', '[data-event]', async f => { const v = values(f, EV); if (v.team_max < v.team_min) throw new Error('The largest team cannot be smaller than the smallest.'); for (const k of ['team_min', 'team_max', 'problems_per_team']) v[k] = v[k] || 1; const start = v.start_at ? new Date(v.start_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : S.event.start_date; ok(await from('settings').update({ value: { ...S.event, ...v, start_at: v.start_at || '', end_at: v.end_at || '', start_date: start } }).eq('key', 'event').select('key')); await loadEvent(); await redo('Saved.'); });
      on(root, 'click', '[data-t]', b => { const t = b.dataset.t, x = b.dataset.i ? data[t][+b.dataset.i] : null, F = LISTS[t][3]; return ask({ title: x ? 'Edit' : `Add a ${LISTS[t][1]}`, fields: F, value: x ?? { position: data[t].length + 1 }, save: async v => { v.position ??= 0; if (t === 'memes' && !v.image_url) throw new Error('Choose a picture.'); ok(x ? await from(t).update(v).eq('id', x.id).select('id') : await from(t).insert(v).select('id')); await redo('Saved.'); } }); });
      on(root, 'click', '[data-del]', async b => { ok(await from(b.dataset.del).update({ deleted_at: new Date().toISOString() }).eq('id', data[b.dataset.del][+b.dataset.i].id).select('id')); await redo('Deleted. You can restore it from Backup and restore.'); });
    },
  };
}

async function activity() {
  const q = new URLSearchParams(location.hash.split('?')[1]); let user = q.get('u') || '', action = '', name = '', last = null, all = [];
  const KINDS = [['', 'Everything'], ['signed', 'Sign-ins'], ['opened', 'Pages opened'], ['submissions', 'Submissions and reviews'], ['scores', 'Marks'], ['problem', 'Problem statements'], ['team', 'Teams'], ['profiles', 'Accounts'], ['password', 'Passwords'], ['griev', 'Grievances']];
  const get = async () => { const d = await rows(() => { let x = from('activity_log').select('*').order('id', { ascending: false }).limit(100); if (user) x = x.eq('actor_id', user); if (action) x = x.ilike('action', `%${action}%`); if (name) x = x.ilike('actor', `%${name.replace(/[%_,()]/g, '')}%`); if (last) x = x.lt('id', last); return x; }); all.push(...d); last = d.at(-1)?.id; return d; };
  const line = d => d.map(a => html`<tr><td>${when(a.at)}</td><td><b>${a.actor}</b> <small>${a.actor_role}</small></td><td>${a.action}</td><td>${a.subject}</td><td>${Object.keys(a.details).length ? html`<details><summary>Details</summary><pre>${JSON.stringify(a.details, null, 1)}</pre></details>` : ''}</td></tr>`);
  const first = await get();
  return {
    view: html`<p>Every sign-in, page opened and change made, by everyone. Nobody can edit or delete this log.${user && html` Showing one person. <a href="#/admin/activity">Show everyone</a>`}</p><div class="filters"><input type="search" placeholder="Username" aria-label="Filter by username"><select aria-label="Kind of activity">${KINDS.map(([k, t]) => html`<option value="${k}">${t}</option>`)}</select><button class="plain" data-csv>Download what is shown</button></div>
      <div class="scroll"><table class="log"><thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th></th></tr></thead><tbody>${line(first)}</tbody></table></div><button class="plain" data-more>Show older</button>`,
    start(root) {
      const again = async () => { last = null; all = []; put($('.log tbody', root), line(await get())); }; let t;
      $('[type=search]', root).addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { name = e.target.value.trim(); again().catch(x => toast(x.message, true)); }, 300); });
      on(root, 'change', 'select', async s => { action = s.value; await again(); });
      on(root, 'click', '[data-more]', async () => { const d = await get(); if (!d.length) return toast('That is everything.'); const b = document.createElement('tbody'); put(b, line(d)); $('.log tbody', root).append(...b.children); });
      on(root, 'click', '[data-csv]', () => csv('hackrush-activity.csv', ['When', 'Who', 'Role', 'What', 'On', 'Details'], all.map(a => [when(a.at), a.actor, a.actor_role, a.action, a.subject, JSON.stringify(a.details)])));
    },
  };
}

async function safety() {
  const bin = await rpc('recycle_bin', {}, true), KIND = { problems: 'Problem statement', teams: 'Team', announcements: 'Update', criteria: 'Marking criterion', people: 'Person', faqs: 'Question', schedule: 'Schedule entry', memes: 'Picture' };
  return {
    view: html`<div class="two"><section><h2>Download a backup</h2><p>One file with every account, team, submission, mark, grievance and page. It holds personal details, so keep it private. Take one before the event starts, after the mid-check and at the end.</p><button class="main" data-backup>Download backup</button></section>
      <section><h2>Deleted items</h2>${bin.length ? html`<ul class="mini-list">${bin.map(x => html`<li><span><b>${KIND[x.kind]}</b> ${x.label} <small>${ago(x.deleted_at)}</small></span><button class="linkish" data-r="${x.id}" data-k="${x.kind}">Restore</button></li>`)}</ul>` : html`<p class="quiet">Nothing has been deleted.</p>`}</section></div>`,
    start(root) {
      on(root, 'click', '[data-backup]', async () => { const d = await rpc('admin_export', {}, true); download(`hackrush-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`, JSON.stringify(d, null, 1)); toast('Backup downloaded.'); });
      on(root, 'click', '[data-r]', async b => { await rpc('restore_item', { p_kind: b.dataset.k, p_id: b.dataset.r }); await redo('Restored.'); });
    },
  };
}
