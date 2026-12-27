// Sign in, first-time setup, account settings and the student dashboard.
import { html, $, on, toast, field, values, ask, store, when, plural } from '../lib.js';
import { S, ready, rpc, rows, from, loadMe, signInGoogle, signInPassword, isStaff, maxMembers, myPendingInvites } from '../api.js';
import { chip, statusChip, inviteInbox } from '../parts.js';
import { go, render } from '../app.js';

export async function signin() {
  if (S.me) { setTimeout(() => go(isStaff() ? '/desk' : '/me')); return { view: html`<div class="wrap"><p>You are signed in.</p></div>` }; }
  return {
    title: 'Sign in',
    view: html`<div class="wrap signinpage"><h1>Sign in</h1>${!ready && html`<p class="note">This copy of the site is not connected to a database yet. Follow the setup guide, then fill in js/config.js.</p>`}
      <section><h2>First time here, or forgot your password?</h2><p>Use your IIT Gandhinagar Google account, the one ending in @iitgn.ac.in.</p><button class="main" data-google>Continue with Google</button></section>
      <form><h2>Have a username?</h2>${field(['username', 'Username', 'text', { required: 1, auto: 'username' }])}${field(['password', 'Password', 'password', { required: 1, auto: 'current-password' }])}<button class="main">Sign in</button></form>
      <p class="quiet">Stakeholders and admins sign in with the username they were given. If you forget it, ask an admin to reset it.</p></div>`,
    start(root) {
      const check = () => { if (!ready) throw new Error('The site is not connected to a database yet.'); };
      on(root, 'click', '[data-google]', () => { check(); return signInGoogle(); });
      on(root, 'submit', 'form', async f => { check(); await signInPassword(f.username.value, f.password.value); const n = store.get('next'); store.set('next', null); go(n || (S.me.role === 'admin' ? '/admin' : isStaff() ? '/desk' : '/me')); });
    },
  };
}

const DETAILS = [['username', 'Username', 'text', { required: 1, max: 24, hint: '3 to 24 small letters, numbers, dots or underscores. You sign in with this.', auto: 'username' }], ['full_name', 'Full name', 'text', { required: 1, max: 120, auto: 'name' }],
  ['roll_no', 'Roll number', 'text', { max: 30 }], ['programme', 'Programme and year', 'text', { max: 80, placeholder: 'BTech, 2nd year' }], ['phone', 'Phone', 'tel', { max: 20, hint: 'Your stakeholder and the organisers can see this.', auto: 'tel' }]];
const saveDetails = v => rpc('complete_profile', { p_username: v.username, p_full_name: v.full_name, p_roll_no: v.roll_no, p_programme: v.programme, p_phone: v.phone });
const NEW = ['new', 'New password', 'password', { required: 1, max: 72, hint: 'At least 8 characters.', auto: 'new-password' }], AGAIN = ['again', 'Type it again', 'password', { required: 1, max: 72, auto: 'new-password' }];
const same = f => { if (f.new.value !== f.again.value) throw new Error('The two passwords do not match.'); if (f.new.value.length < 8) throw new Error('Use a password of at least 8 characters.'); };

export async function welcome() {
  const v = { ...S.me, username: S.me.username || S.me.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24) };
  return {
    title: 'Set up your account',
    view: html`<div class="wrap reading"><h1>Set up your account</h1><p>You are signed in as ${S.me.email}. Choose a username and password so that you can sign in without Google next time.</p><form class="panel">${DETAILS.map(f => field(f, v))}${!S.me.has_password && [NEW, AGAIN].map(f => field(f))}<button class="main">Finish setup</button></form></div>`,
    start(root) { on(root, 'submit', 'form', async f => { if (!S.me.has_password) same(f); await saveDetails(values(f, DETAILS)); if (!S.me.has_password) await rpc('set_my_password', { p_new: f.new.value, p_current: null }); await loadMe(); toast('You are all set.'); const n = store.get('next'); store.set('next', null); go(n && n !== '/welcome' ? n : '/me'); }); },
  };
}

