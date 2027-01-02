// The stakeholder's desk: everything about one problem statement. Admins get the same desk for all of them.
import { html, $, $$, put, on, md, maths, link, when, ago, toast, field, values, ask, csv, toInput, plural } from '../lib.js';
import { S, rpc, rows, from, loadProblems, runs, isAdmin, openFile, resolveStatementImages } from '../api.js';
import { tabs, chip, statusChip, submission, grievanceBox, boardTable } from '../parts.js';
import { render } from '../app.js';

const total = m => Object.values(m || {}).reduce((a, b) => a + Number(b), 0);
export const overviewTable = data => html`<div class="scroll"><table><thead><tr><th>Problem statement</th><th>Stakeholder</th><th class="num">Teams</th><th>Mid-check to review</th><th class="num">Approved</th><th class="num">Needs changes</th><th class="num">Finals</th><th class="num">Marked</th><th>Open grievances</th></tr></thead><tbody>
  ${data.map(d => { const p = S.problems.find(x => x.id === d.id) || {}; return html`<tr><td><a href="#/desk/${p.slug}">${p.title}</a>${!p.is_released && html` <span class="quiet">not released</span>`}</td><td>${d.stakeholders.join(', ') || html`<span class="quiet">None yet</span>`}</td><td class="num">${d.teams}</td><td>${d.mid_waiting ? html`<a href="#/desk/${p.slug}/submissions">${chip(String(d.mid_waiting) + ' waiting', 'wait')}</a>` : '0'}</td><td class="num">${d.mid_approved}</td><td class="num">${d.mid_disapproved}</td><td class="num">${d.finals}</td><td class="num">${d.marked}</td><td>${d.grievances ? html`<a href="#/desk/${p.slug}/grievances">${chip(String(d.grievances) + ' open', 'bad')}</a>` : '0'}</td></tr>`; })}</tbody></table></div>`;

export async function home() {
  await loadProblems(); const data = await rpc('staff_overview', {}, true);
  return { title: 'My desk', view: html`<div class="wrap wide"><h1>${isAdmin() ? 'All problem statements' : 'Your problem statements'}</h1>${data.length ? overviewTable(data) : html`<div class="blank"><h2>Nothing assigned yet</h2><p>An admin needs to connect your account to a problem statement.</p></div>`}</div>` };
}

const T = { switches, statement, submissions, marks, teams, grievances, updates };
export async function one(slug, tab = 'switches') {
  await loadProblems();
  const p = S.problems.find(x => x.slug === slug);
  if (!p || !runs(p.id)) return { title: 'Not yours', view: html`<div class="wrap"><h1>This one is not assigned to you</h1><p><a href="#/desk">Back to my desk</a></p></div>` };
  const v = await T[tab](p);
  return {
    title: 'Manage ' + p.title,
    view: html`<div class="phead work-head"><div class="wrap wide"><p><a href="#/desk">My desk</a></p><h1>${p.title}</h1><p><a href="#/p/${slug}">See what students see</a></p></div>${tabs('/desk/' + slug, [['switches', 'Switches'], ['statement', 'Statement'], ['submissions', 'Submissions'], ['marks', 'Marks'], ['teams', 'Teams'], ['grievances', 'Grievances'], ['updates', 'Updates']], tab)}</div><div class="wrap wide">${v.view}</div>`,
    start(root) { on(root, 'click', '[data-file]', b => openFile(b.dataset.file, b.dataset.name)); on(root, 'click', '[data-refresh]', () => render({ quiet: true })); return v.start?.(root); },
  };
}

// ── Switches ──
export const SWITCHES = [['is_released', 'Statement is public', 'Students can read the full statement.'], ['registrations_open', 'Teams can pick this', 'Teams can register for, or withdraw from, this statement.'], ['midcheck_open', 'Mid-check form is open', 'Registered teams see the mid-check form right away.'],
  ['final_open', 'Final form is open', 'Registered teams see the final form, filled in from their mid-check.'], ['final_needs_midcheck', 'Final needs an approved mid-check', 'Turn off to let every team submit a final.'], ['criteria_visible', 'Show marking criteria', 'Students see the criteria and the maximum marks.'], ['leaderboard_on', 'Live leaderboard', 'Students see ranks and totals, updated as you mark.'],
  ['leaderboard_show_members', 'Show member names on leaderboard', 'Show each team\'s members alongside the team name.'], ['leaderboard_public', 'Public leaderboard (no sign-in)', 'Let anyone view the live leaderboard without signing in. Only an admin can change this.'], ['marks_locked', 'Lock marks', 'Nobody can change marks. Only an admin can unlock them.']];
