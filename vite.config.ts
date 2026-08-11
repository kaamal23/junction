import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath, URL } from 'node:url';

// Tauri expects a fixed port and no obfuscated output it can't map.
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) }
  },
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Keep adapters out of the initial chunk. Base install stays small.
        manualChunks(id) {
          if (id.includes('/src/lib/adapters/')) return 'adapters';
          if (id.includes('/src/lib/plugins/')) return 'plugins';
          return undefined;
        }
      }
    }
  },
  test: { environment: 'node', include: ['src/tests/**/*.test.ts'] },
  css: {
    devSourcemap: true
  }
});
