// Coverage of a Jest run that was split into shards (ADR-0055): adds up what each shard
// measured, writes the reports of jest.config.cjs into its coverageDirectory, and checks
// its coverageThreshold.
//
//   usage: node scripts/merge-coverage.cjs <coverage-final.json>...
//
// Each file is what one shard wrote with --coverageReporters=json. They go to Jest's own
// coverage reporter as if each were one test file's result, so the adding up, the reports
// and the threshold check are the code an unsplit run goes through. Run it from the
// repository's root: Jest resolves a threshold's path from the working directory.
const fs = require('node:fs');
const path = require('node:path');

// The reporter of the Jest that runs the tests. It is no dependency of this repository by
// name, so it is found the way Jest finds it.
const within = (name, parent) =>
  require.resolve(name, { paths: [path.dirname(parent)] });
const { CoverageReporter } = require(
  within('@jest/reporters', within('@jest/core', require.resolve('jest'))),
);

async function main(files) {
  if (files.length === 0) {
    console.error('usage: merge-coverage.cjs <coverage-final.json>...');
    return 2;
  }
  const root = process.cwd();
  const config = require(path.join(root, 'jest.config.cjs'));
  const reporter = new CoverageReporter(
    {
      coverageDirectory: config.coverageDirectory.replace('<rootDir>', root),
      coverageReporters: config.coverageReporters,
      coverageThreshold: config.coverageThreshold,
    },
    {},
  );
  for (const file of files) {
    reporter.onTestResult(undefined, {
      coverage: JSON.parse(fs.readFileSync(file, 'utf8')),
    });
  }
  // No test contexts: the reporter has no untested files to look for.
  await reporter.onRunComplete(new Set(), {});
  // The reporter has printed each threshold that is not met.
  return reporter.getLastError() ? 1 : 0;
}

main(process.argv.slice(2)).then((status) => {
  process.exitCode = status;
});