async function switches(p) {
  const F = [['midcheck_deadline', 'Mid-check deadline', 'datetime-local', { hint: 'Leave empty for none. The form closes by itself at this time.' }], ['final_deadline', 'Final deadline', 'datetime-local'], ['midcheck_note', 'Instructions above the mid-check form', 'textarea', { rows: 3, max: 2000 }], ['final_note', 'Instructions above the final form', 'textarea', { rows: 3, max: 2000 }]];
  const maxVal = p.max_members ?? (S.event.team_max || 4);
  return {
    view: html`<div class="two"><section><h2>On and off</h2><p class="quiet">Changes apply to students immediately.</p>${SWITCHES.map(([k, t, d]) => html`<label class="switch"><input type="checkbox" role="switch" data-k="${k}" ${p[k] ? html`checked` : ''} ${(k === 'marks_locked' && p[k] && !isAdmin()) || (k === 'leaderboard_public' && !isAdmin()) ? html`disabled` : ''}><span><b>${t}</b><small>${d}</small></span></label>`)}
      ${isAdmin() ? html`<form class="panel" data-size style="margin-top:1.5rem"><h3>Team size limit</h3>${field(['max_members', 'Maximum people per team', 'number', { min: 1, value: maxVal, hint: '1 = solo, 2+ = team name required.' }])}<button class="main">Update team size</button></form>` : html`<p class="quiet" style="margin-top:1rem">Maximum team size: <b>${maxVal}</b> ${maxVal === 1 ? 'person (solo)' : 'people'} (only an admin can change this).</p>`}</section>
      <form class="panel" data-meta><h2>Deadlines and instructions</h2>${F.map(f => field(f, p))}<button class="main">Save</button></form></div>`,
    start(root) {
      on(root, 'change', '[data-k]', async i => { try { await rpc('set_switches', { p_problem: p.id, p: { [i.dataset.k]: i.checked } }); p[i.dataset.k] = i.checked; toast(`${SWITCHES.find(s => s[0] === i.dataset.k)[1]}: ${i.checked ? 'on' : 'off'}.`); } catch (e) { i.checked = !i.checked; throw e; } });
      on(root, 'submit', '[data-size]', async f => {
        const n = Math.max(1, Math.min(20, Number(f.max_members.value) || 1));
        await rpc('admin_save_problem', { p_id: p.id, p: { max_members: n } });
        p.max_members = n;
        toast(`Max team size set to ${n}.`);
      });
      on(root, 'submit', '[data-meta]', async f => { const v = values(f, F); await rpc('set_switches', { p_problem: p.id, p: { ...v, midcheck_deadline: v.midcheck_deadline || '', final_deadline: v.final_deadline || '' } }); toast('Saved.'); });
    },
  };
}

// ── Local draft media cache (keeps repo-bound images/videos previewable across Save & refresh) ──
const localMediaBlobs = new Map();
const openMediaDB = () => new Promise((ok, no) => {
  try {
    const r = indexedDB.open('hr27-draft-media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  } catch (e) { no(e); }
});
const cacheDraftMedia = async (key, blob) => {
  try {
    const db = await openMediaDB();
    await new Promise((ok, no) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(blob, key);
      tx.oncomplete = ok; tx.onerror = () => no(tx.error);
    });
  } catch { /* private mode / unavailable */ }
};
const loadDraftMedia = async key => {
  if (localMediaBlobs.has(key)) return localMediaBlobs.get(key);
  try {
    const db = await openMediaDB();
    const blob = await new Promise((ok, no) => {
      const tx = db.transaction('files', 'readonly');
      const g = tx.objectStore('files').get(key);
      g.onsuccess = () => ok(g.result || null);
      g.onerror = () => no(g.error);
    });
    if (blob) { const u = URL.createObjectURL(blob); localMediaBlobs.set(key, u); return u; }
  } catch { /* ignore */ }
  return null;
};
const dropDraftMedia = async key => {
  try {
    const db = await openMediaDB();
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').delete(key);
  } catch { /* ignore */ }
};

// Compresses/converts an image file to a compact data: URI so it persists immediately in the statement
// across Save draft, page refresh, and every device (never breaks, and stays behind is_released RLS).
const fileToDataUrl = file => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result || ''));
  r.onerror = () => no(r.error || new Error('Could not read that image.'));
  r.readAsDataURL(file);
});
async function imageToEmbeddedDataUrl(file) {
  const rawUrl = await fileToDataUrl(file);
  if ((file.type || '').toLowerCase() === 'image/gif') return rawUrl;
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('decode failed'));
      i.src = rawUrl;
    });
    const maxW = 1400;
    const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const webp = canvas.toDataURL('image/webp', 0.86);
    const best = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
    return best.length < rawUrl.length ? best : rawUrl;
  } catch {
    return rawUrl;
  }
}

