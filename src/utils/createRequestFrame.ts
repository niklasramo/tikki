import type { RequestFrame } from '../AutoTicker.js';

export function createRequestFrame(fallbackFPS = 60): RequestFrame {
  if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function') {
    return (callback) => {
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    };
  } else {
    const frameTime = 1000 / fallbackFPS;
    const now = typeof performance === 'undefined' ? () => Date.now() : () => performance.now();
    return (callback) => {
      const id = setTimeout(() => callback(now()), frameTime);
      return () => clearTimeout(id);
    };
  }
}
