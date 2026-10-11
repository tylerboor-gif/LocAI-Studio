import { build } from 'vite';
import react from '@vitejs/plugin-react';
await build({ configFile: false, plugins: [react()], publicDir: false,
 build: { outDir: '.fixture-dist', rollupOptions: { input: 'tests/fixtures/v648-layout.html' } } });