// ── Statement editor ──
async function statement(p) {
  const [[c], old, repoFiles] = await Promise.all([
    rows(() => from('problem_content').select('*').eq('problem_id', p.id)),
    rows(() => from('problem_versions').select('*').eq('problem_id', p.id).order('id', { ascending: false }).limit(30)),
    fetch('images/statements/manifest.json').then(r => r.ok ? r.json() : []).catch(() => []),
  ]);
  const repoList = Array.isArray(repoFiles) ? repoFiles.filter(x => typeof x === 'string' && x.trim()) : [];
  // Collapse giant embedded data:image/... strings into clean short tokens (img:1, img:2, ...) inside the editor.
  // They expand back automatically in the live preview and when saving — so images work reliably everywhere without cluttering Markdown.
  const embeddedImages = new Map();
  let imgSeq = 0;
  const collapseImages = mdText => (mdText || '').replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, match => {
    for (const [k, v] of embeddedImages) if (v === match) return k;
    const tok = `img:${++imgSeq}`;
    embeddedImages.set(tok, match);
    return tok;
  });
  const expandImages = mdText => (mdText || '').replace(/\bimg:\d+\b/g, tok => embeddedImages.get(tok) || tok);
  const registerImage = dataUrl => {
    for (const [k, v] of embeddedImages) if (v === dataUrl) return k;
    const tok = `img:${++imgSeq}`;
    embeddedImages.set(tok, dataUrl);
    return tok;
  };
  const initialBody = collapseImages(c?.body_md);

  const F = [['title', 'Title', 'text', { required: 1, max: 160 }], ['tagline', 'One line about it', 'text', { max: 240 }], ['body', 'Statement', 'textarea', { rows: 24, max: null, hint: 'Use Markdown: # Heading, **bold**, - list, [text](link), ```code```, $x^2$ for maths. Pasted images appear as short tokens like ![alt](img:1) and expand automatically in Preview & Save.' }], ['resources', 'Resource links', 'textarea', { rows: 4, hint: 'One per line, like: Dataset | https://example.com/data' }]];
  const res = r => (r || []).map(x => `${x.label} | ${x.url}`).join('\n');
  const slugPart = (p.slug || 'ps').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  return {
    view: html`<div class="editor"><form>${field(F[0], { title: p.title })}${field(F[1], { tagline: p.tagline })}
      <div class="editor-tools row"><label class="plain file-btn">Insert image / video<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/ogg,video/quicktime" data-ps-img hidden></label>
        ${repoList.length ? html`<select data-repo-pick aria-label="Pick from images/statements"><option value="">Pick from images/statements/…</option>${repoList.map(x => html`<option value="${x}">${x.replace(/^images\/statements\//, '')}</option>`)}</select>` : ''}
        <span class="quiet">Paste (Ctrl+V), drop, or pick files. Images show cleanly as <code>img:1</code> in the box and stay private until released.</span></div>
      ${field(F[2], { body: initialBody })}${field(F[3], { resources: res(c?.resources) })}<button class="main">${p.is_released ? 'Save and publish' : 'Save draft'}</button></form><div><h2>Preview</h2><article class="prose preview"></article></div></div>
      ${old.length ? html`<details><summary>Earlier versions (${old.length})</summary><ul class="versions">${old.map((v, i) => html`<li>${when(v.saved_at)} <span class="quiet">${v.body_md.length} characters</span> <button class="linkish" data-v="${i}">Load into the editor</button></li>`)}</ul></details>` : ''}`,
    start(root) {
      const f = $('form', root), ta = f.body, prev = $('.preview', root);
      let t, drawId = 0;
      const draw = async () => {
        const mine = ++drawId;
        const expanded = expandImages(ta.value);
        const resolved = await resolveStatementImages(expanded);
        if (mine !== drawId) return;
        put(prev, md(resolved));
        // For images/statements/... paths: use the live server file once pushed;
        // otherwise fall back to the cached local preview (survives Save draft AND refresh).
        const showFallback = async el => {
          const rawSrc = el.dataset.repoSrc || el.getAttribute('src') || '';
          if (el.dataset.usedCache || el.dataset.shownMissing) return;
          const cached = await loadDraftMedia(rawSrc);
          if (mine !== drawId) return;
          if (cached) {
            el.dataset.usedCache = '1';
            el.setAttribute('src', cached);
            const note = document.createElement('small');
            note.className = 'pending-media';
            note.textContent = `Local preview only — place ${rawSrc.replace(/^images\/statements\//, '')} in images/statements/ and push to GitHub so everyone can see it.`;
            el.insertAdjacentElement('afterend', note);
          } else {
            el.dataset.shownMissing = '1';
            const box = document.createElement('p');
            box.className = 'missing-media';
            box.textContent = `Missing file: ${rawSrc} — copy the downloaded file into images/statements/ and push to GitHub.`;
            el.replaceWith(box);
          }
        };
        $$('img, video', prev).forEach(el => {
          const rawSrc = el.getAttribute('src') || '';
          if (!rawSrc.startsWith('images/statements/')) return;
          el.dataset.repoSrc = rawSrc;
          // Show cached preview immediately if already in memory (freshly pasted/dropped)
          if (localMediaBlobs.has(rawSrc)) {
            el.dataset.usedCache = '1';
            el.setAttribute('src', localMediaBlobs.get(rawSrc));
            const note = document.createElement('small');
            note.className = 'pending-media';
            note.textContent = `Local preview only — place ${rawSrc.replace(/^images\/statements\//, '')} in images/statements/ and push to GitHub so everyone can see it.`;
            el.insertAdjacentElement('afterend', note);
            return;
          }
          el.addEventListener('load', () => { dropDraftMedia(rawSrc); }, { once: true });
          el.addEventListener('loadeddata', () => { dropDraftMedia(rawSrc); }, { once: true });
          el.addEventListener('error', () => { showFallback(el); }, { once: true });
          if (el.tagName === 'IMG' && el.complete && el.naturalWidth === 0) showFallback(el);
        });
        maths(prev);
      };
      const insertSnippet = async (repoPath, alt, isVideo) => {
        const snippet = isVideo ? `\n<video src="${repoPath}" controls playsinline></video>\n` : `\n![${alt}](${repoPath})\n`;
        const start = ta.selectionStart ?? ta.value.length, end = ta.selectionEnd ?? ta.value.length;
        ta.value = ta.value.slice(0, start) + snippet + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = start + snippet.length;
        ta.focus(); f.dataset.dirty = 1; await draw();
      };
      const insertFiles = async fileList => {
        const exts = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogg', 'video/quicktime': 'mov' };
        const chosen = [...fileList].filter(x => x && (x.type?.startsWith('image/') || x.type?.startsWith('video/') || /\.(png|jpe?g|webp|gif|mp4|webm|ogg|mov)$/i.test(x.name || '')));
        if (!chosen.length) return;
        for (const file of chosen) {
          const ext = exts[(file.type || '').toLowerCase()] || (file.name || '').split('.').pop()?.toLowerCase() || 'png';
          const isVideo = ['mp4', 'webm', 'ogg', 'mov'].includes(ext);
          const cleanName = (file.name || (isVideo ? 'video' : 'image')).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || (isVideo ? 'video' : 'image');
          if (!isVideo) {
            if ((file.type || '').toLowerCase() === 'image/gif' && file.size > 1048576) {
              throw new Error('That GIF is over 1 MB. Convert it to a shorter GIF or upload an MP4 video so the database stays fast.');
            }
            toast(`Adding ${file.name || 'image'}...`);
            const dataUrl = await imageToEmbeddedDataUrl(file);
            const tok = registerImage(dataUrl);
            await insertSnippet(tok, cleanName.replace(/-/g, ' '), false);
            toast(`Inserted as ${tok}! Click Save to keep it.`);
            continue;
          }
          const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
          const rand = Math.random().toString(36).slice(2, 6);
          const fileName = `${slugPart}-${cleanName}-${stamp}-${rand}.${ext}`;
          const repoPath = `images/statements/${fileName}`;
          const blobUrl = URL.createObjectURL(file);
          localMediaBlobs.set(repoPath, blobUrl);
          await cacheDraftMedia(repoPath, file);
          // Download video with exact target filename so it just needs to be dropped into images/statements/ and pushed
          const a = document.createElement('a');
          a.href = blobUrl; a.download = fileName; a.style.display = 'none';
          document.body.append(a); a.click(); a.remove();
          await insertSnippet(repoPath, cleanName.replace(/-/g, ' '), true);
          toast(`Inserted ${repoPath}. Put the downloaded video in images/statements/ and push to GitHub.`);
        }
      };
      draw(); ta.addEventListener('input', () => { f.dataset.dirty = 1; clearTimeout(t); t = setTimeout(draw, 250); });
      ta.addEventListener('paste', e => {
        const files = [...(e.clipboardData?.files || [])].filter(x => x.type?.startsWith('image/') || x.type?.startsWith('video/'));
        if (!files.length) return;
        e.preventDefault();
        insertFiles(files).catch(err => toast(err.message, true));
      });
      ta.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); ta.classList.add('drop-active'); } });
      ta.addEventListener('dragleave', () => ta.classList.remove('drop-active'));
      ta.addEventListener('drop', e => {
        ta.classList.remove('drop-active');
        const files = [...(e.dataTransfer?.files || [])].filter(x => x.type?.startsWith('image/') || x.type?.startsWith('video/') || /\.(png|jpe?g|webp|gif|mp4|webm|ogg|mov)$/i.test(x.name || ''));
        if (!files.length) return;
        e.preventDefault();
        insertFiles(files).catch(err => toast(err.message, true));
      });
      const warn = e => { if (f.dataset.dirty) e.preventDefault(); }; addEventListener('beforeunload', warn);
      on(root, 'change', '[data-ps-img]', async inp => {
        const files = [...inp.files]; inp.value = '';
        await insertFiles(files);
      });
      on(root, 'change', '[data-repo-pick]', async sel => {
        const val = sel.value; sel.value = ''; if (!val) return;
        const repoPath = val.startsWith('images/') ? val : `images/statements/${val}`;
        const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(repoPath);
        const alt = repoPath.split('/').pop().replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        await insertSnippet(repoPath, alt, isVideo);
        toast(`Inserted ${repoPath}.`);
      });
      on(root, 'click', '[data-v]', b => { const v = old[+b.dataset.v]; ta.value = collapseImages(v.body_md); f.resources.value = res(v.resources); f.dataset.dirty = 1; draw(); toast('Loaded. Save to make it current.'); });
      on(root, 'submit', 'form', async () => {
        const v = values(f, F), resources = v.resources.split('\n').filter(l => l.trim()).map(l => { const i = l.lastIndexOf('|'); return { label: i < 0 ? l.trim() : l.slice(0, i).trim(), url: l.slice(i + 1).trim() }; });
        const fullBody = expandImages(ta.value);
        try {
          await rpc('save_statement', { p_problem: p.id, p_title: v.title, p_tagline: v.tagline, p_body: fullBody, p_resources: resources });
        } catch (err) {
          if (/body_md_check|check constraint|value too long/i.test(err.message || '')) {
            throw new Error('The statement is over the old 60,000-character limit. Run: alter table public.problem_content drop constraint if exists problem_content_body_md_check; in Supabase SQL Editor, then click Save again.');
          }
          throw err;
        }
        delete f.dataset.dirty; toast('Saved.'); render({ quiet: true });
      });
      return () => { removeEventListener('beforeunload', warn); };
    },
  };
}

