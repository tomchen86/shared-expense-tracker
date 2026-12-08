const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// ci runs check.sh's steps as jobs of its own (ADR-0055), so nothing but these tests keeps
// the two in step.
const ci = read('.github/workflows/ci.yml').split(/^jobs:\n/m)[1];
const jobs = [...ci.matchAll(/^ {2}(\w+):$/gm)].map((match) => match[1]);
// A job's lines: everything indented under its name.
const job = (name) =>
  new RegExp(`^ {2}${name}:\\n((?: {4}.*\\n|\\n)*)`, 'm').exec(ci)[1];
const runs = (name) =>
  [...job(name).matchAll(/^ +(?:- )?run: (.+)$/gm)].map((match) => match[1]);

const steps = read('scripts/check.sh')
  .split('\n')
  .filter((line) => line.startsWith('pnpm '));
const tests = steps.pop();
const shards = JSON.parse(/^ {8}shard: (\[.*\])$/m.exec(job('tests'))[1]);

test('check.sh ends its steps with the tests, and ci has the three kinds of job', () => {
  expect(tests).toBe('pnpm test --coverage');
  expect(steps.length).toBeGreaterThan(0);
  expect(jobs).toEqual(['static', 'tests', 'check']);
});

test('one job runs every step of check.sh that runs no test, in its order', () => {
  expect(runs('static')).toEqual(['pnpm install --frozen-lockfile', ...steps]);
});

test('the tests job runs the tests of check.sh, one shard of as many as it has jobs', () => {
  expect(runs('tests')).toEqual([
    'pnpm install --frozen-lockfile',
    expect.stringMatching(
      new RegExp(
        `^${tests} .*--shard=\\$\\{\\{ matrix\\.shard \\}\\}/\\$\\{\\{ strategy\\.job-total \\}\\}$`,
      ),
    ),
  ]);
});

test('the shards are 1 to n, and nothing in ci may fail without failing its job', () => {
  expect(shards.length).toBeGreaterThan(1);
  expect(shards).toEqual(shards.map((_, index) => index + 1));
  expect(ci).not.toMatch(/continue-on-error/);
});

test('check checks the thresholds over the named report of every shard, then runs the trace over all of them', () => {
  expect(runs('check')).toEqual([
    'exit 1',
    'pnpm install --frozen-lockfile',
    `node scripts/merge-coverage.cjs reports/shards/shard-{${shards.join(',')}}/coverage/coverage-final.json`,
    'python3 scripts/trace_check.py --reports reports/shards',
    '|',
  ]);
});

// main requires `check` alone (.github/rulesets/main-integrity.json), and GitHub counts a
// required check that was skipped as passed.
test('check waits for every other job, is not skipped when one fails, and fails unless each passed', () => {
  const others = jobs.filter((name) => name !== 'check');
  const body = job('check');

  expect(body).toContain('    name: check\n');
  expect(body).toContain(`    needs: [${others.join(', ')}]\n`);
  expect(body).toContain(
    '    if: ${{ always() && !github.event.repository.is_template }}\n',
  );

  const last = body.slice(body.lastIndexOf('      - name: '));
  expect(last).toMatch(/^ {8}if: always\(\)$/m);
  const variables = others.map(
    (name) =>
      new RegExp(
        `^ {10}(\\w+): \\$\\{\\{ needs\\.${name}\\.result \\}\\}$`,
        'm',
      ).exec(last)?.[1],
  );
  // The step's last line decides whether it passes.
  expect(last.trimEnd().split('\n').at(-1).trim()).toBe(
    variables.map((variable) => `[ "$${variable}" = success ]`).join(' && '),
  );
});
