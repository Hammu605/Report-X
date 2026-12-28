import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function copySqlWasmAndSwapEntryPlugin(): Plugin {
  return {
    name: 'reportx-web-app-plugin',
    transformIndexHtml(html) {
      return html.replace('/src/main.tsx', '/src/main.web.tsx');
    },
    closeBundle() {
      const src = path.resolve(__dirname, 'node_modules/sql.js/dist/sql-wasm.wasm');
      const outDir = path.resolve(__dirname, 'firebase-hosting/app');
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(src, path.join(outDir, 'sql-wasm.wasm'));
    },
  };
}

/**
 * Dedicated browser build producing the full Report-X Web App at `/app/`
 * inside `firebase-hosting/app/` without touching the Electron desktop build.
 */
export default defineConfig({
  plugins: [react(), copySqlWasmAndSwapEntryPlugin()],
  base: '/app/',
  resolve: {
    alias: {
      'node:crypto': path.resolve(__dirname, 'src/lib/browserNodeCrypto.ts'),
      crypto: path.resolve(__dirname, 'src/lib/browserNodeCrypto.ts'),
    },
  },
  optimizeDeps: {
    include: ['sql.js'],
  },
  build: {
    outDir: 'firebase-hosting/app',
    emptyOutDir: true,
    commonjsOptions: {
      include: [/sql\.js/, /node_modules/],
    },
  },
});
