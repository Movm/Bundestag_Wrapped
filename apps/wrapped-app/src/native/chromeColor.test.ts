import { INITIAL_CHROME, parseChrome } from './chromeColor';

describe('parseChrome', () => {
  it('accepts a hex colour with an icon style', () => {
    expect(parseChrome({ type: 'chrome', color: '#FF4fa0', icons: 'dark' })).toEqual({ color: '#FF4fa0', icons: 'dark' });
  });
  it('drops anything else', () => {
    for (const color of ['pink', '#fff', 'url(x)', '#ff4fa0ff', '']) {
      expect(parseChrome({ type: 'chrome', color, icons: 'light' })).toBeNull();
    }
    expect(parseChrome({ type: 'chrome', color: '#ff4fa0', icons: 'sepia' as never })).toBeNull();
  });
  it('starts on ink with light icons', () => {
    expect(INITIAL_CHROME).toEqual({ color: '#0e0a14', icons: 'light' });
  });
});
