// ===== Toolbox FX: glitch, scramble, flowing text, reveals =====
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLYPHS = '!<>-_\\/[]{}—=+*^?#$%&@01ABCDEFXYZ';
  const rand = (n) => Math.floor(Math.random() * n);
  const qa = (s, el = document) => [...el.querySelectorAll(s)];

  // ---------- Scramble / decode text ----------
  const running = new WeakMap();
  function scramble(el, to = el.dataset.final || el.textContent, dur = 700) {
    if (!el.dataset.final) el.dataset.final = to;
    if (reduce) { el.textContent = to; return Promise.resolve(); }
    cancelAnimationFrame(running.get(el));
    const from = el.textContent;
    const len = Math.max(from.length, to.length);
    const queue = Array.from({ length: len }, (_, i) => {
      const start = rand(dur * 0.4), end = start + rand(dur * 0.6) + dur * 0.15;
      return { from: from[i] || '', to: to[i] || '', start, end, ch: '' };
    });
    const t0 = performance.now();
    return new Promise((done) => {
      const tick = (now) => {
        const t = now - t0;
        let out = '', finished = 0;
        for (const q of queue) {
          if (t >= q.end) { finished++; out += q.to; }
          else if (t >= q.start) {
            if (!q.ch || Math.random() < 0.28) q.ch = GLYPHS[rand(GLYPHS.length)];
            out += q.to === ' ' ? ' ' : `<span class="sc">${q.ch}</span>`;
          } else out += q.from;
        }
        el.innerHTML = out;
        if (finished === queue.length) { el.textContent = to; done(); }
        else running.set(el, requestAnimationFrame(tick));
      };
      running.set(el, requestAnimationFrame(tick));
    });
  }
  const style = document.createElement('style');
  style.textContent = '.sc{color:var(--accent2);opacity:.85;font-family:var(--mono)}';
  document.head.append(style);

  // hover scramble (nav links, brand)
  qa('[data-scramble]').forEach((el) => {
    el.dataset.final = el.textContent;
    const host = el.closest('a') || el;
    host.addEventListener('mouseenter', () => scramble(el, el.dataset.final, 500));
  });

  // looping scramble (short-link code demo)
  qa('[data-scramble-loop]').forEach((el) => {
    const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    setInterval(() => {
      if (document.hidden) return;
      const code = Array.from({ length: 5 }, () => chars[rand(chars.length)]).join('');
      scramble(el, code, 600);
    }, 2600);
  });

  // looping password demo (landing tile) — real crypto randomness, colour-coded
  qa('[data-pw-loop]').forEach((el) => {
    const pool = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*?';
    const color = (s) => s.replace(/[0-9]/g, '<span class="d">$&</span>').replace(/[!@#$%&*?]/g, '<span class="s">$&</span>');
    const make = () => { const a = new Uint32Array(20); crypto.getRandomValues(a); return [...a].map((n) => pool[n % pool.length]).join(''); };
    el.innerHTML = color(el.textContent);
    if (reduce) return;
    setInterval(() => {
      if (document.hidden) return;
      const pw = make();
      scramble(el, pw, 700).then(() => { if (el.textContent === pw) el.innerHTML = color(pw); });
    }, 2600);
  });

  // ---------- Reveal on scroll (+ scramble headings) ----------
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      qa('[data-scramble-view]', e.target).forEach((h) => scramble(h, h.dataset.final || h.textContent, 1100));
      qa('[data-count]', e.target).forEach(countUp);
      io.unobserve(e.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  qa('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io.observe(el);
  });
  qa('.tile, .step').forEach((el) => io.observe(el));

  // ---------- Counters ----------
  function countUp(el) {
    const target = +el.dataset.count;
    if (reduce || target === 0) { el.textContent = target; return; }
    const t0 = performance.now(), dur = 1400;
    const tick = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- Word rotator (scramble swap) ----------
  qa('.rotator').forEach((el) => {
    const words = el.dataset.words.split('|');
    let i = 0;
    el.textContent = words[0];
    if (reduce) return;
    setInterval(() => {
      if (document.hidden) return;
      i = (i + 1) % words.length;
      scramble(el, words[i], 900);
    }, 2800);
  });

  // ---------- Glitch bursts ----------
  qa('.glitch').forEach((g) => {
    const burst = () => { g.classList.remove('burst'); void g.offsetWidth; g.classList.add('burst'); setTimeout(() => g.classList.remove('burst'), 400); };
    g.addEventListener('mouseenter', burst);
    if (!reduce) setInterval(() => { if (!document.hidden && Math.random() < 0.5) burst(); }, 3500 + rand(2500));
  });

  // ---------- Terminal typing ----------
  const term = document.getElementById('termBody');
  if (term) {
    const script = [
      ['$ ', 'p', 'curl -X POST /api/hash -d \'{"text":"hello"}\'', 'c'],
      ['', '', '{ "sha256": "2cf24dba5fb0a30e26e83b2ac5b9e29e…" }', 'g'],
      ['$ ', 'p', 'curl "/api/meta?url=vercel.com"', 'c'],
      ['', '', '✓ score: 92  ·  status 200  ·  412 ms', 'g'],
      ['$ ', 'p', 'curl -X POST /api/shorten -d \'{"url":"https://…"}\'', 'c'],
      ['', '', '→ https://toolbox.app/s/k9Xp2  (QR ready)', 'g'],
      ['$ ', 'p', 'echo "ship it 🚀"', 'c'],
    ];
    const span = (cls, txt) => `<span class="${cls}">${txt.replace(/</g, '&lt;')}</span>`;
    const play = async () => {
      let html = '';
      for (const [pre, pc, text, tc] of script) {
        const isCmd = pre !== '';
        let cur = '';
        for (const ch of text) {
          cur += ch;
          term.innerHTML = html + (pre ? span(pc, pre) : '') + span(tc, cur) + '<span class="cur"></span>';
          if (isCmd && !reduce) await new Promise((r) => setTimeout(r, 18 + rand(40)));
        }
        html += (pre ? span(pc, pre) : '') + span(tc, text) + '\n';
        term.innerHTML = html + '<span class="cur"></span>';
        if (!reduce) await new Promise((r) => setTimeout(r, isCmd ? 380 : 650));
      }
      if (!reduce) { await new Promise((r) => setTimeout(r, 3500)); play(); }
    };
    const tio = new IntersectionObserver(([e]) => { if (e.isIntersecting) { play(); tio.disconnect(); } });
    tio.observe(term);
  }

  // ---------- Spotlight + cursor glow ----------
  const glow = document.querySelector('.cursor-glow');
  let mx = 0, my = 0, raf = 0;
  addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (glow) { glow.style.left = mx + 'px'; glow.style.top = my + 'px'; }
    });
  }, { passive: true });
  qa('.spot').forEach((el) => el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  // ---------- Nav state ----------
  const nav = document.querySelector('.nav');
  const onScroll = () => nav?.classList.toggle('scrolled', scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ---------- Feature tiles open the tool on its own page ----------
  qa('[data-open]').forEach((tile) => tile.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    location.href = '/tools/' + tile.dataset.open;
  }));

  // ---------- Back button: home par wapas (agar home se aaye to wahi scroll position) ----------
  const back = document.getElementById('backBtn');
  if (back) back.addEventListener('click', (e) => {
    let fromHome = false;
    try { const r = new URL(document.referrer); fromHome = r.origin === location.origin && !r.pathname.startsWith('/tools'); } catch {}
    if (fromHome && history.length > 1) { e.preventDefault(); history.go(-(history.state?.depth || 1)); }
  });

  // ---------- Theme toggle (light / dark) ----------
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    if (metaTheme) metaTheme.content = t === 'light' ? '#f5f6fb' : '#05060c';
  };
  applyTheme(document.documentElement.dataset.theme || 'dark');
  qa('.theme-toggle').forEach((btn) => btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem('theme', next); } catch {}
    qa('.glitch').forEach((g) => { g.classList.remove('burst'); void g.offsetWidth; g.classList.add('burst'); setTimeout(() => g.classList.remove('burst'), 400); });
  }));

  // ---------- Panel switch: scramble the title + update fake URL ----------
  const wsPath = document.getElementById('wsPath');
  const panelObs = new MutationObserver((muts) => {
    for (const m of muts) {
      const p = m.target;
      if (!p.classList.contains('active') || m.oldValue?.includes('active')) continue;
      if (wsPath) scramble(wsPath, p.id, 400);
      const h = p.querySelector('[data-scramble-panel]');
      if (h) scramble(h, h.dataset.final || h.textContent, 650);
    }
  });
  qa('.panel').forEach((p) => panelObs.observe(p, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));
  const active = document.querySelector('.panel.active');
  if (wsPath && active) wsPath.textContent = active.id;
})();
