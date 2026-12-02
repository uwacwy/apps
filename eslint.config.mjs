import eslint from '@eslint/js';
import angular from 'angular-eslint';
import perfectionist from 'eslint-plugin-perfectionist';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Non-typed (fast) config: safe to run in the editor on every save.
export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/.angular/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },
  {
    extends: [eslint.configs.recommended],
    files: ['**/*.{js,mjs,cjs}'],
    // JavaScript files here are Node tooling (configs and scripts).
    languageOptions: { globals: globals.node },
  },
  {
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    files: ['**/*.ts'],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { prefix: 'app', style: 'kebab-case', type: 'element' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { prefix: 'app', style: 'camelCase', type: 'attribute' },
      ],
    },
  },
  {
    extends: [
      angular.configs.templateRecommended,
      angular.configs.templateAccessibility,
    ],
    files: ['**/*.html'],
  },
  {
    files: [
      'tools/urls/client/**/*.ts',
      'tools/urls/shared/**/*.ts',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        'process',
        'Buffer',
        '__dirname',
        '__filename',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@urls/server',
            '@urls/server-shared',
            '@urls/redirect-server',
            '@tools/*',
            'node:*',
          ],
        },
      ],
    },
  },
  perfectionist.configs['recommended-natural'],
  // Must be last so formatting is owned by Prettier.
  prettierRecommended,
  {
    rules: {
      curly: 'error',
    },
  },
);
