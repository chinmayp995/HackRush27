import { html, $, link, md, store } from '../lib.js';
import { S, loadUpdates, list } from '../api.js';
import { ticker } from '../parts.js';

// A joke, not a schedule: [hour, team confidence out of 100, what is going on]
const HOURS = [
  [0, 62, 'Idea chosen. It will change the world.'], [2, 88, 'The repo has a name, a logo and a beautiful README.'], [4, 95, 'Architecture diagram complete. It has eleven boxes.'],
  [6, 74, 'Someone suggests rewriting it in Rust.'], [8, 58, 'First chai. First merge conflict.'], [10, 66, 'It works on one laptop. That laptop is now the server.'],
  [12, 41, 'The error message is just the word "undefined".'], [14, 14, 'Three hours on one bug. It was a missing comma.'], [16, 9, 'The comma was load-bearing.'],
  [18, 55, 'Mid-check. "We are almost done," says a team that is not.'], [20, 38, 'Someone is asleep on the keyboard. The build still passes.'], [22, 71, 'A teammate returns with samosas. Morale is restored.'],
  [24, 49, 'Cut from the plan: login, dark mode, the main feature.'], [26, 22, 'git push --force. Silence in the room.'], [28, 35, 'Everything is a TODO, including the TODO list.'],
  [30, 80, 'It works. Nobody touch anything.'], [32, 6, 'Somebody touched something.'], [34, 64, 'It works again. Nobody knows why, and nobody asks.'], [35, 77, 'Submitted with four minutes to spare.'], [36, 100, 'Sleep.']];
const W = 1080, H = 230, X = h => h / 36 * W, Y = c => H - 14 - c / 100 * (H - 34);
const conf = h => { const i = Math.max(1, HOURS.findIndex(p => p[0] >= h)), [a, ca] = HOURS[i - 1], [b, cb] = HOURS[i], t = (h - a) / (b - a), s = t * t * (3 - 2 * t); return ca + (cb - ca) * s; };
const curve = Array.from({ length: 181 }, (_, i) => `${X(i / 5).toFixed(1)} ${Y(conf(i / 5)).toFixed(1)}`).join('L');

