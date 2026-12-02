
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],

  base: '/static/merchandise/',

  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: '../../static/merchandise',
    emptyOutDir: true,
    manifest: 'manifest.json',

    rollupOptions: {
      input: resolve(import.meta.dirname, 'index.html'),

      output: {
        entryFileNames: 'assets/merchandise.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: (assetInfo) =>
          assetInfo.name?.endsWith('.css')
            ? 'assets/index.css'
            : 'assets/[name][extname]',
      },
    },
  },
})
