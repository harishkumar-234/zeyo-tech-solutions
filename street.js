/**
 * ZEYO — Cinematic street walk (Projects page)
 * Scroll position drives a 96-frame image sequence (frame-by-frame scrubbing). Ten stops
 * (5 left + 5 right digital boards). At each stop the tracked board powers on and shows a
 * project; the board is perspective-warped per frame with tracked corner data (street-tracks.js).
 */
(() => {
  'use strict';
  const sec = document.getElementById('street');
  const T = window.STREET_TRACKS;
  if (!sec || !T) return;
  const $ = (s, r = sec) => r.querySelector(s);
  const $$ = (s, r = sec) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = () => innerWidth <= 900;

  const stage = $('.street-stage'), world = $('.street-world'), canvas = $('.street-canvas');
  const ctx = canvas.getContext('2d');
  const intro = $('.street-intro'), huds = $$('.hud-card'), dots = $$('.street-nav button');
  const loading = $('.street-loading'), lbl = $('.street-loading span');
  const screens = $$('.bscreen').sort((a, b) => +a.dataset.stop - +b.dataset.stop);
  const boards = { L: $('.board.b-L'), R: $('.board.b-R') };
  const glows = { L: $('.board-glow.g-L'), R: $('.board-glow.g-R') };
  const refl = { L: $('.board-refl.r-L'), R: $('.board-refl.r-R') };
  const N = T.frames, STOPS = 10, APP = 0.6, TR0 = 0.92;

  /* ----- Frame loading (desktop 1600w / mobile 1100w) ----- */
  const tier = mobile() ? 'm' : 'd';
  const imgs = new Array(N);
  let loaded = 0, ready = false;
  const order = [0, N - 1, ...Array.from({ length: N - 2 }, (_, i) => i + 1)];
  let qi = 0;
  const next = () => {
    if (qi >= order.length) return;
    const i = order[qi++]; const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      imgs[i] = im; loaded++;
      if (!canvas.width || canvas.width !== im.naturalWidth) { canvas.width = im.naturalWidth; canvas.height = im.naturalHeight; }
      stage.style.setProperty('--lp', loaded / N);
      lbl.textContent = `Loading the street… ${Math.round((loaded / N) * 100)}%`;
      if (loaded === N) { ready = true; loading.classList.add('done'); }
      lastKey = ''; next();
    };
    im.onerror = () => { loaded++; next(); };
    im.src = `street/${tier}/${String(i + 1).padStart(3, '0')}.webp`;
  };
  for (let k = 0; k < 6; k++) next();
  const getImg = (i) => { for (let k = i; k >= 0; k--) if (imgs[k]) return imgs[k]; for (let k = i; k < N; k++) if (imgs[k]) return imgs[k]; return null; };

  /* ----- State ----- */
  let Ps = 0, lastKey = '', activeHud = -2, activeDot = -1, activeScr = -1, glowStop = -1;
  let VW = innerWidth, VH = stage.offsetHeight, SH = 1;
  const measure = () => { VW = innerWidth; VH = stage.offsetHeight; lastKey = ''; };
  const sideOf = (stop) => (stop % 2 === 0 ? 'L' : 'R');
  const glowColors = screens.map((s) => s.dataset.glow);

  const mat = (side, f) => {
    const a = T[side].m, i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), t = f - i0;
    return a[i0].map((v, k) => v + (a[i1][k] - v) * t);
  };
  const camAt = (side, f) => {
    const a = T.cam[side], i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), t = f - i0;
    return [a[i0][0] + (a[i1][0] - a[i0][0]) * t, a[i0][1] + (a[i1][1] - a[i0][1]) * t];
  };
  const cen = (side, f) => {
    const a = T[side].c, i0 = Math.floor(f), i1 = Math.min(N - 1, i0 + 1), t = f - i0;
    return a[i0].map((v, k) => v + (a[i1][k] - v) * t);
  };

  // Pre-decode frames around the playhead so scrubbing never waits on image decoding
  const dec = new Array(N);
  const warm = (f) => {
    const c = Math.round(f);
    for (let d = -4; d <= 10; d++) {
      const i = c + d;
      if (i >= 0 && i < N && imgs[i] && !dec[i]) { dec[i] = true; imgs[i].decode().catch(() => {}); }
    }
  };
  const frame = (f) => {
    warm(f);
    const i0 = Math.floor(f), a = f - i0;
    const key = f.toFixed(2) + loaded;
    if (key === lastKey) return; lastKey = key;
    const A = getImg(i0); if (!A) return;
    ctx.globalAlpha = 1; ctx.drawImage(A, 0, 0, canvas.width, canvas.height);
    if (a > 0.03 && i0 < N - 1) { const B = getImg(i0 + 1); if (B) { ctx.globalAlpha = a; ctx.drawImage(B, 0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; } }
  };

  let lastT = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.2, (now - lastT) / 1000 || 0.016); lastT = now;
    const r = sec.getBoundingClientRect();
    if (r.bottom < -100 || r.top > VH + 100) return;
    const vw = VW, vh = VH;
    const target = clamp(-r.top / Math.max(1, r.height - vh)) * STOPS;
    Ps += (target - Ps) * (RM ? 1 : 1 - Math.exp(-dt * 6));
    if (Math.abs(target - Ps) < 0.0004) Ps = target;

    let stop = Math.min(STOPS - 1, Math.floor(Ps)); let u = Ps - stop;
    if (Ps >= STOPS) { stop = STOPS - 1; u = 1; }
    const last = stop === STOPS - 1;
    let f, x = 0, blink = 0, camStop = stop;
    if (u < APP) f = (u / APP) * (N - 1);
    else if (u < TR0 || last) f = N - 1;
    else { x = (u - TR0) / (1 - TR0); blink = Math.sin(Math.PI * x); if (x < 0.5) f = N - 1; else { f = 0; camStop = stop + 1; } }

    // Board power: flicker on near the end of the approach, fade out on the transition
    let bo = 0;
    if (camStop === stop) {
      if (u >= APP) bo = 1;
      else if (u > 0.4) { const p = (u - 0.4) / (APP - 0.4); bo = p > 0.97 ? 1 : (Math.sin(p * 70) > -0.15 ? p : p * 0.2); }
      if (x > 0) bo *= 1 - x * 2;
    }
    bo = clamp(bo);
    const side = sideOf(stop), other = side === 'L' ? 'R' : 'L';
    const focus = smooth(0.1, APP, u) * (x > 0 ? 1 - smooth(0, 0.5, x) : 1);
    const creep = smooth(APP, TR0, u) * (last ? 1 : 0.9);

    frame(f);

    // Camera framing (walks toward the active board; on phones it centers the board)
    const c = camAt(side, f), m = mobile();
    const cover = Math.max(vw / 1280, vh / 720) * 1.035;
    const s = cover * (1 + (m ? 0.1 : 0.09) * focus + 0.03 * creep + 0.05 * blink);
    const k = m ? 1 : 0.38;
    const pw = [640 + (c[0] - 640) * k * focus, 360 + (c[1] - 360) * k * focus];
    const ps = [vw / 2, vh / 2 + (m ? (vh * 0.3 - vh / 2) * focus : 0)];
    let tx = clamp(ps[0] - s * pw[0], vw - 1280 * s, 0), ty = clamp(ps[1] - s * pw[1], vh - 720 * s, 0);
    world.style.transform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
    stage.style.filter = blink > 0.01 && !RM ? `brightness(${(1 - 0.9 * blink).toFixed(3)}) blur(${(blink * 7).toFixed(1)}px)` : '';

    // Boards
    ['L', 'R'].forEach((sd) => {
      const on = sd === side && bo > 0.01;
      const b = boards[sd];
      if (!on) { b.style.opacity = 0; glows[sd].style.opacity = 0; refl[sd].style.opacity = 0; return; }
      const mm = mat(sd, f), cc = cen(sd, f);
      b.style.transform = `matrix3d(${mm.join(',')})`; b.style.opacity = bo.toFixed(3);
      const w = cc[2], col = glowColors[stop];
      const g = glows[sd], rf = refl[sd];
      g.style.setProperty('--gc', col); rf.style.setProperty('--gc', col);
      const gs = w * 2.8; if (glowStop !== stop) { g.style.width = g.style.height = '700px'; rf.style.opacity = 0; }
      const gk = gs / 700;
      g.style.transform = `translate(${cc[0] - gs / 2}px,${cc[1] - gs / 2}px) scale(${gk.toFixed(4)})`; g.style.transformOrigin = '0 0'; g.style.opacity = (bo * 0.42).toFixed(3);
    });
    if (activeScr !== stop) { activeScr = stop; screens.forEach((sc, i) => sc.classList.toggle('on', i === stop)); }
    glowStop = stop;

    // HUD + intro + nav
    const hudIdx = (u >= APP - 0.02 && (u < TR0 || last) && bo > 0.9) ? stop : -1;
    if (hudIdx !== activeHud) { activeHud = hudIdx; huds.forEach((h, i) => h.classList.toggle('on', i === hudIdx)); }
    intro.style.opacity = clamp(1 - Ps * 3.2).toFixed(3);
    intro.style.visibility = Ps > 0.4 ? 'hidden' : 'visible';
    const dIdx = Ps >= 0.05 || stop > 0 ? stop : -1;
    if (dIdx !== activeDot) { activeDot = dIdx; dots.forEach((d, i) => { d.classList.toggle('on', i === dIdx); d.classList.toggle('done', i < dIdx); }); }
  };
  requestAnimationFrame(tick);

  dots.forEach((d, i) => d.addEventListener('click', () => {
    const vh = VH;
    const top = sec.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + (i + 0.78) * vh, behavior: RM ? 'auto' : 'smooth' });
  }));
  addEventListener('resize', measure);
  addEventListener('load', measure);
})();