function countdown(e) {
  const now = Date.now(), start = Date.parse(e.start_at || ''), end = Date.parse(e.end_at || '') || start + 36 * 36e5;
  if (start) {
    if (now > end) return ['That was HackRush ’27', 'Thank you for building with us.'];
    const s = Math.floor(((now < start ? start : end) - now) / 1000), h = Math.floor(s / 3600), t = h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h ${Math.floor(s / 60) % 60}m` : `${h}h ${Math.floor(s / 60) % 60}m ${s % 60}s`;
    return [t, now < start ? 'until hacking begins' : 'left to build'];
  }
  const days = Math.ceil((Date.parse((e.start_date || '2027-01-08') + 'T00:00:00+05:30') - now) / 864e5);
  return days > 1 ? [`${days} days`, 'to go'] : days === 1 ? ['Tomorrow', 'see you there'] : ['It is on', e.date_text];
}

export default async function () {
  const [updates, schedule] = await Promise.all([loadUpdates(), list('schedule')]), e = S.event;
  const tracks = [['Software and AI', 'Intelligent systems that scale, and the ways they fail.'], ['Hardware and computation', 'Closer to the metal, the motors and the clock.'], ['Real-world challenges', 'Problems that existed long before computers did.']];
  const others = [...new Set(S.problems.map(p => p.track))].filter(t => !tracks.some(x => x[0] === t)).map(t => [t, '']);
  const [big, small] = countdown(e), started = Date.parse(e.start_at || ''), live = started && Date.now() > started && Date.now() < started + 36 * 36e5;
  const h0 = live ? Math.floor((Date.now() - started) / 36e5) : 14;
  return {
    title: '',
    view: html`${ticker(updates)}
    <section class="hero"><div class="wrap">
      <div class="herologos"><h1><img src="assets/hackrush-on-dark.svg" alt="HackRush 2027" width="680" height="137"></h1><img class="sac" src="assets/sac-logo.png" alt="Student Academic Council, IIT Gandhinagar" width="120" height="120"></div>
      <div class="herorow"><div><p class="lead">Thirty-six hours at IIT Gandhinagar. This is the tenth edition.</p>
        <p class="facts">${e.date_text}. Venue: ${e.venue?.toLowerCase().startsWith('to be') ? 'to be announced' : e.venue}.</p>
        <p class="row">${e.register_url && link(e.register_url, 'Register your team', 'button')}<a class="button second" href="#/problems">See the problem statements</a></p></div>
      <p class="count" role="timer"><b>${big}</b><span>${small}</span></p></div></div>
      <figure class="curve"><figcaption class="wrap"><span>Team confidence, hour by hour</span><span class="quiet">Drag along the line</span></figcaption>
        <div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0 ${H}L${curve}L${W} ${H}Z"/><path class="trace" d="M${curve}"/></svg>
          <div class="cup" aria-hidden="true"></div><output class="say" for="hour"></output><input id="hour" type="range" min="0" max="36" step="1" value="${h0}" aria-label="Hour of the hackathon"></div></figure></section>
    <section class="wrap about"><h2>What is HackRush?</h2><div><p>HackRush is the annual flagship hackathon of IIT Gandhinagar, organised by Team HackRush under the Student Academic Council. Students from different backgrounds take on hard problem statements together and turn ideas into things that work.</p>
      <p>This is the 10th edition. It brings together ${S.problems.length} domains, with contributions from technical clubs, institutional centres and platforms across the institute. Come to compete, to try a new technology, or to learn something along the way.</p></div></section>
    <section class="wrap domains"><h2>Choose your challenge</h2><div class="tracks">${[...tracks, ...others].map(([t, line]) => { const ps = S.problems.filter(p => p.track === t && p.is_listed); return ps.length ? html`<div><h3>${t}</h3><p>${line}</p><ul>${ps.map(p => html`<li><a href="#/p/${p.slug}">${p.title}</a>${p.is_released && html`<span class="out">Out now</span>`}</li>`)}</ul></div>` : ''; })}</div></section>
    <section class="wrap when"><h2>When and where</h2><div><p>${e.duration} of building. ${e.date_text}. ${/^to be/i.test(e.venue) ? 'We will announce the venue here.' : html`At ${e.venue}.`}</p>
      <ol class="plan">${schedule.map(s => html`<li><b>${s.day}</b><span>${s.title}${s.time && html`<em>${s.time}</em>`}${s.detail && html`<small>${s.detail}</small>`}</span></li>`)}</ol></div></section>
    <section class="closing"><div class="wrap"><h2>Gather your team. Pick a problem. Bring a charger.</h2><p class="row">${e.register_url && link(e.register_url, 'Register your team', 'button')}<a class="button second" href="#/faq">Read the FAQ</a></p></div></section>`,
    start(root) {
      const r = $('#hour', root), cup = $('.cup', root), say = $('.say', root);
      const move = () => {
        const h = +r.value, x = h / 36 * 100, line = HOURS.filter(p => p[0] <= h).pop()[2];
        cup.style.left = say.style.left = x + '%'; cup.style.top = Y(conf(h)) / H * 100 + '%';
        say.style.setProperty('--shift', -x + '%'); say.innerHTML = ''; say.append(Object.assign(document.createElement('b'), { textContent: `Hour ${h}` }), ' ' + line);
        r.setAttribute('aria-valuetext', `Hour ${h}. ${line}`);
      };
      r.addEventListener('input', move); move();
      const t = setInterval(() => { const [b, s] = countdown(S.event); $('.count b', root).textContent = b; $('.count span', root).textContent = s; }, 1000);
      return () => clearInterval(t);
    },
  };
}
