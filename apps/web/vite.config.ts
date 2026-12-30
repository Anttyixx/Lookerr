import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:5056' } },
  // Keep fonts and images as files, which the content security policy allows.
  build: { assetsInlineLimit: 0 },
});
