const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// A Wrangler file has comments and trailing commas, which TypeScript's reader accepts.
const config = (file) =>
  ts.parseConfigFileTextToJson(file, read(`apps/api/${file}`)).config;
// The API is two Workers (ADR-0064): the one the phones reach, and the one next to the
// database behind it.
const wrangler = config('wrangler.jsonc');
const database = config('wrangler.database.jsonc');
const workflow = read('.github/workflows/deploy.yml');
const environments = ['staging', 'production'];
/** The top level of a file, which is local development, and each environment under it. */
const levels = (file) => [
  ['the top level, for local development,', () => file, undefined],
  ...environments.map((name) => [name, () => file.env[name], name]),
];

test.each([
  ['wrangler.jsonc', wrangler],
  ['wrangler.database.jsonc', database],
])('%s has the two environments of ADR-0019', (_, file) => {
  expect(Object.keys(file.env)).toEqual(environments);
});

test('each file runs the entry file of its Worker', () => {
  expect(wrangler.main).toBe('src/workers-front.ts');
  expect(database.main).toBe('src/workers.ts');
  for (const name of environments) {
    expect(wrangler.env[name]).not.toHaveProperty('main');
    expect(database.env[name]).not.toHaveProperty('main');
  }
});

test('both Workers run under the same date and flags, and neither keeps a URL for an earlier upload', () => {
  for (const key of [
    'compatibility_date',
    'compatibility_flags',
    'send_metrics',
    'preview_urls',
  ]) {
    expect([key, database[key]]).toEqual([key, wrangler[key]]);
    // Inherited: no environment sets its own.
    for (const name of environments) {
      expect(wrangler.env[name]).not.toHaveProperty(key);
      expect(database.env[name]).not.toHaveProperty(key);
    }
  }
  expect(wrangler.preview_urls).toBe(false);
});

test.each(environments)(
  "%s schedules one cleanup at a fixed time each day, on the database's Worker only",
  (environment) => {
    expect(database.env[environment].triggers?.crons).toEqual([
      expect.stringMatching(/^[0-5]?\d (?:[01]?\d|2[0-3]) \* \* \*$/),
    ]);
    // An empty list removes the triggers this Worker had before ADR-0064; leaving the
    // key out would keep them, and this Worker has no handler for them.
    expect(wrangler.env[environment].triggers).toEqual({ crons: [] });
  },
);

