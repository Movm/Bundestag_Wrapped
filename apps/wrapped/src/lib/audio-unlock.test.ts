import { afterEach, describe, expect, it, vi } from 'vitest';
import { onUserActivation } from './audio-unlock';

const fire = (type: string) => document.dispatchEvent(new Event(type));

describe('onUserActivation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('skips a press the browser does not count as an activation (a finger starting a scroll)', () => {
    const listener = vi.fn();
    const stop = onUserActivation(listener);
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false, isActive: false } });
    fire('pointerdown');
    expect(listener).not.toHaveBeenCalled();

    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true, isActive: true } });
    fire('touchend');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('listens to the events a tap activates on: pointerup, touchend and click', () => {
    const listener = vi.fn();
    const stop = onUserActivation(listener);
    for (const type of ['pointerup', 'touchend', 'click']) fire(type);
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
  });
});
