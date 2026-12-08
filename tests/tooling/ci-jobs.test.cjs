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

test('check runs the requirement trace over the reports of every shard', () => {
  expect(runs('check')).toContain(
    'python3 scripts/trace_check.py --reports reports/shards',
  );
});

// main requires `check` alone (.github/rulesets/main-integrity.json), and GitHub counts a
// required check that was skipped as passed.
test('check waits for every other job, is not skipped when one fails, and fails unless each passed', () => {
  const others = jobs.filter((name) => name !== 'check');
  const body = job('check');

  expect(body).toContain(`    needs: [${others.join(', ')}]\n`);
  expect(body).toMatch(/^ {4}if: \$\{\{ always\(\) && /m);

  const last = body.slice(body.lastIndexOf('      - name: '));
  expect(last).toMatch(/^ {8}if: always\(\)$/m);
  for (const name of others) {
    const variable = new RegExp(
      `^ {10}(\\w+): \\$\\{\\{ needs\\.${name}\\.result \\}\\}$`,
      'm',
    ).exec(last)?.[1];
    expect(last).toContain(`[ "$${variable}" = success ]`);
  }
});
