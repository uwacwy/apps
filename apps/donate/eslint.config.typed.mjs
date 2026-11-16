// @ts-check
import { defineConfig } from 'eslint/config';

import typedRootConfig from '../../eslint.config.typed.mjs';
import appConfig from './eslint.config.mjs';

// Type-aware rules (slow): `npm run lint:typed`.
export default defineConfig([
  ...typedRootConfig,
  ...appConfig.slice(-2),
]);
