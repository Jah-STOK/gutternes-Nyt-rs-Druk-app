const COLORS = ['#f5c542', '#7c3aed', '#e11d48', '#0d9488', '#f1f0f7', '#fb923c'];

/** Removes every running confetti canvas at once (menu opened, phase changed). */
export function stopConfetti(): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('canvas.confetti').forEach((c) => c.remove());
  stopFns.forEach((f) => f());
  stopFns.clear();
}
const stopFns = new Set<() => void>();

/** Short canvas confetti overlay; removes itself after ~2.5s. No-op with reduced motion. */
export function confettiBurst(opts: { count?: number } = {}): void {
  if (typeof document === 'undefined' || typeof matchMedia === 'undefined') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = opts.count ?? 90;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  canvas.style.pointerEvents = 'none';
  canvas.setAttribute('aria-hidden', 'true');
  let w = (canvas.width = window.innerWidth);
  let hgt = (canvas.height = window.innerHeight);
  const resize = () => { w = canvas.width = window.innerWidth; hgt = canvas.height = window.innerHeight; };
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  const done = () => {
    window.removeEventListener('resize', resize);
    window.removeEventListener('orientationchange', resize);
    canvas.remove();
    stopFns.delete(done);
  };
  stopFns.add(done);
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { done(); return; }
  const parts = Array.from({ length: count }, () => ({
    x: w / 2 + (Math.random() - 0.5) * 80,
    y: hgt * 0.4,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 6,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    c: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const t0 = performance.now();
  const frame = (now: number) => {
    const t = now - t0;
    if (t > 2500) { done(); return; }
    ctx.clearRect(0, 0, w, hgt);
    ctx.globalAlpha = Math.min(1, (2500 - t) / 700);
    for (const p of parts) {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
