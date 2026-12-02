import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Node-side tests (API, data dir, shared schemas). Angular component specs
// (`*.spec.ts`) run separately through `ng test`.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@uwacwy\/ui\/(.*)$/,
        replacement: fileURLToPath(
          new URL('../../projects/ui/src/$1', import.meta.url),
        ),
      },
      {
        find: /^@donate\/shared\/(.*)$/,
        replacement: fileURLToPath(
          new URL('./src/shared/$1', import.meta.url),
        ),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    root: fileURLToPath(new URL('.', import.meta.url)),
  },
});
