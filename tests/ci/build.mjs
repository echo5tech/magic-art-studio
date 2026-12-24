import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, lstatSync } from 'node:fs';
import { dirname, matchesGlob } from 'node:path';
import assert from 'node:assert/strict';

process.chdir(import.meta.dirname);
process.chdir('../..');
const config = JSON.parse(readFileSync('firebase.json')).hosting;
assert.equal(config.public, '.', 'Review the CI packaging rules for a new Hosting root');
const output = 'tests/ci/site';
rmSync(output, { recursive: true, force: true });
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
const files = tracked.filter(file => file && !file.split('/').some(part => part.startsWith('.'))
  && !config.ignore.some(pattern => matchesGlob(file, pattern)));
for (const file of files) {
  assert.match(file, /^(?:index\.html|privacy\.html|support\.html|beta\.html|manifest\.json|sw\.js|(?:styles|studio)\.css|js\/.+\.js|icons\/.+\.png|images\/beta-[a-z]+\.(?:png|webp)|fonts\/(?:.+\.woff2|OFL\.txt))$/, 'Review unexpected public file: ' + file);
  assert(lstatSync(file).isFile(), file);
  if (file.endsWith('.js')) execFileSync(process.execPath, ['--check', file]);
  mkdirSync(dirname(output + '/' + file), { recursive: true });
  writeFileSync(output + '/' + file, readFileSync(file));
}
const manifest = JSON.parse(readFileSync(output + '/manifest.json'));
for (const icon of manifest.icons) assert(files.includes(icon.src), 'Missing icon: ' + icon.src);
console.log('Built', files.length, 'static files in', output);
