const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '../../scripts/merge-coverage.cjs');

let root;
beforeEach(() => {
  // The real path: Jest resolves a threshold's path from the working directory, and on
  // macOS the temporary folder is behind a symlink.
  root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'merge-coverage-')),
  );
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/split.js'), 'even ? half : rest;\n');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function config(coverageThreshold) {
  fs.writeFileSync(
    path.join(root, 'jest.config.cjs'),
    `module.exports = ${JSON.stringify({
      coverageDirectory: '<rootDir>/reports/coverage',
      coverageReporters: ['json-summary', 'lcov'],
      coverageThreshold,
    })};\n`,
  );
}

const at = (from, to) => ({
  start: { line: 1, column: from },
  end: { line: 1, column: to },
});

// What one shard measured of src/split.js: how often it took each side of its one branch.
function shard(number, taken) {
  const source = path.join(root, 'src/split.js');
  const file = path.join(root, `shard-${number}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify({
      [source]: {
        path: source,
        statementMap: { 0: at(0, 19) },
        fnMap: {},
        branchMap: {
          0: {
            type: 'cond-expr',
            line: 1,
            loc: at(0, 18),
            locations: [at(7, 11), at(14, 18)],
          },
        },
        s: { 0: taken[0] + taken[1] },
        f: {},
        b: { 0: taken },
      },
    }),
  );
  return file;
}

const merge = (...files) =>
  spawnSync('node', [script, ...files], { cwd: root, encoding: 'utf8' });

const branches = () =>
  JSON.parse(
    fs.readFileSync(
      path.join(root, 'reports/coverage/coverage-summary.json'),
      'utf8',
    ),
  ).total.branches;

test('a branch that one shard takes one way and another shard the other way is covered', () => {
  config({ './src/split.js': { branches: 100 } });

  const result = merge(shard(1, [2, 0]), shard(2, [0, 1]));

  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(branches()).toMatchObject({ total: 2, covered: 2, pct: 100 });
  expect(
    fs.readFileSync(path.join(root, 'reports/coverage/lcov.info'), 'utf8'),
  ).toMatch(/^BRDA:1,0,0,2\nBRDA:1,0,1,1$/m);
});

test('fails when no shard takes a side that the threshold needs, and still writes the reports', () => {
  config({ './src/split.js': { branches: 100 } });

  const result = merge(shard(1, [2, 0]), shard(2, [1, 0]));

  expect(result.status).toBe(1);
  expect(result.stderr).toContain(
    'Coverage for branches (50%) does not meet "./src/split.js" threshold (100%)',
  );
  expect(branches()).toMatchObject({ total: 2, covered: 1, pct: 50 });
});

test('fails when no shard measured a file that has a threshold', () => {
  config({ './src/settle.js': { branches: 100 } });

  const result = merge(shard(1, [2, 0]), shard(2, [0, 1]));

  expect(result.status).toBe(1);
  expect(result.stderr).toContain(
    'Coverage data for ./src/settle.js was not found.',
  );
});

test("fails when a shard's report is missing", () => {
  config({ './src/split.js': { branches: 50 } });

  const result = merge(shard(1, [2, 0]), path.join(root, 'shard-2.json'));

  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('shard-2.json');
});

test('fails when it is given no report', () => {
  config({});

  const result = merge();

  expect(result.status).toBe(2);
  expect(result.stderr).toContain('usage: merge-coverage.cjs');
});
