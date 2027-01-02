import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: ['index.html', 'guide/index.html', 'privacy/index.html'],
      output: {
        manualChunks(id) {
          if (id.includes('/planetEpochs.bin')) return 'epochs';
          if (id.endsWith('/beltCatalog.json') || id.endsWith('/moonData.ts')) return 'catalog-data';
          if (id.includes('/three/build/three.core')) return 'three-core';
          if (id.includes('/three/')) return 'three-renderer';
          if (id.includes('/node_modules/')) return 'ui';
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
