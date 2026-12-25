import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Every extension lint reads, so that a file's extension cannot step around a boundary.
const lintedFiles = '**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}';
// ADR-0007, ADR-0050, ADR-0064: only the entry files, one on Node and one for each of the
// two Workers, and the room each imports, may use what exists on just one runtime.
const apiWorkersFiles = [
  'apps/api/src/workers.ts',
  'apps/api/src/workers-front.ts',
  'apps/api/src/workers-room.ts',
];
const apiEntryFiles = [
  'apps/api/src/node.ts',
  'apps/api/src/node-room.ts',
  ...apiWorkersFiles,
];
const onlyInEntryFiles =
  'Only apps/api/src/node.ts and workers.ts, workers-front.ts, and the room each imports, may use what exists on just one runtime (ADR-0007, ADR-0050, ADR-0064).';
// Both runtimes have these. Listed rather than excluded, so that a new global gets asked
// this question, like a new library below.
const portableGlobals = new Set([
  'AbortController',
  'AbortSignal',
  'atob',
  'Blob',
  'btoa',
  'clearInterval',
  'clearTimeout',
  'console',
  'crypto',
  'CryptoKey',
  'DOMException',
  'Event',
  'EventTarget',
  'fetch',
  'File',
  'FormData',
  'Headers',
  'performance',
  'queueMicrotask',
  'ReadableStream',
  'Request',
  'Response',
  'setInterval',
  'setTimeout',
  'structuredClone',
  'SubtleCrypto',
  'TextDecoder',
  'TextEncoder',
  'TransformStream',
  'URL',
  'URLSearchParams',
  'WritableStream',
]);
const runtimeGlobals = new Set([
  ...Object.keys(globals.node),
  ...Object.keys(globals.serviceworker),
  // On Workers, but not in the globals package.
  'Body',
  'Cloudflare',
  'FixedLengthStream',
  'HTMLRewriter',
  'IdentityTransformStream',
  'ScheduledEvent',
  'TailEvent',
  'TraceEvent',
  'WebSocketPair',
  'WebSocketRequestResponsePair',
  // Reaches all of them without naming one.
  'globalThis',
]);
// ADR-0003, ADR-0007: the API imports request and response types, never bookkeeping rules.
const domainImports = {
  regex: '^@shared-expense/domain(?!/api$)|packages/domain',
  message:
    'apps/api imports only @shared-expense/domain/api, never bookkeeping rules (ADR-0003, ADR-0007).',
};
// In a selector, a regex ends at the first bare slash.
const domainSelector = domainImports.regex.replaceAll('/', '\\/');
// What no-restricted-imports does not read.
const domainSyntax = [
  `ImportExpression[source.value=/${domainSelector}/]`,
  `TSImportType[argument.literal.value=/${domainSelector}/]`,
  `CallExpression[callee.name='require'][arguments.0.value=/${domainSelector}/]`,
].map((selector) => ({ selector, message: domainImports.message }));
// ADR-0019: a deploy runs the migrations before it uploads the Worker. The whole module,
// whatever it exports under whatever name; a type runs nothing.
const migrateImports = {
  regex: '(^|/)migrate(\\.[cm]?[jt]s)?$',
  allowTypeImports: true,
  message:
    'A deploy runs the migrations, through apps/api/src/node.ts; no request does (ADR-0019).',
};
const migrateSelector = migrateImports.regex.replaceAll('/', '\\/');
const domainApiStandsAlone =
  'The API imports this directory, so it stands alone and brings no bookkeeping rules with it (ADR-0003, ADR-0007).';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '.pnpm-store/**',
      '**/.expo/**',
      '**/dist/**',
      '**/coverage/**',
      'reports/**',
      '**/.wrangler/**',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx,js,jsx}'],
    languageOptions: { globals: { ...globals.browser, __DEV__: 'readonly' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: [`apps/api/${lintedFiles}`],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        { patterns: [domainImports] },
      ],
      'no-restricted-syntax': ['error', ...domainSyntax],
    },
  },
  {
    files: [`apps/api/src/${lintedFiles}`],
    ignores: apiEntryFiles,
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            domainImports,
            migrateImports,
            {
              // Listed rather than excluded, so that a new library gets asked this question.
              regex:
                '^(?!\\.{1,2}(/|$)|hono(/|$)|postgres$|@shared-expense/domain/api$)',
              message: `${onlyInEntryFiles} A library must run on both; if this one does, add it to this list in eslint.config.mjs.`,
            },
            {
              regex:
                '^hono/(aws-lambda|bun|cloudflare-pages|cloudflare-workers|deno|lambda-edge|netlify|service-worker|vercel)(/|$)',
              message: onlyInEntryFiles,
            },
            {
              regex:
                '(^|/)(node|workers)(-room|-front|-between)?(\\.[cm]?[jt]s)?$',
              message: `Entry files import the rest of the API, not the other way round. ${onlyInEntryFiles}`,
            },
            {
              regex: '^\\.{1,2}/(.*/)?(apps|mobile|packages|tests)(/|$)',
              message:
                'Relative imports in apps/api/src stay inside it: tests, the phone app, and packages are not part of what the entry files run (ADR-0007).',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...[...runtimeGlobals]
          .filter((name) => !portableGlobals.has(name))
          .map((name) => ({
            name,
            message: `${onlyInEntryFiles} If both runtimes have this one, add it to the list in eslint.config.mjs.`,
          })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MetaProperty[meta.name='import']",
          message: onlyInEntryFiles,
        },
        ...['ImportExpression', 'TSImportType'].map((selector) => ({
          selector,
          message: `Import statically, so lint can read it. ${onlyInEntryFiles}`,
        })),
      ],
    },
  },
  {
    files: apiWorkersFiles,
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        { patterns: [domainImports, migrateImports] },
      ],
      // An entry file may import dynamically, so its dynamic imports are read here.
      'no-restricted-syntax': [
        'error',
        ...domainSyntax,
        ...[
          `ImportExpression[source.value=/${migrateSelector}/]`,
          `CallExpression[callee.name='require'][arguments.0.value=/${migrateSelector}/]`,
        ].map((selector) => ({ selector, message: migrateImports.message })),
      ],
    },
  },
  {
    files: [`packages/domain/src/api/${lintedFiles}`],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\./)|(^|/)\\.\\.(/|$)',
              message: domainApiStandsAlone,
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...[
          'ImportExpression',
          'TSImportType',
          "CallExpression[callee.name='require']",
        ].map((selector) => ({ selector, message: domainApiStandsAlone })),
      ],
    },
  },
  {
    // ADR-0054: a screen takes its colors from the theme; on iOS the theme uses the system's.
    // ADR-0057: and its font sizes and corner radii from ui/sizes.ts.
    files: [
      'apps/mobile/src/**/*.{ts,tsx,js,jsx}',
      'apps/mobile/app/**/*.{ts,tsx,js,jsx}',
    ],
    ignores: [
      'apps/mobile/src/ui/theme.ts',
      'apps/mobile/src/ui/theme.ios.ts',
      // The category palette: colors the user picks, not the app's own (ADR-0054).
      'apps/mobile/src/ui/category-dot-images.ts',
      '**/*.{test,spec}.{ts,tsx,js,jsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Literal[value=/^\\s*(#[0-9a-fA-F]{3,8}\\s*$|(rgb|hsl)a?\\()/]',
          message:
            'Take the color from useThemeColors(); add it to the theme if it is missing (ADR-0054). An exception says why after -- in an eslint-disable-next-line.',
        },
        {
          selector:
            'Property:matches([key.name=/^(fontSize|border(Top|Bottom|Start|End)?(Left|Right|Start|End)?Radius)$/], [key.value=/^(fontSize|border(Top|Bottom|Start|End)?(Left|Right|Start|End)?Radius)$/])[value.type="Literal"][value.raw=/^\\.?[0-9]/]',
          message:
            'Take the size from fontSizes or radii in ui/sizes.ts, and add it there if it is missing; a circle is circle(diameter) (ADR-0057). An exception says why after -- in an eslint-disable-next-line.',
        },
      ],
    },
  },
  {
    // SYNC-576.1: nothing that a payment's notification says is in the phone's log, whatever goes
    // wrong with it. An error can carry what the code was at work on, and no test takes every path
    // that a payment does, so what runs on the phone writes no log at all.
    files: [
      `apps/mobile/app/${lintedFiles}`,
      `apps/mobile/src/${lintedFiles}`,
      `packages/domain/src/${lintedFiles}`,
    ],
    ignores: ['**/*.{test,spec}.{ts,tsx,js,jsx}'],
    rules: { 'no-console': 'error' },
  },
  {
    files: ['**/*.{test,spec}.{ts,tsx,js,jsx,cjs}'],
    languageOptions: { globals: globals.jest },
  },
  prettier,
];
