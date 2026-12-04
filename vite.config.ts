import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In development the API server runs on :8787 (npm run server).
  server: { proxy: { '/api': 'http://localhost:8787', '/mock': 'http://localhost:8787' } },
  build: { target: 'es2022' }, // allows top-level await in main.tsx
})
