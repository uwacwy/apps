export default {
  '*.{json,jsonc,md,css,scss,yml,yaml}': 'prettier --write',
  '*.{ts,js,mjs,cjs,html}': ['eslint --fix', 'prettier --write'],
};
