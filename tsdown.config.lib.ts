import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  platform: 'neutral',
  target: 'es2020',
  minify: true,
  dts: true,
  // The public frame providers expose browser and WebXR types even when
  // a consumer limits the libraries or ambient types in its tsconfig.
  banner: { dts: '/// <reference lib="dom" />\n/// <reference types="webxr" />' },
});
