// Something to do while the model trains. All drawings here are original; admins can add more pictures from the admin page.
import { html, raw, $, $$, on, store, toast, link, url } from '../lib.js';
import { list } from '../api.js';

const BINGO = ['"It works on my machine"', 'Fourth chai', 'Blamed the wifi', 'Asked a mentor, fixed it while explaining', 'Committed directly to main', 'Slept under a table', 'Renamed the project', 'Deleted node_modules',
  'Demo broke during the demo', 'Read the docs (finally)', 'Copied your own old code', 'Said "quick question"', 'Forgot to push', 'Laughed at 4 am, unclear why', 'Cut the main feature', 'Submitted early'];
const DUCK = ['Explain it to me one line at a time.', 'What did you change just before it broke?', 'Is it running the file you are editing?', 'Print the thing you are sure about.', 'Read the first error, not the last one.', 'Does it work with the smallest possible input?',
  'Is it a cache? It might be a cache.', 'Have you eaten?', 'Commit what works before you touch it again.', 'What would you cut if you had one hour left?', 'Ask the team at the next table. They hit this at hour 9.', 'Check the units.', 'Is the server on?', 'Say it out loud. I am listening.'];
const COMMITS = [['Fri 21:04', 'initial commit'], ['Fri 23:40', 'add clean, modular architecture'], ['Sat 02:17', 'fix'], ['Sat 02:19', 'fix fix'], ['Sat 02:26', 'revert "fix fix"'], ['Sat 04:51', 'why'], ['Sat 11:30', 'works now, do not ask'], ['Sat 19:08', 'final'], ['Sun 01:33', 'final_v2_REAL'], ['Sun 05:59', 'remove the word TODO everywhere so it looks done']];
const PIE = [['Setting up the environment', 31, '#ef8526'], ['Picking a team name', 17, '#464646'], ['Debugging a typo', 24, '#a84f0b'], ['Finding a charger', 12, '#9aa0a4'], ['Slides', 13, '#d9b48f'], ['The project', 3, '#1f7a4d']];
const pie = () => { let a = -Math.PI / 2; return PIE.map(([, v, c]) => { const b = a + v / 100 * 2 * Math.PI, p = t => `${(100 + 92 * Math.cos(t)).toFixed(1)} ${(100 + 92 * Math.sin(t)).toFixed(1)}`, d = `M100 100L${p(a)}A92 92 0 ${v > 50 ? 1 : 0} 1 ${p(b)}Z`; a = b; return `<path d="${d}" fill="${c}" stroke="#fff" stroke-width="2"/>`; }).join(''); };
const box = (x, y, t) => `<rect x="${x}" y="${y}" width="62" height="26" rx="2"/><text x="${x + 31}" y="${y + 17}">${t}</text>`;

