// Starts the site: header, footer, page routing and the once-a-minute check for changes.
import { html, put, $, toast, on, store, link } from './lib.js';
import { ready, S, sb, loadMe, loadEvent, loadProblems, track, isAdmin, isStaff, signOut, rpc, myPendingInvites } from './api.js';

if (window.top !== window.self) { document.documentElement.textContent = ''; throw new Error('HackRush cannot be shown inside another site.'); }

const pages = [
  [/^\/?$/, () => import('./pages/home.js')],
  [/^\/problems$/, () => import('./pages/problems.js'), 'list'],
  [/^\/p\/([a-z0-9-]+)(?:\/(statement|submission|team|grievances|leaderboard))?$/, () => import('./pages/problems.js'), 'one'],
  [/^\/leaderboards$/, () => import('./pages/info.js'), 'leaderboards'],
  [/^\/team$/, () => import('./pages/info.js'), 'people'],
  [/^\/faq$/, () => import('./pages/info.js'), 'faq'],
  [/^\/break-room$/, () => import('./pages/breakroom.js')],
  [/^\/signin$/, () => import('./pages/account.js'), 'signin'],
  [/^\/welcome$/, () => import('./pages/account.js'), 'welcome', 'any'],
  [/^\/account$/, () => import('./pages/account.js'), 'account', 'any'],
  [/^\/me$/, () => import('./pages/account.js'), 'dashboard', 'any'],
  [/^\/desk$/, () => import('./pages/desk.js'), 'home', 'staff'],
  [/^\/desk\/([a-z0-9-]+)(?:\/(switches|statement|submissions|marks|teams|grievances|updates))?$/, () => import('./pages/desk.js'), 'one', 'staff'],
  [/^\/admin(?:\/([a-z]+))?$/, () => import('./pages/admin.js'), undefined, 'admin'],
];
const path = () => decodeURI(location.hash.slice(1).split('?')[0]) || '/';
export const go = p => { if (path() === p) render(); else location.hash = p; };

let turn = 0, off, memeList = [];
fetch('images/memes/manifest.json').then(r => r.ok ? r.json() : []).then(d => { if (Array.isArray(d)) memeList = d.filter(x => typeof x === 'string' && /^(https?:\/\/|images\/)/i.test(x)); }).catch(() => {});
const showLoadingMeme = main => {
  if (!memeList.length || Math.random() > 0.45) return null;
  const pick = memeList[Math.floor(Math.random() * memeList.length)];
  return setTimeout(() => {
    put(main, html`<div class="loading-meme"><img src="${pick}" alt="Loading meme" loading="eager"><span>Loading...</span></div>`);
  }, 220);
};

export async function render({ quiet } = {}) {
  const mine = ++turn, here = path(), main = $('#main');
  const hit = pages.find(([re]) => re.test(here));
  chrome();
  const [re, load, name = 'default', guard] = hit ?? [];
  if (guard && !S.me) { store.set('next', here); return go('/signin'); }
  if (S.me?.role === 'student' && (!S.me.username || !S.me.has_password) && here !== '/welcome') return go('/welcome');
  if ((guard === 'staff' && !isStaff()) || (guard === 'admin' && !isAdmin())) { document.title = 'Organisers only | HackRush 2027'; put(main, html`<div class="wrap"><h1>That page is for organisers</h1><p><a href="#/me">Go to your dashboard</a></p></div>`); return; }
  if (!hit) { document.title = 'Not found | HackRush 2027'; put(main, html`<div class="wrap"><h1>Nothing at this address</h1><p>The link may be old. <a href="#/">Go to the home page</a></p></div>`); return; }
  const memeTimer = quiet ? null : showLoadingMeme(main);
  try {
    const mod = await load(), args = here.match(re).slice(1);
    const page = await mod[name](...args);
    clearTimeout(memeTimer);
    if (mine !== turn) return;                     // the visitor has already moved on
    off?.(); off = null;
    // A fresh container each time, so handlers from the last page cannot linger.
    const box = document.createElement('div'); put(box, page.view); main.replaceChildren(box);
    document.title = page.title ? `${page.title} | HackRush 2027` : 'HackRush 2027';
    off = page.start?.(box) || null;
    if (!quiet) { window.scrollTo(0, 0); if (document.activeElement !== document.body) main.focus({ preventScroll: true }); }
  } catch (e) {
    clearTimeout(memeTimer);
    if (mine !== turn) return;
    console.error(e);
    put(main, html`<div class="wrap"><h1>This page did not load</h1><p>${e.message}</p><p><button class="main" data-reload>Try again</button></p></div>`);
  }
  $('#notice').textContent = S.offline ? 'The server is not responding, so you are seeing the last saved copy of this site. Drafts you type are kept on this device.' : '';
}

