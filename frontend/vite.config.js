import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where the Vite dev server forwards /api requests (the backend on this machine).
  const backendTarget = env.VITE_BACKEND_URL || 'http://localhost:5050';

  const proxy = {
    '/api': { target: backendTarget, changeOrigin: true },
  };

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      proxy,
    },
  };
});
