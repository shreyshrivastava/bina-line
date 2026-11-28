import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The browser calls /ollama on our own server, which forwards to the Ollama container (no CORS, no keys).
const OLLAMA_URL = process.env.OLLAMA_URL
const TTS_URL = process.env.TTS_URL // Kokoro voice service; without it the browser voice is used
const proxy = {
  ...(OLLAMA_URL && { '/ollama': { target: OLLAMA_URL, changeOrigin: true, rewrite: (p) => p.replace(/^\/ollama/, '') } }),
  ...(TTS_URL && { '/tts': { target: TTS_URL, changeOrigin: true }, '/stt': { target: TTS_URL, changeOrigin: true } }), // voice service also proxies Wispr Flow
}

export default defineConfig({
  plugins: [react()],
  define: {
    __OLLAMA__: JSON.stringify(!!OLLAMA_URL),
    __OLLAMA_MODEL__: JSON.stringify(process.env.OLLAMA_MODEL || 'qwen2.5:1.5b'),
    __TTS__: JSON.stringify(!!TTS_URL),
  },
  server: { proxy },
  preview: { proxy },
})
