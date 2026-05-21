import { defineConfig } from 'vite';
import replace from '@rollup/plugin-replace';

export default defineConfig({
  base: './',
  plugins: [
    replace({
      'typeof CANVAS_RENDERER': JSON.stringify(true),
      'typeof WEBGL_RENDERER': JSON.stringify(true),
      preventAssignment: true,
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
