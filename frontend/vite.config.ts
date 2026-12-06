import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: '../gateway/dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    port: 5173,
    proxy: {
      '/login': 'http://localhost:8080',
      '/auth_test': 'http://localhost:8080',
      '/admin': 'http://localhost:8080',
      '/api': 'http://localhost:8080',
      '/koval': 'http://localhost:8080',
      '/fam': 'http://localhost:8080',
      '/overpay': 'http://localhost:8080',
    },
  },
});