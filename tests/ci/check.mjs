// Everything that must pass before a change is merged. Run: npm run check
// The parts share nothing but the built site, so a computer with enough cores
// runs them side by side. Suites that measure time always run last, alone.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

process.chdir(import.meta.dirname);

/** Runs one part and prints its output in one piece. True if it passed. */
function run(...args) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output += data; });
    child.on('close', code => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`\n=== ${args.join(' ')}: ${code === 0 ? 'passed' : 'FAILED'} in ${seconds} s\n${output.trimEnd()}`);
      resolve(code === 0);
    });
  });
}

const parts = [
  ['--test', '../../native/ci/testflight.test.mjs'], ['native-web.mjs'],
  ['browser.mjs', '--untimed'], ['safe-area.mjs'], ['sw-upgrade.mjs']
];
let passed = await run('build.mjs');
if (passed) {
  const results = [];
  if (availableParallelism() >= 8) results.push(...await Promise.all(parts.map(part => run(...part))));
  else for (const part of parts) results.push(await run(...part));
  results.push(await run('browser.mjs', '--timed'));
  passed = results.every(Boolean);
}
console.log(passed ? '\nAll checks passed' : '\nSome checks FAILED');
process.exitCode = passed ? 0 : 1;
