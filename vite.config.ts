import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
export default defineConfig({
  base: './',
  define: {
    __BOUW__: JSON.stringify(new Date().toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })),
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
