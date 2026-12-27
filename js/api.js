// Everything that talks to the database.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { store, setUploader, uuid } from './lib.js';

export const ready = Boolean(SUPABASE_URL && SUPABASE_KEY);
export const sb = ready ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { db: { retry: false }, auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

export const S = { me: null, event: {}, problems: [], offline: false };   // shared by all pages
export const isAdmin = () => S.me?.role === 'admin';
export const isStaff = () => S.me?.role === 'admin' || S.me?.role === 'stakeholder';
export const runs = id => isAdmin() || (S.me?.role === 'stakeholder' && S.me.runs.includes(id));

const wait = ms => new Promise(r => setTimeout(r, ms + Math.random() * ms));
const unwrap = ({ data, error, status }) => {
  if (!error) return data;
  const net = !status || status >= 500 || /fetch|network/i.test(error.message);
  const e = new Error(net ? 'Cannot reach the server. Check your connection and try again. What you typed is still here.' : status === 401 ? 'Your session has ended. Sign in again.' : error.code === '42501' ? 'You do not have access to this.' : error.message);
  e.net = net; e.status = status; throw e;
};
// again: true only for calls that are safe to repeat
export async function rpc(name, args = {}, again = false) {
  for (let i = 0; ; i++) {
    try { return unwrap(await sb.rpc(name, args)); }
    catch (e) { if (!again || !(e.net || e.status === 429) || i >= 3) throw e; await wait(700 * 2 ** i); }
  }
}
export async function rows(query, tries = 2) {
  for (let i = 0; ; i++) {
    try { return unwrap(await query()); } catch (e) { if (!e.net || i >= tries) throw e; await wait(600 * 2 ** i); }
  }
}
export const from = t => sb.from(t);

// Public content keeps its last good copy, so the site still opens if the database is unreachable.
let spare, down = 0;
export async function pub(key, query) {
  if (ready && Date.now() > down) try { const d = await rows(query, 1); store.set('copy.' + key, d); S.offline = false; return d; }
    catch (e) { if (!e.net) throw e; S.offline = true; down = Date.now() + 15000; }   // use copies for a while instead of making every page wait
  const saved = store.get('copy.' + key); if (saved) return saved;
  spare ??= await (await fetch('data/starting-content.json')).json();
  return spare[key] ?? [];
}
export const loadEvent = async () => { S.event = (await pub('settings', () => from('settings').select('key,value'))).find(r => r.key === 'event')?.value ?? {}; };
export const loadProblems = async () => { S.problems = await pub('problems', () => from('problems').select('*').is('deleted_at', null).order('position')); return S.problems; };
export const loadUpdates = (id = null) => pub('updates.' + (id ?? 'main'), () => {
  const q = from('announcements').select('*').is('deleted_at', null).eq('is_active', true).order('is_pinned', { ascending: false }).order('created_at', { ascending: false }).limit(30);
  return id ? q.eq('problem_id', id) : q.is('problem_id', null);
});
export const list = t => pub(t, () => from(t).select('*').is('deleted_at', null).order('position'));

// ── Accounts ──
export async function loadMe() {
  if (!ready) return null;
  const { data: { session } } = await sb.auth.getSession();
  S.me = session ? await rpc('me', {}, true) : null;
  if (session && (!S.me || S.me.is_active === false)) {
    await sb.auth.signOut({ scope: 'local' }); S.me = null;
    throw new Error('This account is not active. Contact an organiser.');
  }
  return S.me;
}
export async function signInPassword(username, password) {
  const f = await rpc('find_login', { p_username: username, p_password: password }, true);
  if (!f.ok) throw new Error({ locked: 'Too many wrong tries. Wait ten minutes, or continue with Google.', inactive: 'This account is not active. Contact an organiser.' }[f.reason] ?? 'That username and password do not match.');
  // the whole campus can share one address, so a busy moment is retried instead of shown as an error
  for (let i = 0; ; i++) {
    const { error } = await sb.auth.signInWithPassword({ email: f.email, password });
    if (!error) break;
    if (error.status !== 429 || i >= 5) throw new Error(error.status === 429 ? 'A lot of people are signing in. Try again in a minute.' : error.message);
    await wait(1200 * (i + 1));
  }
  await loadMe(); track('signed in');
}
export async function signInGoogle() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { hd: 'iitgn.ac.in', prompt: 'select_account' } } });
  if (error) throw error;
}
export async function signOut() { await track('signed out'); await sb.auth.signOut({ scope: 'local' }); S.me = null; }
export const track = (kind, path = '') => S.me ? sb.rpc('track', { p_kind: kind, p_path: path }).then(() => { }, () => { }) : null;

// ── Files ──
const TYPES = { pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
export const ACCEPT = Object.keys(TYPES).map(x => '.' + x).join(',');
export async function uploadWork(file, problem, team, kind) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!TYPES[ext]) throw new Error(`"${file.name}" is not a file type we accept. Use PDF, Office, image, text or ZIP files.`);
  if (file.size > 10485760) throw new Error(`"${file.name}" is over 10 MB. Share it as a link instead.`);
  if (!file.size) throw new Error(`"${file.name}" is empty.`);
  const path = `${problem}/${team}/${kind}/${uuid()}.${ext}`;
  const { error } = await sb.storage.from('submissions').upload(path, new Blob([file], { type: TYPES[ext] }), { contentType: TYPES[ext] });
  if (error) throw new Error(/policy|unauthori/i.test(error.message) ? 'This upload was refused. The form may have closed, or your team has uploaded too many files here.' : `"${file.name}" did not upload. ${error.message}`);
  return { path, name: file.name, size: file.size };
}
export async function openFile(path, name) {
  const { data, error } = await sb.storage.from('submissions').createSignedUrl(path, 120, { download: name });
  if (error) throw new Error('That file could not be opened.');
  location.assign(data.signedUrl);
}
setUploader(async file => {
  if (file.size > 3145728) throw new Error('Pick an image under 3 MB.');
  const path = `${uuid()}.${file.type.split('/')[1]}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type });
  if (error) throw new Error('The image did not upload. ' + error.message);
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
});
