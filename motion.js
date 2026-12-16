/**
 * ZEYO motion engine — dependency-free, scroll-driven animation.
 * Everything is driven by CSS custom properties that this file updates
 * once per frame (--hp hero, --hx horizontal scroll, --tl timeline, ...).
 * Respects prefers-reduced-motion; pinned scenes fall back to normal flow on small screens.
 */
(() => {
  'use strict';
  const doc = document.documentElement;
  doc.classList.add('js');

  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const desk = () => innerWidth > 900;
  const K = (k) => (RM ? 1 : k); // smoothing factor (1 = no smoothing)

  /* ---------- 1. Page chrome: progress bar, cursor ring, page curtain ---------- */
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  document.body.prepend(bar);

  const ring = document.createElement('div');
  ring.className = 'cursor-ring';
  if (FINE && !RM) document.body.appendChild(ring);

  const curtain = document.createElement('div');
  curtain.className = 'curtain' + ($('#preloader') ? '' : ' arrive');
  curtain.innerHTML = [0, 1, 2, 3].map((i) => `<i style="--i:${i}"></i>`).join('');
  document.body.appendChild(curtain);
  addEventListener('pageshow', (e) => { if (e.persisted) curtain.className = 'curtain'; });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    if (a.target === '_blank' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash) || /^(mailto|tel):/.test(a.getAttribute('href'))) return;
    if (u.pathname === location.pathname && !u.hash) return;
    e.preventDefault();
    curtain.className = 'curtain leave';
    setTimeout(() => { location.href = u.href; }, RM ? 0 : 700);
  });

  /* ---------- 2. Text splitting ---------- */
  function splitWords(el, cls) {
    let i = 0;
    const walk = (n) => {
      [...n.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            if (cls === 'sw') { w.className = 'sw'; w.textContent = t; }
            else {
              w.className = 'w';
              const wi = document.createElement('span');
              wi.className = 'wi'; wi.style.setProperty('--i', i); wi.textContent = t;
              w.appendChild(wi);
            }
            i++; frag.appendChild(w);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && c.tagName !== 'BR' && !c.classList.contains('w')) walk(c);
      });
    };
    walk(el);
    return i;
  }

  $$('h2, .page-hero h1, .hero-content h1, .hs-end h3, [data-split]').forEach((el) => {
    if (el.closest('.modal-card')) return;
    splitWords(el, 'w'); el.classList.add('split');
  });
  const scrubs = $$('[data-scrub]').map((el) => { splitWords(el, 'sw'); return { el, words: $$('.sw', el), on: -1 }; });

  /* ---------- 3. Reveal system ---------- */
  const auto = [
    ['.stat-card', 'flip'], ['.pricing-card', 'flip'], ['.service-card', 'flip'], ['.project-card', 'flip'],
    ['.solution-card', 'flip'], ['.left-item .timeline-content', 'left'], ['.right-item .timeline-content', 'right'],
    ['.about-grid > div:first-child > *', ''], ['.section-header > *', ''], ['.contact-meta > div > *', ''], ['.contact-info-item', ''],
    ['.contact-section-grid > .glass-card', 'flip'], ['.contact-meta > .glass-card', 'flip'], ['.testimonials-placeholder', 'zoom'],
    ['.faq-item', ''], ['.pricing-note', ''], ['.hs-end .solutions-cta > *', ''], ['.founder-img', 'zoom'],
    ['section > .container > div > .glass-card', 'flip'], ['.page-hero .section-badge', ''], ['.page-hero p', ''],
    ['.cta-band .container > *', ''], ['.footer-brand', ''], ['.footer-col', ''],
  ];
  auto.forEach(([sel, v]) => $$(sel).forEach((el) => {
    if (el.closest('.hero') || el.hasAttribute('data-reveal') || el.classList.contains('split') || el.closest('.split')) return;
    el.setAttribute('data-reveal', v);
  }));
  ['.about-stats', '.pricing-grid', '.services-grid', '.projects-grid', '.footer-grid', '.faq-wrap', '.contact-info-panel', '.hs-track'].forEach((s) =>
    $$(s).forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty('--d', (i % 4) * 110))));
  $$('.page-hero .section-badge').forEach((el) => el.style.setProperty('--d', 150));
  $$('.page-hero p').forEach((el) => el.style.setProperty('--d', 650));
  $$('.page-hero h1').forEach((el) => el.style.setProperty('--sd', 250));
  $$('.hero-content h1').forEach((el) => el.style.setProperty('--sd', 450));

  // Count-up prices
  $$('.price').forEach((p) => {
    p.innerHTML = p.textContent.replace(/₹([\d,]+)/, (m, n) => `₹<span data-count="${n.replace(/,/g, '')}">${n}</span>`);
  });
  const countUp = (el) => {
    const end = +el.dataset.count; const t0 = performance.now(); const dur = RM ? 1 : 1700;
    const step = (t) => {
      const p = clamp((t - t0) / dur); const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      el.textContent = Math.round(end * e).toLocaleString('en-IN');
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  let io;
  const initReveals = () => {
    const targets = $$('[data-reveal], .split');
    if (RM || !('IntersectionObserver' in window)) { targets.forEach((t) => t.classList.add('in')); $$('[data-count]').forEach(countUp); return; }
    io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in'); io.unobserve(en.target);
      $$('[data-count]', en.target).forEach(countUp);
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    targets.forEach((t) => io.observe(t));
  };

  // Gate the intro until the preloader (index) is gone
  let isReady = false;
  const ready = () => { if (isReady) return; isReady = true; doc.classList.add('ready'); initReveals(); };
  const pre = $('#preloader');
  if (pre) {
    const mo = new MutationObserver(() => {
      if (pre.classList.contains('hidden') || !document.body.contains(pre)) { mo.disconnect(); setTimeout(ready, 250); }
    });
    mo.observe(pre, { attributes: true }); mo.observe(document.body, { childList: true });
    setTimeout(ready, 4200);
  } else requestAnimationFrame(() => setTimeout(ready, 120));

  /* ---------- 4. Cards: spotlight + 3D tilt, magnetic buttons, cursor ---------- */
  if (FINE && !RM) {
    $$('.glass-card').forEach((c) => {
      const tiltable = !c.querySelector('form') && !c.closest('.modal-card');
      if (tiltable) c.classList.add('tilt');
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        c.style.setProperty('--mx', x + 'px'); c.style.setProperty('--my', y + 'px');
        if (tiltable) {
          c.style.setProperty('--ry', ((x / r.width - 0.5) * 9).toFixed(2) + 'deg');
          c.style.setProperty('--rx', ((y / r.height - 0.5) * -9).toFixed(2) + 'deg');
        }
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    });
    $$('.btn, .social-btn, .floating-call, .floating-whatsapp').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        b.style.translate = `${dx * 0.22}px ${dy * 0.32}px`;
        b.style.setProperty('--bx', ((e.clientX - r.left) / r.width) * 100 + '%');
        b.style.setProperty('--by', ((e.clientY - r.top) / r.height) * 100 + '%');
      });
      b.addEventListener('pointerleave', () => { b.style.translate = ''; });
    });
  }
  const cur = { x: -100, y: -100, tx: -100, ty: -100 };
  addEventListener('pointermove', (e) => {
    cur.tx = e.clientX; cur.ty = e.clientY; ring.classList.add('on');
    ring.classList.toggle('hot', !!e.target.closest('a, button, .filter-btn, .faq-question, .modal-close, .project-card'));
    mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });
  document.addEventListener('mouseleave', () => ring.classList.remove('on'));
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

  /* ---------- 5. Scroll scenes ---------- */
  const hero = $('.hero');
  const hs = $('.hscroll');
  const hsTrack = hs && $('.hs-track', hs);
  const tl = $('.timeline');
  const panels = $$('.panel');
  const pageHero = $('.page-hero');
  const footer = $('footer');
  const marquees = $$('.marquee').map((el) => ({
    el, track: $('.marquee-track', el), dir: +(el.dataset.dir || -1), speed: +(el.dataset.speed || 0.5), pos: 0, w: 0,
  }));
  marquees.forEach((m) => { const c = m.track.cloneNode(true); c.setAttribute('aria-hidden', 'true'); m.el.appendChild(c); });

  if (tl) {
    const fill = document.createElement('i'); fill.className = 'timeline-fill';
    const orb = document.createElement('i'); orb.className = 'timeline-orb';
    tl.append(fill, orb);
  }

  let maxX = 0;
  const measure = () => {
    marquees.forEach((m) => { m.w = m.track.offsetWidth; if (m.dir > 0 && m.pos === 0) m.pos = -m.w; });
    if (hs && hsTrack) {
      if (desk()) {
        maxX = Math.max(0, hsTrack.scrollWidth - innerWidth);
        hs.style.setProperty('--h', maxX + innerHeight * 1.15 + 'px');
      } else { hs.style.removeProperty('--h'); hs.style.setProperty('--hx', 0); }
    }
    if (tl) tl.style.setProperty('--th', tl.offsetHeight);
  };
  addEventListener('resize', measure);
  addEventListener('load', measure);
  measure();

  const S = { y: scrollY, ly: scrollY, vy: 0, hp: 0, hx: 0, hsn: 0, tl: 0, bp: 0 };
  const lastLit = new Map();
  let lastT = performance.now();
  let headerHidden = false, lastDirY = scrollY;
  const header = $('header');

  const tick = (t) => {
    requestAnimationFrame(tick);
    if (document.hidden) return;
    const dt = Math.min(48, t - lastT); lastT = t;
    const y = scrollY;
    S.vy += ((y - S.ly) - S.vy) * 0.18; S.ly = y;
    const vh = innerHeight;

    // Progress bar
    const maxY = document.documentElement.scrollHeight - vh;
    bar.style.setProperty('--sp', maxY > 0 ? clamp(y / maxY).toFixed(4) : 0);

    // Header hides on scroll down, returns on scroll up
    if (header && !$('#mainNav.active')) {
      if (Math.abs(y - lastDirY) > 8) {
        const down = y > lastDirY;
        if (down !== headerHidden) { headerHidden = down && y > 240; header.classList.toggle('hide', headerHidden); }
        lastDirY = y;
      }
      if (y < 120 && headerHidden) { headerHidden = false; header.classList.remove('hide'); }
    }

    // Cursor ring + mouse parallax
    if (FINE && !RM) {
      cur.x += (cur.tx - cur.x) * 0.2; cur.y += (cur.ty - cur.y) * 0.2;
      ring.style.transform = `translate3d(${cur.x}px,${cur.y}px,0)`;
      mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
    }

    // Hero scene
    if (hero) {
      const r = hero.getBoundingClientRect();
      const target = desk() ? clamp(-r.top / Math.max(1, r.height - vh)) : 0;
      S.hp += (target - S.hp) * K(0.12);
      if (isReady) S.bp += ((desk() ? 0.62 : 0.78) - S.bp) * 0.025;
      if (r.bottom > -50) {
        hero.style.setProperty('--hp', S.hp.toFixed(4));
        hero.style.setProperty('--bp', clamp(S.bp + S.hp * 0.5).toFixed(3));
        hero.style.setProperty('--mx', mouse.x.toFixed(3));
        hero.style.setProperty('--my', mouse.y.toFixed(3));
      }
    }

    // Pinned horizontal scroll
    if (hs && hsTrack && desk()) {
      const r = hs.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      S.hsn += (p - S.hsn) * K(0.1);
      if (r.top < vh && r.bottom > 0) {
        hs.style.setProperty('--hx', (S.hsn * maxX).toFixed(1));
        hs.style.setProperty('--hs', S.hsn.toFixed(4));
        $$('.solution-card', hs).forEach((c) => {
          const b = c.getBoundingClientRect();
          c.style.setProperty('--cx', clamp((b.left + b.width / 2 - innerWidth / 2) / innerWidth, -1.2, 1.2).toFixed(3));
        });
      }
    }

    // Process timeline
    if (tl) {
      const r = tl.getBoundingClientRect();
      const target = clamp((vh * 0.6 - r.top) / r.height);
      S.tl += (target - S.tl) * K(0.12);
      tl.style.setProperty('--tl', S.tl.toFixed(4));
      const reach = S.tl * r.height;
      $$('.timeline-item', tl).forEach((it) => {
        const lit = reach >= it.offsetTop + 40;
        if (lastLit.get(it) !== lit) { lastLit.set(it, lit); it.classList.toggle('lit', lit); }
      });
    }

    // Light panels expand into full-bleed as they enter
    panels.forEach((p) => {
      const r = p.getBoundingClientRect();
      if (r.top > vh || r.bottom < 0) return;
      const e = RM ? 1 : clamp((vh - r.top) / (vh * 0.75));
      p.style.setProperty('--pm', ((1 - e) * Math.min(innerWidth * 0.05, 56)).toFixed(1) + 'px');
      p.style.setProperty('--pr', (28 + (1 - e) * 40).toFixed(1) + 'px');
    });

    // Inner-page hero parallax
    if (pageHero) pageHero.style.setProperty('--pp', clamp(y / pageHero.offsetHeight).toFixed(4));

    // Word-by-word scrub
    scrubs.forEach((s) => {
      const r = s.el.getBoundingClientRect();
      if (r.top > vh || r.bottom < 0) return;
      const p = RM ? 1 : clamp((vh * 0.88 - r.top) / (vh * 0.5 + r.height * 0.4));
      const n = Math.round(p * (s.words.length + 2));
      if (n !== s.on) { s.words.forEach((w, i) => w.classList.toggle('lit', i < n)); s.on = n; }
    });

    // Marquees: speed and skew follow scroll velocity
    if (!RM) {
      const boost = Math.min(Math.abs(S.vy) * 0.45, 22);
      marquees.forEach((m) => {
        m.pos += m.dir * (m.speed + boost) * (dt / 16);
        if (m.w) { if (m.dir < 0 && m.pos <= -m.w) m.pos += m.w; if (m.dir > 0 && m.pos >= 0) m.pos -= m.w; }
        m.el.style.setProperty('--mqx', m.pos.toFixed(1) + 'px');
        m.el.style.setProperty('--sk', clamp(-S.vy * 0.12 * (m.dir < 0 ? 1 : -1), -9, 9).toFixed(2) + 'deg');
      });
    }

    // Footer wordmark
    if (footer) {
      const r = footer.getBoundingClientRect();
      if (r.top < vh) footer.style.setProperty('--fp', clamp((vh - r.top) / r.height).toFixed(4));
    }
  };
  requestAnimationFrame(tick);

  // Accessibility: Escape closes modals
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $$('.modal-overlay.active').forEach((m) => { m.classList.remove('active'); document.body.style.overflow = ''; });
  });
})();
