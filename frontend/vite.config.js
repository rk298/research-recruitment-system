import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_DEV_PROXY_TARGET;

  // Optional development proxy: the browser talks to Vite on one origin and Vite forwards
  // /api (and the Django admin sign-in pages) to Django, so no CORS setup is needed.
  // changeOrigin stays false so Django's CSRF origin check sees the same host as the browser.
  const proxy = target ? {
    '/api': {target, changeOrigin: false},
    '/admin': {target, changeOrigin: false},
    '/static': {target, changeOrigin: false}
  } : undefined;

  return {
    plugins: [react()],
    server: {proxy},
    test: {
      environment: 'jsdom',
      environmentOptions: {
        jsdom: {url: 'http://localhost/'}
      },
      globals: true,
      setupFiles: './src/test/setup.js',
      restoreMocks: true,
      // Form tests type into many fields; jsdom typing can exceed the 5s default on slower machines.
      testTimeout: 15000
    }
  };
});
