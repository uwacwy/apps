import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Node-side tests (API, shared modules). Angular component specs
// (`*.spec.ts`) run separately through `ng test`.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@urls\/(client|server|shared|server-shared|redirect-server)$/,
        replacement: fileURLToPath(
          new URL(
            '../../tools/urls/$1/index.ts',
            import.meta.url,
          ),
        ),
      },
      {
        find: /^@uwacwy\/ui\/(.*)$/,
        replacement: fileURLToPath(
          new URL('../../projects/ui/src/$1', import.meta.url),
        ),
      },
      {
        find: /^@tools\/shared\/(.*)$/,
        replacement: fileURLToPath(
          new URL('./src/shared/$1', import.meta.url),
        ),
      },
    ],
  },
  test: {
    environment: 'node',
    include: [
      'src/**/*.test.ts',
      '../../tools/urls/**/*.test.ts',
    ],
    root: fileURLToPath(new URL('.', import.meta.url)),
  },
});
