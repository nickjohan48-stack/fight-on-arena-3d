import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Two pages: the arena fighter (index.html) and the open-world adventure (world.html).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        world: resolve(import.meta.dirname, 'world.html')
      }
    }
  }
});