// ── Submissions ──
async function submissions(p) {
  const [all, teams] = await Promise.all([rows(() => from('submissions').select('*, submission_files(*)').eq('problem_id', p.id).order('created_at', { ascending: false }).limit(1000)), rpc('problem_teams', { p_problem: p.id }, true)]);
  const name = Object.fromEntries(teams.map(t => [t.id, t.name])), cur = all.filter(s => s.is_current && name[s.team_id]), rank = { waiting: 0, disapproved: 1, approved: 2 };
  const mids = cur.filter(s => s.kind === 'midcheck').sort((a, b) => rank[a.status] - rank[b.status] || a.created_at.localeCompare(b.created_at)), fins = cur.filter(s => s.kind === 'final');
  const none = k => teams.filter(t => !cur.some(s => s.team_id === t.id && s.kind === k)).map(t => t.name);
  const card = s => { const old = all.filter(x => x.team_id === s.team_id && x.kind === s.kind && !x.is_current); return html`<details class="review" id="s-${s.id}" ${s.kind === 'midcheck' && s.status === 'waiting' ? html`open` : ''}><summary><b>${name[s.team_id]}</b> ${s.kind === 'midcheck' ? statusChip(s.status) : chip('Final', 'good')} <span class="quiet">${ago(s.created_at)}</span></summary>
    ${submission(s, s.submission_files, s.kind === 'midcheck' && html`<form data-id="${s.id}"><label>Feedback for the team<textarea name="feedback" rows="3" maxlength="4000">${s.feedback}</textarea></label><div class="row"><button class="main" value="approved">Approve</button><button class="danger" value="disapproved">Disapprove and ask for changes</button></div></form>`)}
    ${old.length ? html`<details><summary>Earlier versions (${old.length})</summary>${old.map(x => submission(x, x.submission_files))}</details>` : ''}</details>`; };
  const part = (t, k, l) => html`<section><h2>${t} <span class="quiet">${l.length} of ${plural(teams.length, 'team')}</span></h2>${l.map(card)}${none(k).length ? html`<p class="quiet">Not sent yet: ${none(k).join(', ')}</p>` : ''}${!teams.length ? html`<p class="quiet">No teams have picked this statement yet.</p>` : ''}</section>`;
  return {
    view: html`<div class="row end"><button class="plain" data-refresh>Refresh</button><button class="plain" data-csv>Download as CSV</button></div><div class="two">${part('Mid-checks', 'midcheck', mids)}${part('Final submissions', 'final', fins)}</div>`,
    start(root) {
      on(root, 'submit', '[data-id]', async (f, e) => { await rpc('review_submission', { p_id: f.dataset.id, p_status: e.submitter?.value || 'approved', p_feedback: f.feedback.value }); toast(e.submitter?.value === 'disapproved' ? 'Sent back to the team.' : 'Approved.'); render({ quiet: true }); });
      on(root, 'click', '[data-csv]', () => csv(`${p.slug}-submissions.csv`, ['Team', 'Kind', 'Version', 'Current', 'Status', 'Title', 'Summary', 'Links', 'Files', 'Feedback', 'Sent'], all.map(s => [name[s.team_id], s.kind, s.version, s.is_current ? 'yes' : '', s.status, s.title, s.summary, s.links.map(l => l.url).join(' '), s.submission_files.map(x => x.name).join(', '), s.feedback, when(s.created_at)])));
    },
  };
}

