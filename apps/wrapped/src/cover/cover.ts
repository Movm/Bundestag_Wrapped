/**
 * The story cover ("Start Sitzreihen"): 630 seats assemble into the Bundestag
 * hemicycle under a starry sky, then collapse into a pink wipe on "Los geht’s".
 *
 * Framework-free on purpose. The same controller runs twice without ever
 * existing twice: an inline boot script mounts it at first paint (index.html),
 * and React's IntroSlide later adopts that very element (Web Animations keep
 * running across a DOM move). Only transform and opacity animate, all through
 * the Web Animations API, so motion stays on the compositor while the main
 * bundle parses.
 */
import { buildSeats, type Seat } from '@/shared/cover/seats';
import { random } from '@/shared/cover/random';
import { SPACE_MARKUP, createSpace } from './space';

export interface CoverController {
  readonly root: HTMLElement;
  /** Called on the press of a start button itself (sound, music). */
  onPress: ((restart: boolean) => void) | null;
  /** Called when a mouse pointer enters "Los geht’s" (sound). */
  onHover: (() => void) | null;
  /** Called when the seats start assembling (sound). */
  onAssemble: (() => void) | null;
  /** Offers "Fortsetzen" and "Neu beginnen" instead of "Los geht’s". */
  setResumable(resumable: boolean): void;
  /** Called once the pink wipe covers the screen (or at once with reduced motion). `restart`: "Neu beginnen" was pressed. */
  onStart: ((restart: boolean) => void) | null;
  /** True between "Los geht’s" and the end of the wipe. */
  readonly exiting: boolean;
  setYear(year: string | null): void;
  /** Plays the assembly again from the seed (after coming back to the cover). */
  replay(): void;
  /** Stops all motion while the cover is off screen; `resume` restarts the ambient layer. */
  pause(): void;
  resume(): void;
}

const EASE_IN = 'cubic-bezier(.2,1.25,.4,1)';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;


function markup(eagleSrc: string): string {
  return `<div class="cv-bg" aria-hidden="true">${SPACE_MARKUP}</div>`
    + '<div class="cv-main">'
    + `<div class="cv-stage" aria-hidden="true"><div class="cv-seed"></div><img class="cv-eagle" src="${eagleSrc}" alt="" width="506" height="316" decoding="async" fetchpriority="high"></div>`
    + '<div class="cv-title">'
    + '<h1 class="cv-h1"><span data-in="up" data-delay="1350">Bundestag</span> <span class="cv-pink" data-in="up" data-delay="1430">Wrapped</span> <span class="cv-year" data-in="pop" data-delay="1600" hidden></span></h1>'
    + '<div class="cv-actions">'
    + '<button type="button" class="cv-start" data-in="up" data-delay="1650">Los geht’s</button>'
    + '<button type="button" class="cv-start cv-restart" data-in="up" data-delay="1720" hidden>Neu beginnen</button>'
    + '</div>'
    + '</div></div>'
    + '<div class="cv-burst" aria-hidden="true"></div>';
}

const ENTRANCES: Record<string, Keyframe[]> = {
  up: [{ opacity: 0, transform: 'translateY(50px)' }, { opacity: 1, transform: 'none' }],
  float: [{ opacity: 0, transform: 'translateY(-30px) scale(.7) rotate(-8deg)' }, { opacity: 1, transform: 'none' }],
  pop: [{ opacity: 0, transform: 'rotate(-40deg) scale(0)' }, { opacity: 1, transform: 'rotate(-6deg) scale(1)' }],
};


