import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 后端 FastAPI 默认 8000，开发期通过代理转发避免跨域
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
})
