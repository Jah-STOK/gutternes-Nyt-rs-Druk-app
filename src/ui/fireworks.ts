const MAX_PARTICLES = 600;
const COLORS = ['#f5c542', '#ffffff', '#ef4444', '#7c3aed', '#0d9488', '#ff8fd0'];

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string }

/** Lightweight canvas fireworks. Returns a stop() that cancels the RAF loop. */
export function startFireworks(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = 0;
  let hgt = 0;
  const resize = (): void => {
    w = window.innerWidth;
    hgt = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const ps: P[] = [];
  const burst = (): void => {
    const x = w * (0.15 + Math.random() * 0.7);
    const y = hgt * (0.12 + Math.random() * 0.4);
    const c = COLORS[Math.floor(Math.random() * COLORS.length)];
    const n = Math.min(70, MAX_PARTICLES - ps.length);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 4.5;
      ps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 50 + Math.random() * 40, c });
    }
  };

  let raf = 0;
  let last = performance.now();
  let nextBurst = 0;
  const frame = (t: number): void => {
    const dt = Math.min((t - last) / 16.67, 3);
    last = t;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'lighter';
    if (t >= nextBurst) {
      burst();
      nextBurst = t + 350 + Math.random() * 550;
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      p.vy += 0.05 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.life / p.max;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
  };
}
