import { slideRole, surfaceForSlide, type Surface } from '@/design-system/surfaces';

/**
 * A cut that deserves a colour flood: the story starts, or a new chapter, the share
 * slide or the finale begins on a different colour field. Moves inside a chapter never do.
 */
export function isChapterCut(fromId: string, toId: string): boolean {
  if (surfaceForSlide(fromId) === surfaceForSlide(toId)) return false;
  const from = slideRole(fromId);
  const to = slideRole(toId);
  return from === 'cover' || to === 'section' || to === 'share' || to === 'finale';
}

/**
 * The colours a chapter cut floods between, or null for none. The flood starts in the colour
 * on screen: the leaving slide's field, or `onScreen` when the slide already covered itself on
 * the way out (the cover's wipe). Starting in any other colour flashes that colour full screen.
 */
export function chapterFlood(fromId: string, toId: string, onScreen?: Surface): { from: Surface; to: Surface } | null {
  if (!isChapterCut(fromId, toId)) return null;
  const from = onScreen ?? surfaceForSlide(fromId);
  const to = surfaceForSlide(toId);
  return from === to ? null : { from, to };
}

/** Consume one wheel gesture, including its momentum tail. Reversal interrupts. */
export class WheelGesture {
  private time = -Infinity;
  private direction = 0;
  private total = 0;
  private consumed = false;

  push(delta: number, time: number): number {
    if (!delta) return 0;
    const direction = Math.sign(delta);
    if (time - this.time > 180 || direction !== this.direction) {
      this.total = 0;
      this.consumed = false;
    }
    this.time = time;
    this.direction = direction;
    this.total += delta;
    if (this.consumed || Math.abs(this.total) < 50) return 0;
    this.consumed = true;
    return direction;
  }
}

/** Forward navigation cannot cross an unanswered quiz; backward navigation can. */
export function boundedTarget(from: number, requested: number, blocked: boolean[]): number {
  const target = Math.max(0, Math.min(requested, blocked.length - 1));
  for (let i = from; i < target; i++) if (blocked[i]) return i;
  return target;
}

/**
 * Index of the slide a `#<slideId>` URL hash names, or -1 (empty, unknown, malformed).
 * Unknown ids are ignored so the story simply starts normally.
 */
export function slideIndexFromHash(hash: string, ids: readonly string[]): number {
  let id: string;
  try { id = decodeURIComponent(hash.replace(/^#/, '')); } catch { return -1; }
  return id ? ids.indexOf(id) : -1;
}

/**
 * Where a deep link lands. Development ignores the quiz and intro gates so any slide is
 * reachable; production keeps them: a link past an unanswered quiz stops at that quiz.
 */
export function hashJumpTarget(from: number, requested: number, blocked: boolean[], ungated: boolean): number {
  return ungated ? requested : boundedTarget(from, requested, blocked);
}
