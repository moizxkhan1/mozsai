// Shared behaviour for every page of the landing site. Each block checks that its elements exist.
const $ = (id) => document.getElementById(id);

// header
const top = $('top'), btn = $('menuBtn'), nav = $('nav');
if (top && btn && nav) {
  const onScroll = () => top.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const close = () => { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Menu'; };
  btn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Close' : 'Menu';
  });
  nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));
}

// showreel (game development page): autoplays muted when on screen, pauses when off screen
// or if the visitor prefers less motion
const v = $('reelVideo'), bPlay = $('reelPlay'), bSound = $('reelSound');
if (v && bPlay && bSound) {
  const small = window.matchMedia('(max-width: 900px)').matches || (navigator.connection && navigator.connection.saveData);
  v.src = small ? v.dataset.srcSm : v.dataset.srcLg;
  v.preload = 'metadata';
  let userPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sync = () => {
    bPlay.textContent = v.paused ? 'Play' : 'Pause';
    bPlay.setAttribute('aria-pressed', String(!v.paused));
    bSound.textContent = v.muted ? 'Sound on' : 'Sound off';
    bSound.setAttribute('aria-pressed', String(!v.muted));
  };
  const tryPlay = () => { const r = v.play(); if (r && r.catch) r.catch(sync); };
  bPlay.addEventListener('click', () => {
    if (v.paused) { userPaused = false; tryPlay(); } else { userPaused = true; v.pause(); }
  });
  bSound.addEventListener('click', () => {
    v.muted = !v.muted;
    if (!v.muted && v.paused) { userPaused = false; tryPlay(); }
    sync();
  });
  ['play', 'pause', 'volumechange'].forEach((e) => v.addEventListener(e, sync));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { if (!userPaused) tryPlay(); } else if (!v.paused) { v.pause(); }
    }), { threshold: 0.35 }).observe(v);
  } else if (!userPaused) { tryPlay(); }
  sync();
}

// marquee: the track repeats the visible project list so it can loop
const track = $('track'), projList = $('projList');
if (track && projList) {
  const items = projList.textContent.split(',').map((s) => s.trim()).filter(Boolean);
  const span = (t) => { const el = document.createElement('span'); el.textContent = t; return el; };
  [...items, ...items].forEach((t) => track.appendChild(span(t)));
}

// copy buttons
async function copyText(text, el) {
  try {
    await navigator.clipboard.writeText(text);
    if (el) { const old = el.textContent; el.textContent = 'Copied'; setTimeout(() => { el.textContent = old; }, 1600); }
    return true;
  } catch (e) { return false; }
}
document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
  const ok = await copyText(b.dataset.copy, b);
  if (!ok) {
    const r = document.createRange();
    r.selectNodeContents(b.previousElementSibling.querySelector('.addr'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
}));

// enquiry form: composes an email. Service pages pre-select their project type via <body data-kind>.
const form = $('enq'), status = $('status');
if (form && status) {
  const preset = document.body.dataset.kind;
  if (preset) { const r = form.querySelector(`input[name=kind][value="${preset}"]`); if (r) r.checked = true; }
  const TO = 'contact@mozs.ai', CC = 'moiz@mozs.ai,saihaj@mozs.ai';
  const val = (id) => $(id).value.trim();
  const picked = (name) => (form.querySelector(`input[name=${name}]:checked`) || {}).value || 'Not given';
  const compose = () => ({
    subject: `New project enquiry${val('f-name') ? ' from ' + val('f-name') : ''}`,
    body: `Name: ${val('f-name') || 'Not given'}\nEmail: ${val('f-email')}\nProject type: ${picked('kind')}\nRough budget: ${picked('budget')}\n\nWhat we're building:\n${val('f-what')}`,
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('f-email'), what = $('f-what');
    const badEmail = !/^\S+@\S+\.\S+$/.test(email.value.trim()), badWhat = what.value.trim().length < 3;
    $('e-email').hidden = !badEmail;
    $('e-what').hidden = !badWhat;
    if (badEmail) { email.focus(); return; }
    if (badWhat) { what.focus(); return; }
    const m = compose();
    const a = document.createElement('a');
    a.href = `mailto:${TO}?cc=${encodeURIComponent(CC)}&subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
    a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    status.hidden = false;
    status.innerHTML = `Your email app should open with the message ready to send. If it didn't, copy the message and send it to <b>${TO}</b>. <button class="copy" type="button" id="copyMsg">Copy message</button>`;
    $('copyMsg').addEventListener('click', (ev) => copyText(`To: ${TO}\nSubject: ${m.subject}\n\n${m.body}`, ev.currentTarget));
  });
}
