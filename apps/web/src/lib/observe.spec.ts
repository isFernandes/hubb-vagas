import { describe, it, expect } from 'vitest';
import { initBrowserObserve, observe } from './observe';

describe('Browser Observe integration', () => {
  it('does not throw when called in test mode without public key', () => {
    expect(() => initBrowserObserve()).not.toThrow();
    expect(observe.currentTraceId()).toBeUndefined();
  });
});
