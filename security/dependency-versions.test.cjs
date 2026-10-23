'use strict';

/**
 * Regression checks for packages that previously had disclosed security bugs.
 * These checks complement (and do not replace) the live pnpm advisory audit.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lock = fs.readFileSync(path.resolve(__dirname, '../pnpm-lock.yaml'), 'utf8');

function packageVersions(name) {
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    '^  [\\\'"]?' + safe + '@(\\d+\\.\\d+\\.\\d+)[^:\\n]*:', 'gm'
  );
  return [...new Set([...lock.matchAll(pattern)].map((match) => match[1]))];
}

function compareVersion(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < 3; index++) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function minimum(name, patched, { optional = false } = {}) {
  test(`${name} resolves only to patched releases (>= ${patched})`, () => {
    const versions = packageVersions(name);
    if (optional && !versions.length) return;
    assert.ok(versions.length > 0, `${name} not found in pnpm-lock.yaml`);
    for (const version of versions) {
      assert.ok(compareVersion(version, patched) >= 0,
        `${name}@${version} predates patched release ${patched}`);
    }
  });
}

// October 2026 RCE / DoS / image processing advisories.
minimum('next', '16.4.1');
minimum('sharp', '0.35.5');
minimum('react-server-dom-webpack', '19.2.9', { optional: true });

// The following patches address disclosed DoS and other dependency issues.
minimum('postcss-selector-parser', '7.1.6');
minimum('postcss', '8.5.23');
minimum('js-yaml', '4.3.1');
minimum('undici', '7.29.1');

// Several major brace-expansion lines have distinct security patch levels.
test('brace-expansion uses patched versions for each release line', () => {
  const versions = packageVersions('brace-expansion');
  assert.ok(versions.length > 0, 'brace-expansion missing from lockfile');
  const minByMajor = { 1: '1.1.21', 2: '2.1.7', 5: '5.0.12' };
  for (const version of versions) {
    const major = Number(version.split('.')[0]);
    assert.ok(minByMajor[major], `Review unexpected brace-expansion@${version} release line`);
    assert.ok(compareVersion(version, minByMajor[major]) >= 0,
      `brace-expansion@${version} predates ${minByMajor[major]}`);
  }
});
