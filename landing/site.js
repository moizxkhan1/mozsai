// Shared behaviour for every page of the landing site. Each block checks that its elements exist.
const $ = (id) => document.getElementById(id);

// motion tokens come from styles.css (:root), so CSS and script share one set of timings
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const rootStyle = getComputedStyle(document.documentElement);
const token = (name, fallback) => rootStyle.getPropertyValue(name).trim() || fallback;
const DUR2 = parseFloat(token('--dur-2', '300')), DUR3 = parseFloat(token('--dur-3', '560'));
const EASE = token('--ease', 'ease-out');

// scroll reveal: blocks below the fold rise and fade in once as they reach the viewport.
// Blocks already on screen are left alone, and nothing is hidden unless this code runs, so a
// failed or slow script, or a visitor who prefers less motion, simply sees the finished page.
const REVEAL = [
  '.sec-head > *', '.pk-group-head', '.sub-head', '.pk-note', '.marquee-head', '.marquee', '.reel', '.statement', '.credits',
  '.doors > *', '.stats > *', '.ways > *', '.promises > *', '.pks > *', '.people > *', '.crew',
  '.leaders > *', '.svc-grid > *', '.faq-grid > .side > *', '.faq > details', '.contact-grid > *',
].join(',');
// numbered rows play as a sequence instead (rule, number, then text; see .sq in styles.css)
const SEQUENCE = '.steps > .step, .why > div';
function setupReveal() {
  const STAGGER = 70, MAX_STEPS = 5;
  const show = (el, n) => {
    const seq = el.classList.contains('sq');
    // a sequence item is timed in CSS from --i; a plain block gets its delay directly
    const delay = seq ? 0 : n * STAGGER, total = seq ? n * 140 + 260 + DUR2 : DUR3 + delay;
    if (seq) el.style.setProperty('--i', n); else el.style.setProperty('--rv-d', `${delay}ms`);
    el.classList.add('in');
    // once it has landed, drop the classes so the element is back to its plain styles
    setTimeout(() => {
      el.classList.remove('rv', 'sq', 'in');
      el.style.removeProperty('--rv-d'); el.style.removeProperty('--i');
    }, total + 60);
  };
  const io = new IntersectionObserver((entries) => {
    const perParent = new Map();   // siblings that arrive together are staggered, in document order
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const n = perParent.get(e.target.parentElement) || 0;
      perParent.set(e.target.parentElement, n + 1);
      show(e.target, Math.min(n, MAX_STEPS));
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  const fold = window.innerHeight;
  const hide = (cls) => (el) => {
    if (el.getBoundingClientRect().top < fold) return;   // on screen (or above it) at load: leave visible
    el.classList.add(cls);
    io.observe(el);
  };
  document.querySelectorAll(REVEAL).forEach(hide('rv'));
  document.querySelectorAll(SEQUENCE).forEach(hide('sq'));
  // set in the same task as the classes above, so the hidden state never paints over visible content
  document.documentElement.classList.add('motion');
}

// FAQ: <details> opens and closes with an eased height and a fade, keeping native semantics
// (keyboard, find-in-page auto-expand). Clicking mid-animation reverses from where it is.
document.querySelectorAll('.faq details').forEach((d) => {
  const sum = d.querySelector('summary'), body = sum && sum.nextElementSibling;
  if (!sum || !body || !d.animate) return;
  let height = null, fade = null;
  sum.addEventListener('click', (e) => {
    if (reduceMotion.matches) return;   // native, instant toggle
    e.preventDefault();
    const closing = d.open && !d.classList.contains('closing');
    const from = d.offsetHeight, fromOpacity = d.open ? getComputedStyle(body).opacity : '0';
    if (height) height.cancel();
    if (fade) fade.cancel();
    d.style.overflow = 'hidden';
    let to;
    if (closing) {
      d.classList.add('closing');
      to = sum.offsetHeight + d.offsetHeight - d.clientHeight;   // summary plus the borders
    } else {
      d.classList.remove('closing');
      d.open = true;
      to = d.offsetHeight;
    }
    height = d.animate({ height: [`${from}px`, `${to}px`] }, { duration: DUR2, easing: EASE });
    fade = body.animate(closing
      ? { opacity: [fromOpacity, 0] }
      : { opacity: [fromOpacity, 1], transform: ['translateY(-4px)', 'none'] },
    { duration: closing ? DUR2 * 0.6 : DUR2, easing: EASE, fill: closing ? 'forwards' : 'none' });
    height.onfinish = () => {
      if (closing) { d.open = false; d.classList.remove('closing'); if (fade) fade.cancel(); fade = null; }
      d.style.overflow = '';
      height = null;
    };
    if (!closing) fade.onfinish = () => { fade = null; };
  });
});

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

// current nav item: the link for this page (aria-current="page"), or, while one of the sections the nav
// links to on this page is under the header, that section's link (aria-current="location"). One at a time.
// A section counts as current when it spans a single line a little below the header, so two sections that
// are both partly visible never flicker between each other; at the very bottom of the page the last linked
// section on screen wins, since a short final section can't scroll up to that line.
if (top && nav) {
  const links = [...nav.querySelectorAll('a')];
  const here = (a) => a.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '');
  const pageLink = links.find((a) => !a.hash && here(a)) || null;
  const spied = links
    .filter((a) => a.hash && here(a))
    .map((a) => [a, document.getElementById(a.hash.slice(1))])
    .filter(([, sec]) => sec)
    .sort(([, x], [, y]) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  let current;
  const mark = (link) => {
    if (link === current) return;
    current = link;
    links.forEach((a) => {
      if (a === link) a.setAttribute('aria-current', a === pageLink ? 'page' : 'location');
      else a.removeAttribute('aria-current');
    });
  };
  // a handful of rect reads per scroll event; attributes are only written when the item changes
  const spy = () => {
    const line = top.getBoundingClientRect().bottom + Math.min(window.innerHeight * 0.3, 240);
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    let hit = null;
    spied.forEach(([a, sec]) => {
      const r = sec.getBoundingClientRect();
      if ((r.top <= line && r.bottom > line) || (atEnd && r.top < window.innerHeight && r.bottom > 0)) hit = a;
    });
    mark(hit || pageLink);
  };
  spy();
  if (spied.length) {
    window.addEventListener('scroll', spy, { passive: true });
    window.addEventListener('resize', spy, { passive: true });
    if (document.fonts) document.fonts.ready.then(spy);
  }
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
    // the corner fox plays along while the reel is audible
    if (window.MozsaiFox && window.MozsaiFox.music) window.MozsaiFox.music(!v.paused && !v.muted);
    // icons swap in CSS off aria-pressed; only the text label changes here
    bPlay.querySelector('.reel-lbl').textContent = v.paused ? 'Play' : 'Pause';
    bPlay.setAttribute('aria-pressed', String(!v.paused));
    bSound.querySelector('.reel-lbl').textContent = v.muted ? 'Unmute' : 'Mute';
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

// marquee: the track repeats the project/brand list twice so it can loop;
// an item with data-logo shows that logo (alt = the name), any other item shows as text
const track = $('track'), projList = $('projList');
if (track && projList) {
  const items = [...projList.querySelectorAll('li')];
  let n = 0; // text items alternate between two styles (.alt), counted within one copy so both copies match
  const make = (li, i) => {
    const name = li.textContent.trim(), d = li.dataset;
    if (d.logo) {
      const img = document.createElement('img');
      img.src = d.logo; img.alt = name; img.width = +d.w; img.height = +d.h;
      img.loading = 'lazy'; img.decoding = 'async';
      return img;
    }
    const el = document.createElement('span'); el.textContent = name;
    if (i === 0) n = 0;
    if (d.mark) {   // a small mark shown beside the name
      const m = document.createElement('img');
      m.src = d.mark; m.alt = ''; m.width = +d.w; m.height = +d.h; m.loading = 'lazy'; m.decoding = 'async';
      el.prepend(m); el.className = 'marked'; return el;
    }
    if ('box' in d) el.className = 'boxed';   // a name set in a ruled box, as the company writes it
    else if (n++ % 2) el.className = 'alt';
    return el;
  };
  [...items, ...items].forEach((li, i) => track.appendChild(make(li, i % items.length)));
}

// copy buttons
async function copyText(text, el) {
  try {
    await navigator.clipboard.writeText(text);
    if (el) {
      // the original label is kept once, so a second click while it says "Copied" still restores it
      const label = el.dataset.label || (el.dataset.label = el.textContent);
      el.textContent = 'Copied';
      el.classList.add('copied');
      clearTimeout(el.copiedTimer);
      el.copiedTimer = setTimeout(() => { el.textContent = label; el.classList.remove('copied'); }, 1600);
    }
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
    if (window.MozsaiFox) window.MozsaiFox.play('celebrate');
    status.hidden = false;
    status.innerHTML = `Your email app should open with the message ready to send. If it didn't, copy the message and send it to <b>${TO}</b>. <button class="copy" type="button" id="copyMsg">Copy message</button>`;
    $('copyMsg').addEventListener('click', (ev) => copyText(`To: ${TO}\nSubject: ${m.subject}\n\n${m.body}`, ev.currentTarget));
  });
}

// the corner fox waves once when the contact section comes into view
const contact = $('contact');
if (contact && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    if (window.MozsaiFox) window.MozsaiFox.play('wave');
  }, { threshold: 0.3 });
  io.observe(contact);
}

