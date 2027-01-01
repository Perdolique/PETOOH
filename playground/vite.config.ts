import { cloudflare } from '@cloudflare/vite-plugin'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  plugins: [vue(), command === 'build' && cloudflare()],
  server: { fs: { allow: ['..'] } },
}))
