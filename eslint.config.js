// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', 'modules/*/android/build/*'],
  },
  {
    rules: {
      // `export const X = {...} as const; export type X = ...` replaces TypeScript enums;
      // the compiler already rejects real redeclarations.
      '@typescript-eslint/no-redeclare': 'off',
    },
  },
]);
