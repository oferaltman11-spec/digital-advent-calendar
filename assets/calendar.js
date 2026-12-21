/* Little Doors — shared calendar engine (used by the maker preview and the recipient viewer).
   No dependencies. Everything renders with textContent (never innerHTML with user data). */
(function () {
  'use strict';
  const LD = (window.LD = {});

  LD.THEMES = {
    classic: { label: 'Classic Christmas', fx: 'snow', motif: '✦', accent: '#9b2335',
      doors: [['#b3263a', '#fff3e4'], ['#1f5a45', '#fff3e4'], ['#efe2c6', '#7a1d2a'], ['#8c1c2c', '#ffe9c9'], ['#2f6b52', '#fff3e4'], ['#d4a44c', '#3a1d0f']] },
    cozy: { label: 'Cozy cabin', fx: 'snow', motif: '✱', accent: '#a0522d',
      doors: [['#c47f4a', '#fff4e2'], ['#eadfc8', '#5a3a26'], ['#8e3b2c', '#fbead6'], ['#6f7d55', '#fbf3e3'], ['#d9b27c', '#3a2a22'], ['#5b4033', '#f6dfbf']] },
    minimal: { label: 'Minimalist', fx: 'dots', motif: '', accent: '#1d1b19',
      doors: [['#ffffff', '#1d1b19'], ['#f4f0e9', '#1d1b19'], ['#ffffff', '#1d1b19'], ['#ebe5db', '#1d1b19']] },
    kids: { label: 'Kids', fx: 'confetti', motif: '★', accent: '#2448a8',
      doors: [['#ffcf3f', '#3b2a00'], ['#ff6b6b', '#ffffff'], ['#2ec4b6', '#ffffff'], ['#a26bfa', '#ffffff'], ['#ff9f43', '#ffffff'], ['#7bd389', '#17331d']] },
    romantic: { label: 'Romantic', fx: 'hearts', motif: '♥', accent: '#b8325a',
      doors: [['#f4c6cf', '#6b1d33'], ['#b8325a', '#fff0f3'], ['#fbe7ea', '#8a2340'], ['#7a1d38', '#ffd9e1'], ['#e58ca0', '#4a0f22'], ['#9e2a4c', '#ffe3ea']] },
  };
  LD.LIMITS = { t: 60, r: 40, f: 40, ev: 40, i: 300, msg: 300, link: 300, emoji: 8, maxDoors: 50 };
  LD.MAX_BYTES = 6000; // budget for the encoded `g` string

  // ---------- dates (always the viewer's local time) ----------
  const pad = (n) => String(n).padStart(2, '0');
  LD.ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  LD.parseYmd = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  LD.addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  LD.dayDiff = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  LD.fmtShort = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  LD.fmtLong = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  // ---------- data model ----------
  // Compact keys keep the URL small:
  // v version, m 'a' advent | 'c' countdown, t title, r recipient, f from, i cover note,
  // ev countdown event, th theme, s start date (YYYY-MM-DD), n doors, x shuffle seed (0 = in order),
  // d doors: [message, emoji, link, coupon(1)] with trailing empties trimmed.
  const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
  LD.normalize = function (raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const now = new Date();
    const m = raw.m === 'c' ? 'c' : 'a';
    let n = parseInt(raw.n, 10);
    if (!(n >= 1)) n = 24;
    n = Math.min(LD.LIMITS.maxDoors, n);
    let s = LD.parseYmd(raw.s) ? raw.s : now.getFullYear() + '-12-01';
    const d = [];
    const src = Array.isArray(raw.d) ? raw.d : [];
    for (let k = 0; k < n; k++) {
      const e = Array.isArray(src[k]) ? src[k] : [];
      d.push([str(e[0], LD.LIMITS.msg), str(e[1], LD.LIMITS.emoji), str(e[2], LD.LIMITS.link), e[3] ? 1 : 0]);
    }
    return {
      v: 1, m, n, s, d,
      t: str(raw.t, LD.LIMITS.t), r: str(raw.r, LD.LIMITS.r), f: str(raw.f, LD.LIMITS.f),
      i: str(raw.i, LD.LIMITS.i), ev: str(raw.ev, LD.LIMITS.ev),
      th: LD.THEMES[raw.th] ? raw.th : 'classic',
      x: (parseInt(raw.x, 10) >>> 0) || 0,
    };
  };
  LD.pack = function (data) {
    const o = { v: 1, m: data.m, n: data.n, s: data.s, th: data.th };
    ['t', 'r', 'f', 'i', 'ev'].forEach((k) => { if (data[k] && data[k].trim()) o[k] = data[k].trim(); });
    if (data.m !== 'c') delete o.ev;
    if (data.x) o.x = data.x;
    const d = data.d.slice(0, data.n).map((e) => {
      const a = [(e[0] || '').trim(), (e[1] || '').trim(), LD.cleanUrl(e[2] || ''), e[3] ? 1 : 0];
      while (a.length && !a[a.length - 1]) a.pop();
      return a;
    });
    while (d.length && !d[d.length - 1].length) d.pop();
    o.d = d;
    return o;
  };
  LD.cleanUrl = function (u) {
    u = (u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
    try {
      const p = new URL(u);
      if (p.protocol !== 'http:' && p.protocol !== 'https:') return '';
      if (!p.hostname.includes('.')) return '';
      return p.href;
    } catch (e) { return ''; }
  };
  LD.linkLabel = function (u) {
    let h = '';
    try { h = new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'Open link'; }
    if (/(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return '▶ Play on YouTube';
    if (/(^|\.)spotify\.com$/.test(h)) return '♫ Listen on Spotify';
    if (/music\.apple\.com$/.test(h)) return '♫ Listen on Apple Music';
    if (/soundcloud\.com$/.test(h)) return '♫ Listen on SoundCloud';
    return '↗ Open ' + h;
  };

  LD.doorDate = (data, i) => LD.addDays(LD.parseYmd(data.s), i);
  LD.endDate = (data) => LD.doorDate(data, data.n - 1);
  LD.openable = (data, i, now) => now >= LD.doorDate(data, i);
  LD.opensLabel = function (data, i, now) {
    const dd = LD.doorDate(data, i);
    const diff = LD.dayDiff(now, dd);
    if (diff <= 0) return 'Open me';
    if (diff === 1) return 'Opens tomorrow';
    return 'Opens ' + LD.fmtShort(dd);
  };
  LD.dayLabel = function (data, i) {
    const dd = LD.doorDate(data, i);
    if (data.m === 'c') {
      const left = data.n - 1 - i;
      return left === 0 ? 'The big day · ' + LD.fmtShort(dd) : left + (left === 1 ? ' day' : ' days') + ' to go · ' + LD.fmtShort(dd);
    }
    return 'Day ' + (i + 1) + ' · ' + LD.fmtShort(dd);
  };

  // Seeded order so door positions are shuffled the same way on every device.
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  LD.order = function (data) {
    const idx = Array.from({ length: data.n }, (_, k) => k);
    if (!data.x) return idx;
    const rnd = mulberry32(data.x);
    for (let k = idx.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [idx[k], idx[j]] = [idx[j], idx[k]]; }
    return idx;
  };

  // ---------- DOM helpers ----------
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  LD.el = el;

  // Build the door grid. opts: {now, unlockAll, opened:Set, onDoor(i, btn), selected}
  LD.buildGrid = function (grid, data, opts) {
    opts = opts || {};
    const now = opts.now || new Date();
    const theme = LD.THEMES[data.th];
    grid.textContent = '';
    grid.classList.add('cal-grid');
    const map = {};
    const todayIdx = LD.dayDiff(LD.parseYmd(data.s), now);
    // Colour per position: varied, and never the same as the likely neighbours (left / above in 4-7 column grids).
    const L = theme.doors.length, ord = LD.order(data), cpos = [];
    ord.forEach((_, pos) => {
      let c = (Math.imul(pos + 3, 2654435761) >>> 7) % L, tries = 0;
      while (tries++ < L && [1, 4, 5, 6, 7].some((b) => pos - b >= 0 && cpos[pos - b] === c)) c = (c + 1) % L;
      cpos.push(c);
    });
    ord.forEach((i, pos) => {
      const [bg, ink] = theme.doors[cpos[pos]];
      const b = el('button', 'door');
      b.type = 'button';
      b.dataset.i = i;
      b.style.setProperty('--dc', bg);
      b.style.setProperty('--dink', ink);
      const inside = el('span', 'door-in');
      inside.appendChild(el('span', 'door-emo', data.d[i][1] || (data.d[i][3] ? '🎟️' : '🎁')));
      const leaf = el('span', 'door-leaf');
      leaf.setAttribute('aria-hidden', 'true');
      const isLast = i === data.n - 1;
      if (theme.motif || (isLast && data.m !== 'c')) leaf.appendChild(el('span', 'door-motif', isLast && data.m !== 'c' ? '★' : theme.motif));
      leaf.appendChild(el('span', 'door-num', LD.doorNum(data, i)));
      const ok = opts.unlockAll || LD.openable(data, i, now);
      if (!ok) { b.classList.add('is-locked'); leaf.appendChild(el('span', 'door-lock', LD.fmtShort(LD.doorDate(data, i)))); }
      if (i === todayIdx && !opts.noToday) b.classList.add('is-today');
      if (isLast) b.classList.add('is-last');
      if (opts.opened && opts.opened.has(i)) b.classList.add('is-open');
      if (opts.selected === i) b.classList.add('is-selected');
      LD.labelDoor(b, data, i, now, ok);
      b.append(inside, leaf);
      b.addEventListener('click', () => opts.onDoor && opts.onDoor(i, b, ok));
      grid.appendChild(b);
      map[i] = b;
    });
    return map;
  };
  LD.doorNum = function (data, i) {
    if (data.m !== 'c') return String(i + 1);
    const left = data.n - 1 - i;
    return left === 0 ? '★' : String(left);
  };
  LD.labelDoor = function (b, data, i, now, ok) {
    const n = data.m === 'c' ? (data.n - 1 - i === 0 ? 'big day' : (data.n - 1 - i) + ' days to go') : i + 1;
    const when = LD.fmtLong(LD.doorDate(data, i));
    b.setAttribute('aria-label', 'Door ' + n + ', ' + (b.classList.contains('is-open') ? 'opened' : ok ? 'ready to open' : 'locked until ' + when));
  };

  // ---------- reveal card ----------
  // opts: {preview, redeemed, onRedeem(bool), onPrev, onNext, hasPrev, hasNext, onClose}
  LD.showCard = function (data, i, opts) {
    opts = opts || {};
    LD.closeCard(true);
    const theme = LD.THEMES[data.th];
    const [msg, emo, link, coupon] = data.d[i];
    const wrap = el('div', 'ld-modal');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    const card = el('div', 'ld-card');
    card.style.setProperty('--card-accent', theme.accent);
    wrap.appendChild(card);
    if (opts.preview) card.appendChild(el('span', 'ld-wm', 'PREVIEW'));
    const x = el('button', 'x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    card.appendChild(x);
    const day = el('div', 'ld-day', LD.dayLabel(data, i));
    day.id = 'ld-day-' + i;
    wrap.setAttribute('aria-labelledby', day.id);
    card.appendChild(day);
    card.appendChild(el('div', 'ld-emo', emo || (coupon ? '🎟️' : '🎁')));
    if (coupon) {
      const c = el('div', 'ld-coupon' + (opts.redeemed ? ' redeemed' : ''));
      c.appendChild(el('div', 'ct', 'Coupon'));
      c.appendChild(el('div', 'ld-msg', msg || 'Good for one surprise'));
      c.appendChild(el('span', 'stamp', 'REDEEMED'));
      card.appendChild(c);
      const r = el('button', 'ld-redeem', opts.redeemed ? 'Un-redeem' : 'Mark as redeemed');
      r.type = 'button';
      r.addEventListener('click', () => {
        const on = !c.classList.contains('redeemed');
        c.classList.toggle('redeemed', on);
        r.textContent = on ? 'Un-redeem' : 'Mark as redeemed';
        opts.onRedeem && opts.onRedeem(on);
      });
      card.appendChild(r);
    } else {
      card.appendChild(el('div', 'ld-msg' + (msg ? '' : ' empty'), msg || 'A little something, just because.'));
    }
    const url = LD.cleanUrl(link);
    if (url) {
      const a = el('a', 'ld-link');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow';
      a.appendChild(el('span', '', LD.linkLabel(url)));
      card.appendChild(document.createElement('br'));
      card.appendChild(a);
    }
    if (opts.onPrev || opts.onNext) {
      const nav = el('div', 'ld-nav');
      const p = el('button', '', '← Previous'); p.type = 'button'; p.disabled = !opts.hasPrev;
      const nx = el('button', '', 'Next →'); nx.type = 'button'; nx.disabled = !opts.hasNext;
      p.addEventListener('click', () => opts.onPrev());
      nx.addEventListener('click', () => opts.onNext());
      nav.append(p, nx);
      card.appendChild(nav);
    }
    const close = () => LD.closeCard();
    x.addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    LD._cardKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // simple focus trap
        const f = card.querySelectorAll('button:not(:disabled), a[href]');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', LD._cardKey);
    LD._cardReturn = opts.returnFocus || document.activeElement;
    LD._cardOnClose = opts.onClose;
    document.body.appendChild(wrap);
    LD._card = wrap;
    x.focus({ preventScroll: true });
    return wrap;
  };
  LD.closeCard = function (silent) {
    if (!LD._card) return;
    LD._card.remove();
    LD._card = null;
    document.removeEventListener('keydown', LD._cardKey);
    if (!silent) {
      if (LD._cardReturn && LD._cardReturn.focus) LD._cardReturn.focus({ preventScroll: true });
      LD._cardOnClose && LD._cardOnClose();
    }
  };

  // ---------- toast ----------
  let toastT;
  LD.toast = function (msg, ms) {
    let t = document.querySelector('.ld-toast');
    if (!t) { t = el('div', 'ld-toast'); t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), ms || 2600);
  };

  // ---------- particles: ambient snow / hearts / confetti + bursts ----------
  LD.reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FX = { cv: null, ctx: null, parts: [], ambient: null, raf: 0, w: 0, h: 0, dpr: 1 };
  LD.fx = FX;
  function fxInit() {
    if (FX.cv) return;
    FX.cv = el('canvas', 'ld-fx');
    FX.cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(FX.cv);
    FX.ctx = FX.cv.getContext('2d');
    const rs = () => {
      FX.dpr = Math.min(2, window.devicePixelRatio || 1);
      FX.w = innerWidth; FX.h = innerHeight;
      FX.cv.width = FX.w * FX.dpr; FX.cv.height = FX.h * FX.dpr;
      FX.ctx.setTransform(FX.dpr, 0, 0, FX.dpr, 0, 0);
    };
    rs();
    addEventListener('resize', rs);
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  const CONF = ['#ffcf3f', '#ff6b6b', '#2ec4b6', '#a26bfa', '#ff9f43', '#7bd389', '#ffffff'];
  function ambientParticle(type, initial) {
    const p = { amb: true, type, x: rand(0, FX.w), y: initial ? rand(0, FX.h) : -12, r: rand(1, 3.2), vy: rand(.25, .9), vx: rand(-.25, .25), ph: rand(0, 6.28), a: rand(.35, .9) };
    if (type === 'hearts') { p.r = rand(5, 9); p.vy = rand(.3, .7); p.color = Math.random() < .5 ? '#f7b2c1' : '#ffffff'; }
    if (type === 'confetti') { p.r = rand(3, 5); p.color = CONF[(Math.random() * CONF.length) | 0]; p.rot = rand(0, 6.28); p.vr = rand(-.05, .05); }
    if (type === 'dots') { p.r = rand(1, 2.2); p.color = 'rgba(29,27,25,.35)'; }
    return p;
  }
  function drawHeart(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * .3);
    c.bezierCurveTo(x, y, x - s * .5, y, x - s * .5, y + s * .3);
    c.bezierCurveTo(x - s * .5, y + s * .6, x, y + s * .8, x, y + s);
    c.bezierCurveTo(x, y + s * .8, x + s * .5, y + s * .6, x + s * .5, y + s * .3);
    c.bezierCurveTo(x + s * .5, y, x, y, x, y + s * .3);
    c.fill();
  }
  function loop() {
    const c = FX.ctx;
    c.clearRect(0, 0, FX.w, FX.h);
    if (FX.ambient) {
      const want = FX.ambient === 'hearts' ? 26 : FX.ambient === 'confetti' ? 40 : Math.min(110, Math.round(FX.w * FX.h / 9000));
      const have = FX.parts.filter((p) => p.amb).length;
      for (let k = have; k < want; k++) FX.parts.push(ambientParticle(FX.ambient, have === 0));
    }
    FX.parts = FX.parts.filter((p) => {
      if (p.amb) {
        if (p.type !== FX.ambient) return false;
        p.ph += .02; p.y += p.vy; p.x += p.vx + Math.sin(p.ph) * .3;
        if (p.y > FX.h + 12) { if (FX.ambient) Object.assign(p, ambientParticle(p.type, false)); else return false; }
        c.globalAlpha = p.a;
        if (p.type === 'hearts') { c.fillStyle = p.color; drawHeart(c, p.x, p.y, p.r * 2); }
        else if (p.type === 'confetti') { p.rot += p.vr; c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.color; c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); c.restore(); }
        else { c.fillStyle = p.color || '#ffffff'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.28); c.fill(); }
        return true;
      }
      // burst particle
      p.vy += p.g; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.life -= 1; p.rot += p.vr;
      if (p.life <= 0 || p.y > FX.h + 20) return false;
      c.globalAlpha = Math.min(1, p.life / 30);
      c.fillStyle = p.color;
      if (p.shape === 'star') { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.28); c.fill(); }
      else { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r, -p.r / 2.5, p.r * 2, p.r / 1.25); c.restore(); }
      return true;
    });
    c.globalAlpha = 1;
    if (FX.parts.length || FX.ambient) FX.raf = requestAnimationFrame(loop);
    else { FX.raf = 0; c.clearRect(0, 0, FX.w, FX.h); }
  }
  function kick() { if (!FX.raf) FX.raf = requestAnimationFrame(loop); }
  LD.setAmbient = function (type) {
    fxInit();
    FX.ambient = type || null;
    kick();
  };
  LD.burst = function (x, y, opts) {
    if (LD.reducedMotion()) return;
    opts = opts || {};
    fxInit();
    const n = opts.n || 28;
    const colors = opts.colors || ['#ffd86b', '#fff3c4', '#ffffff', '#f7b2c1'];
    for (let k = 0; k < n; k++) {
      const a = rand(0, Math.PI * 2), sp = rand(opts.big ? 4 : 1.5, opts.big ? 11 : 5);
      FX.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.big ? 4 : 1.5), g: opts.big ? .18 : .09, life: rand(50, opts.big ? 140 : 80), r: rand(2, opts.big ? 6 : 3.5), color: colors[(Math.random() * colors.length) | 0], rot: rand(0, 6), vr: rand(-.2, .2), shape: opts.big ? 'rect' : 'star' });
    }
    kick();
  };
  LD.confetti = function () {
    LD.burst(innerWidth * .25, innerHeight * .45, { n: 70, big: true, colors: CONF });
    LD.burst(innerWidth * .75, innerHeight * .45, { n: 70, big: true, colors: CONF });
  };

  // ---------- sound (WebAudio, off by default) ----------
  let actx = null;
  LD.chime = function (big) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime;
      const notes = big ? [784, 988, 1175, 1568] : [1046.5, 1318.5, 1568];
      notes.forEach((f, k) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        const t = t0 + k * (big ? .12 : .08);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(.16, t + .01);
        g.gain.exponentialRampToValueAtTime(.0008, t + 1.3);
        o.connect(g).connect(actx.destination);
        o.start(t); o.stop(t + 1.4);
      });
    } catch (e) { /* sound is optional */ }
  };
  LD.creak = function () {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + .18);
      g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0005, t + .2);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .22);
    } catch (e) {}
  };
})();
