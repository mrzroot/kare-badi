// Section motion for Kare Badi: a Persian message whose key words (action, deadline, document) fly into a task card with a reminder on click; the pointer highlights the source word.
(() => {
  const hero = document.querySelector('#how');
  if (!hero) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'site-motion';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;border-radius:inherit';
  hero.style.position = 'relative';
  hero.style.isolation = 'isolate';
  hero.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0.5, y: 0.5, inside: false };
  let w = 0, h = 0, raf = 0, visible = true, t = 0;
  const color = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = hero.clientWidth; h = hero.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // --- subject-specific state and drawing ---
  // slot: where the word lands in the task card (0 action, 1 deadline, 2 document); -1 = filler that fades out
  const words = [['لطفاً', -1], ['برای', -1], ['ثبت‌نام', 0], ['تا', -1], ['۱۵ مهر', 1], ['با', -1], ['کارت ملی', 2], ['مراجعه کنید', -1]];
  const steps = hero.querySelector('.steps');
  const ease = s => (s = Math.min(1, Math.max(0, s))) * s * (3 - 2 * s);
  let k = -1;

  function draw() {
    const ink = color('--ink', '#172f27'), accent = color('--accent', '#00684f'), mark = color('--mark', '#fae2a3'), line = color('--line', '#b9d3c5');
    ctx.clearRect(0, 0, w, h);
    if (k >= 0 && !reduced.matches && ++k > 260) k = -1;
    const fly = k < 0 ? 0 : k < 200 ? ease(k / 45) : ease((260 - k) / 45);
    // draw in the free band beside the section heading, on the inline-end (left) side
    const band = steps ? steps.offsetTop : h * 0.35, rw = Math.min(Math.max(w * 0.46, 300), 440), cy = band * 0.55;
    const bx1 = rw, bx0 = rw * 0.46, cw = rw * 0.36, ch = Math.min(band * 0.66, 96), a0 = w < 640 ? 0.14 : 0.28;
    const fs = Math.max(10, Math.min(14, band / 11)), rowH = fs * 1.7;
    ctx.font = `600 ${fs}px Vazirmatn, Tahoma, sans-serif`;
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineWidth = 1.2;
    // lay the message out right-to-left inside the bubble
    let x = bx1 - 12, row = 0;
    const laid = words.map(([text, slot]) => {
      const mw = ctx.measureText(text).width;
      if (x - mw < bx0 + 10 && x < bx1 - 12) { x = bx1 - 12; row++; }
      const item = { text, slot, mw, sx: x, row };
      x -= mw + fs * 0.5;
      return item;
    });
    const bh = (row + 1) * rowH + 12, top = cy - bh / 2 + 6 + rowH / 2;
    const rr = (x0, y0, ww, hh, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, ww, hh, r) : ctx.rect(x0, y0, ww, hh); ctx.stroke(); };
    // message bubble and task card outlines
    ctx.globalAlpha = a0 * 0.8; ctx.strokeStyle = line; rr(bx0, cy - bh / 2, bx1 - bx0, bh, [12, 12, 2, 12]);
    ctx.globalAlpha = a0 * (0.6 + fly * 0.4); ctx.strokeStyle = accent; rr(10, cy - ch / 2, cw, ch, 8);
    const slots = [[10 + cw - 10, cy - ch * 0.26], [10 + cw - 26, cy + 0.02 * ch], [10 + cw - 26, cy + ch * 0.28]];
    ctx.globalAlpha = a0 * 0.7; ctx.fillStyle = accent;
    ctx.fillRect(10 + cw - 20, slots[1][1] - 5, 9, 9); // calendar glyph
    ctx.beginPath(); ctx.arc(10 + cw - 15, slots[2][1], 3, 0, Math.PI * 2); ctx.fill();
    // reminder bell dot in the card corner, ringing once the card is filled
    ctx.beginPath(); ctx.arc(22, cy - ch / 2 + 12, 4, 0, Math.PI * 2); ctx.fill();
    if (fly === 1) {
      const r = ((k - 45) % 60) / 60;
      ctx.globalAlpha = a0 * (1 - r); ctx.strokeStyle = accent;
      ctx.beginPath(); ctx.arc(22, cy - ch / 2 + 12, 4 + r * 16, 0, Math.PI * 2); ctx.stroke();
    }
    laid.forEach(({ text, slot, mw, sx, row }, i) => {
      const sy = top + row * rowH + Math.sin(t * 0.03 + i) * 1.2;
      const hit = pointer.inside && Math.abs(pointer.x * w - (sx - mw / 2)) < mw / 2 + 4 && Math.abs(pointer.y * h - sy) < rowH / 2;
      let px = sx, py = sy, a = a0;
      if (slot < 0) a *= 1 - fly;
      else {
        const [tx, ty] = slots[slot];
        px = sx + (tx - sx) * fly; py = sy + (ty - sy) * fly - Math.sin(fly * Math.PI) * band * 0.25;
      }
      if (hit && fly < 0.05) { ctx.globalAlpha = 0.3; ctx.fillStyle = mark; ctx.fillRect(px - mw - 3, py - rowH / 2 + 2, mw + 6, rowH - 4); }
      ctx.globalAlpha = a; ctx.fillStyle = slot >= 0 && fly > 0.5 ? accent : ink;
      ctx.fillText(text, px, py);
    });
    ctx.globalAlpha = 1;
  }

  function loop() {
    raf = 0;
    if (!visible || document.hidden || reduced.matches) return;
    t++; draw();
    raf = requestAnimationFrame(loop);
  }
  const start = () => { if (!raf) raf = requestAnimationFrame(loop); };

  hero.addEventListener('pointermove', e => {
    const b = hero.getBoundingClientRect();
    pointer.x = (e.clientX - b.left) / b.width; pointer.y = (e.clientY - b.top) / b.height; pointer.inside = true;
  });
  hero.addEventListener('pointerleave', () => { pointer.inside = false; });
  hero.addEventListener('pointerdown', () => { k = reduced.matches ? 100 : 0; if (reduced.matches) draw(); });
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(hero);
  document.addEventListener('visibilitychange', start);
  reduced.addEventListener('change', () => { draw(); start(); });
  resize(); start();
})();
