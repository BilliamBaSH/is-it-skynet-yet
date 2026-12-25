// Lint (npm run lint) catches mistakes such as undefined names and unused code. Formatting is Prettier's job.
import js from '@eslint/js';
import globals from 'globals';

export default [
  // The panel kit is left alone because the saved plans hold its files' fingerprints.
  { ignores: ['model-panel/', '**/node_modules/', 'math/out/', 'site/public/live.js', 'site/test/.*'] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'one-var': ['error', 'never'],
      'prefer-const': ['error', { destructuring: 'all' }],
    },
  },
  {
    files: ['site/public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Pasted after shared.js in the one-file preview, which is where $ comes from.
    files: ['site/preview-only.js'],
    languageOptions: { globals: { ...globals.browser, $: 'readonly' } },
  },
  {
    files: ['site/refresh/worker.js'],
    languageOptions: { globals: globals.serviceworker },
  },
];
