// Goodbye: a black bar slides down and shuts the little world away.

/** How far down the bar is, 0..1, given how far through its fall we are, 0..1. */
export function barDrop(k) {
  const t = Math.max(0, Math.min(1, k));
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;     // slow, quick, slow
}

export function playFarewell(canvas, { seconds = 2.4 } = {}) {
  return new Promise((resolve) => {
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth, vh = window.innerHeight;
    canvas.hidden = false;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    const c = canvas.getContext('2d');
    c.scale(dpr, dpr);
    const u = Math.max(4, Math.round(vw / 320));               // one chunky pixel
    const start = performance.now();
    let shut = null;

    const eyes = (x, y, color, open) => {
      c.fillStyle = color;
      const h = Math.max(1, Math.round(u * 3 * open));
      for (const dx of [-u * 2.5, u * 1.5]) c.fillRect(x + dx, y - h / 2, u, h);
    };

    function goodbye(now) {
      const t = (now - shut) / 1000;
      c.fillStyle = '#000';
      c.fillRect(0, 0, vw, vh);
      c.globalAlpha = Math.min(1, t / 0.6);
      c.fillStyle = '#ece6d8';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `${Math.round(Math.max(28, vw / 24))}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
      c.fillText('Goodbye', vw / 2, vh / 2);
      c.globalAlpha = 1;
      // the two of them, still looking at you in the dark: one blink, then asleep
      if (t > 0.5) {
        const open = (t > 1.3 && t < 1.45) ? 0.2 : t > 2.3 ? Math.max(0, 1 - (t - 2.3) / 0.4) : 1;
        if (open > 0) {
          const y = vh / 2 + Math.max(56, vw / 18);
          eyes(vw / 2 - u * 8, y, '#f2f2f2', open);
          eyes(vw / 2 + u * 8, y, '#c9c6c2', open);
        }
      }
      if (t < 3) requestAnimationFrame(goodbye);
      else resolve();
    }

    function close(now) {
      const k = (now - start) / (seconds * 1000);
      const h = barDrop(k) * vh;
      c.clearRect(0, 0, vw, vh);
      c.fillStyle = '#000';
      c.fillRect(0, 0, vw, h);
      if (k < 1) requestAnimationFrame(close);
      else { shut = performance.now(); requestAnimationFrame(goodbye); }
    }
    requestAnimationFrame(close);
  });
}