// ── Marks ──
async function marks(p) {
  const [crit, teams, hist] = await Promise.all([rows(() => from('criteria').select('*').eq('problem_id', p.id).is('deleted_at', null).order('position')), rpc('problem_teams', { p_problem: p.id }, true), rpc('marks_history', { p_problem: p.id }, true)]);
  const max = crit.reduce((a, c) => a + c.max_marks, 0), dis = p.marks_locked ? html`disabled` : '';
  const row = c => html`<li data-c="${c.id || ''}"><input name="cname" value="${c.name || ''}" placeholder="Criterion" aria-label="Criterion name" maxlength="120" ${dis}><input name="cmax" type="number" min="0.5" step="0.5" value="${c.max_marks || ''}" placeholder="Out of" aria-label="Maximum marks" ${dis}><input name="cdesc" value="${c.description || ''}" placeholder="What earns full marks? (optional)" aria-label="Description" maxlength="600" ${dis}><button type="button" class="linkish" data-del ${dis}>Remove</button></li>`;
  return {
    view: html`${p.marks_locked && html`<p class="note">Marks are locked. ${isAdmin() ? html`Unlock them from <a href="#/desk/${p.slug}/switches">Switches</a>.` : 'Ask an admin to unlock them.'}</p>`}
      <section><h2>Marking criteria <span class="quiet">out of ${max}</span></h2><form data-crit><ul class="critedit">${(crit.length ? crit : [{}]).map(row)}</ul><div class="row"><button type="button" class="plain" data-add ${dis}>Add a criterion</button><button class="main" ${dis}>Save criteria</button></div></form></section>
      <section><h2>Marks</h2>${!crit.length ? html`<p class="quiet">Add your criteria first.</p>` : !teams.length ? html`<p class="quiet">No teams have picked this statement yet.</p>` : html`<p class="quiet">Leave a box empty if you have not marked it. Each row saves by itself when you leave it.</p><div class="scroll"><table class="grid"><thead><tr><th>Team</th>${crit.map(c => html`<th class="num">${c.name}<small>out of ${c.max_marks}</small></th>`)}<th class="num">Total</th><th>Private note</th><th></th></tr></thead><tbody>
        ${teams.map(t => html`<tr data-team="${t.id}"><td><b>${t.name}</b><small>${t.final ? 'Final received' : t.midcheck === 'approved' ? 'Mid-check approved' : 'No final yet'}</small></td>${crit.map(c => html`<td class="num"><input type="number" min="0" max="${c.max_marks}" step="0.25" data-cr="${c.id}" value="${t.marks?.[c.id] ?? ''}" aria-label="${c.name} for ${t.name}" ${dis}></td>`)}<td class="num tot">${t.marks ? total(t.marks) : ''}</td><td><input name="note" value="${t.note || ''}" maxlength="4000" aria-label="Private note for ${t.name}"></td><td class="saved" aria-live="polite"></td></tr>`)}</tbody></table></div>
        <p><button class="plain" data-csv>Download marks as CSV</button></p>`}</section>
      ${hist.length ? html`<details><summary>Every change to these marks (${hist.length})</summary><div class="scroll"><table><thead><tr><th>When</th><th>Who</th><th>Team</th><th>Criterion</th><th class="num">Was</th><th class="num">Now</th></tr></thead><tbody>${hist.map(h => html`<tr><td>${when(h.at)}</td><td>${h.changed_by}</td><td>${h.team}</td><td>${h.criterion}</td><td class="num">${h.old_marks ?? '-'}</td><td class="num">${h.new_marks ?? '-'}</td></tr>`)}</tbody></table></div></details>` : ''}`,
    start(root) {
      on(root, 'click', '[data-add]', () => { const d = document.createElement('ul'); put(d, row({})); $('.critedit', root).append(d.firstElementChild); $('.critedit li:last-child input', root).focus(); });
      on(root, 'click', '[data-del]', b => b.closest('li').remove());
      on(root, 'submit', '[data-crit]', async () => {
        const l = $$('.critedit li', root).map(li => ({ id: li.dataset.c, name: $('[name=cname]', li).value.trim(), max_marks: $('[name=cmax]', li).value, description: $('[name=cdesc]', li).value.trim() })).filter(c => c.name || c.max_marks);
        if (l.some(c => !c.name || !(c.max_marks > 0))) throw new Error('Every criterion needs a name and a maximum.');
        await rpc('save_criteria', { p_problem: p.id, p_list: l }); toast('Criteria saved.'); render({ quiet: true });
      });
      on(root, 'change', '.grid input', async (i) => {
        const tr = i.closest('tr'), out = $('.saved', tr); out.textContent = 'Saving';
        const m = i.dataset.cr ? { [i.dataset.cr]: i.value } : {};
        if (i.dataset.cr && !i.checkValidity()) { out.textContent = 'Not saved'; i.classList.add('wrong'); throw new Error(`Enter a number from 0 to ${i.max}.`); }
        try { await rpc('save_marks', { p_problem: p.id, p_team: tr.dataset.team, p_marks: m, p_note: i.name === 'note' ? i.value : null }); i.classList.remove('wrong'); out.textContent = 'Saved'; const v = $$('[data-cr]', tr).filter(x => x.value !== ''); $('.tot', tr).textContent = v.length ? v.reduce((a, x) => a + +x.value, 0) : ''; }
        catch (e) { out.textContent = 'Not saved'; i.classList.add('wrong'); throw e; }
      });
      on(root, 'click', '[data-csv]', async () => { const t = await rpc('problem_teams', { p_problem: p.id }, true); csv(`${p.slug}-marks.csv`, ['Team', 'Members', ...crit.map(c => `${c.name} (${c.max_marks})`), 'Total', 'Note'], t.map(x => [x.name, x.members.map(m => m.email).join(' '), ...crit.map(c => x.marks?.[c.id] ?? ''), x.marks ? total(x.marks) : '', x.note || ''])); });
    },
  };
}

