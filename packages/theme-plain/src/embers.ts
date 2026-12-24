/**
 * Embers for the frenzy: a burst that flies out from the middle of the stage when
 * a run reaches its first stage with several typos a line, then a few that drift up while
 * the stages stay that hard. They are drawn on a canvas behind everything, in the color of
 * the last fruit caught, and never take the pointer.
 *
 * Hand-written: particle libraries are many times larger than these few lines.
 */

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  alpha: number;
  wobble: number;
  drift: boolean;
}

export interface Embers {
  /** Throw out `count` embers from the middle. */
  burst(count: number): void;
  /** Keep about `count` embers drifting up; 0 stops them. */
  steady(count: number): void;
  /** Change the embers' color. */
  color(css: string): void;
  destroy(): void;
}

/** Embers on a stage. */
export function createEmbers(stage: HTMLElement): Embers {
  const doc = stage.ownerDocument;
  const view = doc.defaultView!;
  let canvas: HTMLCanvasElement | null = null;
  let embers: Ember[] = [];
  let drifting = 0;
  let fill = "#ff4d5e";
  let frame = 0;
  let last = 0;

  function surface(): HTMLCanvasElement {
    if (!canvas?.isConnected) {
      canvas = doc.createElement("canvas");
      canvas.dataset.effect = "embers";
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: "0",
      });
      stage.prepend(canvas);
    }
    const ratio = Math.min(2, view.devicePixelRatio || 1);
    const w = Math.round(stage.clientWidth * ratio);
    const h = Math.round(stage.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return canvas;
  }

  const add = (e: Omit<Ember, "age" | "wobble">) =>
    embers.push({ ...e, age: 0, wobble: Math.random() * 6.28 });

  function start() {
    if (frame || (!drifting && !embers.length)) return;
    last = view.performance.now();
    frame = view.requestAnimationFrame(step);
  }

  function step(now: number) {
    frame = 0;
    const c = surface();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const g = c.getContext("2d");
    if (!g) return;
    const floating = embers.filter((e) => e.drift).length;
    for (let k = floating; k < drifting; k++)
      if (Math.random() < dt * 3)
        add({
          x: Math.random() * w,
          y: h + 6,
          vx: (Math.random() - 0.5) * 14,
          vy: -(22 + Math.random() * 38),
          life: 99,
          size: 1.2 + Math.random() * 2.6,
          alpha: 0.18 + Math.random() * 0.3,
          drift: true,
        });
    g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = fill;
    embers = embers.filter((e) => {
      e.age += dt;
      if (e.drift) {
        e.wobble += dt * 1.6;
        e.x += (e.vx + Math.sin(e.wobble) * 10) * dt;
        e.y += e.vy * dt;
        if (e.y < -10) return false;
      } else {
        e.vx *= 1 - 2.2 * dt;
        e.vy = e.vy * (1 - 2.2 * dt) + 90 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.age > e.life) return false;
      }
      const fade = e.drift ? Math.min(1, e.age * 2, (e.y + 10) / (h * 0.5)) : 1 - e.age / e.life;
      g.globalAlpha = e.alpha * Math.max(0, fade);
      g.beginPath();
      g.arc(e.x, e.y, e.size, 0, 6.283);
      g.fill();
      return true;
    });
    if (drifting || embers.length) frame = view.requestAnimationFrame(step);
    else g.clearRect(0, 0, w, h);
  }

  return {
    burst(count) {
      const c = surface();
      const w = c.clientWidth;
      const h = c.clientHeight;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * 6.28;
        const speed = 120 + Math.random() * 420;
        add({
          x: w / 2,
          y: h * 0.4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          life: 0.9 + Math.random() * 1.1,
          size: 2 + Math.random() * 4,
          alpha: 0.9,
          drift: false,
        });
      }
      start();
    },
    steady(count) {
      drifting = count;
      start();
    },
    color(css) {
      fill = css;
    },
    destroy() {
      view.cancelAnimationFrame(frame);
      frame = 0;
      embers = [];
      drifting = 0;
      canvas?.remove();
      canvas = null;
    },
  };
}
