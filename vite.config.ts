import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

// `cloudflare()` runs the Worker, the Durable Objects and the static assets
// together behind the Vite dev server, so `npm run dev` needs no second process.
export default defineConfig({
  plugins: [react(), cloudflare()],
})
