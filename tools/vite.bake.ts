import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({ resolve: { alias: { phaser: fileURLToPath(new URL('./phaser-stub.ts', import.meta.url)) } } });
