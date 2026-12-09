/**
 * The cover's space background: glows, three parallax star layers, a planet, shooting
 * stars and the occasional rocket, UFO and satellite. Shared by the story cover and
 * the Abgeordnete page. Framework-free like the cover; only transform and opacity
 * animate, through the Web Animations API.
 */
import { random } from '@/shared/cover/random';

/** Tests whether a point (px, relative to the background) is off limits for flyers and shooting stars. */
export type BlockedArea = (pad: number) => (x: number, y: number) => boolean;

export interface Space {
  /** The three star layers, back to front (the cover fades them in). */
  readonly layers: HTMLElement[];
  /** Starts the ambient motion (no-op with reduced motion or when running). */
  start(): void;
  stop(): void;
  /** Stops motion and star repainting for good (the element is leaving the page). */
  destroy(): void;
}

const ROCKET = '<div style="position:relative;width:60px;height:24px;margin:-12px 0 0 -30px">'
  + '<i data-trail="0" style="left:-12px;top:8px;width:8px;height:8px;border-radius:50%;background:#ff4fa0"></i>'
  + '<i data-trail="1" style="left:-25px;top:9px;width:6px;height:6px;border-radius:50%;background:#b98cff"></i>'
  + '<i data-trail="2" style="left:-36px;top:10px;width:4px;height:4px;border-radius:50%;background:#fff"></i>'
  + '<i style="left:6px;top:-6px;width:24px;height:14px;border-radius:2px;background:#7b3ff2;transform:skewX(40deg)"></i>'
  + '<i style="left:6px;top:16px;width:24px;height:14px;border-radius:2px;background:#7b3ff2;transform:skewX(-40deg)"></i>'
  + '<i style="left:0;top:7px;width:62px;height:10px;border-radius:3px 999px 999px 3px;background:#fff"></i>'
  + '<i style="left:34px;top:9px;width:12px;height:6px;border-radius:999px;background:#ff4fa0"></i></div>';
const UFO = '<div data-wobble style="position:relative;width:46px;height:22px;margin:-11px 0 0 -23px">'
  + '<i style="left:14px;top:0;width:18px;height:12px;border-radius:999px 999px 0 0;background:#b98cff"></i>'
  + '<i style="left:0;top:10px;width:46px;height:10px;border-radius:999px;background:#ff4fa0"></i>'
  + '<i data-blink style="left:21px;top:13px;width:4px;height:4px;border-radius:50%;background:#fff"></i></div>';
const SAT = '<div style="position:relative;width:51px;height:9px;margin:-5px 0 0 -25px">'
  + '<i style="left:0;top:0;width:18px;height:9px;border-radius:1px;background:#7b3ff2"></i>'
  + '<i style="left:21px;top:0;width:9px;height:9px;border-radius:2px;background:#fff"></i>'
  + '<i data-blink style="left:23px;top:-7px;width:5px;height:5px;border-radius:50%;background:#ff4fa0"></i>'
  + '<i style="left:33px;top:0;width:18px;height:9px;border-radius:1px;background:#7b3ff2"></i></div>';

/** Inner markup of the background element (`.cv-bg`). */
export const SPACE_MARKUP = '<div class="cv-glow cv-glow--a"></div><div class="cv-glow cv-glow--b"></div><div class="cv-glow cv-glow--c"></div><div class="cv-fade"></div>'
  + '<div class="cv-stars"><canvas></canvas></div><div class="cv-stars"><canvas></canvas></div><div class="cv-stars"><canvas></canvas></div>'
  + '<div class="cv-shoot"></div><div class="cv-planet"></div>'
  + `<div class="cv-fly" data-fly="rocket">${ROCKET}</div><div class="cv-fly" data-fly="ufo">${UFO}</div><div class="cv-fly" data-fly="sat">${SAT}</div>`;

