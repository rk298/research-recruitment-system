import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The React app is built straight into Django's static folder, with fixed file
// names, so the Django templates can load it with {% static %}.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../core/static/core/frontend',
    emptyOutDir: true,
    rollupOptions: {
      input: 'src/main.jsx',
      output: {
        entryFileNames: 'app.js',
        chunkFileNames: 'app-[name].js',
        assetFileNames: 'app.[ext]',
      },
    },
  },
});
