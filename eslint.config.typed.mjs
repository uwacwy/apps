import prettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig } from 'eslint/config';
import process from 'node:process';
import tseslint from 'typescript-eslint';

import base from './eslint.config.mjs';

// Type-aware rules. Slow: run via `npm run lint:typed`, not in the editor.
export default defineConfig(
  ...base,
  {
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: process.cwd(),
      },
    },
    rules: {
      // Angular components/services are decorated classes.
      '@typescript-eslint/no-extraneous-class': [
        'error',
        { allowWithDecorator: true },
      ],
    },
  },
  prettierRecommended,
);