test('the top level, which names no environment, binds no real Hyperdrive configuration', () => {
  expect(database.hyperdrive).toEqual([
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
      database,
      ...environments
        .filter((name) => name !== environment)
        .map((name) => database.env[name]),
    ].map((each) => each.hyperdrive[0].id);
    const [binding, ...rest] = database.env[environment].hyperdrive;

    expect(rest).toEqual([]);
    expect(binding).toEqual({
      binding: 'HYPERDRIVE',
      // No localConnectionString: only the top level, which is never deployed, runs locally.
      id: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(others).not.toContain(binding.id);
  },
);

test.each(levels(wrangler))(
  '%s of the Worker the phones reach places nothing and has no database, so a room is not relayed through a far data center',
  (_, level) => {
    // ADR-0063: placement moved the fetch handler, which relays every message of a room.
    expect(level()).not.toHaveProperty('placement');
    expect(level()).not.toHaveProperty('hyperdrive');
  },
);

test.each(environments)(
  "%s runs the database's Worker next to its database, and local development runs it here",
  (environment) => {
    // ADR-0064: a cloud region, which is where that environment's Neon project is.
    expect(database.env[environment].placement).toEqual({
      region: expect.stringMatching(/^(aws|gcp|azure):[a-z0-9-]+$/),
    });
    expect(database).not.toHaveProperty('placement');
  },
);

test("nothing but the Worker in front reaches the database's Worker, in any environment", () => {
  // It trusts what the Worker in front says of the address a request came from, so it
  // has no address of its own (ADR-0064).
  expect(database.workers_dev).toBe(false);
  expect(database.preview_urls).toBe(false);
  for (const name of environments) {
    // Inherited: no environment turns an address back on.
    expect(database.env[name]).not.toHaveProperty('workers_dev');
    expect(database.env[name]).not.toHaveProperty('preview_urls');
  }
});

test.each(levels(database))(
  "%s of the database's Worker has no route, no rooms and no Worker behind it",
  (_, level) => {
    for (const key of [
      'route',
      'routes',
      'durable_objects',
      'migrations',
      'services',
    ]) {
      expect(level()).not.toHaveProperty(key);
    }
  },
);

test.each(levels(wrangler))(
  "%s hands its requests to the database's Worker of the same environment",
  (_, level, environment) => {
    // Not inherited: each environment has to say so itself. Wrangler names an
    // environment's Worker <name>-<environment>.
    expect(level().services).toEqual([
      {
        binding: 'DATABASE_API',
        service: [database.name, environment].filter(Boolean).join('-'),
      },
    ]);
    expect(database.name).not.toBe(wrangler.name);
    expect(read('apps/api/src/workers-front.ts')).toContain(
      'env.DATABASE_API.fetch(',
    );
  },
);

test.each(levels(wrangler))(
  '%s requires the secret that keys the IP hash, so a deploy without it fails',
  (_, level) => {
    // Not inherited: each environment has to say so itself.
    expect(level().secrets).toEqual({ required: ['IP_HASH_KEY'] });
    // Never a value in this file, which would deploy as plain text.
    expect(Object.keys(level().vars ?? {})).not.toContain('IP_HASH_KEY');
  },
);

test('the entry file of the Worker the phones reach reads the secret wrangler.jsonc requires', () => {
  expect(read('apps/api/src/workers-front.ts')).toContain('env.IP_HASH_KEY');
});

// The database's usage (ADR-0065). apps/api/tests/acceptance/sync-database-usage.test.ts
// holds the numbers of the two environments (SYNC-465.1); this holds the rest of the
// file to them.
const USAGE_KEYS = [
  'environment',
  'planBytes',
  'tellAtPercent',
  'refuseAtPercent',
];

test.each(levels(database))(
  "%s of the database's Worker has a usage configuration of its own, without which the API creates no new group",
  (_, level, environment) => {
    // Not inherited: each environment has to say so itself, and `wrangler dev` and
    // `check:rooms local` read the top level's.
    const usage = level().vars.DATABASE_USAGE;
    expect(Object.keys(usage)).toEqual(USAGE_KEYS);
    expect(usage.environment).toBe(environment ?? 'local');
    expect(Number.isSafeInteger(usage.planBytes)).toBe(true);
    expect(usage.planBytes).toBeGreaterThan(0);
    expect(usage.tellAtPercent).toBeGreaterThanOrEqual(1);
    expect(usage.tellAtPercent).toBeLessThan(usage.refuseAtPercent);
    expect(usage.refuseAtPercent).toBeLessThanOrEqual(100);
    expect(read('apps/api/src/workers.ts')).toContain('env.DATABASE_USAGE');
  },
);

test.each(environments)(
  '%s requires both issue and push tokens, and local development needs neither',
  (environment) => {
    const level = database.env[environment];
    // Not inherited: each environment has to say so itself.
    expect(level.secrets).toEqual({
      required: ['GITHUB_ISSUES_TOKEN', 'EXPO_ACCESS_TOKEN'],
    });
    expect(read('apps/api/src/workers.ts')).toContain('env.EXPO_ACCESS_TOKEN');
    expect(Object.keys(level.vars).sort()).toEqual([
      'DATABASE_USAGE',
      'OWNER_NOTICES',
    ]);
    expect(read('apps/api/src/workers-notices.ts')).toContain(
      'env.GITHUB_ISSUES_TOKEN',
    );
    // The top level tells nobody: `wrangler dev` would only warn that it has no token.
    expect(database).not.toHaveProperty('secrets');
    expect(Object.keys(database.vars)).toEqual(['DATABASE_USAGE']);
  },
);

test.each(levels(database))(
  "%s of the database's Worker keeps the tokens and the owner's address out of the file",
  (_, level) => {
    // Never a value in this file, which would deploy as plain text in a public
    // repository. The address is a secret too, and no binding names a destination.
    for (const secret of [
      'GITHUB_ISSUES_TOKEN',
      'EXPO_ACCESS_TOKEN',
      'OWNER_EMAIL_ADDRESS',
    ]) {
      expect(Object.keys(level().vars)).not.toContain(secret);
    }
    for (const binding of level().send_email ?? []) {
      expect(binding).not.toHaveProperty('destination_address');
      expect(binding).not.toHaveProperty('allowed_destination_addresses');
    }
  },
);

test('the deploy workflow offers the environments wrangler.jsonc has', () => {
  expect(/options: \[(.*)\]/.exec(workflow)?.[1].split(', ')).toEqual(
    environments,
  );
});

const uploadOf = (file) =>
  workflow.indexOf(`wrangler deploy --config ${file} --env "$ENVIRONMENT"`);

test('a deploy runs the migrations before it uploads a Worker', () => {
  const migrate = workflow.indexOf('pnpm --filter api migrate');
  const upload = workflow.indexOf('wrangler deploy');

  expect(migrate).toBeGreaterThan(-1);
  expect(upload).toBeGreaterThan(migrate);
});

test("one deploy uploads both Workers, the database's first, and no other", () => {
  // The Worker the phones reach is bound to the other, which has to exist first, and
  // its upload is what changes the answers phones get (ADR-0064).
  expect(uploadOf('wrangler.database.jsonc')).toBeGreaterThan(-1);
  expect(uploadOf('wrangler.jsonc')).toBeGreaterThan(
    uploadOf('wrangler.database.jsonc'),
  );
  expect(workflow.match(/wrangler deploy/g)).toHaveLength(2);
});

test.each(levels(wrangler))(
  '%s binds the rooms to the one class the migration creates',
  (_, level) => {
    // Not inherited: each environment has to say so itself (ADR-0050).
    expect(level().durable_objects).toEqual({
      bindings: [{ name: 'ROOMS', class_name: 'Room' }],
    });
    // The Free plan has Durable Objects only with the SQLite storage backend.
    expect(wrangler.migrations).toEqual([
      { tag: 'v1', new_sqlite_classes: ['Room'] },
    ]);
    expect(read('apps/api/src/workers-front.ts')).toContain('export { Room }');
  },
);

test('no connection of the Worker negotiates compression', () => {
  expect(wrangler.compatibility_flags).toContain('no_web_socket_compression');
});

test('a deploy checks the rooms of the Workers it uploaded, and times a sync request', () => {
  const upload = workflow.lastIndexOf('wrangler deploy');
  const check = workflow.indexOf(
    'pnpm --filter api check:rooms "$ENVIRONMENT"',
  );

  expect(check).toBeGreaterThan(upload);
  // The one check a deploy runs as a phone holds a deployed API to the limit, and fails
  // when a placed Worker answered an upgrade (ADR-0064, ADR-0063): what decides each is
  // run by apps/api/tests/rooms-check-parts.test.ts. Neither stops the room's scenarios.
  const rooms = read('apps/api/tests/rooms/check.ts');
  expect(rooms).toMatch(
    /return timedDownloads\(times, placement, local\);\n\s+\},\n(\s+\/\/.*\n)*\s+'alone',/,
  );
  expect(rooms).toMatch(
    /upgradeWhereItArrived\(await upgradeAnswer\(member, groupPath\)\),\n\s+'alone',/,
  );
  expect(rooms).toContain('const ok = await runSteps(steps,');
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