export default async function () {
  const memes = await list('memes'), got = new Set(store.get('bingo', []));
  return {
    title: 'Break room',
    view: html`<div class="wrap"><h1>Break room</h1><p>Your code will still be broken in five minutes. Sit down.</p>
    <div class="breaks"><section><h2>Hackathon bingo</h2><div class="bingo">${BINGO.map((b, i) => html`<button data-b="${i}" aria-pressed="${String(got.has(i))}">${b}</button>`)}</div><p class="row"><span class="quiet score"></span><button class="linkish" data-clear>Clear the card</button></p></section>
    <section class="duckbox"><h2>Ask the duck</h2><p class="bubble" aria-live="polite">Click me and explain your bug.</p><button class="duck" aria-label="Ask the duck for advice">${raw(`<svg viewBox="0 0 220 170" width="220" height="170" aria-hidden="true"><path d="M30 104c0-10 14-14 26-6 14 9 30 10 42 2-16-12-22-28-16-46C89 33 108 22 129 26c22 4 36 22 34 43 20 2 28 8 28 14 0 7-12 11-30 10-3 5-6 9-9 12 14 8 22 18 21 30-2 20-26 28-70 28-46 0-73-24-73-59z" fill="#ef8526"/><path d="M162 70c18 1 29 7 29 13 0 7-12 11-30 10 4-7 4-15 1-23z" fill="#a84f0b"/><circle cx="137" cy="57" r="7" fill="#2b2b2b"/><circle cx="139.500" cy="54.500" r="2.200" fill="#fff"/><path d="M72 122c14 14 40 16 56 2" fill="none" stroke="#a84f0b" stroke-width="5" stroke-linecap="round"/></svg>`)}</button></section></div>
    <div class="doodles"><figure><pre>${COMMITS.map(([t, m]) => html`<span>${t}</span>  ${m}\n`)}</pre><figcaption>Every commit history, eventually</figcaption></figure>
    <figure><div class="pie">${raw(`<svg viewBox="0 0 200 200" role="img" aria-label="Pie chart of how 36 hours are really spent">${pie()}</svg>`)}<ul>${PIE.map(([t, v, c]) => html`<li><i style="background:${c}"></i>${t}, ${v}%</li>`)}</ul></div><figcaption>Where the 36 hours went</figcaption></figure>
    <figure>${raw(`<svg class="scope" viewBox="0 0 440 200" role="img" aria-label="Hour 1: a diagram with eight connected boxes. Hour 35: a single button."><g fill="none" stroke="#464646" stroke-width="1.600"><path d="M81 48h26M169 48h10M50 61v29M138 61v29M138 116v22M81 103h26M50 116v35h57M169 151l20-90"/></g><g class="b">${box(19, 35, 'App')}${box(107, 35, 'Gateway')}${box(19, 90, 'Queue')}${box(107, 90, 'AI')}${box(107, 138, 'Data lake')}<rect x="179" y="35" width="36" height="26" rx="2"/><text x="197" y="52">3D</text></g><path d="M228 20v160" stroke="#c9cdd0" stroke-dasharray="4 5"/><g class="b"><rect x="288" y="88" width="98" height="32" rx="2" style="fill:#ef8526"/><text x="337" y="109">Click me</text></g><text x="19" y="188">Hour 1</text><text x="244" y="188">Hour 35</text></svg>`)}<figcaption>Scope</figcaption></figure>
    ${memes.map(m => html`<figure><img src="${url(m.image_url)}" alt="${m.caption || 'Meme'}" loading="lazy"><figcaption>${m.caption}${m.credit && html` <small>${m.credit}</small>`}</figcaption></figure>`)}</div></div>`,
    start(root) {
      const LINES = [...[0, 1, 2, 3].flatMap(i => [[0, 1, 2, 3].map(j => i * 4 + j), [0, 1, 2, 3].map(j => j * 4 + i)]), [0, 5, 10, 15], [3, 6, 9, 12]];
      const won = () => LINES.filter(l => l.every(i => got.has(i))).length, say = () => { const n = won(); $('.score', root).textContent = n ? `${n} ${n === 1 ? 'line' : 'lines'}. ${got.size === 16 ? 'Full card. Please go to bed.' : 'You are having the full experience.'}` : `${got.size} of 16. Be honest.`; };
      say();
      on(root, 'click', '[data-b]', b => { const i = +b.dataset.b, w = won(); got.has(i) ? got.delete(i) : got.add(i); b.setAttribute('aria-pressed', got.has(i)); store.set('bingo', [...got]); say(); if (won() > w) toast('Bingo!'); });
      on(root, 'click', '[data-clear]', () => { got.clear(); store.set('bingo', null); $$('[data-b]', root).forEach(b => b.setAttribute('aria-pressed', false)); say(); });
      let last = -1;
      on(root, 'click', '.duck', b => { let i; do i = Math.floor(Math.random() * DUCK.length); while (i === last); last = i; $('.bubble', root).textContent = DUCK[i]; b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); });
    },
  };
}
