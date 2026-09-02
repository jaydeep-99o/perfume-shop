import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // In development the SPA is served by Vite on :5173 and the API by the
    // Express server on :3000 (`npm run dev:server`). This proxy makes the pair
    // look like the single origin they are in production, so relative
    // `fetch('/api/...')` calls work identically in both.
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Three.js and its React bindings are the bulk of the bundle and change
        // far less often than our own code — splitting them out means a UI
        // tweak doesn't invalidate a ~1 MB chunk in everyone's browser cache.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/](?:three|@react-three|postprocessing)/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
})
