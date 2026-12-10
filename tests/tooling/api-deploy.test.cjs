const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// wrangler.jsonc has comments and trailing commas, which TypeScript's reader accepts.
const wrangler = ts.parseConfigFileTextToJson(
  'wrangler.jsonc',
  read('apps/api/wrangler.jsonc'),
).config;
const workflow = read('.github/workflows/deploy.yml');
const environments = ['staging', 'production'];

test('wrangler.jsonc has the two environments of ADR-0019', () => {
  expect(Object.keys(wrangler.env)).toEqual(environments);
});

test.each(environments)(
  '%s schedules one cleanup at a fixed time each day',
  (environment) => {
    expect(wrangler.env[environment].triggers?.crons).toEqual([
      expect.stringMatching(/^[0-5]?\d (?:[01]?\d|2[0-3]) \* \* \*$/),
    ]);
  },
);

test('the top level, which names no environment, binds no real Hyperdrive configuration', () => {
  expect(wrangler.hyperdrive).toEqual([
    {
      binding: 'HYPERDRIVE',
      id: '0'.repeat(32),
      localConnectionString: expect.stringContaining('@127.0.0.1:'),
    },
  ]);
});

test.each(environments)(
  '%s binds a real Hyperdrive configuration of its own',
  (environment) => {
    const others = [
      wrangler,
      ...environments
        .filter((name) => name !== environment)
        .map((name) => wrangler.env[name]),
    ].map((config) => config.hyperdrive[0].id);
    const [binding, ...rest] = wrangler.env[environment].hyperdrive;

    expect(rest).toEqual([]);
    expect(binding).toEqual({
      binding: 'HYPERDRIVE',
      // No localConnectionString: only the top level, which is never deployed, runs locally.
      id: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(others).not.toContain(binding.id);
  },
);

test.each(environments)(
  "%s runs its Worker next to its database's cloud region",
  (environment) => {
    // ADR-0062: a placement hint, not smart placement or a host.
    expect(wrangler.env[environment].placement).toEqual({
      region: expect.stringMatching(/^(aws|gcp|azure):[a-z0-9-]+$/),
    });
  },
);

test('the top level, which every environment inherits, places nothing', () => {
  // Wrangler hands a top-level placement down to each environment that has none,
  // and local development runs the top level.
  expect(wrangler).not.toHaveProperty('placement');
});

test.each([
  ['the top level, for local development', () => wrangler],
  ...environments.map((name) => [name, () => wrangler.env[name]]),
])(
  '%s requires the secret that keys the IP hash, so a deploy without it fails',
  (_, config) => {
    // Not inherited: each environment has to say so itself.
    expect(config().secrets).toEqual({ required: ['IP_HASH_KEY'] });
    // Never a value in this file, which would deploy as plain text.
    expect(Object.keys(config().vars ?? {})).not.toContain('IP_HASH_KEY');
  },
);

test('the Workers entry file reads the secret wrangler.jsonc requires', () => {
  expect(read('apps/api/src/workers.ts')).toContain('env.IP_HASH_KEY');
});

test('the deploy workflow offers the environments wrangler.jsonc has', () => {
  expect(/options: \[(.*)\]/.exec(workflow)?.[1].split(', ')).toEqual(
    environments,
  );
});

test('a deploy runs the migrations before it uploads the Worker', () => {
  const migrate = workflow.indexOf('pnpm --filter api migrate');
  const upload = workflow.indexOf('wrangler deploy');

  expect(migrate).toBeGreaterThan(-1);
  expect(upload).toBeGreaterThan(migrate);
});

test.each([
  ['the top level, for local development', () => wrangler],
  ...environments.map((name) => [name, () => wrangler.env[name]]),
])('%s binds the rooms to the one class the migration creates', (_, config) => {
  // Not inherited: each environment has to say so itself (ADR-0050).
  expect(config().durable_objects).toEqual({
    bindings: [{ name: 'ROOMS', class_name: 'Room' }],
  });
  // The Free plan has Durable Objects only with the SQLite storage backend.
  expect(wrangler.migrations).toEqual([
    { tag: 'v1', new_sqlite_classes: ['Room'] },
  ]);
  expect(read('apps/api/src/workers.ts')).toContain('export { Room }');
});

test('no connection of the Worker negotiates compression', () => {
  expect(wrangler.compatibility_flags).toContain('no_web_socket_compression');
});

test('a deploy checks the rooms of the Worker it uploaded', () => {
  const upload = workflow.indexOf('wrangler deploy');
  const check = workflow.indexOf(
    'pnpm --filter api check:rooms "$ENVIRONMENT"',
  );

  expect(check).toBeGreaterThan(upload);
});

test('only a job that names its environment reads secrets', () => {
  const jobs = workflow.slice(workflow.indexOf('\njobs:'));
  const withSecrets = jobs
    .split(/\n {2}(?=\S)/)
    .filter((job) => job.includes('secrets.'));

  expect(withSecrets).toHaveLength(1);
  expect(withSecrets[0]).toMatch(
    /\n {4}environment: \$\{\{ inputs\.environment \|\| 'staging' \}\}\n/,
  );
});
