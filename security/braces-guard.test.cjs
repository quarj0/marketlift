'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const braces = require('../vendor/braces');

test('normal matching and brace expansion remain functional', () => {
  assert.deepEqual(braces('file/{a,b}.txt'), ['file/(a|b).txt']);
  assert.deepEqual(braces('file/{a,b}.txt', { expand: true }), ['file/a.txt', 'file/b.txt']);
  assert.deepEqual(braces('{1..3}', { expand: true }), ['1', '2', '3']);
  assert.equal(braces.stringify('{a,b}'), '{a,b}');
});

test('rejects maliciously deep brace and parenthesis patterns', () => {
  for (const ch of ['{', '(']) {
    const close = ch === '{' ? '}' : ')';
    const nested = ch.repeat(120) + 'x' + close.repeat(120);
    assert.throws(() => braces(nested), /maximum nesting depth/);
    assert.throws(() => braces(nested, { expand: true }), /maximum nesting depth/);
  }
});

test('guards recursive walkers for direct AST arguments', () => {
  let ast = { type: 'text', value: 'x' };
  for (let i = 0; i < 120; i++) {
    const wrapper = { type: 'brace', nodes: [ast], commas: 1, ranges: 0, open: true, close: true };
    ast.parent = wrapper;
    ast = wrapper;
  }
  const root = { type: 'root', nodes: [ast] };
  ast.parent = root;
  assert.throws(() => braces.compile(root), /maximum nesting depth/);
  assert.throws(() => braces.stringify(root), /maximum nesting depth/);
  assert.throws(() => braces.expand(root), /maximum nesting depth/);
});

test('Next ESLint fast-glob actually resolves the guarded braces implementation', () => {
  const config = require.resolve('eslint-config-next/core-web-vitals');
  const plugin = require.resolve('@next/eslint-plugin-next', { paths: [path.dirname(config)] });
  const fastGlob = require.resolve('fast-glob', { paths: [path.dirname(plugin)] });
  const micromatch = require.resolve('micromatch', { paths: [path.dirname(fastGlob)] });
  const effectiveBraces = require.resolve('braces', { paths: [path.dirname(micromatch)] });
  const real = fs.realpathSync(effectiveBraces);
  assert.match(real, /vendor[/\\]braces[/\\]index\.js$/);
});

test('lockfile cannot reinstall registry braces 3.0.3', () => {
  const lock = fs.readFileSync(path.join(__dirname, '..', 'pnpm-lock.yaml'), 'utf8');
  assert.doesNotMatch(lock, /^  braces@3\.0\.3:$/m);
  assert.match(lock, /braces: link:vendor\/braces/);
  assert.match(lock, /braces: link:\.\/vendor\/braces/);
});
