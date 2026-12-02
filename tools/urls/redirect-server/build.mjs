import { build } from 'esbuild';

await build({
  bundle: true,
  entryPoints: ['tools/urls/redirect-server/main.ts'],
  format: 'esm',
  outfile: 'dist/urls-redirect/main.mjs',
  packages: 'external',
  platform: 'node',
  target: 'node24',
  tsconfig: 'tsconfig.json',
});
