import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['tests/src/index.ts'],
  outDir: './tests/dist',
  format: ['esm', 'iife'],
  platform: 'neutral',
  target: 'es2020',
  dts: false,
  deps: { alwaysBundle: ['eventti'] },
});
