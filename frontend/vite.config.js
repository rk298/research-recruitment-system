import react from '@vitejs/plugin-react';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_DEV_PROXY_TARGET;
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
      environmentOptions: {jsdom: {url: 'http://localhost/'}},
      globals: true,
      setupFiles: './src/test/setup.js',
      restoreMocks: true,
      testTimeout: 15000
    }
  };
});
