(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const EASE = 'cubic-bezier(.16,1,.3,1)';

  // ---------- language (Portuguese by default; ?lang=en or the toggle switches) ----------
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const q = new URLSearchParams(location.search).get('lang');
  let lang = q === 'en' || q === 'pt' ? q : store.get('lang') || 'pt';
  function applyLang() {
    const en = lang === 'en';
    root.lang = en ? 'en' : 'pt-PT';
    document.title = root.dataset[en ? 'titleEn' : 'titlePt'];
    document.querySelector('meta[name=description]').content = root.dataset[en ? 'descEn' : 'descPt'];
    document.querySelectorAll('[data-label-pt]').forEach((b) => b.setAttribute('aria-label', b.dataset[en ? 'labelEn' : 'labelPt']));
    const img = document.querySelector('.portrait img');
    if (img) { img.dataset.altPt = img.dataset.altPt || img.alt; img.alt = en ? img.dataset.altEn : img.dataset.altPt; }
    const u = new URL(location.href); en ? u.searchParams.set('lang', 'en') : u.searchParams.delete('lang');
    history.replaceState(null, '', u);
    store.set('lang', lang);
    lastTag = -1;
    requestAnimationFrame(() => { measure(); rows.forEach(sizeRow); });
  }
  document.querySelector('.lang').addEventListener('click', () => { lang = lang === 'en' ? 'pt' : 'en'; applyLang(); });

  // ---------- smooth scroll ----------
  const lenis = !still && window.Lenis ? new Lenis({ lerp: 0.07, wheelMultiplier: 0.9 }) : null;
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = document.querySelector(a.getAttribute('href')); if (!el) return;
    e.preventDefault();
    history.replaceState(null, '', location.search + a.getAttribute('href'));
    const done = () => { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); };
    if (!lenis) { el.scrollIntoView(); return done(); }
    // Scrolling through many screens of text makes the browser paint every one of them in a second or two.
    // Far jumps are a soft cut instead: the text fades, the page moves at once, and the neuron scene glides there.
    if (Math.abs(el.getBoundingClientRect().top) < innerHeight * 1.5) { lenis.scrollTo(el, { duration: 1.2 }); return done(); }
    if (root.classList.contains('jumping')) return;
    root.classList.add('jumping');
    setTimeout(() => {
      lenis.scrollTo(el, { immediate: true, force: true });
      done();
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('jumping')));
    }, 260);
  }));

  // ---------- story position: fractional section index ----------
  const secs = [...document.querySelectorAll('.sec')];
  let anchors = [];
  function measure() {
    anchors = secs.map((s) => { const r = s.getBoundingClientRect(); return r.top + scrollY + r.height / 2 - innerHeight / 2; });
    anchors[0] = 0;
  }
  function storyPos(y) {
    if (y <= anchors[0]) return 0;
    for (let i = 0; i < anchors.length - 1; i++) if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
    return anchors.length - 1;
  }
  addEventListener('resize', measure); addEventListener('load', measure);

  // ---------- hero name condenses letter by letter ----------
  const h1 = document.querySelector('.name');
  const chars = [];
  h1.setAttribute('aria-label', h1.textContent);
  h1.innerHTML = h1.textContent.split(' ').map((w) => `<span class="w" aria-hidden="true">${[...w].map((c) => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
  h1.querySelectorAll('.ch').forEach((c) => chars.push(c));
  if (!still) {
    chars.forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(24px)', filter: 'blur(18px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 1800, delay: 500 + i * 34, easing: EASE, fill: 'backwards' }));
    document.querySelectorAll('.hero .eyebrow, .hero .lead, .hero .actions, .hero .meta, .hero .hint').forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 1100, delay: 1100 + i * 140, easing: EASE, fill: 'backwards' }));
  }

  // ---------- reveals ----------
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el) => (still ? el.classList.add('in') : io.observe(el)));

  // ---------- tagline: words settle into focus as the pinned section scrolls ----------
  const tagSec = document.querySelector('.tagline');
  const tagWords = new Map();
  document.querySelectorAll('.tag-text').forEach((p) => {
    p.innerHTML = p.textContent.split(/(\s+)/).map((w) => (/^\s+$/.test(w) ? w : `<span class="wd${/estigmatizante|stigmatising/.test(w) ? ' acc' : ''}">${w}</span>`)).join('');
    tagWords.set(p, [...p.querySelectorAll('.wd')]);
  });
  let lastTag = -1;
  function tagline() {
    const r = tagSec.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight));
    if (Math.abs(p - lastTag) < 0.002) return; lastTag = p;
    const words = tagWords.get(document.querySelector(`.tag-text[lang="${root.lang}"]`)) || [];
    words.forEach((w, k) => {
      const v = still ? 1 : clamp((p * 1.15 - (k / words.length) * 0.75) / 0.2);
      w.style.opacity = (0.16 + 0.84 * v).toFixed(3);
      w.style.filter = v > 0.99 ? 'none' : `blur(${(7 * (1 - v)).toFixed(2)}px)`;
    });
  }

  // ---------- slow skills marquee that leans a little with scroll speed ----------
  const rows = [...document.querySelectorAll('.marquee .row')].map((el, i) => {
    const html = el.innerHTML; el.innerHTML = html + html + html;
    return { el, x: 0, w: 0, dir: i % 2 ? 1 : -1 };
  });
  function sizeRow(r) { r.w = r.el.scrollWidth / 3; }
  rows.forEach(sizeRow);
  addEventListener('load', () => rows.forEach(sizeRow));

  // ---------- HUD: synapses formed, rolling digits ----------
  const hud = document.querySelector('.hud');
  const cols = [...hud.querySelectorAll('.col')];
  let shownCount = -1;
  function hudUpdate(pos) {
    hud.classList.toggle('on', pos > 0.45);
    const n = Math.min(999, window.Scene ? Scene.count() : 0);
    if (n === shownCount) return; shownCount = n;
    String(n).padStart(3, '0').split('').forEach((d, j) => (cols[j].style.transform = `translateY(${-d * 10}%)`));
  }

  // ---------- cursor ring + pointer for the scene ----------
  const cur = document.querySelector('.cursor');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !still;
  let mx = -100, my = -100, cx = -100, cy = -100;
  if (fine) root.classList.add('cur');
  const setPointer = (e) => { mx = e.clientX; my = e.clientY; if (window.Scene) Scene.pointer = { x: mx, y: my, t: performance.now() }; };
  addEventListener('pointermove', setPointer, { passive: true });
  addEventListener('pointerdown', setPointer, { passive: true });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('big', !!e.target.closest('a, button')));
  if (window.Scene) Scene.onfire = () => { cur.classList.add('fire'); clearTimeout(cur._t); cur._t = setTimeout(() => cur.classList.remove('fire'), 500); Sound.chime(); };

  // ---------- calm generative music, off by default ----------
  const Sound = (() => {
    let ctx, master, verb, dry, on = false, sec = 0, timer = null, next = 0, bar = 0, beat = 0, mel = 4, lastChime = 0;
    const PROG = [
      [[38, [57, 61, 66]], [43, [59, 62, 66]]],
      [[43, [59, 62, 66]], [40, [55, 59, 62]]],
      [[45, [57, 61, 64]], [42, [57, 61, 66]]],
      [[38, [57, 62, 66]], [43, [59, 62, 67]]],
    ];
    const SCALE = [62, 64, 66, 69, 71, 73, 74, 76, 78], BEAT = 60 / 58;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    function init() {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200;
      master.connect(tone); tone.connect(comp); comp.connect(ctx.destination);
      verb = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 4.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      verb.buffer = ir;
      const wetF = ctx.createBiquadFilter(); wetF.type = 'lowpass'; wetF.frequency.value = 1800;
      const wet = ctx.createGain(); wet.gain.value = 0.55; verb.connect(wetF); wetF.connect(wet); wet.connect(master);
      dry = ctx.createGain(); dry.gain.value = 0.7; dry.connect(master);
      next = ctx.currentTime + 0.2;
    }
    function note(m, t, vel, len) {
      const f = hz(m), o = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      o.frequency.value = f; mod.frequency.value = f * 2; mod.connect(mg); mg.connect(o.frequency);
      mg.gain.setValueAtTime(f * 0.9 * vel, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(dry); g.connect(verb);
      o.start(t); mod.start(t); o.stop(t + len + 0.1); mod.stop(t + len + 0.1);
    }
    function schedule() {
      while (next < ctx.currentTime + 0.4) {
        const ch = PROG[sec][bar % 2], t = next + (Math.random() - 0.5) * 0.03;
        if (beat === 0) note(ch[0], t, 0.55, 5);
        if (beat === 1) ch[1].forEach((m, i) => { if (i < 2 || Math.random() < 0.5) note(m, t + i * 0.025, 0.22, 3.5); });
        if (beat === 2 && Math.random() < 0.55) {
          mel = Math.max(0, Math.min(SCALE.length - 1, mel + [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0]));
          note(SCALE[mel], t, 0.32, 4);
        }
        beat = (beat + 1) % 3; if (!beat) bar++;
        next += BEAT;
      }
    }
    document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });
    return {
      toggle() {
        on = !on; if (on && !ctx) init();
        if (on) { ctx.resume(); next = Math.max(next, ctx.currentTime + 0.1); if (!timer) timer = setInterval(schedule, 100); }
        master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, on ? 1.2 : 0.4);
        if (!on) setTimeout(() => { if (!on) { clearInterval(timer); timer = null; ctx.suspend(); } }, 1500);
        return on;
      },
      section(s) { if (s !== sec) { sec = s; bar = 0; } },
      chime() {                       // a neuron firing: one quiet high note from the scale, rate limited
        if (!on || ctx.currentTime - lastChime < 0.6) return; lastChime = ctx.currentTime;
        note(SCALE[(Math.random() * SCALE.length) | 0] + 12, ctx.currentTime + 0.01, 0.14, 2.5);
      },
    };
  })();
  const snd = document.querySelector('.snd');
  snd.addEventListener('click', () => snd.setAttribute('aria-pressed', String(Sound.toggle())));
  const SOUND_SEC = [0, 0, 1, 1, 1, 2, 2, 3, 3, 3];

  // ---------- main loop ----------
  let last = performance.now(), prevY = scrollY, vel = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (lenis) lenis.raf(now);
    const y = scrollY, pos = storyPos(y);
    if (window.Scene) Scene.target = pos;
    Sound.section(SOUND_SEC[Math.min(SOUND_SEC.length - 1, Math.round(pos))]);
    tagline();
    hudUpdate(pos);
    if (dt > 0) vel = lerp(vel, (y - prevY) / dt, 0.15); prevY = y;
    if (!still) rows.forEach((r) => {
      if (!r.w || r.el.lang !== root.lang) return;
      r.x += r.dir * (38 + Math.abs(vel) * 0.25) * dt;
      if (r.x < -r.w) r.x += r.w; if (r.x > 0) r.x -= r.w;
      r.el.style.transform = `translate3d(${r.x.toFixed(1)}px,0,0) skewX(${clamp(-vel * 0.004, -6, 6).toFixed(2)}deg)`;
    });
    if (fine) { cx = lerp(cx, mx, 0.22); cy = lerp(cy, my, 0.22); cur.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`; }
    requestAnimationFrame(loop);
  }
  rows.forEach((r) => { if (r.dir > 0) r.x = -r.w; });
  measure();
  applyLang();
  requestAnimationFrame(loop);
})();