// Once the web font has settled the layout (and the marquee above has been built):
// 1. a page opened from a cross-page link such as /#team or /game-development/#reel lands on its section
//    directly. Smooth scrolling on arrival would glide from the top towards a position measured before the
//    layout settled, and could stop short or overshoot. Skipped if the visitor has already started scrolling,
//    and on reload or back/forward, where the browser restores the previous position.
// 2. reveal is set up, so "on screen at load" is measured against the final positions. Until then every
//    block is simply visible.
void document.body.offsetHeight;   // lay out now so any font loads have started before we wait on them
const settled = document.fonts ? document.fonts.ready : Promise.resolve();
const navType = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
let landing = null;
try { landing = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* malformed hash */ }
if (landing && navType === 'navigate') {
  const html = document.documentElement;
  let userMoved = false;
  const moved = () => { userMoved = true; };
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((t) => window.addEventListener(t, moved, { once: true, passive: true }));
  html.style.scrollBehavior = 'auto';
  landing.scrollIntoView();
  settled.then(() => {
    if (!userMoved) landing.scrollIntoView();
    html.style.scrollBehavior = '';
  });
}
if (!reduceMotion.matches && 'IntersectionObserver' in window) settled.then(setupReveal);

// Team row: repeat the cards so the row can drift and loop. Without this (or with reduced motion) it stays a row you scroll by hand.
{
  const crew = document.getElementById('crew');
  const track = crew && crew.querySelector('.crew-track');
  if (track && !reduceMotion.matches) {
    const cards = [...track.children];
    cards.forEach((c) => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); track.appendChild(k); });
    crew.style.setProperty('--crew-dur', `${cards.length * 9}s`);
    crew.removeAttribute('tabindex');
    crew.classList.add('is-moving');
  }
}
