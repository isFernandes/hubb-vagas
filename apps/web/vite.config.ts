/// <reference types="vitest" />
import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { observeSourceMaps } from '@nestjs/observe-browser/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    ...(process.env.OBSERVE_UPLOAD_TOKEN
      ? [
          observeSourceMaps({
            release: process.env.VITE_APP_RELEASE || 'local',
            failOnError: false,
          }),
        ]
      : []),
  ],
  build: {
    sourcemap: 'hidden',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: './src/setupTests.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.spec.{ts,tsx}',
        'src/**/*.test.{ts,tsx}',
        'src/setupTests.ts',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
    },
  },
});
