import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import simpleImportSort from 'eslint-plugin-simple-import-sort'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'

/** The limits every source file is held to. Test files may use longer functions for their describe blocks. */
const LIMITS = {
  functionLines: 25,
  testFunctionLines: 60,
  complexity: 10,
  fileLines: 300,
  lineLength: 120,
  depth: 3,
  params: 4,
}

export default tseslint.config(
  {
    ignores: ['.next/**', 'node_modules/**', 'coverage/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  sonarjs.configs.recommended,
  {
    plugins: { 'react-hooks': reactHooks, 'simple-import-sort': simpleImportSort },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': 'error',
      // Types come from Zod parsing and narrowing, never from assertions; `as const` stays allowed.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      'max-lines-per-function': ['error', { max: LIMITS.functionLines, skipBlankLines: true, skipComments: true }],
      complexity: ['error', LIMITS.complexity],
      'sonarjs/cognitive-complexity': ['error', LIMITS.complexity],
      'max-depth': ['error', LIMITS.depth],
      'max-params': ['error', LIMITS.params],
      'max-lines': ['error', { max: LIMITS.fileLines, skipBlankLines: true, skipComments: true }],
      'max-len': ['error', { code: LIMITS.lineLength }],
      'no-magic-numbers': ['error', { ignore: [-1, 0, 1, 2], ignoreArrayIndexes: true, ignoreDefaultValues: true }],
      'no-nested-ternary': 'error',
      'no-unreachable': 'error',
      'no-empty': 'error',
      'no-useless-return': 'error',
      'no-useless-catch': 'error',
      'no-constant-condition': 'error',
      'no-self-compare': 'error',
      'no-unsafe-finally': 'error',
      'no-console': 'error',
      'no-duplicate-imports': 'error',
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      eqeqeq: 'error',
    },
  },
  {
    // Inside src, imports from another folder use the @/ alias, never ../ (./ for a file's own folder is fine).
    files: ['src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['../*'], message: "Import with the '@/' alias instead of climbing out with '../'." }] },
      ],
    },
  },
  {
    // The data module is where the numbers live: every table there is named, typed and sourced.
    files: ['src/lib/data/**'],
    rules: { 'no-magic-numbers': 'off' },
  },
  {
    // Unit-test fixtures state literal inputs and expected values on purpose.
    files: ['tests/**'],
    rules: { 'no-magic-numbers': 'off' },
  },
  {
    // Command-line scripts report to the terminal by design.
    files: ['tools/**'],
    rules: { 'no-console': 'off' },
  },
  {
    // describe() callbacks group related cases, so test files allow longer functions, but not unlimited ones.
    files: ['tests/**', 'e2e/**'],
    rules: {
      'max-lines-per-function': ['error', { max: LIMITS.testFunctionLines, skipBlankLines: true, skipComments: true }],
    },
  },
)
