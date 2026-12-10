// Nibble site: platform download label, tab switchers, the live disc demo, one reveal.
(() => {
  // ---------- download button follows the visitor's computer ----------
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux|X11/.test(ua) ? 'Linux' : null;
  document.querySelectorAll('[data-os-download]').forEach((a) => {
    if (os) a.textContent = `Download for ${os}`;
  });
  // ---------- Pro checkout (Polar) ----------
  // Paste the Polar checkout link here once the product exists; it opens as an overlay.
  const CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_f0L3llI4HmCIHHoVemiQFLmx1Yi8MLAKeqkjx0g1lgx';
  const buy = document.querySelectorAll('[data-buy]');
  if (CHECKOUT_URL) {
    buy.forEach((a) => {
      a.href = CHECKOUT_URL;
      a.removeAttribute('aria-disabled');
      a.textContent = 'Buy Pro, $9.99';
      a.setAttribute('data-polar-checkout', '');
      a.setAttribute('data-polar-checkout-theme', 'dark');
    });
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/@polar-sh/checkout@0.6.0/dist/embed.global.js';
    sc.defer = true;
    sc.dataset.autoInit = '';
    document.head.append(sc);
  } else {
    buy.forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
  }

  // ---------- before and after ----------
  document.querySelectorAll('[data-compare]').forEach((fig) => {
    const range = fig.querySelector('input');
    const set = () => fig.style.setProperty('--pos', `${range.value}%`);
    range.addEventListener('input', set);
    set();
  });

  // ---------- tabs ----------
  document.querySelectorAll('[data-switch]').forEach((sw) => {
    const tabs = [...sw.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true); }
        if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
        if (e.key === 'End') { e.preventDefault(); select(tabs[tabs.length - 1], true); }
      });
    });
  });

  // ---------- the live disc ----------
  const root = document.querySelector('[data-try]');
  if (root) {
    const input = root.querySelector('[data-try-input]');
    const title = root.querySelector('[data-try-title]');
    const body = root.querySelector('[data-try-body]');
    const actions = root.querySelector('[data-try-actions]');
    let lastUrl = null;
    const kb = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
    const say = (t, b, opts = []) => {
      title.textContent = t; body.textContent = b; actions.replaceChildren(...opts);
    };
    const opt = (label, hint, onClick, main) => {
      const el = document.createElement(onClick.href ? 'a' : 'button');
      el.className = `try__opt${main ? ' try__opt--main' : ''}`;
      if (onClick.href) { el.href = onClick.href; el.download = onClick.download; } else { el.type = 'button'; el.addEventListener('click', onClick); }
      el.append(label);
      if (hint) { const s = document.createElement('small'); s.textContent = hint; el.append(s); }
      return el;
    };
    const FORMATS = { jpg: ['image/jpeg', 'jpg', 0.86], png: ['image/png', 'png'], webp: ['image/webp', 'webp', 0.82] };

    async function process(file, kind) {
      root.classList.add('is-busy');
      say('Working on it', 'In this tab.');
      try {
        const bmp = await createImageBitmap(file);
        let { width, height } = bmp;
        const shrink = kind === 'shrink';
        if (shrink) { const k = Math.min(1, 2560 / Math.max(width, height)); width = Math.round(width * k); height = Math.round(height * k); }
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        const [type, ext, q] = shrink ? (file.type === 'image/png' ? ['image/webp', 'webp', 0.8] : ['image/jpeg', 'jpg', 0.72]) : FORMATS[kind];
        if (type === 'image/jpeg') { ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-mask-on'); ctx.fillRect(0, 0, width, height); }
        ctx.drawImage(bmp, 0, 0, width, height);
        const blob = await new Promise((r) => canvas.toBlob(r, type, q));
        if (!blob) throw new Error('encode');
        if (lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = URL.createObjectURL(blob);
        const base = file.name.replace(/\.[^.]+$/, '');
        const name = `${base}${shrink ? '-small' : ''}.${ext}`;
        const diff = file.size - blob.size;
        const head = shrink && diff <= 0 ? 'Already as small as it gets' : `${kb(file.size)} → ${kb(blob.size)}`;
        const line = diff > 0 ? `${Math.round((diff / file.size) * 100)}% smaller, as ${ext.toUpperCase()}.` : `Saved as ${ext.toUpperCase()}.`;
        say(head, line, [opt(`Save ${name}`, '', { href: lastUrl, download: name }, true), opt('Try another photo', '', () => input.click())]);
      } catch {
        say('Can’t open that here', 'iPhone photos need the app.', [opt('Choose another photo', '', () => input.click())]);
      } finally {
        root.classList.remove('is-busy');
      }
    }

    function offer(file) {
      if (!file || !file.type.startsWith('image/')) {
        say('Photos only here', 'The app also takes PDFs.', [opt('Choose a photo', '', () => input.click())]);
        return;
      }
      say(`${file.name.length > 28 ? `${file.name.slice(0, 26)}…` : file.name}`, `${kb(file.size)}`, [
        opt('Convert to JPG', 'JPG', () => process(file, 'jpg')),
        opt('Convert to PNG', 'PNG', () => process(file, 'png')),
        opt('Convert to WebP', 'WEBP', () => process(file, 'webp')),
        opt('Reduce file size', 'SMALLER', () => process(file, 'shrink')),
      ]);
      actions.querySelector('button')?.focus({ preventScroll: true });
    }

    input.addEventListener('change', () => { offer(input.files[0]); input.value = ''; });
    const stage = root.querySelector('.try__stage');
    ['dragenter', 'dragover'].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); root.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((t) => stage.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !stage.contains(e.relatedTarget)) root.classList.remove('is-over'); }));
    stage.addEventListener('drop', (e) => offer(e.dataTransfer.files[0]));
  }

  // ---------- one reveal ----------
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
  }
})();
