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

const PARENT_IMPORTS = { group: ['../*'], message: "Import with the '@/' alias instead of climbing out with '../'." }
const UI_IMPORTS = { group: ['@/components/*', '@/hooks/*'], message: 'Code under lib sits below the UI.' }
const FRAMEWORK_IMPORTS = {
  group: ['react', 'react-dom', 'next', 'next/*'],
  message: 'Domain code has no React or framework import.',
}
const DOMAIN_IMPORTS = {
  group: ['@/lib/adapters/*', '@/lib/ai/*', '@/lib/data/*'],
  message: 'Reach domain code through the service in src/lib/core/bridgeService.ts.',
}
const SERVER_IMPORTS = {
  group: ['@/lib/http/*', '@/lib/core/analysisPipeline', '@/lib/core/bridgeService', '@/lib/core/adapterRegistry'],
  message: 'Server code stays out of client code.',
}
const CALLER_IMPORTS = {
  group: ['@/lib/core/analysisPipeline', '@/lib/core/bridgeService', '@/lib/core/adapterRegistry'],
  message: 'An adapter never imports the code that calls it.',
}
const BROWSER_AND_NETWORK_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'FileReader',
]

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
    rules: { 'no-restricted-imports': ['error', { patterns: [PARENT_IMPORTS] }] },
  },
  {
    // Layer rules. Each block restates the ../ ban because a later block replaces an earlier one's options.
    // Everything under lib is below the UI: it never imports a component or a hook.
    files: ['src/lib/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [PARENT_IMPORTS, UI_IMPORTS] }] },
  },
  {
    // Domain code: no React, no framework, no DOM, no direct network (providers are injected), and adapters never
    // reach back into the pipeline, the service or the registry that call them.
    files: ['src/lib/core/**', 'src/lib/adapters/**', 'src/lib/data/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [PARENT_IMPORTS, UI_IMPORTS, FRAMEWORK_IMPORTS] }],
      'no-restricted-globals': ['error', ...BROWSER_AND_NETWORK_GLOBALS],
    },
  },
  {
    files: ['src/lib/adapters/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [PARENT_IMPORTS, UI_IMPORTS, FRAMEWORK_IMPORTS, CALLER_IMPORTS] }],
    },
  },
  {
    // Routes parse, call one service and shape the response: no adapters, model access, data tables or UI.
    files: ['src/app/api/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [PARENT_IMPORTS, UI_IMPORTS, DOMAIN_IMPORTS] }] },
  },
  {
    // Components present: state lives in hooks, the network is reached through hooks, server code stays out.
    files: ['src/components/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', importNames: ['useState', 'useReducer'], message: 'State lives in a hook (src/hooks).' },
          ],
          patterns: [PARENT_IMPORTS, DOMAIN_IMPORTS, SERVER_IMPORTS],
        },
      ],
      'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest'],
    },
  },
  {
    // Hooks hold client state: no components and no server code.
    files: ['src/hooks/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            PARENT_IMPORTS,
            { group: ['@/components/*'], message: 'Hooks do not import components.' },
            DOMAIN_IMPORTS,
            SERVER_IMPORTS,
          ],
        },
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
