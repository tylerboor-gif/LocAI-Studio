// v6.8.7.2 D5 — check-ups use an installed Xcode when xcode-select points at the Command Line Tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDeveloperDir, swiftEnv } from './toolchain.mjs';

test('Command Line Tools selected and Xcode installed: the Xcode developer directory is used for LocAI\'s own swift', () => {
  const c = chooseDeveloperDir({ env: {}, platform: 'darwin', selected: '/Library/Developer/CommandLineTools', apps: ['Xcode-beta.app', 'Xcode.app'] });
  assert.deepEqual([c.developerDir, c.basis], ['/Applications/Xcode.app/Contents/Developer', 'installed-xcode']);
  assert.equal(swiftEnv({ X: '1' }, { env: { PATH: '/bin' }, platform: 'darwin', selected: '/Library/Developer/CommandLineTools', apps: ['Xcode.app'] }).DEVELOPER_DIR, '/Applications/Xcode.app/Contents/Developer');
});

test('Xcode already selected, an owner-set DEVELOPER_DIR, no Xcode, or not a Mac: nothing is changed', () => {
  assert.equal(chooseDeveloperDir({ env: {}, platform: 'darwin', selected: '/Applications/Xcode.app/Contents/Developer', apps: ['Xcode.app'] }).developerDir, null);
  assert.deepEqual(chooseDeveloperDir({ env: { DEVELOPER_DIR: '/x' }, platform: 'darwin', selected: '/Library/Developer/CommandLineTools', apps: ['Xcode.app'] }), { developerDir: '/x', basis: 'owner-set' });
  assert.equal(chooseDeveloperDir({ env: {}, platform: 'darwin', selected: '/Library/Developer/CommandLineTools', apps: [] }).basis, 'command-line-tools-only');
  assert.equal(chooseDeveloperDir({ env: {}, platform: 'linux' }).developerDir, null);
  assert.equal(swiftEnv({}, { env: { PATH: '/bin' }, platform: 'linux' }).DEVELOPER_DIR, undefined);
});
