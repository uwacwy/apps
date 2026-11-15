/** @type {import('prettier').Config} */
export default {
  overrides: [
    {
      files: '*.html',
      options: { parser: 'angular' },
    },
  ],
  printWidth: 65,
  singleQuote: true,
};
