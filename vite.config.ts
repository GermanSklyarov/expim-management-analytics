import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { apiPort } from './packages/api-port'

export default defineConfig({
  root: 'apps/web',
  plugins: [tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + apiPort },
  },
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom/client'],
          charts: ['recharts'],
        },
      },
    },
  },
})
