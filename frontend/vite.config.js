import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import svgr from "vite-plugin-svgr"

const proxy = {
    // Прокси для всех запросов на /api
    '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
    },
    // Загруженные фото отзывов и статика backend
    '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
    },
    // WebSocket прокси (на случай socket.io)
    '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true,
    }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    svgr()
  ],

  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.{test,spec}.{js,jsx}'],
    restoreMocks: true,
  },

  server: {
        port: 5173,
        proxy
    },

  // Preview-сервер для мобильного приложения: слушает сеть и проксирует /uploads на backend
  preview: {
        port: 5173,
        host: true,
        allowedHosts: true,
        proxy
    }
})
