import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// In produzione `base` deve valere ESATTAMENTE '/<nome-del-repo-github>/',
// altrimenti gli asset rispondono 404 una volta pubblicati su GitHub Pages.
const NOME_DEL_REPO = 'family-dragons'

export default defineConfig({
  plugins: [vue()],
  base: process.env.NODE_ENV === 'production' ? `/${NOME_DEL_REPO}/` : '/',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }
})