// ── Teams ──
async function teams(p) {
  const all = await rpc('problem_teams', { p_problem: p.id }, true);
  return {
    view: html`<div class="row end"><span class="quiet grow">${plural(all.length, 'team')}, ${plural(all.reduce((n, t) => n + t.members.length, 0), 'student')}</span><button class="plain" data-csv>Download as CSV</button></div>
      ${all.length ? html`<div class="scroll"><table><thead><tr><th>Team</th><th>Members</th><th>Last seen</th><th>Mid-check</th><th>Final</th><th></th></tr></thead><tbody>${all.map(t => { const seen = t.members.map(m => m.last_seen_at).filter(Boolean).sort().pop(); return html`<tr><td><b>${t.name}</b></td><td>${t.members.map(m => html`<div>${m.name}${m.id === t.leader_id && ' (leader)'} <small>${link('mailto:' + m.email, m.email)}${m.phone && html` ${link('tel:' + m.phone.replace(/[^+\d]/g, ''), m.phone)}`}</small></div>`)}</td><td>${seen ? ago(seen) : 'Never'}</td><td>${statusChip(t.midcheck)}</td><td>${t.final ? when(t.final) : 'Not yet'}</td><td>${t.extra_until && new Date(t.extra_until) > new Date() ? html`<small>Extra time until ${when(t.extra_until)}</small>` : ''}<button class="linkish" data-ext="${t.id}">Give extra time</button></td></tr>`; })}</tbody></table></div>` : html`<div class="blank"><h2>No teams yet</h2><p>Turn on "Teams can pick this" in Switches.</p></div>`}`,
    start(root) {
      on(root, 'click', '[data-ext]', b => { const t = all.find(x => x.id === b.dataset.ext); return ask({ title: `Extra time for ${t.name}`, text: 'Both forms stay open for this team until then, even if they are closed for everyone else. Leave it empty to cancel.', fields: [['until', 'Until', 'datetime-local']], value: { until: t.extra_until || new Date(Date.now() + 36e5).toISOString() }, save: async v => { await rpc('give_extension', { p_problem: p.id, p_team: t.id, p_until: v.until }); toast('Saved.'); render({ quiet: true }); } }); });
      on(root, 'click', '[data-csv]', () => csv(`${p.slug}-teams.csv`, ['Team', 'Name', 'Email', 'Phone', 'Roll number', 'Leader', 'Mid-check', 'Final'], all.flatMap(t => t.members.map(m => [t.name, m.name, m.email, m.phone, m.roll_no, m.id === t.leader_id ? 'yes' : '', t.midcheck || '', t.final ? when(t.final) : '']))));
    },
  };
}