export function createCover(root: HTMLElement, options: { eagleSrc: string; year: string | null }): CoverController {
  root.classList.add('cv');
  root.innerHTML = markup(options.eagleSrc);
  const stage = root.querySelector<HTMLElement>('.cv-stage')!;
  const seed = root.querySelector<HTMLElement>('.cv-seed')!;
  const burst = root.querySelector<HTMLElement>('.cv-burst')!;
  const startButton = root.querySelector<HTMLButtonElement>('.cv-start')!;
  const restartButton = root.querySelector<HTMLButtonElement>('.cv-restart')!;
  const year = root.querySelector<HTMLElement>('.cv-year')!;
  const bg = root.querySelector<HTMLElement>('.cv-bg')!;

  const seats: Seat[] = buildSeats();
  const fragment = document.createDocumentFragment();
  const dots = seats.map(seat => {
    const dot = document.createElement('div');
    dot.className = 'cv-seat';
    dot.style.cssText = `left:${seat.x}%;top:${seat.y}%;background:${seat.color}`;
    fragment.appendChild(dot);
    return dot;
  });
  stage.insertBefore(fragment, seed);

  let story: Animation[] = []; // assembly, idle wave and exit: cancelled together
  let timers: number[] = [];
  let exiting = false;
  let paused = false;
  /** After the wipe: the seats sit in the centre until the cover is shown again. */
  let collapsed = false;
  /** The wave is due but the cover was off screen; `resume` starts it. */
  let wavePending = false;
  /** Created detached (no size yet, e.g. a restored story): assemble when first shown. */
  let pristine = !root.isConnected;

  const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const animate = (list: Animation[], el: Element, keyframes: Keyframe[], opts: KeyframeAnimationOptions) => {
    const animation = el.animate(keyframes, opts);
    list.push(animation);
    return animation;
  };

  function geometry() {
    const box = stage.getBoundingClientRect();
    return { width: box.width, height: box.height, cx: box.width / 2, cy: box.height * 0.55, left: box.left, top: box.top };
  }

  /** Seed pulse, seats fly out of the centre into their rows, then the title rises. */
  function assemble() {
    controller.onAssemble?.();
    const rand = random(630);
    const { width, height, cx, cy } = geometry();
    animate(story, seed, [
      { transform: 'scale(0)' }, { transform: 'scale(1.5)', offset: 0.25 }, { transform: 'scale(1)', offset: 0.42 },
      { transform: 'scale(1.6)', offset: 0.6 }, { transform: 'scale(1.1)', offset: 0.75 }, { transform: 'scale(2.4)', offset: 0.9 }, { transform: 'scale(0)' },
    ], { duration: 650, easing: 'ease-in-out', fill: 'forwards' });
    dots.forEach((dot, i) => {
      const seat = seats[i];
      const px = seat.x / 100 * width, py = seat.y / 100 * height;
      const angle = rand() * Math.PI * 2, distance = width * (0.15 + rand() * 0.45);
      const sx = cx + Math.cos(angle) * distance - px, sy = cy + Math.sin(angle) * distance * 0.7 - py;
      animate(story, dot, [
        { transform: `translate(${cx - px}px,${cy - py}px) scale(0)`, easing: 'cubic-bezier(.05,.9,.3,1)' },
        { transform: `translate(${sx}px,${sy}px) scale(1.3)`, offset: 0.34, easing: 'cubic-bezier(.65,0,.25,1)' },
        { transform: 'none' },
      ], { duration: 1300, delay: 500 + seat.t * 260 + seat.row * 14 + rand() * 40, fill: 'backwards' });
    });
    root.querySelectorAll<HTMLElement>('[data-in]').forEach(el => {
      animate(story, el, ENTRANCES[el.dataset.in!], { duration: 700, delay: Number(el.dataset.delay), easing: EASE_IN, fill: 'backwards' });
    });
    animate(story, root.querySelector('.cv-eagle')!, ENTRANCES.float, { duration: 700, delay: 1250, easing: EASE_IN, fill: 'backwards' });
    space.layers.forEach((layer, i) => animate(story, layer, [{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: i * 250, easing: 'ease-out', fill: 'backwards' }));
    later(wave, 2200 + 1500);
  }

  /** A slow light wave through the rows every ten seconds: one looping animation per seat, created once. */
  function wave() {
    if (paused) { wavePending = true; return; }
    wavePending = false;
    dots.forEach((dot, i) => {
      const seat = seats[i];
      animate(story, dot, [
        { transform: 'none' }, { transform: 'scale(1.25)', offset: 0.07 }, { transform: 'none', offset: 0.14 }, { transform: 'none' },
      ], { duration: 10_000, delay: seat.t * 1800 + seat.row * 40, iterations: Infinity, easing: 'ease-in-out' });
    });
  }

  // ─── Ambient layer: the shared space background, kept clear of stage and title ───
  function blockedArea(pad: number) {
    const b = bg.getBoundingClientRect(), s = stage.getBoundingClientRect();
    const title = root.querySelector('.cv-title')!.getBoundingClientRect();
    const ccx = s.left - b.left + s.width / 2, ccy = s.top - b.top + s.height * 0.96, radius = s.width * 0.52 + pad;
    const tl = title.left - b.left - 30, tr = title.right - b.left + 30, tt = title.top - b.top - 30, tb = title.bottom - b.top + 30;
    return (x: number, y: number) => Math.hypot(x - ccx, y - ccy) < radius || (x > tl && x < tr && y > tt && y < tb);
  }

  const space = createSpace(bg, blockedArea);
  const startAmbient = () => space.start();
  const stopAmbient = () => space.stop();

  function resetStory() {
    story.forEach(a => a.cancel());
    story = [];
    clearTimers();
  }

  /** Seats fall into the centre, the seed pops, a pink wipe covers the screen. */
  function exit(restart: boolean) {
    if (exiting) return;
    controller.onPress?.(restart);
    if (reducedMotion()) { controller.onStart?.(restart); return; }
    exiting = true;
    resetStory();
    const { width, height, cx, cy, left, top } = geometry();
    const rand = random(17);
    root.querySelectorAll<HTMLElement>('[data-in], .cv-eagle').forEach((el, i) => animate(story, el, [
      { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(40px) scale(.96)' },
    ], { duration: 380, delay: i * 30, easing: 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' }));
    dots.forEach((dot, i) => {
      const seat = seats[i];
      const dx = cx - seat.x / 100 * width, dy = cy - seat.y / 100 * height;
      animate(story, dot, [
        { transform: 'none' },
        { transform: `translate(${-dx * 0.12}px,${-dy * 0.12}px) scale(1.4)`, offset: 0.3, easing: 'cubic-bezier(.7,0,.25,1)' },
        { transform: `translate(${dx}px,${dy}px) scale(.8)` },
      ], { duration: 1000, delay: (9 - seat.row) * 30 + Math.abs(seat.t - 0.5) * 160 + rand() * 50, fill: 'forwards' });
    });
    later(() => animate(story, seed, [{ transform: 'scale(0)' }, { transform: 'scale(3)', offset: 0.6 }, { transform: 'scale(2.2)' }], { duration: 380, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'forwards' }), 1200);
    const rootBox = root.getBoundingClientRect();
    const x = left - rootBox.left + cx, y = top - rootBox.top + cy;
    const reach = Math.hypot(Math.max(x, rootBox.width - x), Math.max(y, rootBox.height - y)) + 20;
    const base = burst.offsetWidth / 2;
    later(() => animate(story, burst, [
      { transform: `translate(${x}px,${y}px) scale(${width * 0.03 / base})` },
      { transform: `translate(${x}px,${y}px) scale(${reach / base})` },
    ], { duration: 750, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'forwards' }), 1500);
    later(() => { exiting = false; collapsed = true; controller.onStart?.(restart); }, 2280);
  }

  const controller: CoverController = {
    root,
    onPress: null,
    onHover: null,
    onAssemble: null,
    onStart: null,
    get exiting() { return exiting; },
    setResumable(resumable) {
      startButton.textContent = resumable ? 'Fortsetzen' : 'Los geht’s';
      restartButton.hidden = !resumable;
    },
    setYear(value) { year.textContent = value ?? ''; year.hidden = !value; },
    replay() {
      exiting = false;
      collapsed = false;
      wavePending = false;
      resetStory();
      if (!reducedMotion()) assemble();
    },
    pause() {
      if (paused) return;
      paused = true;
      stopAmbient();
      story.forEach(a => a.pause());
    },
    resume() {
      const wasPaused = paused;
      paused = false;
      if (collapsed || pristine) {
        pristine = false;
        controller.replay();
      } else if (wasPaused) {
        story.forEach(a => a.play());
      }
      if (wavePending) wave();
      startAmbient();
    },
  };

  startButton.addEventListener('click', () => exit(false));
  restartButton.addEventListener('click', () => exit(true));
  for (const button of [startButton, restartButton]) {
    button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse' && !exiting) controller.onHover?.(); });
  }
  controller.setYear(options.year);
  if (!pristine) {
    if (!reducedMotion()) assemble();
    startAmbient();
  }
  return controller;
}
