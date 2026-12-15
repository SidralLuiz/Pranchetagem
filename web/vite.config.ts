import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: {
    proxy: {
      '/api/ocr': 'http://127.0.0.1:8000',
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Pranchetagem',
        short_name: 'Pranchetagem',
        description: 'Placar e eventos de jogo, mesmo sem internet.',
        start_url: '/app',
        theme_color: '#173f35',
        background_color: '#f5f4ed',
        display: 'standalone',
        orientation: 'any',
        icons: [{
          src: '/icon.svg',
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any maskable',
        }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})