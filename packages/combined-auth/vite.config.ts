import { resolve } from 'node:path';

import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        'sign-up': resolve(__dirname, 'sign-up.html'),
        verify: resolve(__dirname, 'verify.html'),
        'verify-register': resolve(__dirname, 'verify-register.html'),
        'verify-sign-in': resolve(__dirname, 'verify-sign-in.html'),
        'verify-sign-up': resolve(__dirname, 'verify-sign-up.html'),
        'complete-profile': resolve(__dirname, 'complete-profile.html'),
        'forgot-password': resolve(__dirname, 'forgot-password.html'),
      },
    },
  },
});