export async function account() {
  return {
    title: 'Account',
    view: html`<div class="wrap reading"><h1>Account</h1><p>${S.me.email.endsWith('.local') ? 'Organiser account' : S.me.email}</p><form class="panel" data-details><h2>Your details</h2>${DETAILS.map(f => field(f, S.me))}<button class="main">Save details</button></form>
      <form class="panel" data-pass><h2>Change password</h2>${field(['current', 'Current password', 'password', { auto: 'current-password', hint: S.me.role === 'student' ? 'Forgot it? Sign out, continue with Google, and leave this empty.' : '' }])}${field(NEW)}${field(AGAIN)}<button class="main">Change password</button></form></div>`,
    start(root) {
      on(root, 'submit', '[data-details]', async f => { await saveDetails(values(f, DETAILS)); await loadMe(); toast('Details saved.'); render(); });
      on(root, 'submit', '[data-pass]', async f => { same(f); await rpc('set_my_password', { p_new: f.new.value, p_current: f.current.value }); await loadMe(); toast('Password changed.'); render(); });
    },
  };
}

export async function dashboard() {
  if (isStaff()) { setTimeout(() => go('/desk')); return { view: '' }; }
  await loadMe();
  const hasPsTeams = Array.isArray(S.me.ps_teams);
  const invites = myPendingInvites();
  const e = S.event;

  if (hasPsTeams) {
    const psTeams = S.me.ps_teams;
    const teamIds = psTeams.map(x => x.team_id);
    const subs = teamIds.length ? await rows(() => from('submissions').select('problem_id,team_id,kind,status,feedback,created_at').in('team_id', teamIds).eq('is_current', true)) : [];
    const cards = psTeams.map(pt => {
      const p = S.problems.find(y => y.id === pt.problem_id); if (!p) return '';
      const max = maxMembers(p), lead = pt.leader_id === S.me.id;
      const m = subs.find(s => s.problem_id === p.id && s.team_id === pt.team_id && s.kind === 'midcheck');
      const f = subs.find(s => s.problem_id === p.id && s.team_id === pt.team_id && s.kind === 'final');
      const next = f ? 'Final work submitted. You can send a new version while the form is open.' : m?.status === 'approved' ? (p.final_open ? 'Next: send your final submission.' : 'Mid-check approved. The final form is not open yet.') : m?.status === 'disapproved' ? 'Next: fix what your stakeholder asked for and send the mid-check again.'
        : m ? 'Your mid-check is with the stakeholder.' : p.midcheck_open ? 'Next: send your mid-check.' : 'Keep building. The mid-check form is not open yet.';
      return html`<li><h3><a href="#/p/${p.slug}">${p.title}</a></h3>
        <p class="quiet">${max === 1 ? 'Solo entry' : html`Team: <b>${pt.team_name}</b> (${pt.members.length} of ${max})`}</p>
        <p>${next}</p>
        <p class="row"><span>Mid-check ${statusChip(m?.status)}</span><span>Final ${f ? chip('Received', 'good') : chip('Not submitted')}</span></p>
        <p class="row"><a class="button" href="#/p/${p.slug}/submission">Open submission</a>${max > 1 && html`<a class="button second" href="#/p/${p.slug}/team">Manage team</a>`}</p></li>`;
    });
    return {
      title: 'Dashboard',
      view: html`<div class="wrap"><h1>Hello, ${S.me.full_name.split(' ')[0]}</h1>
        ${inviteInbox(invites, `Team invites (${invites.length})`)}
        <section><h2>Your problem statements</h2>${cards.length ? html`<ul class="work">${cards}</ul>` : html`<p>You have not registered for any problem statement yet. Open one to start a team (or solo entry), or accept an invite above.</p><p><a class="button" href="#/problems">Browse problem statements</a></p>`}</section>
        ${cards.length ? html`<p class="row"><a class="plain" href="#/problems">Browse all problem statements</a></p>` : ''}</div>`,
      start(root) {
        const again = async m => { await loadMe(); toast(m); render(); };
        on(root, 'click', '[data-inv-accept]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invAccept, p_accept: true }); await again('Invite accepted! You are now in the team.'); });
        on(root, 'click', '[data-inv-decline]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invDecline, p_accept: false }); await again('Invite declined.'); });
      },
    };
  }

  // Legacy global team fallback (before per-PS teams SQL migration is applied).
  const t = S.me.team, subs = t ? await rows(() => from('submissions').select('problem_id,kind,status,feedback,created_at').eq('team_id', t.id).eq('is_current', true)) : [];
  const lead = t?.leader_id === S.me.id, max = e.team_max || 4;
  const work = t?.problems.map(x => {
    const p = S.problems.find(y => y.id === x.problem_id); if (!p) return '';
    const m = subs.find(s => s.problem_id === p.id && s.kind === 'midcheck'), f = subs.find(s => s.problem_id === p.id && s.kind === 'final');
    const next = f ? 'Final work submitted. You can send a new version while the form is open.' : m?.status === 'approved' ? (p.final_open ? 'Next: send your final submission.' : 'Mid-check approved. The final form is not open yet.') : m?.status === 'disapproved' ? 'Next: fix what your stakeholder asked for and send the mid-check again.'
      : m ? 'Your mid-check is with the stakeholder.' : p.midcheck_open ? 'Next: send your mid-check.' : 'Keep building. The mid-check form is not open yet.';
    return html`<li><h3><a href="#/p/${p.slug}">${p.title}</a></h3><p>${next}</p><p class="row"><span>Mid-check ${statusChip(m?.status)}</span><span>Final ${f ? chip('Received', 'good') : chip('Not submitted')}</span></p><p><a class="button" href="#/p/${p.slug}/submission">Open submission</a></p></li>`;
  });
  return {
    title: 'Dashboard',
    view: html`<div class="wrap"><h1>Hello, ${S.me.full_name.split(' ')[0]}</h1>${inviteInbox(invites)}${t ? html`<div class="split dash"><section><h2>Your work</h2>${work.length ? html`<ul class="work">${work}</ul>` : html`<p>Your team has not picked a problem statement.</p><p><a class="button" href="#/problems">Choose one</a></p>`}</section>
      <aside class="team"><h2>${t.name}</h2><ul>${t.members.map(m => html`<li><b>${m.name || m.email}</b>${m.id === t.leader_id && chip('Leader')}<small>${m.email}</small>${m.id !== S.me.id && lead && html`<button class="linkish" data-out="${m.id}" data-name="${m.name}">Remove</button>`}</li>`)}</ul>
      ${t.members.length < max ? html`<p>Join code for teammates (${t.members.length} of ${max} places taken)</p><p class="code"><b>${t.join_code}</b><button class="plain" data-copy="${t.join_code}">Copy</button></p>` : html`<p class="quiet">Your team is full.</p>`}<button class="linkish" data-out="${S.me.id}">Leave team</button></aside></div>`
      : html`<p>HackRush is played in teams of ${e.team_min > 1 ? `${e.team_min} to ` : 'up to '}${max}. Start one and share the code, or join a friend's.</p><div class="two"><form class="panel" data-new><h2>Create a team</h2>${field(['name', 'Team name', 'text', { required: 1, max: 40 }])}<button class="main">Create team</button></form><form class="panel" data-join><h2>Join a team</h2>${field(['code', 'Join code', 'text', { required: 1, max: 12, placeholder: '8 letters and numbers' }])}<button class="main">Join team</button></form></div>`}</div>`,
    start(root) {
      const again = async m => { await loadMe(); toast(m); render(); };
      on(root, 'click', '[data-inv-accept]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invAccept, p_accept: true }); await again('Invite accepted.'); });
      on(root, 'click', '[data-inv-decline]', async b => { await rpc('respond_team_invite', { p_invite: b.dataset.invDecline, p_accept: false }); await again('Invite declined.'); });
      on(root, 'submit', '[data-new]', async f => { await rpc('create_team', { p_name: f.elements.name.value }); await again('Team created. Share the join code.'); });
      on(root, 'submit', '[data-join]', async f => { await rpc('join_team', { p_code: f.code.value }); await again('You are in.'); });
      on(root, 'click', '[data-copy]', async b => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Code copied.'); } catch { toast('Select the code and copy it.'); } });
      on(root, 'click', '[data-out]', b => { const me = b.dataset.out === S.me.id; return ask({ title: me ? 'Leave this team?' : `Remove ${b.dataset.name}?`, text: me ? 'You can join another team with its code.' : 'They can join another team, or yours again with the code.', button: me ? 'Leave team' : 'Remove', danger: 1, save: async () => { await rpc('leave_team', { p_user: b.dataset.out }); await again('Done.'); } }); });
    },
  };
}
