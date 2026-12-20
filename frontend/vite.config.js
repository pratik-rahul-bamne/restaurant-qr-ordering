import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = process.env.VITE_API_URL || 'http://127.0.0.1:4000';
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API, changeOrigin: true },
      '/socket.io': {
        target: API,
        ws: true,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('error', (err) => {
            if (err && ['ECONNRESET', 'ECONNABORTED', 'EPIPE'].includes(err.code)) return;
            console.error('[ws proxy error]', err);
          });
          proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
            socket.on('error', (err) => {
              if (err && ['ECONNRESET', 'ECONNABORTED', 'EPIPE'].includes(err.code)) return;
              console.error('[ws socket error]', err);
            });
          });
        },
      },
    },
  },
});