function grievances(p) { return grievanceBox(p.id, { staff: true }); }

// ── Updates ── also used by the admin page with id = null for the main page
export async function updatesBox(id) {
  const all = await rows(() => { const q = from('announcements').select('*').is('deleted_at', null).order('created_at', { ascending: false }).limit(200); return id ? q.eq('problem_id', id) : q.is('problem_id', null); });
  const F = [['body', 'Update', 'textarea', { rows: 2, required: 1, max: 500 }], ['link', 'Link (optional)', 'url', { placeholder: 'https://' }], ['is_pinned', 'Pin to the front', 'checkbox'], ['is_active', 'Show it now', 'checkbox', { value: true }]];
  const save = (v, a, del = false) => rpc('save_announcement', { p_id: a?.id ?? null, p_problem: id, p_body: v.body, p_link: v.link || '', p_pinned: v.is_pinned, p_active: v.is_active, p_delete: del });
  return {
    view: html`<form class="panel narrow" data-post><h2>Push an update</h2>${F.map(f => field(f))}<button class="main">Push update</button></form><ul class="updates edit">${all.map((a, i) => html`<li>${a.is_pinned && chip('Pinned', 'wait')}${!a.is_active && chip('Hidden')} ${a.body} <time>${when(a.created_at)}</time><button class="linkish" data-edit="${i}">Edit</button><button class="linkish" data-gone="${i}">Delete</button></li>`)}</ul>${!all.length ? html`<p class="quiet">Nothing pushed yet.</p>` : ''}`,
    start(root) {
      on(root, 'submit', '[data-post]', async f => { await save(values(f, F)); toast('Update pushed.'); render({ quiet: true }); });
      on(root, 'click', '[data-edit]', b => { const a = all[+b.dataset.edit]; return ask({ title: 'Edit update', fields: F, value: a, save: async v => { await save(v, a); toast('Saved.'); render({ quiet: true }); } }); });
      on(root, 'click', '[data-gone]', async b => { const a = all[+b.dataset.gone]; await save(a, a, true); toast('Deleted. An admin can restore it.'); render({ quiet: true }); });
    },
  };
}
function updates(p) { return updatesBox(p.id); }