/** Draws one star layer into its canvas, sized to the layer at device resolution. */
function drawStars(canvas: HTMLCanvasElement, rand: () => number, count: number, size: number, alpha: [number, number], colors: string[], glow: boolean) {
  const box = canvas.parentElement!.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(box.width * ratio));
  canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  for (let i = 0; i < count; i++) {
    const color = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = alpha[0] + rand() * (alpha[1] - alpha[0]);
    ctx.fillStyle = color;
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 8; }
    ctx.beginPath();
    ctx.arc(rand() * box.width, rand() * box.height, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Wires up a `.cv-bg` element that holds `SPACE_MARKUP`. */
export function createSpace(bg: HTMLElement, blockedArea: BlockedArea): Space {
  const layers = [...bg.querySelectorAll<HTMLElement>('.cv-stars')];
  let ambient: Animation[] = [];
  const animate = (list: Animation[], el: Element, keyframes: Keyframe[], opts: KeyframeAnimationOptions) => {
    const animation = el.animate(keyframes, opts);
    list.push(animation);
    return animation;
  };

  function paintStars() {
    const rand = random(2026);
    drawStars(layers[0].firstElementChild as HTMLCanvasElement, rand, 140, 1.5, [0.18, 0.38], ['#fff', '#b98cff'], false);
    drawStars(layers[1].firstElementChild as HTMLCanvasElement, rand, 60, 2, [0.35, 0.6], ['#fff', '#fff', '#b98cff'], false);
    drawStars(layers[2].firstElementChild as HTMLCanvasElement, rand, 18, 3, [0.55, 0.85], ['#fff', '#b98cff', '#ff4fa0'], true);
  }

  function freePath() {
    const w = bg.clientWidth, h = bg.clientHeight, m = 70, hit = blockedArea(50);
    const edge = (side: number): [number, number] => { const r = Math.random(); return ([[-m, r * h], [w + m, r * h], [r * w, -m], [r * w, h + m]] as [number, number][])[side]; };
    for (let attempt = 0; attempt < 80; attempt++) {
      const a = Math.floor(Math.random() * 4), b = Math.floor(Math.random() * 4);
      if (a === b) continue;
      const [x1, y1] = edge(a), [x2, y2] = edge(b);
      let clear = Math.hypot(x2 - x1, y2 - y1) > 300;
      for (let k = 0; k <= 24 && clear; k++) clear = !hit(x1 + (x2 - x1) * k / 24, y1 + (y2 - y1) * k / 24);
      if (clear) return { x1, y1, x2, y2 };
    }
    return null;
  }

  function fly(kind: string, speed: number, rotate: boolean, easing: string) {
    const el = bg.querySelector(`[data-fly="${kind}"]`), path = freePath();
    if (!el || !path) return;
    const angle = rotate ? ` rotate(${Math.atan2(path.y2 - path.y1, path.x2 - path.x1)}rad)` : '';
    animate(ambient, el, [
      { opacity: 1, transform: `translate(${path.x1}px,${path.y1}px)${angle}` },
      { opacity: 1, transform: `translate(${path.x2}px,${path.y2}px)${angle}` },
    ], { duration: Math.hypot(path.x2 - path.x1, path.y2 - path.y1) / speed * 1000, easing });
  }

  function shootingStar() {
    const w = bg.clientWidth, h = bg.clientHeight, hit = blockedArea(30), d = 260 + Math.random() * 200, len = 160;
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = Math.random() * w, y = h * (0.04 + Math.random() * 0.7);
      let clear = true;
      for (let k = 0; k <= 8 && clear; k++) {
        const px = x + (d + len) * 0.91 * k / 8, py = y + (d + len) * 0.41 * k / 8;
        clear = !hit(px, py) && px <= w;
      }
      if (!clear) continue;
      animate(ambient, bg.querySelector('.cv-shoot')!, [
        { opacity: 0, transform: `translate(${x}px,${y}px) rotate(24deg)` },
        { opacity: 1, offset: 0.25 },
        { opacity: 0, transform: `translate(${x + d * 0.91}px,${y + d * 0.41}px) rotate(24deg)` },
      ], { duration: 900, easing: 'cubic-bezier(.3,0,.7,1)' });
      return;
    }
  }

  let ambientTimers: number[] = [];
  const loop = (fn: () => void, min: number, max: number) => {
    const go = () => { fn(); ambientTimers.push(window.setTimeout(go, min + Math.random() * (max - min))); };
    ambientTimers.push(window.setTimeout(go, min * 0.4));
  };

  let pointerFrame = 0;
  const onPointerMove = (event: PointerEvent) => {
    if (pointerFrame) return;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      const mx = event.clientX / innerWidth - 0.5, my = event.clientY / innerHeight - 0.5;
      [6, 16, 34].forEach((f, i) => { layers[i].style.transform = `translate(${-mx * f}px,${-my * f}px)`; });
    });
  };

  function startAmbient() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || ambient.length) return;
    const drift: Record<string, string> = { a: 'translate(-5vw,3vh) scale(1.1)', b: 'translate(7vw,6vh) scale(.9)', c: 'translate(6vw,-5vh) scale(1.15)' };
    const durations: Record<string, number> = { a: 17_000, b: 13_000, c: 19_000 };
    for (const key of ['a', 'b', 'c']) {
      animate(ambient, bg.querySelector(`.cv-glow--${key}`)!, [{ transform: 'none' }, { transform: drift[key] }], { duration: durations[key], iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    }
    animate(ambient, bg.querySelector('.cv-planet')!, [{ transform: 'translateY(0) rotate(0deg)' }, { transform: 'translateY(-14px) rotate(6deg)' }], { duration: 7000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    bg.querySelectorAll<HTMLElement>('[data-trail]').forEach(el => animate(ambient, el, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0.25, transform: 'scale(.5)' }], { duration: 360, delay: Number(el.dataset.trail) * 120, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    bg.querySelectorAll('[data-blink]').forEach(el => animate(ambient, el, [{ opacity: 1 }, { opacity: 0.15 }], { duration: 700, iterations: Infinity, direction: 'alternate', easing: 'steps(2)' }));
    bg.querySelectorAll('[data-wobble]').forEach(el => animate(ambient, el, [{ transform: 'translateY(-4px) rotate(-8deg)' }, { transform: 'translateY(4px) rotate(8deg)' }], { duration: 600, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    loop(shootingStar, 5000, 10_000);
    loop(() => fly('rocket', 240, true, 'cubic-bezier(.4,0,.8,1)'), 9000, 15_000);
    loop(() => fly('ufo', 420, false, 'cubic-bezier(.7,0,.3,1)'), 15_000, 24_000);
    loop(() => fly('sat', 35, false, 'linear'), 24_000, 36_000);
    addEventListener('pointermove', onPointerMove, { passive: true });
  }

  function stopAmbient() {
    ambient.forEach(a => a.cancel());
    ambient = [];
    ambientTimers.forEach(clearTimeout);
    ambientTimers = [];
    removeEventListener('pointermove', onPointerMove);
  }

  // Stars are drawn at the layer's real size: on first attach (the background can be
  // created detached) and again whenever that size changes.
  let starsSize = '';
  const observer = new ResizeObserver(() => {
    const box = layers[0].getBoundingClientRect();
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (!box.width || size === starsSize) return;
    starsSize = size;
    paintStars();
  });
  observer.observe(layers[0]);

  return { layers, start: startAmbient, stop: stopAmbient, destroy() { stopAmbient(); observer.disconnect(); } };
}