function chrome() {
  const here = path(), at = p => here === p || (p !== '/' && here.startsWith(p + '/')) || (p === '/problems' && here.startsWith('/p/'));
  const item = (p, t, n = 0) => html`<a href="#${p}" ${at(p) ? html`aria-current="page"` : ''}>${t}${n ? html` <span class="badge" aria-label="${n} pending">${n}</span>` : ''}</a>`;
  const inv = S.me?.role === 'student' ? myPendingInvites().length : 0;
  put($('#top'), html`<div class="bar">
    <a class="brand" href="#/" aria-label="HackRush home"><img src="assets/hackrush-on-dark.svg" alt="HackRush" width="149" height="30"></a>
    <button class="burger" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav id="nav">${item('/problems', 'Problem statements')}${item('/leaderboards', 'Leaderboards')}${item('/team', 'Team')}${item('/faq', 'FAQ')}${item('/break-room', 'Break room')}
      <span class="who">${S.me ? html`${isAdmin() ? item('/admin', 'Admin') : ''}${isStaff() ? item('/desk', 'My desk') : item('/me', 'Dashboard', inv)}${item('/account', S.me.username || 'Account')}<button class="ghost" data-signout>Sign out</button>` : html`<a class="signin" href="#/signin">Sign in</a>`}</span>
    </nav></div>
    ${S.me?.starter_password && html`<p class="warnbar">You are still using the starting password, which is easy to guess. Marks and accounts depend on it. <a href="#/account">Change it now</a></p>`}`);
}
function footer() {
  put($('#foot'), html`<div class="wrap foot"><div class="logos"><img src="assets/hackrush-on-dark.svg" alt="HackRush" width="198" height="40"><img src="assets/sac-logo.png" alt="Student Academic Council" width="84" height="84"></div>
    <p>Organised by Team HackRush under the Student Academic Council, IIT Gandhinagar.${S.event.contact_email && html` Write to ${link('mailto:' + S.event.contact_email, S.event.contact_email)}.`}</p>
    <p>${S.event.register_url && link(S.event.register_url, 'Register')} ${S.event.faq_url && link(S.event.faq_url, 'Full FAQ')} <a href="#/break-room">Break room</a></p>
    <p class="fine">While you are signed in, pages you open and changes you make are logged and visible to the organisers.</p></div>`);
}

on($('#top'), 'click', '.burger', b => { const open = $('#nav').classList.toggle('open'); b.setAttribute('aria-expanded', open); });
on($('#top'), 'click', '[data-signout]', async () => { await signOut(); toast('Signed out.'); go('/'); });
on($('#main'), 'click', '[data-reload]', () => render());
window.addEventListener('hashchange', () => render());

// Once a minute, only while the page is being looked at.
let seen;
async function pulse() {
  if (document.hidden || !ready) return;
  try {
    const now = await rpc('pulse'), last = seen; seen = now;
    if (!last) return;
    const work = last.mine !== now.mine && now.mine;
    const newInv = (now.invites ?? 0) > (last.invites ?? 0);
    if (last.updates === now.updates && last.problems === now.problems && !work && !newInv && (now.invites ?? 0) === (last.invites ?? 0)) return;
    if (last.problems !== now.problems) await loadProblems();
    if (newInv) { await loadMe().catch(() => {}); chrome(); toast('You have a new team invite. Check your dashboard.'); }
    else if ((now.invites ?? 0) !== (last.invites ?? 0)) { await loadMe().catch(() => {}); chrome(); }
    if (work) toast('Your team\'s submission has changed. Check your dashboard.');
    else if (last.updates !== now.updates) toast('There is a new update.');
    window.dispatchEvent(new Event('hr:changed'));
    // never redraw over something the visitor is typing or a dialog they have open
    if (!document.querySelector('dialog[open]') && !document.activeElement?.closest('form') && /^\/(problems|p\/|me|leaderboards)?/.test(path()) && !/^\/(desk|admin|account|welcome|signin|break-room)/.test(path()) && !document.querySelector('#main form[data-dirty]')) render({ quiet: true });
  } catch { /* the next minute will do */ }
}

(async () => {
  const q = new URLSearchParams(location.search);
  const errCode = q.get('error_code') || '';
  const refused = q.get('error_description') || q.get('error');
  try { await loadMe(); } catch (e) { toast(e.message, true); }
  await Promise.all([loadEvent(), loadProblems()]).catch(e => console.error(e));
  if (refused || q.has('code')) {
    history.replaceState(null, '', location.pathname + (refused ? '#/signin' : '#' + (store.get('next') || '/me')));
    if (refused) {
      const msg = /saving new user|Only IIT/i.test(refused)
        ? 'Only IIT Gandhinagar accounts can sign in. Pick the Google account that ends in @iitgn.ac.in.'
        : /bad_oauth_state|state.*expired/i.test(errCode + ' ' + refused)
        ? 'Google sign-in expired or redirected to the wrong address. Start sign-in again in this same tab, and check Supabase → Authentication → URL Configuration.'
        : 'Google sign-in did not finish. Try again.';
      toast(msg, true);
    } else { store.set('next', null); track('signed in'); }
  }
  footer(); await render();
  setTimeout(pulse, 3000 + Math.random() * 10000); setInterval(pulse, 60000 + Math.random() * 10000);
  sb?.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && S.me) { S.me = null; setTimeout(render, 0); } });
})();
