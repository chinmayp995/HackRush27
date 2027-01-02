// Everything that talks to the database.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { store, setUploader, uuid } from './lib.js';

export const ready = Boolean(SUPABASE_URL && SUPABASE_KEY);
export const sb = ready ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { db: { retry: false }, auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

export const S = { me: null, event: {}, problems: [], offline: false };   // shared by all pages
export const isAdmin = () => S.me?.role === 'admin';
export const isStaff = () => S.me?.role === 'admin' || S.me?.role === 'stakeholder';
export const runs = id => isAdmin() || (S.me?.role === 'stakeholder' && S.me.runs.includes(id));
export const maxMembers = p => Math.max(1, Number(p?.max_members ?? S.event.team_max ?? 4));
export const needsTeamName = p => maxMembers(p) >= 2;
export const myPendingInvites = () => S.me?.invites ?? [];
export const myTeamFor = problemId => {
  if (!S.me) return null;
  const ps = S.me.ps_teams?.find(t => t.problem_id === problemId);
  if (ps) return ps;
  // Backwards-compatibility before the per-PS teams SQL migration is applied.
  const leg = S.me.team;
  if (leg?.problems?.some(x => x.problem_id === problemId)) {
    const pick = leg.problems.find(x => x.problem_id === problemId);
    return { problem_id: problemId, team_id: leg.id, team_name: leg.name, leader_id: leg.leader_id, extra_until: pick?.extra_until ?? null, members: leg.members ?? [], pending_outgoing: [], legacy: true };
  }
  return null;
};
export const canSeeLeaderboard = p => Boolean(runs(p.id) || (p.leaderboard_on && (p.leaderboard_public || S.me)));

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
  if (ready && Date.now() > down) try { const d = await rows(query, 1); if (!(key.startsWith('body.') && JSON.stringify(d).length > 250000)) store.set('copy.' + key, d); S.offline = false; return d; }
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
export async function signOut() {
  await track('signed out');
  await sb.auth.signOut({ scope: 'local' });
  S.me = null;
  // Clear cached problem statement bodies and local draft media on sign-out (shared browser safety).
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('hr27.copy.body.') || k.startsWith('hr27.copy.criteria.')) localStorage.removeItem(k);
    }
  } catch { /* private window */ }
  try { indexedDB.deleteDatabase('hr27-draft-media'); } catch { /* unavailable */ }
}
// Keep activity logs lean: only record sign-in and sign-out events (not every page navigation).
export const track = (kind, path = '') => (S.me && (kind === 'signed in' || kind === 'signed out')) ? sb.rpc('track', { p_kind: kind, p_path: path }).then(() => { }, () => { }) : null;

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
const ALLOWED_PUBLIC_IMAGES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
setUploader(async file => {
  const mime = (file.type || '').toLowerCase();
  const ext = ALLOWED_PUBLIC_IMAGES[mime];
  if (!ext) throw new Error('Only PNG, JPG, WebP, or GIF images are allowed (no SVG or HTML).');
  if (file.size > 3145728) throw new Error('Pick an image under 3 MB.');
  if (!file.size) throw new Error('That image file is empty.');
  const path = `${uuid()}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: mime });
  if (error) throw new Error('The image did not upload. ' + error.message);
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
});

const MEDIA_TYPES = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogg', 'video/quicktime': 'mov',
};
// Uploads a problem statement image or video to Supabase Storage (never to GitHub).
// Prefers the private "statement-media" bucket (gated by is_released RLS via sb-img:// signed URLs)
// and falls back to the existing "media" bucket if "statement-media" has not been created yet.
export async function uploadStatementMedia(file, problemId) {
  const mime = (file.type || '').toLowerCase();
  const extFromName = (file.name || '').split('.').pop()?.toLowerCase();
  const fallbackExt = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'ogg', 'mov'].includes(extFromName) ? extFromName : null;
  const ext = MEDIA_TYPES[mime] || fallbackExt;
  if (!ext) throw new Error('Pick an image (PNG, JPG, WebP, GIF) or video (MP4, WebM, OGG, MOV).');
  const isVideo = ['mp4', 'webm', 'ogg', 'mov'].includes(ext);
  if (!file.size) throw new Error('That file is empty.');
  const path = `${problemId}/${uuid()}.${ext}`;
  const contentType = mime || (isVideo ? `video/${ext === 'mov' ? 'quicktime' : ext}` : `image/${ext === 'jpg' ? 'jpeg' : ext}`);
  const priv = await sb.storage.from('statement-media').upload(path, file, { contentType });
  if (!priv.error) return { url: `sb-img://${path}`, isVideo };
  if (/not found|bucket/i.test(priv.error.message || '')) {
    const pubUp = await sb.storage.from('media').upload(`statements/${path}`, file, { contentType });
    if (pubUp.error) throw new Error('The file did not upload. ' + pubUp.error.message);
    return { url: sb.storage.from('media').getPublicUrl(`statements/${path}`).data.publicUrl, isVideo };
  }
  throw new Error('The file did not upload. ' + priv.error.message);
}
export async function uploadStatementImage(file, problemId) {
  return (await uploadStatementMedia(file, problemId)).url;
}

// Replaces sb-img://<path> references with short-lived signed URLs from "statement-media".
export async function resolveStatementImages(markdown) {
  const text = markdown || '';
  const re = /sb-img:\/\/([a-zA-Z0-9._/-]+)/g;
  const paths = [...new Set([...text.matchAll(re)].map(m => m[1]).filter(p => !p.includes('..')))];
  if (!paths.length || !ready) return text;
  const { data, error } = await sb.storage.from('statement-media').createSignedUrls(paths, 3600);
  if (error || !data) return text;
  const map = new Map(data.filter(x => x.signedUrl && !x.error).map(x => [x.path, x.signedUrl]));
  return text.replace(re, (full, p) => map.get(p) || full);
}
